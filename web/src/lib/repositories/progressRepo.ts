import { getAdminDb } from "@/lib/firebaseAdmin";
import type { ProgressRepository } from "@/lib/repositories/types";
import {
  getCloudUserState,
  getFsDoc,
  listFsCollection,
  setFsDoc,
} from "@/lib/serverFirestoreRest";
import type { CourseProgress } from "@/lib/types";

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
  if (!existing) {
    return {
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
      recentIdempotencyKeys: (incoming.recentIdempotencyKeys ?? []).slice(-50),
      updatedAt: incoming.updatedAt || new Date().toISOString(),
    };
  }

  const completedLessonIds = Array.from(
    new Set([...(existing.completedLessonIds ?? []), ...(incoming.completedLessonIds ?? [])])
  );

  const quizScores: Record<string, number> = { ...(existing.quizScores ?? {}) };
  for (const [k, v] of Object.entries(incoming.quizScores ?? {})) {
    if (typeof v === "number" && Number.isFinite(v)) {
      quizScores[k] = Math.max(quizScores[k] ?? 0, Math.min(100, Math.round(v)));
    }
  }

  const defenseByLesson = {
    ...(existing.defenseByLesson ?? {}),
    ...(incoming.defenseByLesson ?? {}),
  };

  const notesByLesson: Record<string, string> = { ...(existing.notesByLesson ?? {}) };
  for (const [k, v] of Object.entries(incoming.notesByLesson ?? {})) {
    if (typeof v === "string" && (v.length > 0 || !notesByLesson[k])) {
      notesByLesson[k] = v.slice(0, 4000);
    }
  }

  const recentIdempotencyKeys = Array.from(
    new Set([
      ...(existing.recentIdempotencyKeys ?? []),
      ...(incoming.recentIdempotencyKeys ?? []),
    ])
  ).slice(-50);

  const moduleAttemptCounts: Record<string, number> = {
    ...(existing.moduleAttemptCounts ?? {}),
  };
  for (const [k, v] of Object.entries(incoming.moduleAttemptCounts ?? {})) {
    if (typeof v === "number" && Number.isFinite(v)) {
      moduleAttemptCounts[k] = Math.max(moduleAttemptCounts[k] ?? 0, Math.round(v));
    }
  }

  const lastModuleScoreById: Record<string, number> = {
    ...(existing.lastModuleScoreById ?? {}),
    ...(incoming.lastModuleScoreById ?? {}),
  };

  return {
    completedLessonIds,
    quizScores,
    ...(Object.keys(defenseByLesson).length > 0 ? { defenseByLesson } : {}),
    notesByLesson,
    lastLessonId: incoming.lastLessonId || existing.lastLessonId,
    ...(Object.keys(moduleAttemptCounts).length > 0 ? { moduleAttemptCounts } : {}),
    ...(Object.keys(lastModuleScoreById).length > 0 ? { lastModuleScoreById } : {}),
    recentIdempotencyKeys,
    updatedAt:
      (incoming.updatedAt || "") >= (existing.updatedAt || "")
        ? incoming.updatedAt || new Date().toISOString()
        : existing.updatedAt,
  };
}

class FirestoreProgressRepository implements ProgressRepository {
  async getCourseProgress(uid: string, courseSlug: string): Promise<CourseProgress | null> {
    const cleanSlug = safeSlug(courseSlug);
    const db = await getAdminDb();
    if (db) {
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
      return map?.[courseSlug] ?? null;
    }

    const doc = await getFsDoc<CourseProgress>(
      `users/${encodeURIComponent(uid)}/course_progress/${encodeURIComponent(cleanSlug)}`
    );
    if (doc) return doc;
    const legacy = await getCloudUserState(uid);
    return legacy?.progressMap?.[courseSlug] ?? null;
  }

  async getAllCourseProgress(uid: string): Promise<Record<string, CourseProgress>> {
    const db = await getAdminDb();
    const out: Record<string, CourseProgress> = {};

    if (db) {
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
      return out;
    }

    const [subDocs, legacy] = await Promise.all([
      listFsCollection<CourseProgress & { courseSlug?: string }>(
        `users/${encodeURIComponent(uid)}/course_progress`,
        { pageSize: 100, maxPages: 3 }
      ),
      getCloudUserState(uid),
    ]);

    for (const [slug, prog] of Object.entries(legacy?.progressMap ?? {})) {
      if (prog) out[slug] = prog;
    }
    for (const d of subDocs) {
      const slug = d.courseSlug;
      if (slug) {
        out[slug] = mergeCourseProgressMonotonic(out[slug], d);
      }
    }
    return out;
  }

  async upsertCourseProgress(
    uid: string,
    courseSlug: string,
    progress: CourseProgress
  ): Promise<boolean> {
    const cleanSlug = safeSlug(courseSlug);
    const db = await getAdminDb();
    if (db) {
      await db
        .collection("users")
        .doc(uid)
        .collection("course_progress")
        .doc(cleanSlug)
        .set({ ...progress, courseSlug: cleanSlug }, { merge: true });
      return true;
    }
    return setFsDoc(
      `users/${encodeURIComponent(uid)}/course_progress/${encodeURIComponent(cleanSlug)}`,
      { ...progress, courseSlug: cleanSlug } as unknown as Record<string, unknown>
    );
  }
}

export const progressRepo: ProgressRepository = new FirestoreProgressRepository();
