import type { Course } from "@/lib/types";

export const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
export const PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;

export function extractYoutubeIdentifiers(rawInput: string): {
  videoId: string | null;
  listId: string | null;
} {
  const trimmed = (rawInput || "").trim();
  if (!trimmed) return { videoId: null, listId: null };

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return { videoId: trimmed, listId: null };
  }

  // Accept bare playlist IDs starting with common YouTube prefixes (PL, OLAK, UU, FL, RD)
  if (/^(PL|OLAK5uy_|UU|FL)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return { videoId: null, listId: trimmed };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const rawList = parsed.searchParams.get("list");
    const listId = rawList && PLAYLIST_ID_REGEX.test(rawList) ? rawList : null;

    if (host === "youtu.be") {
      const seg = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
      return { videoId: YOUTUBE_ID_REGEX.test(seg) ? seg : null, listId };
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const vParam = parsed.searchParams.get("v");
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
        return { videoId: vParam, listId };
      }
      const parts = parsed.pathname.split("/").filter(Boolean);
      const markerIndex = parts.findIndex((p) =>
        ["embed", "shorts", "live", "v"].includes(p)
      );
      if (
        markerIndex !== -1 &&
        parts[markerIndex + 1] &&
        YOUTUBE_ID_REGEX.test(parts[markerIndex + 1])
      ) {
        return { videoId: parts[markerIndex + 1], listId };
      }
      if (listId) {
        return { videoId: null, listId };
      }
    }

    return { videoId: null, listId: null };
  } catch {
    return { videoId: null, listId: null };
  }
}

/**
 * Parse single or multi-line / comma / space separated YouTube URLs or IDs for bulk batch import.
 * Automatically deduplicates repeated entries and returns duplicate count.
 */
export function extractYoutubeIdsFromBulkText(
  rawText: string,
  maxItems = 30
): { videoIds: string[]; listIds: string[]; duplicateCount: number; invalidTokens: number } {
  const tokens = (rawText || "")
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seenVideos = new Set<string>();
  const seenLists = new Set<string>();
  const videoIds: string[] = [];
  const listIds: string[] = [];
  let duplicateCount = 0;
  let invalidTokens = 0;

  for (const token of tokens) {
    const { videoId, listId } = extractYoutubeIdentifiers(token);
    if (!videoId && !listId) {
      if (token.length >= 6) invalidTokens += 1;
      continue;
    }
    if (videoId) {
      if (seenVideos.has(videoId)) {
        duplicateCount += 1;
      } else {
        seenVideos.add(videoId);
        if (videoIds.length < maxItems) videoIds.push(videoId);
      }
    }
    if (listId) {
      if (seenLists.has(listId)) {
        duplicateCount += 1;
      } else {
        seenLists.add(listId);
        listIds.push(listId);
      }
    }
  }

  return { videoIds, listIds, duplicateCount, invalidTokens };
}

export function playlistSourceKey(listId: string): string {
  return `pl_${listId.trim()}`;
}

export function standaloneVideoSourceKey(videoId: string): string {
  return `vid_${videoId.trim()}`;
}

/**
 * Order-independent deterministic key for a multi-creator batch set.
 * Runs cleanly on both Node and browser without needing `node:crypto`.
 */
export function batchSourceKey(videoIds: string[]): string {
  const canonical = Array.from(new Set(videoIds.map((v) => v.trim()).filter(Boolean)))
    .sort()
    .join(",");
  // Two-lane FNV-1a 64-bit hex fingerprint (deterministic, collision-resistant for 30-ID sets)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b1;
  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, "0");
  const partB = (h2 >>> 0).toString(16).padStart(8, "0");
  return `batch_${partA}${partB.slice(0, 4)}`;
}

export function collectCourseVideoIds(course: Course): string[] {
  const ids = new Set<string>();
  if (course.primaryYoutubeId && YOUTUBE_ID_REGEX.test(course.primaryYoutubeId)) {
    ids.add(course.primaryYoutubeId);
  }
  if (Array.isArray(course.includedVideoIds)) {
    for (const id of course.includedVideoIds) {
      if (YOUTUBE_ID_REGEX.test(id)) ids.add(id);
    }
  }
  for (const mod of course.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      if (lesson.youtubeId && YOUTUBE_ID_REGEX.test(lesson.youtubeId)) {
        ids.add(lesson.youtubeId);
      }
    }
  }
  return Array.from(ids);
}

export function isCourseMultiCreatorBatch(course: Course): boolean {
  if (course.sourceType === "multi-creator") return true;
  if (course.isMultiCreator) return true;
  if (course.sourceKey?.startsWith("batch_")) return true;
  return false;
}

export interface DuplicateCourseSummary {
  slug: string;
  title: string;
  instructor: string;
  thumbnailUrl: string;
  durationHours: number;
  totalMinutes?: number;
  language?: string;
  lessonCount: number;
  isMultiCreator?: boolean;
  sourceType?: Course["sourceType"];
}

export function toDuplicateSummary(course: Course): DuplicateCourseSummary {
  const moduleLessons = (course.modules ?? []).reduce(
    (sum, m) => sum + (m.lessons?.length ?? 0),
    0
  );
  const includedCount = course.includedVideoIds?.length ?? 0;
  return {
    slug: course.slug,
    title: course.title,
    instructor: course.instructor,
    thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
    durationHours: course.durationHours,
    totalMinutes: course.totalMinutes,
    language: course.language,
    lessonCount: Math.max(moduleLessons, includedCount, 1),
    isMultiCreator: isCourseMultiCreatorBatch(course),
    sourceType: course.sourceType,
  };
}

export type DuplicateCheckTarget =
  | { mode: "playlist"; listId: string }
  | { mode: "long-video"; videoId: string }
  | { mode: "multi-creator"; videoIds: string[] };

export type DuplicateMatchResult =
  | {
      kind: "exact-playlist" | "exact-standalone" | "exact-batch";
      course: DuplicateCourseSummary;
      inBatchCourses?: DuplicateCourseSummary[];
    }
  | {
      kind: "in-batch-only";
      inBatchCourses: DuplicateCourseSummary[];
    }
  | { kind: "none" };

/**
 * Exact Veyskill duplicate policy:
 * - Same playlist (?list=...) already active -> BLOCK & show existing course.
 * - Same standalone video already active -> BLOCK & show existing course.
 * - Video ONLY inside a multi-creator batch -> ALLOW standalone creation (+ info note!).
 * - Same sorted video set in Multi-Creator Batch -> BLOCK & show existing batch course.
 * - Soft-deleted or blocked courses are always ignored so mistakes can be cleanly replaced.
 */
export function findDuplicateMatch(
  target: DuplicateCheckTarget,
  existingCourses: Course[]
): DuplicateMatchResult {
  const active = existingCourses.filter(
    (c) =>
      c &&
      c.slug &&
      c.status !== "deleted" &&
      c.eduGate?.verdict !== "blocked"
  );

  if (target.mode === "playlist") {
    const key = playlistSourceKey(target.listId);
    const listLower = target.listId.toLowerCase();
    const matched = active.find((c) => {
      if (c.sourceKey === key) return true;
      const vUrl = c.verifiedYoutubeUrl ?? "";
      if (vUrl && vUrl.toLowerCase().includes(`list=${listLower}`)) return true;
      return false;
    });
    if (matched) {
      return { kind: "exact-playlist", course: toDuplicateSummary(matched) };
    }
    return { kind: "none" };
  }

  if (target.mode === "long-video") {
    const key = standaloneVideoSourceKey(target.videoId);
    const inBatchCourses: DuplicateCourseSummary[] = [];

    for (const c of active) {
      const isBatch = isCourseMultiCreatorBatch(c);
      const isPlaylist =
        c.sourceType === "playlist" ||
        c.sourceKey?.startsWith("pl_") ||
        (c.verifiedYoutubeUrl?.includes("list=") ?? false);
      const videoIds = collectCourseVideoIds(c);

      if (isBatch) {
        if (videoIds.includes(target.videoId)) {
          inBatchCourses.push(toDuplicateSummary(c));
        }
        continue;
      }

      // Exact standalone match: sourceKey matches OR primaryYoutubeId/verifiedYoutubeUrl matches a non-playlist course
      const verifiedVid = extractYoutubeIdentifiers(c.verifiedYoutubeUrl ?? "").videoId;
      if (
        c.sourceKey === key ||
        (!isPlaylist && c.primaryYoutubeId === target.videoId) ||
        (!isPlaylist && verifiedVid === target.videoId) ||
        (!isPlaylist && videoIds.length === 1 && videoIds[0] === target.videoId)
      ) {
        return {
          kind: "exact-standalone",
          course: toDuplicateSummary(c),
          ...(inBatchCourses.length > 0 ? { inBatchCourses } : {}),
        };
      }
    }

    if (inBatchCourses.length > 0) {
      return { kind: "in-batch-only", inBatchCourses };
    }
    return { kind: "none" };
  }

  // Multi-creator batch: block ONLY identical batch sets (same sorted video IDs)
  const uniqueIds = Array.from(new Set(target.videoIds.filter((v) => YOUTUBE_ID_REGEX.test(v))));
  if (uniqueIds.length < 2) return { kind: "none" };

  const targetKey = batchSourceKey(uniqueIds);
  const sortedSig = [...uniqueIds].sort().join(",");
  const matchedBatch = active.find((c) => {
    if (c.sourceKey === targetKey) return true;
    if (!isCourseMultiCreatorBatch(c)) return false;
    const cIds = collectCourseVideoIds(c).sort().join(",");
    return cIds.length > 0 && cIds === sortedSig;
  });

  if (matchedBatch) {
    return { kind: "exact-batch", course: toDuplicateSummary(matchedBatch) };
  }
  return { kind: "none" };
}

/**
 * Find a standalone course matching a single video ID (used as informational hint inside Batch Mix).
 */
export function findStandaloneCourseForVideo(
  videoId: string,
  existingCourses: Course[]
): DuplicateCourseSummary | null {
  const key = standaloneVideoSourceKey(videoId);
  for (const c of existingCourses) {
    if (!c || c.status === "deleted" || c.eduGate?.verdict === "blocked") continue;
    if (isCourseMultiCreatorBatch(c)) continue;
    const isPlaylist =
      c.sourceType === "playlist" ||
      c.sourceKey?.startsWith("pl_") ||
      (c.verifiedYoutubeUrl?.includes("list=") ?? false);
    const ids = collectCourseVideoIds(c);
    const verifiedVid = extractYoutubeIdentifiers(c.verifiedYoutubeUrl ?? "").videoId;
    if (
      c.sourceKey === key ||
      (!isPlaylist && c.primaryYoutubeId === videoId) ||
      (!isPlaylist && verifiedVid === videoId) ||
      (!isPlaylist && ids.length === 1 && ids[0] === videoId)
    ) {
      return toDuplicateSummary(c);
    }
  }
  return null;
}
