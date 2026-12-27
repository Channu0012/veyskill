/**
 * Repository / DAL abstraction interfaces for Veyskill.
 * Routes consume these typed contracts so the storage engine can evolve
 * cleanly from Firestore (Phases 0-2) to Spanner / CockroachDB / sharded SQL (Phase 3)
 * without rewriting business handlers.
 */
import type { Course, CourseProgress } from "@/lib/types";

export interface CourseQueryOptions {
  limit?: number;
  cursor?: string;
  search?: string;
  category?: string;
  fresh?: boolean;
  includeOwnerToken?: boolean;
}

export interface PaginatedCoursesResult {
  courses: Course[];
  nextCursor: string | null;
}

export interface ProgressRepository {
  getCourseProgress(uid: string, courseSlug: string): Promise<CourseProgress | null>;
  getAllCourseProgress(uid: string): Promise<Record<string, CourseProgress>>;
  getAllCourseProgressStatus?(
    uid: string
  ): Promise<
    | { ok: true; data: Record<string, CourseProgress> }
    | { ok: false; data: null }
  >;
  upsertCourseProgress(uid: string, courseSlug: string, progress: CourseProgress): Promise<boolean>;
}

export interface CourseRepository {
  getBySlug(slug: string): Promise<Course | null>;
  listPaginated(options?: CourseQueryOptions): Promise<PaginatedCoursesResult>;
}
