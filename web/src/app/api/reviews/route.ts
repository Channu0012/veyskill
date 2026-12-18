import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  getCloudUserState,
  listCloudCourseReviews,
  saveCloudCourseReview,
} from "@/lib/serverFirestoreRest";
import type { CourseReview } from "@/lib/types";

const LOCAL_REVIEWS_PATH = path.join(os.tmpdir(), "veyskill-local-reviews-v1.json");

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".local")
  );
}

function readLocalReviews(slug: string, hostname: string): CourseReview[] {
  if (!isLocalHostname(hostname)) return [];
  try {
    if (!fs.existsSync(LOCAL_REVIEWS_PATH)) return [];
    const map = JSON.parse(fs.readFileSync(LOCAL_REVIEWS_PATH, "utf8")) as Record<
      string,
      CourseReview[]
    >;
    return Array.isArray(map[slug]) ? map[slug] : [];
  } catch {
    return [];
  }
}

function writeLocalReview(slug: string, review: CourseReview, hostname: string): void {
  if (!isLocalHostname(hostname)) return;
  try {
    const map: Record<string, CourseReview[]> = fs.existsSync(LOCAL_REVIEWS_PATH)
      ? (JSON.parse(fs.readFileSync(LOCAL_REVIEWS_PATH, "utf8")) as Record<
          string,
          CourseReview[]
        >)
      : {};
    const existing = (map[slug] ?? []).filter((r) => r.uid !== review.uid);
    map[slug] = [review, ...existing];
    fs.writeFileSync(LOCAL_REVIEWS_PATH, JSON.stringify(map), "utf8");
  } catch {
    // Non-blocking dev fallback
  }
}

function summarizeReviews(reviews: CourseReview[]) {
  const sorted = [...reviews].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const reviewCount = sorted.length;
  const averageRating =
    reviewCount > 0
      ? Math.round(
          (sorted.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount) * 10
        ) / 10
      : null;
  return { reviews: sorted, reviewCount, averageRating };
}

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug")?.trim();
  if (!slug) {
    return NextResponse.json(
      { ok: false, error: "Course slug is required." },
      { status: 400 }
    );
  }

  const cloud = await listCloudCourseReviews(slug);
  const list = cloud.length > 0 ? cloud : readLocalReviews(slug, request.nextUrl.hostname);
  return NextResponse.json({ ok: true, ...summarizeReviews(list) });
}

export async function POST(request: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Please sign in to post a verified course review." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      slug?: string;
      rating?: number;
      comment?: string;
    };

    const slug = body.slug?.trim().toLowerCase() || "";
    const rating = Math.round(Number(body.rating || 0));
    const comment = body.comment?.trim() || "";

    if (!/^[a-z0-9_-]{3,120}$/.test(slug)) {
      return NextResponse.json({ ok: false, error: "Invalid course slug." }, { status: 400 });
    }
    if (rating < 1 || rating > 5) {
      return NextResponse.json(
        { ok: false, error: "Rating must be between 1 and 5 stars." },
        { status: 400 }
      );
    }
    if (comment.length < 4 || comment.length > 800) {
      return NextResponse.json(
        { ok: false, error: "Review comment must be between 4 and 800 characters." },
        { status: 400 }
      );
    }

    const userState = await getCloudUserState(user.uid);
    const courseProg = userState?.progressMap?.[slug];
    const completedCount = courseProg?.completedLessonIds?.length ?? 0;

    if (completedCount < 1 && !isLocalHostname(request.nextUrl.hostname)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Complete at least 1 lesson or checkpoint in this course before publishing a review.",
        },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const review: CourseReview = {
      uid: user.uid,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      rating,
      comment,
      completedLessons: Math.max(1, completedCount),
      verifiedCompletion: completedCount > 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const saved = await saveCloudCourseReview(slug, review);
    if (!saved) {
      writeLocalReview(slug, review, request.nextUrl.hostname);
    }

    const cloud = await listCloudCourseReviews(slug);
    const merged = cloud.length > 0 ? cloud : readLocalReviews(slug, request.nextUrl.hostname);
    return NextResponse.json({ ok: true, persisted: saved, ...summarizeReviews(merged) });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to publish review right now." },
      { status: 400 }
    );
  }
}
