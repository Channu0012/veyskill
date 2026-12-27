import { getAdminDb } from "@/lib/firebaseAdmin";
import type { ProgressRepository } from "@/lib/repositories/types";
import type { CourseProgress } from "@/lib/types";

type ExtendedCourseProgress = CourseProgress & {
  moduleQuizScores?: Record<string, number>;
};

function safeSlug(slug: string): string {
  return slug.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

/**
 * Monotonic merge of two CourseProgress objects (never regresses completed lessons or quiz high scores).
 */
export function mergeCourseProgressMonotonic(
  existing: CourseProgress | null | undefined,
  incoming: CourseProgress
): CourseProgress {
  const extExisting = existing as ExtendedCourseProgress | null | undefined;
  const extIncoming = incoming as ExtendedCourseProgress;

  if (!extExisting) {
    const mergedModuleScores = extIncoming.moduleQuizScores
      ? { ...extIncoming.moduleQuizScores }
      : undefined;
    const base: ExtendedCourseProgress = {
      completedLessonIds: Array.from(new Set(incoming.completedLessonIds ?? [])),
      quizScores: { ...(incoming.quizScores ?? {}) },
      ...(incoming.defenseByLesson ? { defenseByLesson: { ...incoming.defenseByLesson } } : {}),
      notesByLesson: { ...(incoming.notesByLesson ?? {}) },
      lastLessonId: incoming.lastLessonId,
      ...(incoming.moduleAttemptCounts
        ? { moduleAttemptCounts: { ...incoming.moduleAttemptCounts } }
        : {}),
      ...(incoming.lastModuleScoreById
        ? { lastModuleScoreById: { ...incoming.lastModuleScoreById } }
        : {}),
      ...(mergedModuleScores && Object.keys(mergedModuleScores).length > 0
        ? { moduleQuizScores: mergedModuleScores }
        : {}),
      recentIdempotencyKeys: (incoming.recentIdempotencyKeys ?? []).slice(-50),
      updatedAt: incoming.updatedAt || new Date().toISOString(),
    };
    return base;
  }

  const completedLessonIds = Array.from(
    new Set([...(extExisting.completedLessonIds ?? []), ...(incoming.completedLessonIds ?? [])])
  );

  const quizScores: Record<string, number> = { ...(extExisting.quizScores ?? {}) };
  for (const [k, v] of Object.entries(incoming.quizScores ?? {})) {
    if (typeof v === "number" && Number.isFinite(v)) {
      quizScores[k] = Math.max(quizScores[k] ?? 0, Math.min(100, Math.round(v)));
    }
  }

  const moduleQuizScores: Record<string, number> = {
    ...(extExisting.moduleQuizScores ?? {}),
  };
  for (const [k, v] of Object.entries(extIncoming.moduleQuizScores ?? {})) {
    if (typeof v === "number" && Number.isFinite(v)) {
      moduleQuizScores[k] = Math.max(moduleQuizScores[k] ?? 0, Math.min(100, Math.round(v)));
    }
  }

  const defenseByLesson = {
    ...(extExisting.defenseByLesson ?? {}),
    ...(incoming.defenseByLesson ?? {}),
  };

  const notesByLesson: Record<string, string> = { ...(extExisting.notesByLesson ?? {}) };
  for (const [k, v] of Object.entries(incoming.notesByLesson ?? {})) {
    if (typeof v === "string" && (v.length > 0 || !notesByLesson[k])) {
      notesByLesson[k] = v.slice(0, 4000);
    }
  }

  const recentIdempotencyKeys = Array.from(
    new Set([
      ...(extExisting.recentIdempotencyKeys ?? []),
      ...(incoming.recentIdempotencyKeys ?? []),
    ])
  ).slice(-50);

  const moduleAttemptCounts: Record<string, number> = {
    ...(extExisting.moduleAttemptCounts ?? {}),
  };
  for (const [k, v] of Object.entries(incoming.moduleAttemptCounts ?? {})) {
    if (typeof v === "number" && Number.isFinite(v)) {
      moduleAttemptCounts[k] = Math.max(moduleAttemptCounts[k] ?? 0, Math.round(v));
    }
  }

  const lastModuleScoreById: Record<string, number> = {
    ...(extExisting.lastModuleScoreById ?? {}),
    ...(incoming.lastModuleScoreById ?? {}),
  };

  const result: ExtendedCourseProgress = {
    completedLessonIds,
    quizScores,
    ...(Object.keys(defenseByLesson).length > 0 ? { defenseByLesson } : {}),
    notesByLesson,
    lastLessonId: incoming.lastLessonId || extExisting.lastLessonId,
    ...(Object.keys(moduleAttemptCounts).length > 0 ? { moduleAttemptCounts } : {}),
    ...(Object.keys(lastModuleScoreById).length > 0 ? { lastModuleScoreById } : {}),
    ...(Object.keys(moduleQuizScores).length > 0 ? { moduleQuizScores } : {}),
    recentIdempotencyKeys,
    updatedAt:
      (incoming.updatedAt || "") >= (extExisting.updatedAt || "")
        ? incoming.updatedAt || new Date().toISOString()
        : extExisting.updatedAt,
  };
  return result;
}

class CloudProgressRepository implements ProgressRepository {
  async getCourseProgress(uid: string, courseSlug: string): Promise<CourseProgress | null> {
    const cleanSlug = safeSlug(courseSlug);
    const db = await getAdminDb();
    if (!db) return null;

    try {
      const snap = await db
        .collection("users")
        .doc(uid)
        .collection("course_progress")
        .doc(cleanSlug)
        .get();
      if (snap.exists) {
        return snap.data() as CourseProgress;
      }
      // One-time read fallback from legacy progressMap
      const legacy = await db.collection("users").doc(uid).get();
      const map = legacy.data()?.progressMap as Record<string, CourseProgress> | undefined;
      return map?.[courseSlug] ?? map?.[cleanSlug] ?? null;
    } catch {
      return null;
    }
  }

  async getAllCourseProgressStatus(
    uid: string
  ): Promise<
    | { ok: true; data: Record<string, CourseProgress> }
    | { ok: false; data: null }
  > {
    const db = await getAdminDb();
    if (!db) return { ok: false, data: null };
    const out: Record<string, CourseProgress> = {};

    try {
      const [subSnap, legacySnap] = await Promise.all([
        db.collection("users").doc(uid).collection("course_progress").get(),
        db.collection("users").doc(uid).get(),
      ]);
      const legacyMap =
        (legacySnap.data()?.progressMap as Record<string, CourseProgress> | undefined) ?? {};
      for (const [slug, prog] of Object.entries(legacyMap)) {
        if (prog) out[slug] = prog;
      }
      for (const d of subSnap.docs) {
        out[d.id] = mergeCourseProgressMonotonic(out[d.id], d.data() as CourseProgress);
      }
      return { ok: true, data: out };
    } catch {
      return { ok: false, data: null };
    }
  }

  async getAllCourseProgress(uid: string): Promise<Record<string, CourseProgress>> {
    const res = await this.getAllCourseProgressStatus(uid);
    return res.ok ? res.data : {};
  }

  async upsertCourseProgress(
    uid: string,
    courseSlug: string,
    progress: CourseProgress
  ): Promise<boolean> {
    const cleanSlug = safeSlug(courseSlug);
    const db = await getAdminDb();
    if (!db) return false;
    try {
      await db
        .collection("users")
        .doc(uid)
        .collection("course_progress")
        .doc(cleanSlug)
        .set({ ...progress, courseSlug: cleanSlug }, { merge: true });
      return true;
    } catch {
      return false;
    }
  }
}

export const progressRepo: ProgressRepository = new CloudProgressRepository();
