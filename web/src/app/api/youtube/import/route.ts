import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import {
  generateOwnerKey,
  getServerSessionPayload,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import {
  checkRateLimit,
  getClientIp,
  MAX_CONCURRENT_YT_IMPORT,
  releaseSemaphore,
  tryAcquireSemaphore,
} from "@/lib/capacityControl";
import { classifyCourseMetadata } from "@/lib/courseClassifier";
import {
  batchSourceKey,
  extractYoutubeIdentifiers,
  extractYoutubeIdsFromBulkText,
  findDuplicateMatch,
  findStandaloneCourseForVideo,
  playlistSourceKey,
  standaloneVideoSourceKey,
  type DuplicateCourseSummary,
} from "@/lib/courseDedupe";
import {
  evaluateEducationalContent,
  filterPlaylistEntriesForEducation,
  type EduGateResult,
} from "@/lib/eduGate";
import {
  detectCourseLanguage,
  pickDominantLanguage,
  resolveLanguageLabel,
} from "@/lib/languageDetect";
import {
  getCachedCourseImport,
  getCloudCourse,
  getSourceIndex,
  listCloudCourses,
  publishCatalogPing,
  sanitizeCourseCoverForClient,
  saveCachedCourseImport,
  saveCloudCourse,
  saveSourceIndex,
} from "@/lib/serverFirestoreRest";
import {
  extractPlaylistFull,
  fetchChannelAvatarCached,
  fetchOembedCached,
  fetchVideoDetailsMultiTier,
  type ExtractedPlaylistEntry,
} from "@/lib/youtubeExtractor";
import {
  buildPartsFromMarkers,
  extractChaptersFromWatchHtml,
  formatSecondsCompact,
  groupCountBalanced,
  normalizePartBoundaries,
  parseDescriptionChapters,
  type ChapterSourceKind,
  type LongVideoChapterMarker,
  type LongVideoPartDraft,
} from "@/lib/youtubeLongSplitter";
import {
  extractTranscriptKeyConcepts,
  fetchYoutubeTranscript,
  sliceTranscriptForWindow,
} from "@/lib/youtubeTranscript";
import type {
  CategoryId,
  ChapterTimestamp,
  Course,
  DifficultyLevel,
  Lesson,
  Module,
  QuizQuestion,
  TranscriptSegment,
} from "@/lib/types";

interface CustomSegmentInput {
  title: string;
  startSeconds: number;
  endSeconds?: number;
  subChapters?: { title: string; startSeconds: number }[];
}

interface ImportPayload {
  action?: "inspect" | "inspect-batch-bulk" | "inspect-long" | "inspect-playlist" | "build";
  mode?: "playlist" | "long-video" | "multi-creator";
  url?: string;
  urls?: string[];
  bulkText?: string;
  excludeVideoIds?: string[];
  customTitle?: string;
  customSummary?: string;
  coverThumbnailUrl?: string;
  customSegments?: CustomSegmentInput[];
  customDurationSeconds?: number;
  groupIntoModules?: boolean;
  category?: CategoryId;
  level?: DifficultyLevel;
  languageCode?: string;
}

const LONG_VIDEO_THRESHOLD_SECONDS = 35 * 60;

function sanitizeCoverThumbnail(raw?: string): string | undefined {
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

function slugifyTitle(title: string, suffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "youtube-course"}-${suffix.toLowerCase().slice(0, 12)}`;
}

function buildSmartBatchTitle(
  metas: { title: string; classified?: { categoryLabel?: string } }[]
): string {
  const leadRaw = metas[0]?.title ?? "";
  const cleanedLead = leadRaw
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/^(part|episode|ep|lecture|lesson|day|module)\s*#?\d+[\s:.-]*/i, "")
    .split(/\s*[|—–]\s*|\s+-\s+/)[0]
    .replace(/\s+/g, " ")
    .trim();
  const catLabel = metas[0]?.classified?.categoryLabel;
  if (cleanedLead.length >= 6 && cleanedLead.length <= 58) {
    return `${cleanedLead} — Curated Track`;
  }
  if (catLabel) {
    return `${catLabel}: Multi-Creator Track`;
  }
  return `Structured Learning Track (${metas.length} Videos)`;
}

function buildLessonQuiz(
  lessonIdPrefix: string,
  lessonTitle: string,
  authorName: string,
  skills: string[],
  anchorTimeLabel: string,
  chapters: ChapterTimestamp[] = []
): QuizQuestion[] {
  const primaryTopic = skills[0] ?? "core principles";
  const secondaryTopic = skills[1] ?? "real-world application";
  const firstChapter = chapters[0];
  const secondChapter = chapters[1];

  const q1Options = [
    firstChapter
      ? firstChapter.takeaway
      : `Connecting ${primaryTopic} assumptions to concrete examples introduced in "${lessonTitle}"`,
    `Treating ${primaryTopic} defaults as universal without checking input boundaries`,
    `Replacing the core mechanism in "${lessonTitle}" with an unrelated heuristic`,
    `Ignoring the prerequisite framing established by ${authorName} before testing outputs`,
  ];
  const q1Shift = 1;
  const q1Rotated = q1Options.map((_, i) => q1Options[(i + q1Options.length - q1Shift) % q1Options.length]);

  const q2Options = [
    secondChapter
      ? secondChapter.takeaway
      : `Testing small concrete cases to verify how ${primaryTopic} interacts with ${secondaryTopic}`,
    `Scaling straight to large inputs before validating a single boundary condition`,
    `Assuming ${secondaryTopic} behaves identically across every environment without checks`,
    `Discarding intermediate verification outputs when results disagree with intuition`,
  ];
  const q2Shift = 2;
  const q2Rotated = q2Options.map((_, i) => q2Options[(i + q2Options.length - q2Shift) % q2Options.length]);

  return [
    {
      id: `${lessonIdPrefix}-q1`,
      type: "single",
      prompt: firstChapter
        ? `In "${lessonTitle}", what core idea does ${authorName} establish around [${firstChapter.timeLabel}] ("${firstChapter.label}")?`
        : `In "${lessonTitle}", what most reliably confirms understanding of ${primaryTopic}?`,
      options: q1Rotated,
      correctIndex: q1Shift,
      conceptTag: firstChapter?.label?.split(/\s+/).slice(0, 3).join(" ").slice(0, 40) || primaryTopic,
      bloomLevel: "remember",
      hint: `Revisit "${lessonTitle}" around [${firstChapter?.timeLabel ?? anchorTimeLabel}] for the foundational framing.`,
      explanation: firstChapter
        ? `${firstChapter.takeaway}`
        : `Grounding ${primaryTopic} assumptions in concrete examples prevents downstream errors.`,
      timestampRef: firstChapter?.timeLabel ?? anchorTimeLabel,
    },
    {
      id: `${lessonIdPrefix}-q2`,
      type: "single",
      prompt: secondChapter
        ? `When "${lessonTitle}" covers "${secondChapter.label}" [${secondChapter.timeLabel}], which statement best matches the lesson?`
        : `When linking ${primaryTopic} with ${secondaryTopic}, which validation step catches flaws earliest?`,
      options: q2Rotated,
      correctIndex: q2Shift,
      conceptTag: secondChapter?.label?.split(/\s+/).slice(0, 3).join(" ").slice(0, 40) || secondaryTopic,
      bloomLevel: "apply",
      hint: `Check how constraints evolve around [${secondChapter?.timeLabel ?? anchorTimeLabel}].`,
      explanation: secondChapter
        ? `${secondChapter.takeaway}`
        : "Validating minimal cases and boundary behavior early exposes flaws before complexity grows.",
      timestampRef: secondChapter?.timeLabel ?? anchorTimeLabel,
    },
  ];
}

function buildBlockedResponse(result: EduGateResult, offendingTitle?: string) {
  const prefix = offendingTitle ? `"${offendingTitle.slice(0, 72)}" was blocked. ` : "";
  return NextResponse.json(
    {
      ok: false,
      code: "NON_EDUCATIONAL_CONTENT",
      error: `${prefix}${result.reason}`,
      eduGate: {
        verdict: "blocked",
        score: result.score,
        certificateFitScore: result.certificateFitScore,
        contentType: result.contentType,
        source: result.source,
        reason: result.reason,
        ...(offendingTitle ? { offendingTitle } : {}),
      },
    },
    { status: 422 }
  );
}

function buildDuplicateResponse(existingCourse: DuplicateCourseSummary, message?: string) {
  return NextResponse.json(
    {
      ok: false,
      code: "DUPLICATE_COURSE",
      error: message || "This course is already available on Veyskill.",
      existingCourse,
    },
    { status: 409 }
  );
}

function stripCourseOwnerFields(course: Course): Course {
  const sanitized = sanitizeCourseCoverForClient(course);
  const { ownerTokenHash: _th, ownerUid: _ou, ...rest } = sanitized;
  void _th;
  void _ou;
  return rest;
}

async function resolveCourseOwnership(): Promise<{
  ownerUid?: string;
  ownerTokenHash: string;
  newOwnerCookieValue?: string;
}> {
  const sessionPayload = await getServerSessionPayload();
  const sessionUser = sessionPayload?.user ?? null;
  const store = await cookies();
  const existingKey = store.get(OWNER_KEY_COOKIE_NAME)?.value;
  if (existingKey && existingKey.length >= 12) {
    return {
      ownerUid: sessionUser?.uid,
      ownerTokenHash: hashOwnerKey(existingKey),
    };
  }
  const fresh = generateOwnerKey();
  return {
    ownerUid: sessionUser?.uid,
    ownerTokenHash: hashOwnerKey(fresh),
    newOwnerCookieValue: fresh,
  };
}

function attachOwnerCookie(res: NextResponse, newOwnerCookieValue?: string): NextResponse {
  if (newOwnerCookieValue) {
    res.cookies.set(OWNER_KEY_COOKIE_NAME, newOwnerCookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

async function getActiveCatalogPool(): Promise<Course[]> {
  const cloud = await listCloudCourses({ fresh: true });
  const map = new Map<string, Course>();
  for (const c of [...CURATED_COURSES, ...cloud]) {
    if (c?.slug && c.status !== "deleted" && c.eduGate?.verdict !== "blocked") {
      if (!map.has(c.slug)) map.set(c.slug, c);
    }
  }
  return Array.from(map.values());
}

async function resolveDuplicateBySourceKey(
  sourceKey: string,
  fallbackTarget:
    | { mode: "playlist"; listId: string }
    | { mode: "long-video"; videoId: string }
    | { mode: "multi-creator"; videoIds: string[] }
) {
  const [indexed, pool] = await Promise.all([
    getSourceIndex(sourceKey),
    getActiveCatalogPool(),
  ]);

  if (indexed?.slug) {
    const alive = await getCloudCourse(indexed.slug);
    if (alive) {
      const poolMatch = findDuplicateMatch(fallbackTarget, pool);
      return {
        kind:
          fallbackTarget.mode === "playlist"
            ? ("exact-playlist" as const)
            : fallbackTarget.mode === "multi-creator"
            ? ("exact-batch" as const)
            : ("exact-standalone" as const),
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
          isMultiCreator: indexed.sourceType === "multi-creator",
        },
        ...(poolMatch.kind !== "none" && poolMatch.inBatchCourses
          ? { inBatchCourses: poolMatch.inBatchCourses }
          : {}),
      };
    }
  }

  return findDuplicateMatch(fallbackTarget, pool);
}

async function readCachedLongVideoMarkers(videoId: string): Promise<{
  durationSeconds: number;
  markers: LongVideoChapterMarker[];
  source: ChapterSourceKind;
} | null> {
  const keys = [
    `inspect_${videoId}`,
    `vid_${videoId}_default_auto`,
    `vid_${videoId}_Beginner_auto`,
    `vid_${videoId}_Intermediate_auto`,
    `vid_${videoId}_Advanced_auto`,
  ];
  for (const key of keys) {
    const cached = await getCachedCourseImport(key);
    if (!cached?.course?.modules?.length) continue;
    const lessons = cached.course.modules.flatMap((m) => m.lessons ?? []);
    if (lessons.length === 0) continue;

    let maxEnd = 0;
    const flatMarkers: { startSeconds: number; title: string }[] = [];
    for (const lesson of lessons) {
      if (typeof lesson.endSeconds === "number" && lesson.endSeconds > maxEnd) {
        maxEnd = lesson.endSeconds;
      }
      if (Array.isArray(lesson.chapters) && lesson.chapters.length > 0) {
        for (const ch of lesson.chapters) {
          if (typeof ch.seconds === "number" && ch.label) {
            flatMarkers.push({ startSeconds: ch.seconds, title: ch.label });
          }
        }
      } else if (typeof lesson.startSeconds === "number" && lesson.title) {
        flatMarkers.push({ startSeconds: lesson.startSeconds, title: lesson.title });
      }
    }

    if (maxEnd <= 60) continue;
    const sorted = flatMarkers
      .sort((a, b) => a.startSeconds - b.startSeconds)
      .filter((m, i, arr) => i === 0 || m.startSeconds > arr[i - 1].startSeconds + 5);
    const markers: LongVideoChapterMarker[] = sorted.map((m, idx) => ({
      title: m.title,
      startSeconds: m.startSeconds,
      endSeconds: idx < sorted.length - 1 ? sorted[idx + 1].startSeconds : maxEnd,
    }));
    return {
      durationSeconds: maxEnd,
      markers,
      source: markers.length >= 2 ? "youtube-chapters" : "even-slices",
    };
  }
  return null;
}

function buildTranscriptTopicMarkers(
  transcript: TranscriptSegment[],
  totalSeconds: number,
  videoTitle: string
): LongVideoChapterMarker[] {
  if (transcript.length < 12 || totalSeconds < 1200) return [];
  const targetSec = Math.max(12 * 60, Math.min(22 * 60, Math.floor(totalSeconds / 6)));
  const count = Math.min(12, Math.max(3, Math.round(totalSeconds / targetSec)));
  const roughChunk = Math.floor(totalSeconds / count);

  const rawPoints: { startSeconds: number; title: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const windowStart = i * roughChunk;
    const windowEnd = i === count - 1 ? totalSeconds : (i + 1) * roughChunk;

    let snappedStart = windowStart;
    if (i > 0) {
      const candidate = transcript.find(
        (seg) => seg.startSeconds >= windowStart - 45 && seg.startSeconds <= windowStart + 45
      );
      if (candidate) snappedStart = candidate.startSeconds;
    } else {
      snappedStart = 0;
    }

    const windowSegs = transcript.filter(
      (seg) => seg.startSeconds >= snappedStart && seg.startSeconds < windowEnd
    );
    const concepts = extractTranscriptKeyConcepts(windowSegs, videoTitle, 2).map(
      (c) => c.charAt(0).toUpperCase() + c.slice(1)
    );
    const label =
      concepts.length >= 2
        ? `${concepts[0]} & ${concepts[1]}`
        : concepts[0] ?? `Section ${i + 1}`;
    rawPoints.push({
      startSeconds: snappedStart,
      title: i === 0 ? `Introduction: ${label}` : label,
    });
  }

  return rawPoints.map((pt, idx) => ({
    title: pt.title,
    startSeconds: pt.startSeconds,
    endSeconds: idx < rawPoints.length - 1 ? rawPoints[idx + 1].startSeconds : totalSeconds,
  }));
}

function resolveBestLongVideoMarkers(
  watchHtml: string,
  description: string,
  totalSeconds: number,
  transcript: TranscriptSegment[],
  videoTitle: string
): { source: ChapterSourceKind; markers: LongVideoChapterMarker[] } {
  const ytChapters = extractChaptersFromWatchHtml(watchHtml, totalSeconds);
  if (ytChapters.length >= 2) {
    return { source: "youtube-chapters", markers: ytChapters };
  }
  const descChapters = parseDescriptionChapters(description, totalSeconds);
  if (descChapters.length >= 2) {
    return { source: "description-timestamps", markers: descChapters };
  }
  const transcriptMarkers = buildTranscriptTopicMarkers(transcript, totalSeconds, videoTitle);
  if (transcriptMarkers.length >= 2) {
    return { source: "transcript-topics", markers: transcriptMarkers };
  }
  return { source: "even-slices", markers: [] };
}

function buildSegmentedLongVideoLessons(
  slug: string,
  videoId: string,
  videoTitle: string,
  authorName: string,
  totalSeconds: number,
  skills: string[],
  resolvedMarkers: LongVideoChapterMarker[],
  customSegments?: CustomSegmentInput[]
): Lesson[] {
  const safeTotal = Math.max(60, Math.floor(totalSeconds));

  const partDrafts: LongVideoPartDraft[] =
    Array.isArray(customSegments) && customSegments.length >= 1
      ? normalizePartBoundaries(
          customSegments.map((seg, idx) => ({
            id: `custom-${idx + 1}-${seg.startSeconds}`,
            title: seg.title,
            startSeconds: seg.startSeconds,
            endSeconds: seg.endSeconds ?? safeTotal,
            subChapters: Array.isArray(seg.subChapters) ? seg.subChapters : undefined,
          })),
          safeTotal
        )
      : buildPartsFromMarkers(safeTotal, resolvedMarkers, "official", "Lesson");

  return partDrafts.map((part, idx) => {
    const startSec = part.startSeconds;
    const endSec = part.endSeconds;
    const durMins = Math.max(1, Math.round((endSec - startSec) / 60));
    const id = `${slug}-part-${idx + 1}`;
    const anchor = formatSecondsCompact(startSec);

    const matchingMarkers = resolvedMarkers.filter(
      (m) => m.startSeconds >= startSec && m.startSeconds < endSec - 5
    );
    const subList =
      part.subChapters && part.subChapters.length > 0
        ? part.subChapters
        : matchingMarkers.map((m) => ({ title: m.title, startSeconds: m.startSeconds }));

    const chapters: ChapterTimestamp[] =
      subList.length > 0
        ? subList.slice(0, 6).map((c) => ({
            label: c.title,
            timeLabel: formatSecondsCompact(c.startSeconds),
            seconds: c.startSeconds,
            takeaway: `Covers "${c.title}" inside ${videoTitle}.`,
          }))
        : [
            {
              label: part.title,
              timeLabel: anchor,
              seconds: startSec,
              takeaway: `Section ${idx + 1} (${anchor}–${formatSecondsCompact(endSec)}) of "${videoTitle}".`,
            },
          ];

    return {
      id,
      title: part.title,
      durationMinutes: durMins,
      youtubeId: videoId,
      startSeconds: startSec,
      endSeconds: endSec,
      summary: `Part ${idx + 1} of ${partDrafts.length} (${anchor}–${formatSecondsCompact(
        endSec
      )}) from "${videoTitle}" by ${authorName}. Advances automatically when finished.`,
      chapters,
      quiz: buildLessonQuiz(id, part.title, authorName, skills, anchor, chapters),
    };
  });
}

function attachTranscriptGrounding(
  modules: Module[],
  transcript: TranscriptSegment[],
  extractedConcepts: string[]
): Module[] {
  const focusPair = extractedConcepts.slice(0, 2).join(" & ");
  return modules.map((mod) => ({
    ...mod,
    lessons: mod.lessons.map((lesson) => {
      const start = lesson.startSeconds ?? 0;
      const end = lesson.endSeconds ?? start + lesson.durationMinutes * 60;
      const sliced =
        lesson.transcriptSegments && lesson.transcriptSegments.length > 0
          ? lesson.transcriptSegments
          : sliceTranscriptForWindow(transcript, start, end);
      return {
        ...lesson,
        ...(sliced.length > 0 ? { transcriptSegments: sliced } : {}),
        defensePrompt: focusPair
          ? `Explain in your own words how "${lesson.title}" connects ${focusPair} and what breaks if inputs are wrong.`
          : `Explain in your own words the core idea in "${lesson.title}" and how you verify it works.`,
      };
    }),
  }));
}

async function fetchRichVideoMeta(videoId: string) {
  const [oembed, details] = await Promise.all([
    fetchOembedCached(videoId),
    fetchVideoDetailsMultiTier(videoId),
  ]);
  if (!oembed && !details?.title) return null;

  const title = oembed?.title || details?.title || `YouTube Lecture (${videoId})`;
  const authorName = oembed?.authorName || details?.authorName || "YouTube Educator";
  const authorUrl =
    oembed?.authorUrl || details?.authorUrl || `https://www.youtube.com/watch?v=${videoId}`;
  const thumbnailUrl =
    oembed?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const totalSeconds = details?.lengthSeconds ?? 0;
  const durationMinutes = totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 20;

  const ytChapters = extractChaptersFromWatchHtml(
    details?.watchHtml ?? "",
    Math.max(totalSeconds, 60)
  );
  const parsedChapters =
    ytChapters.length >= 2
      ? ytChapters
      : parseDescriptionChapters(details?.description ?? "", Math.max(totalSeconds, 60));

  const chapters: ChapterTimestamp[] =
    parsedChapters.length > 0
      ? parsedChapters.slice(0, 6).map((c) => ({
          label: c.title,
          timeLabel: formatSecondsCompact(c.startSeconds),
          seconds: c.startSeconds,
          takeaway: `Section covering "${c.title}" in ${title}.`,
        }))
      : [
          {
            label: "Opening overview",
            timeLabel: "00:00",
            seconds: 0,
            takeaway: `Main concepts introduced in "${title}".`,
          },
        ];

  const [authorAvatarUrl, transcript] = await Promise.all([
    fetchChannelAvatarCached(authorUrl, authorName),
    fetchYoutubeTranscript(videoId, details?.watchHtml),
  ]);

  const lang = detectCourseLanguage({
    title,
    description: details?.description,
    channelName: authorName,
    audioLanguageCode: details?.audioLanguageCode,
    captionLanguageCode: details?.captionLanguageCode,
    transcriptSample: transcript.slice(0, 10).map((t) => t.text).join(" "),
  });

  const classified = classifyCourseMetadata({
    title,
    description: details?.description,
    tags: details?.tags,
    topicCategories: details?.topicCategories,
    transcriptSample: transcript.slice(0, 12).map((t) => t.text).join(" "),
    authorName,
  });

  return {
    videoId,
    title,
    authorName,
    authorUrl,
    authorAvatarUrl,
    thumbnailUrl,
    durationSeconds: totalSeconds,
    durationMinutes,
    durationSource: details?.durationSource ?? "estimated",
    description: details?.description ?? "",
    watchHtml: details?.watchHtml ?? "",
    tags: details?.tags,
    youtubeCategoryId: details?.youtubeCategoryId,
    youtubeCategoryLabel: details?.youtubeCategoryLabel,
    topicCategories: details?.topicCategories,
    isLiveContent: details?.isLiveContent,
    chapters,
    transcript,
    lang,
    classified,
  };
}

async function persistCourseAndIndex(course: Course): Promise<boolean> {
  const lessonCount = course.modules.reduce((s, m) => s + m.lessons.length, 0);
  const saved = await saveCloudCourse(course);
  if (!saved) {
    return false;
  }
  await Promise.allSettled([
    ...(course.sourceKey
      ? [
          saveSourceIndex({
            sourceKey: course.sourceKey,
            slug: course.slug,
            sourceType: course.sourceType ?? "single-video",
            title: course.title,
            instructor: course.instructor,
            thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
            durationHours: course.durationHours,
            totalMinutes: course.totalMinutes,
            language: course.language,
            lessonCount,
            updatedAt: new Date().toISOString(),
          }),
        ]
      : []),
    publishCatalogPing("created", course.slug),
  ]);
  return true;
}

function buildBalancedModulesFromEntries(
  slug: string,
  entries: ExtractedPlaylistEntry[],
  courseTitle: string,
  skills: string[]
): Module[] {
  const sizes = groupCountBalanced(entries.length, 4);
  const modules: Module[] = [];
  let cursor = 0;

  for (let mIdx = 0; mIdx < sizes.length; mIdx += 1) {
    const chunk = entries.slice(cursor, cursor + sizes[mIdx]);
    const startIdx = cursor;
    cursor += sizes[mIdx];
    const modNum = mIdx + 1;
    const modId = `${slug}-m${modNum}`;

    modules.push({
      id: modId,
      title: `Module ${modNum}: ${
        modNum === 1
          ? "Core Foundations"
          : modNum === sizes.length
          ? "Applied Mastery"
          : `Section ${modNum} · ${chunk[0]?.title.split(/[-|:]/)[0].trim().slice(0, 34) || "Deepening Concepts"}`
      }`,
      summary: `${chunk.length} sequential playlist episodes under "${courseTitle}".`,
      lessons: chunk.map((entry, idx) => {
        const lessonId = `${modId}-l${idx + 1}`;
        const chapters: ChapterTimestamp[] = [
          {
            label: "Episode overview",
            timeLabel: "00:00",
            seconds: 0,
            takeaway: `Core ideas taught in "${entry.title}".`,
          },
        ];
        return {
          id: lessonId,
          title: entry.title,
          durationMinutes: Math.max(1, entry.durationMinutes || 20),
          youtubeId: entry.videoId,
          authorName: entry.authorName,
          authorUrl: entry.authorUrl,
          sourceVideoUrl: `https://www.youtube.com/watch?v=${entry.videoId}`,
          summary: `Episode ${startIdx + idx + 1} of ${entries.length} in "${courseTitle}" by ${entry.authorName}.`,
          chapters,
          quiz: buildLessonQuiz(
            lessonId,
            entry.title,
            entry.authorName,
            skills,
            "00:00",
            chapters
          ),
        };
      }),
    });
  }
  return modules;
}

export async function POST(req: Request) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin course import requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to create or import a course." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const rl = await checkRateLimit({
    bucket: "yt-import",
    identifier: sessionPayload.user.uid || getClientIp(req),
    limit: 20,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many course import requests right now. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  if (!tryAcquireSemaphore("yt-import", MAX_CONCURRENT_YT_IMPORT)) {
    return NextResponse.json(
      { ok: false, error: "Course import queue is temporarily busy. Please retry in a few seconds." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json()) as ImportPayload;

    // === ACTION: Inspect single video for Batch Mix ===
    if (body.action === "inspect") {
      const { videoId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!videoId) {
        return NextResponse.json(
          { ok: false, error: "Paste a valid YouTube video URL or 11-character ID." },
          { status: 400 }
        );
      }

      if (Array.isArray(body.excludeVideoIds) && body.excludeVideoIds.includes(videoId)) {
        return NextResponse.json({
          ok: false,
          code: "ALREADY_IN_BATCH",
          error: "This video is already in your batch queue — duplicate skipped.",
        }, { status: 409 });
      }

      const [meta, pool] = await Promise.all([
        fetchRichVideoMeta(videoId),
        getActiveCatalogPool(),
      ]);
      if (!meta) {
        return NextResponse.json(
          { ok: false, error: `Could not read metadata for video "${videoId}".` },
          { status: 422 }
        );
      }

      const eduCheck = await evaluateEducationalContent({
        videoId: meta.videoId,
        title: meta.title,
        authorName: meta.authorName,
        authorUrl: meta.authorUrl,
        description: meta.description,
        tags: meta.tags,
        youtubeCategoryId: meta.youtubeCategoryId,
        youtubeCategoryLabel: meta.youtubeCategoryLabel,
        topicCategories: meta.topicCategories,
        durationSeconds: meta.durationSeconds,
        chapterCount: meta.chapters.length,
        transcriptSample: meta.transcript.slice(0, 10).map((t) => t.text).join(" "),
        isLiveContent: meta.isLiveContent,
      });

      if (!eduCheck.allowed) {
        return buildBlockedResponse(eduCheck, meta.title);
      }

      const standaloneMatch = findStandaloneCourseForVideo(videoId, pool);
      return NextResponse.json({
        ok: true,
        video: {
          videoId: meta.videoId,
          title: meta.title,
          authorName: meta.authorName,
          authorUrl: meta.authorUrl,
          authorAvatarUrl: meta.authorAvatarUrl,
          thumbnailUrl: meta.thumbnailUrl,
          durationMinutes: meta.durationMinutes,
          durationSeconds: meta.durationSeconds,
          language: meta.lang.language,
          languageCode: meta.lang.languageCode,
          category: meta.classified.category,
          categoryLabel: meta.classified.categoryLabel,
          level: meta.classified.level,
          eduScore: eduCheck.score,
          certificateFitScore: eduCheck.certificateFitScore,
          matchedKeywords: eduCheck.matchedKeywords,
          ...(standaloneMatch ? { standaloneMatch } : {}),
        },
      });
    }

    // === ACTION: Bulk paste multiple URLs in Batch Mix (up to 30 videos in parallel waves!) ===
    if (body.action === "inspect-batch-bulk") {
      const excludeSet = new Set(body.excludeVideoIds ?? []);
      const parsed = extractYoutubeIdsFromBulkText(
        body.bulkText ?? (body.urls ?? []).join("\n"),
        30
      );
      if (parsed.videoIds.length === 0) {
        return NextResponse.json(
          { ok: false, error: "Paste at least one valid YouTube video URL." },
          { status: 400 }
        );
      }

      const skippedDuplicates: string[] = [];
      const uniqueToFetch: string[] = [];
      for (const vid of parsed.videoIds) {
        if (excludeSet.has(vid)) {
          skippedDuplicates.push(vid);
        } else {
          uniqueToFetch.push(vid);
        }
      }

      const pool = await getActiveCatalogPool();
      const added: Record<string, unknown>[] = [];
      const blocked: { videoId: string; title: string; contentType: string; reason: string }[] = [];

      for (let i = 0; i < uniqueToFetch.length; i += 5) {
        const wave = uniqueToFetch.slice(i, i + 5);
        const results = await Promise.all(
          wave.map(async (vid) => {
            const meta = await fetchRichVideoMeta(vid);
            if (!meta) return { kind: "missing" as const, vid };
            const edu = await evaluateEducationalContent({
              videoId: meta.videoId,
              title: meta.title,
              authorName: meta.authorName,
              authorUrl: meta.authorUrl,
              description: meta.description,
              tags: meta.tags,
              youtubeCategoryId: meta.youtubeCategoryId,
              youtubeCategoryLabel: meta.youtubeCategoryLabel,
              topicCategories: meta.topicCategories,
              durationSeconds: meta.durationSeconds,
              chapterCount: meta.chapters.length,
              transcriptSample: meta.transcript.slice(0, 10).map((t) => t.text).join(" "),
              isLiveContent: meta.isLiveContent,
            });
            if (!edu.allowed) {
              return {
                kind: "blocked" as const,
                vid,
                title: meta.title,
                contentType: edu.contentType,
                reason: edu.reason,
              };
            }
            const standaloneMatch = findStandaloneCourseForVideo(vid, pool);
            return {
              kind: "ok" as const,
              video: {
                videoId: meta.videoId,
                title: meta.title,
                authorName: meta.authorName,
                authorUrl: meta.authorUrl,
                authorAvatarUrl: meta.authorAvatarUrl,
                thumbnailUrl: meta.thumbnailUrl,
                durationMinutes: meta.durationMinutes,
                durationSeconds: meta.durationSeconds,
                language: meta.lang.language,
                languageCode: meta.lang.languageCode,
                category: meta.classified.category,
                categoryLabel: meta.classified.categoryLabel,
                level: meta.classified.level,
                eduScore: edu.score,
                certificateFitScore: edu.certificateFitScore,
                matchedKeywords: edu.matchedKeywords,
                ...(standaloneMatch ? { standaloneMatch } : {}),
              },
            };
          })
        );
        for (const r of results) {
          if (r.kind === "ok") added.push(r.video);
          else if (r.kind === "blocked") {
            blocked.push({
              videoId: r.vid,
              title: r.title,
              contentType: r.contentType,
              reason: r.reason,
            });
          }
        }
      }

      return NextResponse.json({
        ok: true,
        added,
        skippedDuplicatesCount: skippedDuplicates.length + parsed.duplicateCount,
        blocked,
        invalidTokens: parsed.invalidTokens,
      });
    }

    // === ACTION: Inspect Playlist (real hours up to 100 episodes + auto-topic/level/lang + duplicate check) ===
    if (body.action === "inspect-playlist") {
      const { listId, videoId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!listId) {
        return NextResponse.json(
          {
            ok: false,
            ...(videoId ? { suggestedMode: "long-video" } : {}),
            error: "Paste a valid public YouTube playlist URL containing ?list=...",
          },
          { status: 400 }
        );
      }

      // 1. O(1) duplicate check first
      const dupMatch = await resolveDuplicateBySourceKey(playlistSourceKey(listId), {
        mode: "playlist",
        listId,
      });
      if (dupMatch.kind === "exact-playlist") {
        return NextResponse.json({
          ok: true,
          duplicate: dupMatch.course,
        });
      }

      // 2. Full multi-tier playlist fetch (up to 100 episodes + exact durations!)
      const playlist = await extractPlaylistFull(listId);
      if (!playlist || playlist.entries.length === 0) {
        return NextResponse.json(
          { ok: false, error: `Could not read public playlist "${listId}". Check that it is public.` },
          { status: 422 }
        );
      }

      const lead = playlist.entries[0];
      const [playlistTitleCheck, leadDetails] = await Promise.all([
        evaluateEducationalContent({
          videoId: lead.videoId,
          title: playlist.playlistTitle,
          authorName: lead.authorName,
          authorUrl: lead.authorUrl,
          isPartOfPlaylist: true,
        }),
        fetchVideoDetailsMultiTier(lead.videoId),
      ]);

      if (!playlistTitleCheck.allowed && playlistTitleCheck.score <= 20) {
        return buildBlockedResponse(playlistTitleCheck, playlist.playlistTitle);
      }

      const entryEval = filterPlaylistEntriesForEducation(
        playlist.entries,
        playlist.playlistTitle
      );
      if (!entryEval.allowed) {
        const blockErr = entryEval.blockingResult ?? playlistTitleCheck;
        return buildBlockedResponse(blockErr, entryEval.blockingTitle ?? playlist.playlistTitle);
      }

      const kept = entryEval.keptEntries;
      const totalSeconds = kept.reduce((s, e) => s + (e.durationSeconds || 1200), 0);
      const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));

      const [authorAvatarUrl] = await Promise.all([
        fetchChannelAvatarCached(lead.authorUrl, lead.authorName),
      ]);

      const detectedLang = detectCourseLanguage({
        title: `${playlist.playlistTitle} ${kept.slice(0, 6).map((e) => e.title).join(" ")}`,
        description: leadDetails?.description,
        channelName: lead.authorName,
        audioLanguageCode: lead.audioLanguageCode || leadDetails?.audioLanguageCode,
        captionLanguageCode: leadDetails?.captionLanguageCode,
      });

      const classified = classifyCourseMetadata({
        title: playlist.playlistTitle,
        playlistTitle: playlist.playlistTitle,
        description: [
          leadDetails?.description ?? "",
          kept.slice(0, 12).map((e) => e.title).join(" • "),
        ].join("\n"),
        tags: leadDetails?.tags,
        topicCategories: leadDetails?.topicCategories,
        authorName: lead.authorName,
      });

      const finalEduScore = Math.max(
        entryEval.avgScore,
        playlistTitleCheck.allowed ? playlistTitleCheck.score : 0
      );

      return NextResponse.json({
        ok: true,
        playlist: {
          listId,
          title: playlist.playlistTitle,
          certificateTitle: classified.certificateTitle,
          authorName: lead.authorName,
          authorUrl: lead.authorUrl,
          authorAvatarUrl,
          thumbnailUrl: lead.thumbnailUrl,
          episodeCount: kept.length,
          totalMinutes,
          estimatedHours: Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10),
          durationSource: playlist.durationSource,
          language: detectedLang.language,
          languageCode: detectedLang.languageCode,
          languageSource: detectedLang.source,
          category: classified.category,
          categoryLabel: classified.categoryLabel,
          topicConfidence: classified.topicConfidence,
          level: classified.level,
          eduScore: finalEduScore,
          certificateFitScore: playlistTitleCheck.allowed
            ? playlistTitleCheck.certificateFitScore
            : Math.min(92, finalEduScore),
          matchedKeywords:
            entryEval.matchedKeywords.length > 0
              ? entryEval.matchedKeywords
              : playlistTitleCheck.matchedKeywords,
          skippedNonEduCount: entryEval.skippedEntries.length,
          skippedNonEduTitles: entryEval.skippedEntries.slice(0, 5).map((s) => s.title),
          entries: kept.slice(0, 100).map((e) => ({
            videoId: e.videoId,
            title: e.title,
            authorName: e.authorName,
            thumbnailUrl: e.thumbnailUrl,
            durationMinutes: e.durationMinutes,
            durationSeconds: e.durationSeconds,
          })),
        },
      });
    }

    // === ACTION: Inspect Long Lecture (exact duration + chapters + language + topic + dup check) ===
    if (body.action === "inspect-long") {
      const { videoId, listId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!videoId) {
        return NextResponse.json(
          {
            ok: false,
            ...(listId ? { suggestedMode: "playlist" } : {}),
            error: "Paste a valid YouTube lecture URL or 11-character video ID.",
          },
          { status: 400 }
        );
      }

      // Check standalone vs batch-only duplicate rule!
      const dupMatch = await resolveDuplicateBySourceKey(standaloneVideoSourceKey(videoId), {
        mode: "long-video",
        videoId,
      });
      if (dupMatch.kind === "exact-standalone") {
        return NextResponse.json({
          ok: true,
          duplicate: dupMatch.course,
          ...(dupMatch.inBatchCourses ? { inBatchCourses: dupMatch.inBatchCourses } : {}),
        });
      }

      const canonicalWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const [oembed, watchDetails] = await Promise.all([
        fetchOembedCached(videoId),
        fetchVideoDetailsMultiTier(videoId),
      ]);
      if (!oembed && !watchDetails?.title) {
        return NextResponse.json(
          {
            ok: false,
            error: `Could not load video "${videoId}". Make sure it is public and embeddable.`,
          },
          { status: 422 }
        );
      }

      const title = oembed?.title || watchDetails?.title || `YouTube Lecture (${videoId})`;
      const authorName = oembed?.authorName || watchDetails?.authorName || "YouTube Educator";
      const authorUrl = oembed?.authorUrl || watchDetails?.authorUrl || canonicalWatchUrl;
      const thumbnailUrl =
        oembed?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      let totalSeconds = watchDetails?.lengthSeconds ?? 0;
      let durationSource: "youtube-api" | "player-json" | "watch-html" | "cache" | "estimated" =
        watchDetails?.durationSource ?? "estimated";

      const [authorAvatarUrl, transcript] = await Promise.all([
        fetchChannelAvatarCached(authorUrl, authorName),
        fetchYoutubeTranscript(videoId, watchDetails?.watchHtml),
      ]);

      let source: ChapterSourceKind = "even-slices";
      let markers: LongVideoChapterMarker[] = [];

      if (totalSeconds > 60) {
        const resolved = resolveBestLongVideoMarkers(
          watchDetails?.watchHtml ?? "",
          watchDetails?.description ?? "",
          totalSeconds,
          transcript,
          title
        );
        source = resolved.source;
        markers = resolved.markers;
      } else {
        const cachedMeta = await readCachedLongVideoMarkers(videoId);
        if (cachedMeta) {
          totalSeconds = cachedMeta.durationSeconds;
          durationSource = "cache";
          source = cachedMeta.source;
          markers = cachedMeta.markers;
        }
      }

      const longEduCheck = await evaluateEducationalContent({
        videoId,
        title,
        authorName,
        authorUrl,
        description: watchDetails?.description,
        tags: watchDetails?.tags,
        youtubeCategoryId: watchDetails?.youtubeCategoryId,
        youtubeCategoryLabel: watchDetails?.youtubeCategoryLabel,
        topicCategories: watchDetails?.topicCategories,
        durationSeconds: totalSeconds,
        chapterCount: markers.length,
        transcriptSample: transcript.slice(0, 12).map((t) => t.text).join(" "),
        isLiveContent: watchDetails?.isLiveContent,
      });
      if (!longEduCheck.allowed) {
        return buildBlockedResponse(longEduCheck, title);
      }

      const detectedLang = detectCourseLanguage({
        title,
        description: watchDetails?.description,
        channelName: authorName,
        audioLanguageCode: watchDetails?.audioLanguageCode,
        captionLanguageCode: watchDetails?.captionLanguageCode,
        transcriptSample: transcript.slice(0, 10).map((t) => t.text).join(" "),
      });
      const classified = classifyCourseMetadata({
        title,
        description: watchDetails?.description,
        tags: watchDetails?.tags,
        topicCategories: watchDetails?.topicCategories,
        transcriptSample: transcript.slice(0, 12).map((t) => t.text).join(" "),
        authorName,
      });

      const durationUnavailable = totalSeconds <= 60;
      if (!durationUnavailable && markers.length >= 2) {
        void saveCachedCourseImport(`inspect_${videoId}`, {
          sourceId: `inspect_${videoId}`,
          importType: "long-video-playlist",
          episodeCount: markers.length,
          moduleCount: 1,
          course: {
            slug: `inspect-${videoId}`,
            title,
            subtitle: "",
            category: classified.category,
            categoryLabel: classified.categoryLabel,
            instructor: authorName,
            creatorHandle: authorUrl,
            partnerBadge: "Cached Chapters",
            level: classified.level,
            format: "Full Course",
            durationHours: Math.max(0.5, Math.round((totalSeconds / 3600) * 10) / 10),
            thumbnailUrl,
            primaryYoutubeId: videoId,
            skills: classified.skills,
            outcomes: [],
            prerequisites: [],
            modules: [
              {
                id: `inspect-${videoId}-m1`,
                title: "Chapters",
                summary: "",
                lessons: markers.map((m, idx) => ({
                  id: `inspect-${videoId}-l${idx + 1}`,
                  title: m.title,
                  durationMinutes: Math.max(1, Math.round((m.endSeconds - m.startSeconds) / 60)),
                  youtubeId: videoId,
                  startSeconds: m.startSeconds,
                  endSeconds: m.endSeconds,
                  summary: "",
                  chapters: [
                    {
                      label: m.title,
                      timeLabel: formatSecondsCompact(m.startSeconds),
                      seconds: m.startSeconds,
                      takeaway: "",
                    },
                  ],
                  quiz: [],
                })),
              },
            ],
          },
          updatedAt: new Date().toISOString(),
        });
      }

      return NextResponse.json({
        ok: true,
        ...(dupMatch.kind === "in-batch-only"
          ? { inBatchCourses: dupMatch.inBatchCourses }
          : {}),
        video: {
          videoId,
          title,
          certificateTitle: classified.certificateTitle,
          authorName,
          authorUrl,
          authorAvatarUrl,
          thumbnailUrl,
          durationSeconds: Math.max(totalSeconds, 0),
          durationLabel: durationUnavailable ? "Enter length" : formatSecondsCompact(totalSeconds),
          durationUnavailable,
          durationSource,
          chapterSource: source,
          markers,
          transcriptCount: transcript.length,
          language: detectedLang.language,
          languageCode: detectedLang.languageCode,
          languageSource: detectedLang.source,
          category: classified.category,
          categoryLabel: classified.categoryLabel,
          topicConfidence: classified.topicConfidence,
          level: classified.level,
          eduScore: longEduCheck.score,
          certificateFitScore: longEduCheck.certificateFitScore,
          matchedKeywords: longEduCheck.matchedKeywords,
        },
      });
    }

    // === BUILD MODES ===
    const isBatchMode =
      body.mode === "multi-creator" || (Array.isArray(body.urls) && body.urls.length > 0);
    const customThumb = isBatchMode ? sanitizeCoverThumbnail(body.coverThumbnailUrl) : undefined;

    // MODE 3: Build Multi-Creator Batch Course
    if (isBatchMode) {
      const rawUrls = (body.urls ?? []).map((u) => u.trim()).filter(Boolean);
      const uniqueVideoIds = Array.from(
        new Set(
          rawUrls
            .map((u) => extractYoutubeIdentifiers(u).videoId)
            .filter((v): v is string => Boolean(v))
        )
      ).slice(0, 30);

      if (uniqueVideoIds.length < 2) {
        return NextResponse.json(
          {
            ok: false,
            error: "Add at least 2 different YouTube videos to build a Multi-Creator Course.",
          },
          { status: 400 }
        );
      }

      // Block identical batch sets (same sorted video IDs)
      const batchKey = batchSourceKey(uniqueVideoIds);
      const batchDup = await resolveDuplicateBySourceKey(batchKey, {
        mode: "multi-creator",
        videoIds: uniqueVideoIds,
      });
      if (batchDup.kind === "exact-batch") {
        return buildDuplicateResponse(
          batchDup.course,
          "This exact batch of videos is already published on Veyskill."
        );
      }

      const fetchedMetas: (Awaited<ReturnType<typeof fetchRichVideoMeta>>)[] = [];
      for (let i = 0; i < uniqueVideoIds.length; i += 6) {
        const wave = uniqueVideoIds.slice(i, i + 6);
        const waveResults = await Promise.all(wave.map((vid) => fetchRichVideoMeta(vid)));
        fetchedMetas.push(...waveResults);
      }
      const metas = fetchedMetas.filter((m): m is NonNullable<typeof m> => Boolean(m));

      if (metas.length < 2) {
        return NextResponse.json(
          {
            ok: false,
            error: "At least 2 added videos must be public and embeddable on YouTube.",
          },
          { status: 422 }
        );
      }

      const batchEduChecks: EduGateResult[] = [];
      for (const meta of metas) {
        const resCheck = await evaluateEducationalContent({
          videoId: meta.videoId,
          title: meta.title,
          authorName: meta.authorName,
          authorUrl: meta.authorUrl,
          description: meta.description,
          tags: meta.tags,
          youtubeCategoryId: meta.youtubeCategoryId,
          youtubeCategoryLabel: meta.youtubeCategoryLabel,
          topicCategories: meta.topicCategories,
          durationSeconds: meta.durationSeconds,
          chapterCount: meta.chapters.length,
          transcriptSample: meta.transcript.slice(0, 10).map((t) => t.text).join(" "),
          isLiveContent: meta.isLiveContent,
        });
        if (!resCheck.allowed) {
          return buildBlockedResponse(resCheck, meta.title);
        }
        batchEduChecks.push(resCheck);
      }
      const avgBatchEduScore = Math.round(
        batchEduChecks.reduce((s, r) => s + r.score, 0) / batchEduChecks.length
      );
      const ownership = await resolveCourseOwnership();

      const uniqueCreators = Array.from(new Set(metas.map((m) => m.authorName)));
      const creatorProfilesMap = new Map<
        string,
        { name: string; avatarUrl?: string; channelUrl?: string }
      >();
      for (const m of metas) {
        const key = m.authorName.toLowerCase();
        if (!creatorProfilesMap.has(key)) {
          creatorProfilesMap.set(key, {
            name: m.authorName,
            ...(m.authorAvatarUrl ? { avatarUrl: m.authorAvatarUrl } : {}),
            ...(m.authorUrl ? { channelUrl: m.authorUrl } : {}),
          });
        }
      }
      const creatorProfiles = Array.from(creatorProfilesMap.values());
      const courseTitle = body.customTitle?.trim() || buildSmartBatchTitle(metas);

      const dominantLang = body.languageCode
        ? {
            language: resolveLanguageLabel(body.languageCode),
            languageCode: body.languageCode.toLowerCase().slice(0, 2),
            source: "default" as const,
          }
        : pickDominantLanguage(metas.map((m) => m.lang));

      const classified = classifyCourseMetadata({
        title: courseTitle,
        description: metas.map((m) => m.title).join(" • "),
        tags: metas.flatMap((m) => m.tags ?? []).slice(0, 20),
        authorName: uniqueCreators[0],
        explicitCategory: body.category,
        explicitLevel: body.level,
      });

      const hashTag = crypto
        .createHash("sha1")
        .update([...uniqueVideoIds].sort().join(","))
        .digest("hex")
        .slice(0, 8);
      const slug = slugifyTitle(courseTitle, hashTag);

      const sizes = groupCountBalanced(metas.length, 4);
      const modules: Module[] = [];
      let cursor = 0;
      for (let mIdx = 0; mIdx < sizes.length; mIdx += 1) {
        const chunk = metas.slice(cursor, cursor + sizes[mIdx]);
        const baseIdx = cursor;
        cursor += sizes[mIdx];
        const modNum = mIdx + 1;
        const modId = `${slug}-m${modNum}`;
        modules.push({
          id: modId,
          title:
            modNum === 1
              ? `Module 1: Core Perspectives (${chunk.length} Videos)`
              : `Module ${modNum}: Deepening Practice`,
          summary: `${chunk.length} selected YouTube lessons combined into a unified progression.`,
          lessons: chunk.map((meta, idx) => {
            const lessonId = `${modId}-l${idx + 1}`;
            const lessonSkills = Array.from(
              new Set([
                ...classified.skills,
                ...extractTranscriptKeyConcepts(meta.transcript, meta.title, 2),
              ])
            );
            return {
              id: lessonId,
              title: meta.title,
              durationMinutes: meta.durationMinutes,
              youtubeId: meta.videoId,
              authorName: meta.authorName,
              authorUrl: meta.authorUrl,
              authorAvatarUrl: meta.authorAvatarUrl,
              sourceVideoUrl: `https://www.youtube.com/watch?v=${meta.videoId}`,
              summary: `Lesson ${baseIdx + idx + 1} of ${metas.length} by ${meta.authorName}. Uses YouTube's official player with full creator attribution.`,
              chapters: meta.chapters,
              quiz: buildLessonQuiz(
                lessonId,
                meta.title,
                meta.authorName,
                lessonSkills,
                "00:00",
                meta.chapters
              ),
              transcriptSegments: meta.transcript.slice(0, 24),
              defensePrompt: `Summarize the core point from ${meta.authorName} in "${meta.title}" and how it connects to ${classified.skills[0] ?? "this track"}.`,
            };
          }),
        });
      }

      const totalMinutes = metas.reduce((sum, m) => sum + m.durationMinutes, 0);
      const leadMeta = metas[0];
      const chosenThumb = customThumb || leadMeta.thumbnailUrl;
      const kwSet = new Set(batchEduChecks.flatMap((c) => c.matchedKeywords));

      const course: Course = {
        slug,
        title: courseTitle,
        certificateTitle: classified.certificateTitle,
        subtitle:
          body.customSummary?.trim() ||
          `Curated ${metas.length}-video course combining ${uniqueCreators.join(
            ", "
          )} with interactive quizzes, study notes, and AI Q&A.`,
        category: classified.category,
        categoryLabel: classified.categoryLabel,
        instructor: uniqueCreators.join(", "),
        creatorNames: uniqueCreators,
        creatorProfiles,
        creatorHandle: leadMeta.authorUrl,
        creatorAvatarUrl: leadMeta.authorAvatarUrl,
        partnerBadge: `Multi-Creator · ${uniqueCreators.length} Channels`,
        level: classified.level,
        format: "Specialization Track",
        durationHours: Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10),
        totalMinutes,
        language: dominantLang.language,
        languageCode: dominantLang.languageCode,
        sourceKey: batchKey,
        sourceType: "multi-creator",
        includedVideoIds: metas.map((m) => m.videoId),
        autoDetected: {
          topicConfidence: classified.topicConfidence,
          languageSource: body.languageCode ? "manual" : dominantLang.source,
          levelSource: classified.levelSource,
          durationSource: metas.every((m) => m.durationSource === "youtube-api")
            ? "youtube-api"
            : metas.some((m) => m.durationSource === "player-json" || m.durationSource === "watch-html")
            ? "player-json"
            : "estimated",
        },
        thumbnailUrl: chosenThumb,
        ...(customThumb ? { coverThumbnailUrl: customThumb } : {}),
        primaryYoutubeId: leadMeta.videoId,
        skills: classified.skills,
        outcomes: [
          `Learn directly across ${uniqueCreators.length} distinct YouTube educators in one ordered curriculum`,
          "Reinforce every video with interactive quizzes and concept checks",
        ],
        prerequisites: ["No prior setup required — videos play smoothly in order"],
        verifiedYoutubeUrl: `https://www.youtube.com/watch?v=${leadMeta.videoId}`,
        isCustomImported: true,
        isMultiCreator: uniqueCreators.length > 1,
        creatorCount: uniqueCreators.length,
        ownerUid: ownership.ownerUid,
        ownerTokenHash: ownership.ownerTokenHash,
        status: "active",
        certEligible: avgBatchEduScore >= 65,
        eduGate: {
          verdict: "approved",
          score: avgBatchEduScore,
          certificateFitScore: Math.round(
            batchEduChecks.reduce((s, r) => s + r.certificateFitScore, 0) / batchEduChecks.length
          ),
          matchedKeywords: Array.from(kwSet).slice(0, 5),
          contentType: "course",
          source: batchEduChecks[0]?.source ?? "metadata-rules",
          reason: `All ${metas.length} videos automatically verified as educational content.`,
          checkedAt: new Date().toISOString(),
        },
        modules,
      };

      const persisted = await persistCourseAndIndex(course);
      if (!persisted) {
        return NextResponse.json(
          { ok: false, error: "Could not publish this course right now. Please try again." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      return attachOwnerCookie(
        NextResponse.json({
          ok: true,
          importType: "multi-creator",
          episodeCount: metas.length,
          moduleCount: modules.length,
          creatorCount: uniqueCreators.length,
          totalMinutes,
          language: dominantLang.language,
          course: stripCourseOwnerFields(course),
        }),
        ownership.newOwnerCookieValue
      );
    }

    // === MODE 1 & 2: Playlist or Long Lecture / Single Video ===
    const rawUrl = body.url?.trim() ?? "";
    const { videoId, listId } = extractYoutubeIdentifiers(rawUrl);
    if (!videoId && !listId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Enter a valid public YouTube Playlist URL (?list=...), Video URL (youtube.com/watch?v=...), or 11-character Video ID.",
        },
        { status: 400 }
      );
    }

    const hasCustomSegments = Array.isArray(body.customSegments) && body.customSegments.length >= 1;

    // MODE 1: Public Playlist Build
    if (listId && body.mode !== "long-video") {
      const plKey = playlistSourceKey(listId);
      const plDup = await resolveDuplicateBySourceKey(plKey, { mode: "playlist", listId });
      if (plDup.kind === "exact-playlist") {
        return buildDuplicateResponse(
          plDup.course,
          "This YouTube playlist is already published as a course on Veyskill."
        );
      }

      const playlist = await extractPlaylistFull(listId);
      if (playlist && playlist.entries.length > 0) {
        const primary = playlist.entries[0];
        const [playlistEduCheck, leadDetails] = await Promise.all([
          evaluateEducationalContent({
            videoId: primary.videoId,
            title: playlist.playlistTitle,
            authorName: primary.authorName,
            authorUrl: primary.authorUrl,
            isPartOfPlaylist: true,
          }),
          fetchVideoDetailsMultiTier(primary.videoId),
        ]);

        if (!playlistEduCheck.allowed && playlistEduCheck.score <= 20) {
          return buildBlockedResponse(playlistEduCheck, playlist.playlistTitle);
        }

        const entryEval = filterPlaylistEntriesForEducation(
          playlist.entries,
          playlist.playlistTitle
        );
        if (!entryEval.allowed) {
          return buildBlockedResponse(
            entryEval.blockingResult ?? playlistEduCheck,
            entryEval.blockingTitle ?? playlist.playlistTitle
          );
        }

        const kept = entryEval.keptEntries;
        const ownership = await resolveCourseOwnership();
        const authorName = primary.authorName || "YouTube Educator";
        const courseTitle = body.customTitle?.trim() || playlist.playlistTitle;
        const slug = slugifyTitle(courseTitle, listId);
        const canonicalUrl = `https://www.youtube.com/playlist?list=${listId}`;

        const [creatorAvatarUrl, primaryTranscript] = await Promise.all([
          fetchChannelAvatarCached(primary.authorUrl, authorName),
          fetchYoutubeTranscript(primary.videoId, leadDetails?.watchHtml),
        ]);

        const detectedLang = body.languageCode
          ? {
              language: resolveLanguageLabel(body.languageCode),
              languageCode: body.languageCode.toLowerCase().slice(0, 2),
              source: "default" as const,
            }
          : detectCourseLanguage({
              title: `${playlist.playlistTitle} ${kept.slice(0, 6).map((e) => e.title).join(" ")}`,
              description: leadDetails?.description,
              channelName: authorName,
              audioLanguageCode: primary.audioLanguageCode || leadDetails?.audioLanguageCode,
              captionLanguageCode: leadDetails?.captionLanguageCode,
              transcriptSample: primaryTranscript.slice(0, 10).map((t) => t.text).join(" "),
            });

        const classified = classifyCourseMetadata({
          title: courseTitle,
          playlistTitle: playlist.playlistTitle,
          description: [
            leadDetails?.description ?? "",
            kept.slice(0, 14).map((e) => e.title).join(" • "),
          ].join("\n"),
          tags: leadDetails?.tags,
          topicCategories: leadDetails?.topicCategories,
          transcriptSample: primaryTranscript.slice(0, 12).map((t) => t.text).join(" "),
          authorName,
          explicitCategory: body.category,
          explicitLevel: body.level,
        });

        const extractedConcepts = extractTranscriptKeyConcepts(
          primaryTranscript,
          courseTitle,
          6
        );
        const groundedSkills = Array.from(
          new Set([
            ...classified.skills,
            ...extractedConcepts
              .slice(0, 2)
              .map((c) => c.charAt(0).toUpperCase() + c.slice(1)),
          ])
        ).slice(0, 6);

        const rawModules = buildBalancedModulesFromEntries(
          slug,
          kept,
          courseTitle,
          groundedSkills
        );
        const groundedModules = attachTranscriptGrounding(
          rawModules,
          primaryTranscript,
          extractedConcepts
        );

        const uniqueAuthors = Array.from(
          new Set(kept.map((e) => e.authorName).filter(Boolean))
        );
        const totalSeconds = kept.reduce((sum, e) => sum + (e.durationSeconds || 1200), 0);
        const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));

        const course: Course = {
          slug,
          title: courseTitle,
          certificateTitle: classified.certificateTitle,
          subtitle:
            body.customSummary?.trim() ||
            `${kept.length}-episode structured playlist from ${authorName} (${Math.round((totalMinutes / 60) * 10) / 10}h) with auto-advance, study notes, and checkpoint quizzes.`,
          category: classified.category,
          categoryLabel: classified.categoryLabel,
          instructor:
            uniqueAuthors.length > 1 ? uniqueAuthors.slice(0, 3).join(", ") : authorName,
          creatorNames: uniqueAuthors.length > 1 ? uniqueAuthors : undefined,
          creatorProfiles: (() => {
            const pMap = new Map<
              string,
              { name: string; avatarUrl?: string; channelUrl?: string }
            >();
            for (const entry of kept) {
              const eName = (entry.authorName || authorName).trim();
              if (!eName) continue;
              const key = eName.toLowerCase();
              const av = entry.authorUrl === primary.authorUrl ? creatorAvatarUrl : undefined;
              if (!pMap.has(key)) {
                pMap.set(key, {
                  name: eName,
                  ...(av ? { avatarUrl: av } : {}),
                  ...(entry.authorUrl ? { channelUrl: entry.authorUrl } : {}),
                });
              }
            }
            return Array.from(pMap.values());
          })(),
          creatorHandle: primary.authorUrl,
          creatorAvatarUrl,
          partnerBadge: `Playlist · ${kept.length} Lessons`,
          level: classified.level,
          format: "Specialization Track",
          durationHours: Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10),
          totalMinutes,
          language: detectedLang.language,
          languageCode: detectedLang.languageCode,
          sourceKey: plKey,
          sourceType: "playlist",
          includedVideoIds: kept.map((e) => e.videoId),
          autoDetected: {
            topicConfidence: classified.topicConfidence,
            languageSource: body.languageCode ? "manual" : detectedLang.source,
            levelSource: classified.levelSource,
            durationSource: playlist.durationSource,
            ...(entryEval.skippedEntries.length > 0
              ? { skippedNonEduCount: entryEval.skippedEntries.length }
              : {}),
          },
          thumbnailUrl: primary.thumbnailUrl,
          primaryYoutubeId: primary.videoId,
          skills: groundedSkills,
          outcomes: [
            `Work through all ${kept.length} playlist episodes in clear order`,
            "Check your understanding with timestamped quizzes and Q&A",
          ],
          prerequisites: ["Self-paced — episodes advance sequentially"],
          verifiedYoutubeUrl: canonicalUrl,
          isCustomImported: true,
          isMultiCreator: uniqueAuthors.length > 1,
          creatorCount: uniqueAuthors.length,
          ownerUid: ownership.ownerUid,
          ownerTokenHash: ownership.ownerTokenHash,
          status: "active",
          certEligible: true,
          eduGate: playlistEduCheck.allowed
            ? {
                ...playlistEduCheck.summary,
                ...(entryEval.matchedKeywords.length > 0
                  ? { matchedKeywords: entryEval.matchedKeywords }
                  : {}),
              }
            : {
                verdict: "approved",
                score: Math.max(65, entryEval.avgScore),
                certificateFitScore: Math.min(92, Math.max(65, entryEval.avgScore)),
                matchedKeywords: entryEval.matchedKeywords,
                contentType: "course",
                source: "metadata-rules",
                reason: "Verified as an educational playlist across its lesson titles.",
                checkedAt: new Date().toISOString(),
              },
          modules: groundedModules,
        };

        const persisted = await persistCourseAndIndex(course);
        if (!persisted) {
          return NextResponse.json(
            { ok: false, error: "Could not publish this course right now. Please try again." },
            { status: 503, headers: { "Cache-Control": "no-store" } }
          );
        }
        return attachOwnerCookie(
          NextResponse.json({
            ok: true,
            importType: "playlist",
            episodeCount: kept.length,
            moduleCount: groundedModules.length,
            totalMinutes,
            language: detectedLang.language,
            skippedNonEduCount: entryEval.skippedEntries.length,
            transcriptSegmentsCount: primaryTranscript.length,
            course: stripCourseOwnerFields(course),
          }),
          ownership.newOwnerCookieValue
        );
      }

      if (!videoId) {
        return NextResponse.json(
          {
            ok: false,
            error: `Could not read public playlist "${listId}". Check that it is public or paste one of its video links.`,
          },
          { status: 422 }
        );
      }
    }

    // MODE 2: Single / Long-Format Video Auto-Splitter Build
    const activeVideoId = videoId!;
    const vidKey = standaloneVideoSourceKey(activeVideoId);
    const vidDup = await resolveDuplicateBySourceKey(vidKey, {
      mode: "long-video",
      videoId: activeVideoId,
    });
    if (vidDup.kind === "exact-standalone") {
      return buildDuplicateResponse(
        vidDup.course,
        "A standalone course for this YouTube video already exists on Veyskill."
      );
    }

    const canonicalWatchUrl = `https://www.youtube.com/watch?v=${activeVideoId}`;
    const [oembed, watchDetails] = await Promise.all([
      fetchOembedCached(activeVideoId),
      fetchVideoDetailsMultiTier(activeVideoId),
    ]);
    if (!oembed && !watchDetails?.title) {
      return NextResponse.json(
        {
          ok: false,
          error: `YouTube could not return metadata for video "${activeVideoId}". Check that the video is public and embeddable.`,
        },
        { status: 422 }
      );
    }

    const realTitle = oembed?.title || watchDetails?.title || `YouTube Course (${activeVideoId})`;
    const title = body.customTitle?.trim() || realTitle;
    const authorName = oembed?.authorName || watchDetails?.authorName || "YouTube Educator";
    const authorUrl = oembed?.authorUrl || watchDetails?.authorUrl || canonicalWatchUrl;
    const chosenThumb =
      oembed?.thumbnailUrl || `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`;

    let totalSeconds = watchDetails?.lengthSeconds ?? 0;
    let durationSource: "youtube-api" | "player-json" | "watch-html" | "cache" | "estimated" =
      watchDetails?.durationSource ?? "estimated";
    const cachedMetaForBuild =
      totalSeconds <= 60 ? await readCachedLongVideoMarkers(activeVideoId) : null;
    if (totalSeconds <= 60 && cachedMetaForBuild) {
      totalSeconds = cachedMetaForBuild.durationSeconds;
      durationSource = "cache";
    }
    if (
      totalSeconds <= 60 &&
      typeof body.customDurationSeconds === "number" &&
      body.customDurationSeconds > 60
    ) {
      totalSeconds = Math.floor(body.customDurationSeconds);
    }
    const maxCustomEnd =
      hasCustomSegments && body.customSegments
        ? Math.max(
            0,
            ...body.customSegments.map((s) =>
              typeof s.endSeconds === "number" ? s.endSeconds : s.startSeconds
            )
          )
        : 0;
    if (totalSeconds <= 60 && maxCustomEnd > 60) {
      totalSeconds = Math.floor(maxCustomEnd);
    }

    const isLongFormat =
      body.mode === "long-video" || hasCustomSegments || totalSeconds >= LONG_VIDEO_THRESHOLD_SECONDS;

    const [creatorAvatarUrl, transcript] = await Promise.all([
      fetchChannelAvatarCached(authorUrl, authorName),
      fetchYoutubeTranscript(activeVideoId, watchDetails?.watchHtml),
    ]);

    const resolvedFromLive = resolveBestLongVideoMarkers(
      watchDetails?.watchHtml ?? "",
      watchDetails?.description ?? "",
      Math.max(totalSeconds, 60),
      transcript,
      title
    );
    const resolvedMarkers =
      resolvedFromLive.markers.length >= 2
        ? resolvedFromLive.markers
        : cachedMetaForBuild?.markers ?? resolvedFromLive.markers;

    // Anti-spoof: Edu-Gate V2 always checks REAL YouTube metadata!
    const singleEduCheck = await evaluateEducationalContent({
      videoId: activeVideoId,
      title: realTitle,
      authorName,
      authorUrl,
      description: watchDetails?.description,
      tags: watchDetails?.tags,
      youtubeCategoryId: watchDetails?.youtubeCategoryId,
      youtubeCategoryLabel: watchDetails?.youtubeCategoryLabel,
      topicCategories: watchDetails?.topicCategories,
      durationSeconds: totalSeconds,
      chapterCount: resolvedMarkers.length,
      transcriptSample: transcript.slice(0, 12).map((t) => t.text).join(" "),
      isLiveContent: watchDetails?.isLiveContent,
    });
    if (!singleEduCheck.allowed) {
      return buildBlockedResponse(singleEduCheck, realTitle);
    }

    const detectedLang = body.languageCode
      ? {
          language: resolveLanguageLabel(body.languageCode),
          languageCode: body.languageCode.toLowerCase().slice(0, 2),
          source: "default" as const,
        }
      : detectCourseLanguage({
          title: realTitle,
          description: watchDetails?.description,
          channelName: authorName,
          audioLanguageCode: watchDetails?.audioLanguageCode,
          captionLanguageCode: watchDetails?.captionLanguageCode,
          transcriptSample: transcript.slice(0, 10).map((t) => t.text).join(" "),
        });

    const classified = classifyCourseMetadata({
      title,
      description: watchDetails?.description,
      tags: watchDetails?.tags,
      topicCategories: watchDetails?.topicCategories,
      transcriptSample: transcript.slice(0, 12).map((t) => t.text).join(" "),
      authorName,
      explicitCategory: body.category,
      explicitLevel: body.level,
    });

    const slug = slugifyTitle(title, activeVideoId);
    const ownership = await resolveCourseOwnership();

    let modules: Module[];
    let episodeCount = 1;
    let importType: "long-video-playlist" | "single-video" = "single-video";

    if (isLongFormat && (hasCustomSegments || totalSeconds >= 18 * 60 || resolvedMarkers.length >= 2)) {
      importType = "long-video-playlist";
      const splitLessons = buildSegmentedLongVideoLessons(
        slug,
        activeVideoId,
        title,
        authorName,
        Math.max(totalSeconds, 60),
        classified.skills,
        resolvedMarkers,
        body.customSegments
      );
      episodeCount = splitLessons.length;

      const shouldGroup = body.groupIntoModules !== false && splitLessons.length >= 6;
      if (shouldGroup) {
        const sizes = groupCountBalanced(splitLessons.length, 4);
        modules = [];
        let cursor = 0;
        for (let mIdx = 0; mIdx < sizes.length; mIdx += 1) {
          const chunk = splitLessons.slice(cursor, cursor + sizes[mIdx]);
          cursor += sizes[mIdx];
          const mNum = mIdx + 1;
          modules.push({
            id: `${slug}-m${mNum}`,
            title: `Module ${mNum}: ${chunk[0]?.title.replace(/^Part \d+(?: of \d+)?:\s*/, "") ?? "Core Study"}`,
            summary: `${chunk.length} focused lessons spanning ${formatSecondsCompact(chunk[0]?.startSeconds ?? 0)}–${formatSecondsCompact(chunk[chunk.length - 1]?.endSeconds ?? totalSeconds)}.`,
            lessons: chunk,
          });
        }
      } else {
        modules = [
          {
            id: `${slug}-m1`,
            title: `Course Lessons (${splitLessons.length} Parts)`,
            summary: `Structured chapters divided from "${title}" (${formatSecondsCompact(Math.max(totalSeconds, 60))}).`,
            lessons: splitLessons,
          },
        ];
      }
    } else {
      const lessonId = `${slug}-l1`;
      const chapters: ChapterTimestamp[] =
        resolvedMarkers.length > 0
          ? resolvedMarkers.slice(0, 6).map((m) => ({
              label: m.title,
              timeLabel: formatSecondsCompact(m.startSeconds),
              seconds: m.startSeconds,
              takeaway: `Covers "${m.title}" inside ${title}.`,
            }))
          : [
              {
                label: "Overview & core concepts",
                timeLabel: "00:00",
                seconds: 0,
                takeaway: `Introduces the main ideas of ${classified.skills[0] ?? "this lecture"}.`,
              },
            ];
      modules = [
        {
          id: `${slug}-m1`,
          title: "Module 1: Core Lecture & Checkpoints",
          summary: `Lecture by ${authorName} paired with chapters, quizzes, and transcript Q&A.`,
          lessons: [
            {
              id: lessonId,
              title,
              durationMinutes: totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 20,
              youtubeId: activeVideoId,
              summary: `Full embedded lecture from ${authorName}. Ask the AI Tutor anytime or jump straight to the quiz.`,
              chapters,
              quiz: buildLessonQuiz(
                lessonId,
                title,
                authorName,
                classified.skills,
                "00:00",
                chapters
              ),
            },
          ],
        },
      ];
    }

    const totalMinutes = totalSeconds > 0 ? Math.max(1, Math.round(totalSeconds / 60)) : 20;
    const totalHours = Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10);

    const extractedConcepts = extractTranscriptKeyConcepts(transcript, title, 6);
    const enrichedSkills = Array.from(
      new Set([
        ...classified.skills,
        ...extractedConcepts
          .slice(0, 2)
          .map((c) => c.charAt(0).toUpperCase() + c.slice(1)),
      ])
    ).slice(0, 6);
    const groundedModules = attachTranscriptGrounding(
      modules,
      transcript,
      extractedConcepts
    );

    const course: Course = {
      slug,
      title,
      certificateTitle: classified.certificateTitle,
      subtitle:
        body.customSummary?.trim() ||
        (importType === "long-video-playlist"
          ? `Long-form ${totalHours}-hour lecture split into ${episodeCount} sequential chapters with quizzes and AI Q&A.`
          : `Structured course from ${authorName}'s YouTube lecture with AI Q&A and comprehension checks.`),
      category: classified.category,
      categoryLabel: classified.categoryLabel,
      instructor: authorName,
      creatorProfiles: [
        {
          name: authorName,
          ...(creatorAvatarUrl ? { avatarUrl: creatorAvatarUrl } : {}),
          ...(authorUrl ? { channelUrl: authorUrl } : {}),
        },
      ],
      creatorHandle: authorUrl,
      creatorAvatarUrl,
      partnerBadge:
        importType === "long-video-playlist"
          ? `Auto-Split · ${episodeCount} Parts`
          : "YouTube Structured Track",
      level: classified.level,
      format: importType === "long-video-playlist" ? "Full Course" : "Deep Dive Lecture",
      durationHours: totalHours,
      totalMinutes,
      language: detectedLang.language,
      languageCode: detectedLang.languageCode,
      sourceKey: vidKey,
      sourceType: importType === "long-video-playlist" ? "long-video" : "single-video",
      includedVideoIds: [activeVideoId],
      autoDetected: {
        topicConfidence: classified.topicConfidence,
        languageSource: body.languageCode ? "manual" : detectedLang.source,
        levelSource: classified.levelSource,
        durationSource,
      },
      thumbnailUrl: chosenThumb,
      primaryYoutubeId: activeVideoId,
      skills: enrichedSkills,
      outcomes: [
        `Master "${title}" step by step across sequential checkpoints`,
        "Ask context-aware questions anchored to the lecture transcript",
      ],
      prerequisites: ["Follow in order — chapters advance seamlessly"],
      verifiedYoutubeUrl: canonicalWatchUrl,
      isCustomImported: true,
      ownerUid: ownership.ownerUid,
      ownerTokenHash: ownership.ownerTokenHash,
      status: "active",
      certEligible: singleEduCheck.certEligible,
      eduGate: singleEduCheck.summary,
      modules: groundedModules,
    };

    const persisted = await persistCourseAndIndex(course);
    if (!persisted) {
      return NextResponse.json(
        { ok: false, error: "Could not publish this course right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    return attachOwnerCookie(
      NextResponse.json({
        ok: true,
        importType,
        episodeCount,
        moduleCount: groundedModules.length,
        durationSeconds: totalSeconds,
        totalMinutes,
        language: detectedLang.language,
        transcriptSegmentsCount: transcript.length,
        course: stripCourseOwnerFields(course),
      }),
      ownership.newOwnerCookieValue
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Could not process this YouTube link right now. Please try again.",
      },
      { status: 500 }
    );
  } finally {
    releaseSemaphore("yt-import");
  }
}
