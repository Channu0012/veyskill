import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getServerSessionPayload,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { CATEGORY_LABELS } from "@/lib/courseClassifier";
import { resolveLanguageLabel } from "@/lib/languageDetect";
import {
  deleteSourceIndex,
  getCloudCourse,
  getCloudCourseRawStatus,
  getSourceIndex,
  publishCatalogPing,
  sanitizeCourseCoverForClient,
  saveSourceIndex,
  softDeleteCloudCourse,
  updateCloudCourseFields,
} from "@/lib/serverFirestoreRest";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

const ALLOWED_CATEGORIES: Set<CategoryId> = new Set([
  "ai-ml",
  "computer-science",
  "software-dev",
  "devops-cloud",
  "data-science",
  "design-ux",
  "business-marketing",
]);
const ALLOWED_LEVELS: Set<DifficultyLevel> = new Set([
  "Beginner",
  "Intermediate",
  "Advanced",
]);

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sanitizeCleanSlug(raw: string): string | null {
  const clean = decodeURIComponent(raw || "").trim().toLowerCase();
  if (!clean || !/^[a-z0-9_-]{3,120}$/.test(clean)) return null;
  return clean;
}

function sanitizeEditThumb(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (/^https:\/\/[a-zA-Z0-9.-]+/.test(trimmed) && trimmed.length <= 600) {
    return trimmed;
  }
  if (
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 320_000
  ) {
    return trimmed;
  }
  return undefined;
}

function stripCourseOwnerFields(course: Course): Course {
  const sanitized = sanitizeCourseCoverForClient(course);
  const { ownerTokenHash: _th, ownerUid: _ou, ...rest } = sanitized;
  void _th;
  void _ou;
  return rest;
}

async function isAuthorizedForCourse(
  req: Request,
  existing: Course
): Promise<boolean> {
  const adminKey = process.env.ADMIN_CLEANUP_KEY?.trim();
  const headerAdminKey = req.headers.get("x-veyskill-admin-key")?.trim();
  if (adminKey && headerAdminKey && timingSafeMatch(adminKey, headerAdminKey)) {
    return true;
  }
  const sessionPayload = await getServerSessionPayload();
  const sessionUser = sessionPayload?.user ?? null;
  const store = await cookies();
  const rawOwnerKey = store.get(OWNER_KEY_COOKIE_NAME)?.value;
  const hashedOwner = rawOwnerKey ? hashOwnerKey(rawOwnerKey) : null;

  const ownsByUid = Boolean(
    sessionUser?.uid && existing.ownerUid && sessionUser.uid === existing.ownerUid
  );
  const ownsByToken = Boolean(
    hashedOwner &&
      existing.ownerTokenHash &&
      timingSafeMatch(hashedOwner, existing.ownerTokenHash)
  );
  return ownsByUid || ownsByToken;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = sanitizeCleanSlug(slug);
  if (!cleanSlug) {
    return NextResponse.json(
      { ok: false, error: "Invalid course slug." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  const course = await getCloudCourse(cleanSlug);
  if (!course) {
    return NextResponse.json(
      { ok: false, error: "Course not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    { ok: true, course: stripCourseOwnerFields(course) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

interface PatchCourseBody {
  title?: string;
  subtitle?: string;
  category?: CategoryId;
  level?: DifficultyLevel;
  languageCode?: string;
  thumbnailUrl?: string;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin course edits are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { slug } = await context.params;
    const cleanSlug = sanitizeCleanSlug(slug);
    if (!cleanSlug) {
      return NextResponse.json(
        { ok: false, error: "Invalid course slug." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const existingResult = await getCloudCourseRawStatus(cleanSlug);
    if (!existingResult.ok) {
      if (existingResult.notFound) {
        return NextResponse.json(
          { ok: false, error: "Course not found." },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json(
        { ok: false, error: "Could not verify course right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    const existing = existingResult.data;
    if (existing.status === "deleted") {
      return NextResponse.json(
        { ok: false, error: "Course was removed." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const allowed = await isAuthorizedForCourse(req, existing);
    if (!allowed) {
      return NextResponse.json(
        { ok: false, error: "Only the creator of this course can edit it." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const body = (await req.json()) as PatchCourseBody;
    const patch: Record<string, unknown> = {};

    if (typeof body.title === "string") {
      const cleanTitle = body.title.trim().replace(/\s+/g, " ").slice(0, 140);
      if (cleanTitle.length < 3) {
        return NextResponse.json(
          { ok: false, error: "Course title must be at least 3 characters." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      patch.title = cleanTitle;
    }

    if (typeof body.subtitle === "string") {
      patch.subtitle = body.subtitle.trim().replace(/\s+/g, " ").slice(0, 400);
    }

    if (body.category && ALLOWED_CATEGORIES.has(body.category)) {
      patch.category = body.category;
      patch.categoryLabel = CATEGORY_LABELS[body.category] ?? existing.categoryLabel;
    }

    if (body.level && ALLOWED_LEVELS.has(body.level)) {
      patch.level = body.level;
    }

    if (typeof body.languageCode === "string" && body.languageCode.trim().length >= 2) {
      const code = body.languageCode.trim().toLowerCase().slice(0, 2);
      patch.languageCode = code;
      patch.language = resolveLanguageLabel(code);
    }

    if (typeof body.thumbnailUrl === "string" && body.thumbnailUrl.trim()) {
      const safeThumb = sanitizeEditThumb(body.thumbnailUrl);
      if (!safeThumb) {
        return NextResponse.json(
          { ok: false, error: "Thumbnail URL must be a valid https:// image link." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      patch.thumbnailUrl = safeThumb;
      patch.coverThumbnailUrl = safeThumb;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { ok: false, error: "No valid course fields provided to update." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = await updateCloudCourseFields(cleanSlug, patch);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "Could not save edits to cloud storage right now." },
        { status: res.status >= 400 ? res.status : 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    const updatedCourse: Course = {
      ...existing,
      ...(patch as Partial<Course>),
    };

    if (existing.sourceKey) {
      const idxRec = await getSourceIndex(existing.sourceKey);
      if (idxRec && idxRec.slug === cleanSlug) {
        await saveSourceIndex({
          ...idxRec,
          title: updatedCourse.title,
          thumbnailUrl: updatedCourse.coverThumbnailUrl || updatedCourse.thumbnailUrl,
          language: updatedCourse.language,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    void publishCatalogPing("updated", cleanSlug);
    return NextResponse.json(
      { ok: true, course: stripCourseOwnerFields(updatedCourse) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to edit course right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin course deletions are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { slug } = await context.params;
    const cleanSlug = sanitizeCleanSlug(slug);
    if (!cleanSlug) {
      return NextResponse.json(
        { ok: false, error: "Invalid course slug." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const existingResult = await getCloudCourseRawStatus(cleanSlug);
    if (!existingResult.ok) {
      if (existingResult.notFound) {
        return NextResponse.json(
          { ok: false, deletedSlug: cleanSlug, alreadyGone: true, error: "Course not found." },
          { status: 404, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: "Could not verify course ownership right now. Please try again.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    const existing = existingResult.data;

    const allowed = await isAuthorizedForCourse(req, existing);
    if (!allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Only the learner who created this course can remove it from Veyskill.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = await softDeleteCloudCourse(cleanSlug);
    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not remove course from cloud storage right now.",
        },
        { status: res.status >= 400 ? res.status : 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (existing.sourceKey) {
      const idxRec = await getSourceIndex(existing.sourceKey);
      if (!idxRec || idxRec.slug === cleanSlug) {
        await deleteSourceIndex(existing.sourceKey);
      }
    }
    void publishCatalogPing("deleted", cleanSlug);

    return NextResponse.json(
      { ok: true, deletedSlug: cleanSlug },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to delete course right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
