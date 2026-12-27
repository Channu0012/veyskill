import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { isInvalidCertificateName, normalizeCertificateName } from "@/lib/certificateFormat";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { propagateCourseProgressToInstitutions } from "@/lib/institutionServer";
import { recordServerActivityAndRanking } from "@/lib/realtimeSync";
import {
  getCachedQuizBank,
  getOrGenerateModuleQuizBank,
  getQuizAttempt,
  listUserModuleAttempts,
  saveQuizAttempt,
  type QuizAttemptDoc,
} from "@/lib/quizGenerator";
import { gradeAttemptResponses, QUIZ_PASS_THRESHOLD } from "@/lib/quizQuality";
import {
  mergeCourseProgressMonotonic,
  progressRepo,
} from "@/lib/repositories/progressRepo";
import { getCloudCourse } from "@/lib/serverFirestoreRest";
import type { Course, CourseProgress, QuizSubmitResponse } from "@/lib/types";

interface VerifiedPracticeTokenPayload {
  courseSlug: string;
  moduleId: string;
  bankId: string;
  items: { questionId: string; optionMap: number[] }[];
  exp: number;
}

function getAttemptSigningKey(): string {
  const configured =
    process.env.QUIZ_SIGNING_SECRET?.trim() ||
    process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing quiz signing secret in production environment");
  }
  return "veyskill_local_dev_quiz_key";
}

function verifyPracticeAttemptToken(token: string): VerifiedPracticeTokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getAttemptSigningKey())
    .update(`quiz:${body}`, "utf8")
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as VerifiedPracticeTokenPayload;
    if (!parsed?.bankId || !Array.isArray(parsed.items) || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin assessment submissions are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: {
    attemptId?: string;
    courseSlug?: string;
    moduleId?: string;
    answers?: Record<string, number[]>;
    learnerName?: string;
    honorConfirmed?: boolean;
    timeSpentSeconds?: number;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid submission payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const attemptId = body.attemptId?.trim() || "";
    const courseSlug = body.courseSlug?.trim() || "";
    const moduleId = body.moduleId?.trim() || "";
    if (!attemptId || !courseSlug || !moduleId) {
      return NextResponse.json(
        { ok: false, error: "Missing assessment submission details." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!body.honorConfirmed) {
      return NextResponse.json(
        { ok: false, error: "Please tick the Honor Code confirmation box before submitting." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const sessionPayload = await getServerSessionPayload();
    const user = sessionPayload?.user ?? null;
    const rl = await checkRateLimit({
      bucket: "quiz-submit",
      identifier: user?.uid ?? getClientIp(request),
      limit: user ? 16 : 8,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many submissions. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const cleanName = normalizeCertificateName(body.learnerName || user?.displayName || "");
    if (!cleanName || cleanName.length < 2 || (user && isInvalidCertificateName(cleanName, user.email))) {
      return NextResponse.json(
        { ok: false, error: "Please enter your full name before submitting." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawAnswers = body.answers && typeof body.answers === "object" ? body.answers : {};
    const timeSpentSeconds =
      typeof body.timeSpentSeconds === "number" && Number.isFinite(body.timeSpentSeconds)
        ? Math.max(1, Math.min(7200, Math.round(body.timeSpentSeconds)))
        : undefined;

    const course: Course | null =
      CURATED_COURSES.find((c) => c.slug === courseSlug) ??
      (await getCloudCourse(courseSlug));
    const mod = course?.modules?.find((m) => m.id === moduleId);
    if (!course || !mod) {
      return NextResponse.json(
        { ok: false, error: "Course or module not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    // === Branch 1: Guest Practice Mode (stateless HMAC token, never touches DB progress) ===
    if (!user || !attemptId.startsWith("qa_")) {
      const parsedToken = verifyPracticeAttemptToken(attemptId);
      if (!parsedToken || parsedToken.courseSlug !== courseSlug || parsedToken.moduleId !== moduleId) {
        return NextResponse.json(
          { ok: false, error: "This practice session expired. Start a fresh attempt." },
          { status: 410, headers: { "Cache-Control": "no-store" } }
        );
      }

      const unanswered = parsedToken.items.some((item) => {
        const vals = rawAnswers[item.questionId];
        return !Array.isArray(vals) || vals.length === 0;
      });
      if (unanswered) {
        return NextResponse.json(
          { ok: false, error: "Please answer every question before submitting." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const bank =
        (await getCachedQuizBank(parsedToken.bankId)) ??
        (await getOrGenerateModuleQuizBank(course, mod));
      const graded = gradeAttemptResponses({
        bankQuestions: bank.questions,
        attemptItems: parsedToken.items,
        responses: rawAnswers,
        passThreshold: bank.passThreshold || QUIZ_PASS_THRESHOLD,
      });

      const response: QuizSubmitResponse = {
        ok: true,
        mode: "practice",
        attemptId: "practice",
        attemptNumber: 1,
        correctCount: graded.correctCount,
        totalCount: graded.totalCount,
        scorePercent: graded.scorePercent,
        passed: graded.passed,
        passThreshold: bank.passThreshold || QUIZ_PASS_THRESHOLD,
        previousBest: null,
        masteryBreakdown: graded.masteryBreakdown,
        weakestConcepts: graded.weakestConcepts,
        outcomes: graded.outcomes,
        attemptHistory: [],
      };
      return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
    }

    // === Branch 2: Signed-In Server-Verified Attempt ===
    const attempt = await getQuizAttempt(user.uid, attemptId);
    if (!attempt || attempt.courseSlug !== courseSlug || attempt.moduleId !== moduleId) {
      return NextResponse.json(
        { ok: false, error: "Assessment session not found. Please start a fresh attempt." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (attempt.submitted) {
      return NextResponse.json(
        {
          ok: false,
          code: "ALREADY_SUBMITTED",
          error: "This attempt has already been graded. Start a new attempt to retry.",
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (Date.now() > Date.parse(attempt.expiresAt)) {
      return NextResponse.json(
        { ok: false, error: "This assessment session expired. Start a fresh attempt." },
        { status: 410, headers: { "Cache-Control": "no-store" } }
      );
    }

    const unanswered = attempt.items.some((item) => {
      const vals = rawAnswers[item.questionId];
      return !Array.isArray(vals) || vals.length === 0;
    });
    if (unanswered) {
      return NextResponse.json(
        { ok: false, error: "Please answer every question before submitting." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const bank =
      (await getCachedQuizBank(attempt.bankId)) ??
      (await getOrGenerateModuleQuizBank(course, mod));
    const passThreshold = bank.passThreshold || QUIZ_PASS_THRESHOLD;
    const graded = gradeAttemptResponses({
      bankQuestions: bank.questions,
      attemptItems: attempt.items,
      responses: rawAnswers,
      passThreshold,
    });

    const nowIso = new Date().toISOString();
    const db = await getAdminDb();

    if (db) {
      const attemptRef = db
        .collection("users")
        .doc(user.uid)
        .collection("quiz_attempts")
        .doc(attempt.attemptId);

      const lockOutcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(attemptRef);
        if (!snap.exists) {
          return { ok: false as const, status: 404, code: "NOT_FOUND" };
        }
        const liveAttempt = snap.data() as QuizAttemptDoc;
        if (liveAttempt.courseSlug !== courseSlug || liveAttempt.moduleId !== moduleId) {
          return { ok: false as const, status: 404, code: "NOT_FOUND" };
        }
        if (liveAttempt.submitted) {
          return { ok: false as const, status: 409, code: "ALREADY_SUBMITTED" };
        }
        if (Date.now() > Date.parse(liveAttempt.expiresAt)) {
          return { ok: false as const, status: 410, code: "EXPIRED" };
        }
        tx.set(attemptRef, {
          ...liveAttempt,
          submitted: true,
          scorePercent: graded.scorePercent,
          correctCount: graded.correctCount,
          totalCount: graded.totalCount,
          passed: graded.passed,
          missedConcepts: graded.missedConcepts,
          timeSpentSeconds,
          submittedAt: nowIso,
        });
        return { ok: true as const };
      });

      if (!lockOutcome.ok) {
        return NextResponse.json(
          {
            ok: false,
            code: lockOutcome.code,
            error:
              lockOutcome.code === "ALREADY_SUBMITTED"
                ? "This attempt has already been graded. Start a new attempt to retry."
                : lockOutcome.code === "EXPIRED"
                ? "This assessment session expired. Start a fresh attempt."
                : "Assessment session not found. Please start a fresh attempt.",
          },
          { status: lockOutcome.status, headers: { "Cache-Control": "no-store" } }
        );
      }
    } else {
      await saveQuizAttempt({
        ...attempt,
        submitted: true,
        scorePercent: graded.scorePercent,
        correctCount: graded.correctCount,
        totalCount: graded.totalCount,
        passed: graded.passed,
        missedConcepts: graded.missedConcepts,
        timeSpentSeconds,
        submittedAt: nowIso,
      });
    }

    // Monotonic server-authoritative progress update
    let prevProgress: CourseProgress | null = null;
    let nextProgress: CourseProgress;
    let previousBest: number | null = null;

    const applyScore = (prev: CourseProgress | null): CourseProgress => {
      const priorScores = mod.lessons
        .map((l) => prev?.quizScores?.[l.id])
        .filter((s): s is number => typeof s === "number");
      if (priorScores.length === mod.lessons.length && priorScores.length > 0) {
        previousBest = Math.round(
          priorScores.reduce((a, b) => a + b, 0) / priorScores.length
        );
      }

      const nextQuizScores: Record<string, number> = { ...(prev?.quizScores ?? {}) };
      const completedSet = new Set(prev?.completedLessonIds ?? []);
      for (const lesson of mod.lessons) {
        nextQuizScores[lesson.id] = Math.max(
          nextQuizScores[lesson.id] ?? 0,
          graded.scorePercent
        );
        if (graded.passed) completedSet.add(lesson.id);
      }

      const nextAttemptCounts = { ...(prev?.moduleAttemptCounts ?? {}) };
      nextAttemptCounts[mod.id] = Math.max(
        nextAttemptCounts[mod.id] ?? 0,
        attempt.attemptNumber
      );

      const nextLastScores = { ...(prev?.lastModuleScoreById ?? {}) };
      nextLastScores[mod.id] = graded.scorePercent;

      return mergeCourseProgressMonotonic(prev, {
        completedLessonIds: Array.from(completedSet),
        quizScores: nextQuizScores,
        notesByLesson: prev?.notesByLesson ?? {},
        lastLessonId: mod.lessons[mod.lessons.length - 1]?.id ?? prev?.lastLessonId,
        moduleAttemptCounts: nextAttemptCounts,
        lastModuleScoreById: nextLastScores,
        updatedAt: nowIso,
      });
    };

    if (db) {
      const ref = db
        .collection("users")
        .doc(user.uid)
        .collection("course_progress")
        .doc(courseSlug);
      const outcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existing = snap.exists ? (snap.data() as CourseProgress) : null;
        const merged = applyScore(existing);
        tx.set(ref, { ...merged, courseSlug }, { merge: true });
        return { existing, merged };
      });
      prevProgress = outcome.existing;
      nextProgress = outcome.merged;
    } else {
      prevProgress = await progressRepo.getCourseProgress(user.uid, courseSlug);
      nextProgress = applyScore(prevProgress);
      await progressRepo.upsertCourseProgress(user.uid, courseSlug, nextProgress);
    }

    await propagateCourseProgressToInstitutions({
      uid: user.uid,
      courseSlug,
      prevProgress,
      nextProgress,
    });

    const activitySnapshot = await recordServerActivityAndRanking({
      user,
      hostname: request.nextUrl.hostname,
      activityDelta: graded.passed ? 2 : 1,
    });

    const attemptHistory = await listUserModuleAttempts(user.uid, courseSlug, moduleId);

    const response: QuizSubmitResponse = {
      ok: true,
      mode: "verified",
      attemptId: attempt.attemptId,
      attemptNumber: attempt.attemptNumber,
      correctCount: graded.correctCount,
      totalCount: graded.totalCount,
      scorePercent: graded.scorePercent,
      passed: graded.passed,
      passThreshold,
      previousBest,
      masteryBreakdown: graded.masteryBreakdown,
      weakestConcepts: graded.weakestConcepts,
      outcomes: graded.outcomes,
      attemptHistory,
      progress: nextProgress,
      ...(activitySnapshot
        ? {
            streakState: activitySnapshot.streakState,
            standings: activitySnapshot.standings,
          }
        : {}),
    };
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[veyskill] POST /api/quiz/submit failed:", err);
    return NextResponse.json(
      { ok: false, error: "Could not grade your assessment right now. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
