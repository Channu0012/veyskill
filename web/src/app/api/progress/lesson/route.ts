import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit } from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { propagateCourseProgressToInstitutions } from "@/lib/institutionServer";
import { recordServerActivityAndRanking } from "@/lib/realtimeSync";
import {
  mergeCourseProgressMonotonic,
  progressRepo,
} from "@/lib/repositories/progressRepo";
import type { CourseProgress } from "@/lib/types";

interface LessonProgressPayload {
  courseSlug?: string;
  lessonId?: string;
  lessons?: Array<{
    lessonId: string;
    completed?: boolean;
    quizScore?: number;
  }>;
  completed?: boolean;
  quizScore?: number;
  note?: string;
  lastLessonId?: string;
  idempotencyKey?: string;
  tzOffsetMinutes?: number;
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin progress updates are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Sign in to save verified progress." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  const rl = await checkRateLimit({
    bucket: "progress-lesson",
    identifier: user.uid,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many progress updates. Retrying shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as LessonProgressPayload;
    const courseSlug = body.courseSlug?.trim() || "";
    if (!/^[a-zA-Z0-9_-]{2,120}$/.test(courseSlug)) {
      return NextResponse.json(
        { ok: false, error: "Invalid course identifier." },
        { status: 400 }
      );
    }

    const batchItems = Array.isArray(body.lessons) && body.lessons.length > 0
      ? body.lessons.slice(0, 40)
      : body.lessonId
      ? [
          {
            lessonId: body.lessonId,
            completed: body.completed,
            quizScore: body.quizScore,
          },
        ]
      : [];

    if (batchItems.length === 0 && typeof body.note !== "string") {
      return NextResponse.json(
        { ok: false, error: "No lesson progress update provided." },
        { status: 400 }
      );
    }

    const idempKey = body.idempotencyKey?.trim().slice(0, 80) || "";
    const nowIso = new Date().toISOString();

    const applyUpdate = (prev: CourseProgress | null): {
      duplicate: boolean;
      next: CourseProgress;
    } => {
      if (idempKey && prev?.recentIdempotencyKeys?.includes(idempKey)) {
        return { duplicate: true, next: prev };
      }

      const completedSet = new Set(prev?.completedLessonIds ?? []);
      const quizScores: Record<string, number> = { ...(prev?.quizScores ?? {}) };
      const notesByLesson: Record<string, string> = { ...(prev?.notesByLesson ?? {}) };

      for (const item of batchItems) {
        if (!item?.lessonId || item.lessonId.length > 100) continue;
        if (item.completed) completedSet.add(item.lessonId);
        // Verified quiz scores are written exclusively by POST /api/quiz/submit (blocks client spoofing).
      }

      if (body.lessonId && typeof body.note === "string") {
        notesByLesson[body.lessonId] = body.note.slice(0, 4000);
      }

      const recentKeys = Array.from(
        new Set([...(prev?.recentIdempotencyKeys ?? []), ...(idempKey ? [idempKey] : [])])
      ).slice(-50);

      const incoming: CourseProgress = {
        completedLessonIds: Array.from(completedSet),
        quizScores,
        notesByLesson,
        lastLessonId: body.lastLessonId || body.lessonId || prev?.lastLessonId,
        recentIdempotencyKeys: recentKeys,
        updatedAt: nowIso,
      };
      return {
        duplicate: false,
        next: mergeCourseProgressMonotonic(prev, incoming),
      };
    };

    const db = await getAdminDb();
    let prevProgress: CourseProgress | null = null;
    let nextProgress: CourseProgress;
    let wasDuplicate = false;

    if (db) {
      const ref = db
        .collection("users")
        .doc(user.uid)
        .collection("course_progress")
        .doc(courseSlug);
      const outcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existing = snap.exists ? (snap.data() as CourseProgress) : null;
        const applied = applyUpdate(existing);
        if (!applied.duplicate) {
          tx.set(ref, { ...applied.next, courseSlug }, { merge: true });
        }
        return { existing, ...applied };
      });
      prevProgress = outcome.existing;
      nextProgress = outcome.next;
      wasDuplicate = outcome.duplicate;
    } else {
      prevProgress = await progressRepo.getCourseProgress(user.uid, courseSlug);
      const applied = applyUpdate(prevProgress);
      wasDuplicate = applied.duplicate;
      nextProgress = applied.next;
      if (!wasDuplicate) {
        await progressRepo.upsertCourseProgress(user.uid, courseSlug, nextProgress);
      }
    }

    let activitySnapshot: Awaited<ReturnType<typeof recordServerActivityAndRanking>> = null;
    if (!wasDuplicate) {
      await propagateCourseProgressToInstitutions({
        uid: user.uid,
        courseSlug,
        prevProgress,
        nextProgress,
      });

      const prevCount = prevProgress?.completedLessonIds?.length ?? 0;
      const nextCount = nextProgress.completedLessonIds.length;
      const lessonDelta = Math.max(0, nextCount - prevCount);
      if (lessonDelta > 0) {
        activitySnapshot = await recordServerActivityAndRanking({
          user,
          hostname: request.nextUrl.hostname,
          activityDelta: lessonDelta,
          tzOffsetMinutes: body.tzOffsetMinutes,
        });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        duplicate: wasDuplicate,
        progress: nextProgress,
        ...(activitySnapshot
          ? {
              streakState: activitySnapshot.streakState,
              standings: activitySnapshot.standings,
            }
          : {}),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to record lesson progress right now." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
