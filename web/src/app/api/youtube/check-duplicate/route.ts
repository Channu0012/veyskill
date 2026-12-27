import { NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  batchSourceKey,
  extractYoutubeIdentifiers,
  findDuplicateMatch,
  findStandaloneCourseForVideo,
  playlistSourceKey,
  standaloneVideoSourceKey,
  type DuplicateCourseSummary,
} from "@/lib/courseDedupe";
import {
  getCloudCourse,
  getSourceIndex,
  listCloudCourses,
} from "@/lib/serverFirestoreRest";
import type { Course } from "@/lib/types";

interface CheckDupBody {
  mode?: "playlist" | "long-video" | "multi-creator";
  url?: string;
  urls?: string[];
}

function safeSummaryThumb(slug: string, rawThumb: string): string {
  if (typeof rawThumb === "string" && rawThumb.startsWith("data:image/")) {
    return `/api/courses/${encodeURIComponent(slug)}/cover`;
  }
  return rawThumb;
}

async function resolveExistingCoursesPool(): Promise<Course[]> {
  const cloud = await listCloudCourses({ fresh: true });
  const bySlug = new Map<string, Course>();
  for (const c of [...CURATED_COURSES, ...cloud]) {
    if (c?.slug && c.status !== "deleted" && c.eduGate?.verdict !== "blocked") {
      if (!bySlug.has(c.slug)) bySlug.set(c.slug, c);
    }
  }
  return Array.from(bySlug.values());
}

/**
 * Ultra-fast canonical duplicate check run immediately on URL paste.
 * Distinguishes:
 * - Exact playlist / standalone course -> hard block & show existing course
 * - Video ONLY inside a multi-creator batch -> allow standalone creation (+ calm info note)
 * - Exact same sorted set in Multi-Creator Batch -> hard block & show existing batch course
 */
export async function POST(req: Request) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const sessionPayload = await getServerSessionPayload();
    if (!sessionPayload) {
      return NextResponse.json(
        { ok: false, error: "Sign in to inspect or import a course." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    const rl = await checkRateLimit({
      bucket: "yt-check-duplicate",
      identifier: sessionPayload.user.uid || getClientIp(req),
      limit: 40,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many lookup requests. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await req.json()) as CheckDupBody;
    const mode = body.mode ?? "playlist";

    if (mode === "playlist") {
      const { listId, videoId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!listId) {
        return NextResponse.json({
          ok: true,
          detectedMode: videoId ? "long-video" : null,
          match: { kind: "none" },
        });
      }
      const key = playlistSourceKey(listId);
      const indexed = await getSourceIndex(key);
      if (indexed?.slug) {
        const alive = await getCloudCourse(indexed.slug);
        if (alive) {
          const course: DuplicateCourseSummary = {
            slug: indexed.slug,
            title: indexed.title,
            instructor: indexed.instructor,
            thumbnailUrl: safeSummaryThumb(indexed.slug, indexed.thumbnailUrl),
            durationHours: indexed.durationHours,
            totalMinutes: indexed.totalMinutes,
            language: indexed.language,
            lessonCount: indexed.lessonCount,
            sourceType: "playlist",
          };
          return NextResponse.json({
            ok: true,
            detectedMode: "playlist",
            match: { kind: "exact-playlist", course },
          });
        }
      }
      const pool = await resolveExistingCoursesPool();
      const match = findDuplicateMatch({ mode: "playlist", listId }, pool);
      return NextResponse.json({ ok: true, detectedMode: "playlist", match });
    }

    if (mode === "long-video") {
      const { videoId, listId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!videoId) {
        return NextResponse.json({
          ok: true,
          detectedMode: listId ? "playlist" : null,
          match: { kind: "none" },
        });
      }
      const key = standaloneVideoSourceKey(videoId);
      const [indexed, pool] = await Promise.all([
        getSourceIndex(key),
        resolveExistingCoursesPool(),
      ]);
      if (indexed?.slug) {
        const alive = await getCloudCourse(indexed.slug);
        if (alive) {
          const matchFromPool = findDuplicateMatch({ mode: "long-video", videoId }, pool);
          return NextResponse.json({
            ok: true,
            detectedMode: "long-video",
            match: {
              kind: "exact-standalone",
              course: {
                slug: indexed.slug,
                title: indexed.title,
                instructor: indexed.instructor,
                thumbnailUrl: safeSummaryThumb(indexed.slug, indexed.thumbnailUrl),
                durationHours: indexed.durationHours,
                totalMinutes: indexed.totalMinutes,
                language: indexed.language,
                lessonCount: indexed.lessonCount,
                sourceType: indexed.sourceType,
              },
              ...(matchFromPool.kind !== "none" && matchFromPool.inBatchCourses
                ? { inBatchCourses: matchFromPool.inBatchCourses }
                : {}),
            },
          });
        }
      }
      const match = findDuplicateMatch({ mode: "long-video", videoId }, pool);
      return NextResponse.json({ ok: true, detectedMode: "long-video", match });
    }

    // Multi-creator batch duplicate check
    const videoIds = Array.from(
      new Set(
        (body.urls ?? [])
          .map((u) => extractYoutubeIdentifiers(u).videoId)
          .filter((v): v is string => Boolean(v))
      )
    );
    if (videoIds.length < 2) {
      return NextResponse.json({ ok: true, detectedMode: "multi-creator", match: { kind: "none" } });
    }

    const key = batchSourceKey(videoIds);
    const [indexed, pool] = await Promise.all([
      getSourceIndex(key),
      resolveExistingCoursesPool(),
    ]);
    if (indexed?.slug) {
      const alive = await getCloudCourse(indexed.slug);
      if (alive) {
        return NextResponse.json({
          ok: true,
          detectedMode: "multi-creator",
          match: {
            kind: "exact-batch",
            course: {
              slug: indexed.slug,
              title: indexed.title,
              instructor: indexed.instructor,
              thumbnailUrl: safeSummaryThumb(indexed.slug, indexed.thumbnailUrl),
              durationHours: indexed.durationHours,
              totalMinutes: indexed.totalMinutes,
              language: indexed.language,
              lessonCount: indexed.lessonCount,
              isMultiCreator: true,
              sourceType: "multi-creator",
            },
          },
        });
      }
    }
    const match = findDuplicateMatch({ mode: "multi-creator", videoIds }, pool);
    const standaloneHints: Record<string, DuplicateCourseSummary> = {};
    for (const vid of videoIds) {
      const found = findStandaloneCourseForVideo(vid, pool);
      if (found) standaloneHints[vid] = found;
    }
    return NextResponse.json({
      ok: true,
      detectedMode: "multi-creator",
      match,
      standaloneHints,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not check course availability right now." },
      { status: 500 }
    );
  }
}
