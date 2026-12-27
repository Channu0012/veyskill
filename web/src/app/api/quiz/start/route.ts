import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  createVerifiedAttemptId,
  getOrGenerateModuleQuizBank,
  listUserModuleAttempts,
  saveQuizAttempt,
} from "@/lib/quizGenerator";
import {
  buildShuffledAttempt,
  QUIZ_PASS_THRESHOLD,
  selectAttemptQuestions,
} from "@/lib/quizQuality";
import { progressRepo } from "@/lib/repositories/progressRepo";
import { getCloudCourse } from "@/lib/serverFirestoreRest";
import type {
  Course,
  QuizQuestionType,
  QuizStartResponse,
} from "@/lib/types";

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

function signPracticeAttemptToken(payload: {
  courseSlug: string;
  moduleId: string;
  bankId: string;
  items: { questionId: string; optionMap: number[] }[];
  exp: number;
}): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAttemptSigningKey())
    .update(`quiz:${body}`, "utf8")
    .digest("base64url");
  return `${body}.${sig}`;
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin assessment requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: {
    courseSlug?: string;
    moduleId?: string;
    mode?: "fresh" | "retry-same";
    previousQuestionIds?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid assessment request payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const courseSlug = body.courseSlug?.trim() || "";
    const moduleId = body.moduleId?.trim() || "";
    if (!/^[a-zA-Z0-9_-]{2,120}$/.test(courseSlug) || !moduleId || moduleId.length > 80) {
      return NextResponse.json(
        { ok: false, error: "Invalid course or module identifier." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const sessionPayload = await getServerSessionPayload();
    const user = sessionPayload?.user ?? null;
    const rl = await checkRateLimit({
      bucket: "quiz-start",
      identifier: user?.uid ?? getClientIp(request),
      limit: user ? 16 : 8,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Please wait a moment before starting another attempt." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const course: Course | null =
      CURATED_COURSES.find((c) => c.slug === courseSlug) ??
      (await getCloudCourse(courseSlug));
    if (!course || course.status === "deleted" || course.certEligible === false) {
      return NextResponse.json(
        { ok: false, error: "This assessment is not currently available." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const mod = (course.modules ?? []).find((m) => m.id === moduleId);
    if (!mod) {
      return NextResponse.json(
        { ok: false, error: "Module not found in this course." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + 2 * 60 * 60 * 1000).toISOString();

    let attemptHistory = [] as QuizStartResponse["attemptHistory"];
    let bestScore: number | null = null;
    let prioritizeConcepts: string[] = [];

    if (user) {
      const [progress, history] = await Promise.all([
        progressRepo.getCourseProgress(user.uid, courseSlug),
        listUserModuleAttempts(user.uid, courseSlug, moduleId),
      ]);
      attemptHistory = history;

      const completedSet = new Set(progress?.completedLessonIds ?? []);
      const allLessonsDone = mod.lessons.every((l) => completedSet.has(l.id));
      const priorScores = mod.lessons
        .map((l) => progress?.quizScores?.[l.id])
        .filter((s): s is number => typeof s === "number");
      if (priorScores.length === mod.lessons.length && priorScores.length > 0) {
        bestScore = Math.round(
          priorScores.reduce((a, b) => a + b, 0) / priorScores.length
        );
      }

      if (!allLessonsDone && (bestScore ?? 0) < QUIZ_PASS_THRESHOLD) {
        return NextResponse.json(
          {
            ok: false,
            code: "MODULE_LOCKED",
            error: "Complete every lesson in this module before starting the graded assessment.",
          },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }

      const recentFails = history.filter(
        (h) => !h.passed && nowMs - Date.parse(h.submittedAt) < 5 * 60 * 1000
      );
      if (recentFails.length >= 3) {
        const latestFailMs = Date.parse(recentFails[0].submittedAt);
        const remainingSec = Math.ceil(30 - (nowMs - latestFailMs) / 1000);
        if (remainingSec > 0) {
          return NextResponse.json(
            {
              ok: false,
              code: "COOLDOWN_ACTIVE",
              cooldownSeconds: remainingSec,
              error: `Take ${remainingSec}s to review your missed concept hints before retrying.`,
            },
            {
              status: 429,
              headers: {
                "Retry-After": String(remainingSec),
                "Cache-Control": "no-store",
              },
            }
          );
        }
      }

      if (history.length > 0 && !history[0].passed) {
        prioritizeConcepts = history[0].missedConcepts ?? [];
      }
    }

    const bank = await getOrGenerateModuleQuizBank(course, mod);
    const desiredCount = Math.min(8, Math.max(5, Math.min(bank.questions.length, 7)));
    const selected = selectAttemptQuestions({
      pool: bank.questions,
      desiredCount,
      prioritizeConcepts: body.mode === "retry-same" ? [] : prioritizeConcepts,
      preferredQuestionIds:
        body.mode === "retry-same" ? body.previousQuestionIds ?? [] : [],
      randomIntFn: (max) => crypto.randomInt(0, max),
    });

    const shuffledItems = buildShuffledAttempt(selected, (max) => crypto.randomInt(0, max));
    const questionTypes = Array.from(
      new Set(shuffledItems.map((i) => i.sanitized.type))
    ) as QuizQuestionType[];

    const attemptItems = shuffledItems.map((i) => ({
      questionId: i.questionId,
      optionMap: i.optionMap,
    }));

    const attemptNumber = attemptHistory.length + 1;
    let attemptId: string;
    let mode: "verified" | "practice";

    if (user) {
      attemptId = createVerifiedAttemptId();
      mode = "verified";
      const saved = await saveQuizAttempt({
        attemptId,
        uid: user.uid,
        courseSlug,
        moduleId,
        bankId: bank.bankId,
        bankVersion: bank.version,
        attemptNumber,
        items: attemptItems,
        submitted: false,
        createdAt: nowIso,
        expiresAt,
      });
      if (!saved) {
        return NextResponse.json(
          { ok: false, error: "Could not initialize assessment session. Please try again." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
    } else {
      mode = "practice";
      attemptId = signPracticeAttemptToken({
        courseSlug,
        moduleId,
        bankId: bank.bankId,
        items: attemptItems,
        exp: nowMs + 2 * 60 * 60 * 1000,
      });
    }

    const payload: QuizStartResponse = {
      ok: true,
      mode,
      attemptId,
      attemptNumber,
      courseSlug,
      moduleId,
      moduleTitle: mod.title,
      passThreshold: bank.passThreshold || QUIZ_PASS_THRESHOLD,
      estimatedMinutes: Math.max(3, Math.ceil(shuffledItems.length * 0.9)),
      groundingSource: bank.groundingSource,
      questionTypes,
      questions: shuffledItems.map((i) => i.sanitized),
      attemptHistory,
      bestScore,
      poolSize: bank.questions.length,
      expiresAt,
    };

    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[veyskill] POST /api/quiz/start failed:", err);
    return NextResponse.json(
      { ok: false, error: "Could not start the assessment right now. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
