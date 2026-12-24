import { NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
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
  try {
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
            thumbnailUrl: indexed.thumbnailUrl,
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
                thumbnailUrl: indexed.thumbnailUrl,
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
              thumbnailUrl: indexed.thumbnailUrl,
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
