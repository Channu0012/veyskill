import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FEATURED_CREATORS } from "@/data/creators";
import {
  generateOwnerKey,
  getServerSessionUser,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
} from "@/lib/authSession";
import {
  evaluateEducationalContent,
  evaluateEducationalHeuristics,
  type EduGateResult,
} from "@/lib/eduGate";
import {
  getCachedCourseImport,
  saveCachedCourseImport,
  saveCloudCourse,
} from "@/lib/serverFirestoreRest";
import {
  extractTranscriptKeyConcepts,
  fetchYoutubeTranscript,
  sliceTranscriptForWindow,
} from "@/lib/youtubeTranscript";
import {
  buildPartsFromMarkers,
  extractChaptersFromWatchHtml,
  formatSecondsCompact,
  normalizePartBoundaries,
  parseDescriptionChapters,
  type ChapterSourceKind,
  type LongVideoChapterMarker,
  type LongVideoPartDraft,
} from "@/lib/youtubeLongSplitter";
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
  action?: "inspect" | "inspect-long" | "inspect-playlist" | "build";
  mode?: "playlist" | "long-video" | "multi-creator";
  url?: string;
  urls?: string[];
  customTitle?: string;
  customSummary?: string;
  coverThumbnailUrl?: string;
  customSegments?: CustomSegmentInput[];
  customDurationSeconds?: number;
  groupIntoModules?: boolean;
  category?: CategoryId;
  level?: DifficultyLevel;
}

interface PlaylistEntry {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  thumbnailUrl: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;
const LONG_VIDEO_THRESHOLD_SECONDS = 35 * 60;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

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

function extractYoutubeIdentifiers(rawInput: string): {
  videoId: string | null;
  listId: string | null;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) return { videoId: null, listId: null };

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return { videoId: trimmed, listId: null };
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
      const markerIndex = parts.findIndex((p) => ["embed", "shorts", "live", "v"].includes(p));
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

function inferCategoryFromTitle(
  title: string,
  explicit?: CategoryId
): { id: CategoryId; label: string } {
  const lower = title.toLowerCase();
  if (explicit) {
    const labels: Record<CategoryId, string> = {
      "ai-ml": "AI & Deep Learning",
      "computer-science": "Computer Science",
      "software-dev": "Software Engineering",
      "devops-cloud": "Cloud & DevOps",
      "data-science": "Data & SQL",
      "design-ux": "UI/UX & Product Design",
      "business-marketing": "Digital Marketing & Business",
    };
    return { id: explicit, label: labels[explicit] };
  }
  if (/digital marketing|marketing|seo\b|social media ads|google ads|business strategy|product management|sales funnel/.test(lower)) {
    return { id: "business-marketing", label: "Digital Marketing & Business" };
  }
  if (/neural|gpt|llm|makemore|micrograd|backprop|transformer|machine learning|deep learning|ai\b|pytorch/.test(lower)) {
    return { id: "ai-ml", label: "AI & Deep Learning" };
  }
  if (/docker|kubernetes|k8s|devops|aws|cloud|linux|ci\/cd|terraform/.test(lower)) {
    return { id: "devops-cloud", label: "Cloud & DevOps" };
  }
  if (/sql|data science|pandas|statistics|analytics|tableau|excel/.test(lower)) {
    return { id: "data-science", label: "Data & SQL" };
  }
  if (/figma|ui\/ux|ux\b|ui design|wireframe|typography|design system/.test(lower)) {
    return { id: "design-ux", label: "UI/UX & Product Design" };
  }
  if (/algorithm|data structure|cs50|compiler|operating system|computer science/.test(lower)) {
    return { id: "computer-science", label: "Computer Science" };
  }
  return { id: "software-dev", label: "Software Engineering" };
}

function slugifyTitle(title: string, suffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "youtube-course"}-${suffix.toLowerCase().slice(0, 12)}`;
}

function buildSkillsFromTitle(title: string, category: CategoryId): string[] {
  const commonByCategory: Record<CategoryId, string[]> = {
    "ai-ml": ["Model Intuition", "Training Loops", "Transformers", "Backpropagation"],
    "computer-science": ["Algorithms", "Memory Models", "Complexity", "Data Structures"],
    "software-dev": ["System Design", "APIs", "Debugging", "Clean Code"],
    "devops-cloud": ["Containers", "Orchestration", "Networking", "Reliability"],
    "data-science": ["Data Analysis", "SQL Queries", "Statistics", "Validation"],
    "design-ux": ["Visual Hierarchy", "User Flows", "Accessibility", "Components"],
    "business-marketing": ["SEO Strategy", "Digital Marketing", "Analytics", "Content Growth"],
  };

  const titleTokens = title
    .split(/[\s|–—:\-\[\]()/]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && /^[A-Za-z0-9+#.]+$/.test(w))
    .filter(
      (w) =>
        !["the", "and", "for", "with", "full", "course", "tutorial", "beginners", "intro", "zero", "hero"].includes(
          w.toLowerCase()
        )
    )
    .slice(0, 3);

  const merged = Array.from(new Set([...titleTokens, ...commonByCategory[category]]));
  return merged.slice(0, 5);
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
  const secondaryTopic = skills[1] ?? "real-world examples";
  const firstChapter = chapters[0];
  const secondChapter = chapters[1];

  return [
    {
      id: `${lessonIdPrefix}-q1`,
      prompt: firstChapter
        ? `In "${lessonTitle}", what does ${authorName} establish around [${firstChapter.timeLabel}] ("${firstChapter.label}")?`
        : `After watching "${lessonTitle}" (${authorName}), what best proves you actually understood ${primaryTopic}?`,
      options: [
        firstChapter
          ? `The foundational intuition for "${firstChapter.label}" before stepping into details`
          : `Being able to rebuild the example from scratch and explain why each step behaves cleanly`,
        "Skipping straight past the explanation to copy code without testing assumptions",
        "Playing the clip muted at top speed without checking examples",
        "Assuming every edge case matches the simplest sample input",
      ],
      correctIndex: 0,
      explanation: firstChapter
        ? `${firstChapter.takeaway} Anchoring that mental model early prevents confusion later.`
        : `Hands-on reconstruction turns passive watching into durable ${primaryTopic} fluency.`,
      timestampRef: firstChapter?.timeLabel ?? anchorTimeLabel,
    },
    {
      id: `${lessonIdPrefix}-q2`,
      prompt: secondChapter
        ? `When "${lessonTitle}" moves into "${secondChapter.label}" [${secondChapter.timeLabel}], which habit keeps ${primaryTopic} reliable?`
        : `When connecting ${primaryTopic} with ${secondaryTopic}, which check catches bugs early?`,
      options: [
        "Testing small inputs and edge cases before scaling the approach",
        "Deleting assertions whenever intermediate values look unexpected",
        "Relying only on one sample test without checking boundary behavior",
        "Ignoring warning states until final integration",
      ],
      correctIndex: 0,
      explanation:
        "Testing minimal examples and boundary conditions early exposes flaws before code or math gets complex.",
      timestampRef: secondChapter?.timeLabel ?? anchorTimeLabel,
    },
    {
      id: `${lessonIdPrefix}-q3`,
      prompt: `Which next step turns this lesson from "${authorName}" into long-term skill mastery?`,
      options: [
        "Explain the main idea in your own words and finish the checkpoint quiz cleanly",
        "Jump randomly to unrelated videos without finishing the current module",
        "Skip note-taking and practice examples completely",
        "Memorize definitions word-for-word without running an example",
      ],
      correctIndex: 0,
      explanation:
        "Putting concepts into your own words and testing recall right after finishing locks in comprehension.",
      timestampRef: anchorTimeLabel,
    },
  ];
}

async function fetchPlaylistFromYoutube(listId: string): Promise<{
  playlistTitle: string;
  entries: PlaylistEntry[];
} | null> {
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(listId)}`;
  try {
    const res = await fetch(rssUrl, {
      headers: { "User-Agent": "Veyskill-PlaylistBuilder/2.0" },
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const feedHeader = xml.split("<entry>")[0] ?? xml;
    const titleMatch = feedHeader.match(/<title>([\s\S]*?)<\/title>/);
    const playlistTitle = titleMatch
      ? decodeXmlEntities(titleMatch[1].trim())
      : `YouTube Playlist (${listId})`;

    const entryBlocks = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
    const entries: PlaylistEntry[] = [];
    for (const block of entryBlocks) {
      const inner = block[1];
      const vMatch = inner.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
      const tMatch = inner.match(/<title>([\s\S]*?)<\/title>/);
      const aNameMatch = inner.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
      const aUriMatch = inner.match(/<author>[\s\S]*?<uri>([\s\S]*?)<\/uri>/);
      const thumbMatch = inner.match(/<media:thumbnail[^>]*url="([^"]+)"/);
      const vid = vMatch?.[1]?.trim();
      if (vid && YOUTUBE_ID_REGEX.test(vid)) {
        entries.push({
          videoId: vid,
          title: tMatch ? decodeXmlEntities(tMatch[1].trim()) : `Episode (${vid})`,
          authorName: aNameMatch ? decodeXmlEntities(aNameMatch[1].trim()) : "YouTube Educator",
          authorUrl: aUriMatch
            ? decodeXmlEntities(aUriMatch[1].trim())
            : `https://www.youtube.com/playlist?list=${listId}`,
          thumbnailUrl: thumbMatch?.[1] ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        });
      }
    }

    return entries.length > 0 ? { playlistTitle, entries } : null;
  } catch {
    return null;
  }
}

async function fetchCreatorAvatarUrl(
  channelUrl?: string,
  authorName?: string
): Promise<string | undefined> {
  const normalizedUrl = channelUrl?.trim().replace(/^http:\/\//i, "https://");
  if (normalizedUrl && normalizedUrl.includes("youtube.com/")) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(normalizedUrl, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "SOCS=CAI",
        },
        cache: "no-store",
      });
      clearTimeout(timer);
      if (res.ok) {
        const html = await res.text();
        const ogMatch =
          html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
          html.match(/<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i);
        if (ogMatch?.[1]?.startsWith("https://")) {
          return decodeXmlEntities(ogMatch[1]);
        }
        const ytAvatarMatch = html.match(/https:\/\/yt3\.googleusercontent\.com\/[A-Za-z0-9_\/=-]+/);
        if (ytAvatarMatch?.[0]) {
          return ytAvatarMatch[0];
        }
      }
    } catch {
      // Fallback below
    }
  }

  const haystack = `${normalizedUrl ?? ""} ${authorName ?? ""}`.toLowerCase();
  const matched = FEATURED_CREATORS.find(
    (c) =>
      (normalizedUrl && normalizedUrl.toLowerCase() === c.channelUrl.toLowerCase()) ||
      haystack.includes(c.name.split(" ")[0].toLowerCase())
  );
  return matched?.avatarUrl;
}

function parseIso8601Duration(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hrs = Number.parseInt(match[1] ?? "0", 10);
  const mins = Number.parseInt(match[2] ?? "0", 10);
  const secs = Number.parseInt(match[3] ?? "0", 10);
  return hrs * 3600 + mins * 60 + secs;
}

interface WatchVideoDetails {
  lengthSeconds: number;
  description: string;
  watchHtml: string;
  tags?: string[];
  youtubeCategoryId?: string;
  youtubeCategoryLabel?: string;
  topicCategories?: string[];
  isLiveContent?: boolean;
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
        contentType: result.contentType,
        source: result.source,
        reason: result.reason,
        ...(offendingTitle ? { offendingTitle } : {}),
      },
    },
    { status: 422 }
  );
}

async function resolveCourseOwnership(): Promise<{
  ownerUid?: string;
  ownerTokenHash: string;
  newOwnerCookieValue?: string;
}> {
  const sessionUser = await getServerSessionUser();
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

async function fetchYoutubeDataApiDetails(videoId: string): Promise<WatchVideoDetails | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const endpoint = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet,topicDetails&id=${encodeURIComponent(
      videoId
    )}&key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: {
        contentDetails?: { duration?: string };
        snippet?: {
          description?: string;
          tags?: string[];
          categoryId?: string;
          liveBroadcastContent?: string;
        };
        topicDetails?: { topicCategories?: string[] };
      }[];
    };
    const item = data.items?.[0];
    if (!item) return null;
    const lengthSeconds = parseIso8601Duration(item.contentDetails?.duration);
    if (lengthSeconds <= 0) return null;
    return {
      lengthSeconds,
      description: item.snippet?.description ?? "",
      watchHtml: "",
      tags: Array.isArray(item.snippet?.tags) ? item.snippet!.tags.slice(0, 25) : undefined,
      youtubeCategoryId: item.snippet?.categoryId,
      topicCategories: Array.isArray(item.topicDetails?.topicCategories)
        ? item.topicDetails!.topicCategories
        : undefined,
      isLiveContent: item.snippet?.liveBroadcastContent === "live",
    };
  } catch {
    return null;
  }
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

async function fetchWatchVideoDetails(videoId: string): Promise<WatchVideoDetails | null> {
  // Tier 1: Official YouTube Data API v3 (works reliably on serverless hosting)
  const official = await fetchYoutubeDataApiDetails(videoId);
  if (official) return official;

  // Tier 2: Watch page metadata
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        Cookie: "SOCS=CAI",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/var ytInitialPlayerResponse = (\{.+?\});/);
    if (!match) return null;
    const player = JSON.parse(match[1]) as {
      videoDetails?: {
        lengthSeconds?: string;
        shortDescription?: string;
        keywords?: string[];
        isLiveContent?: boolean;
      };
      microformat?: {
        playerMicroformatRenderer?: {
          category?: string;
        };
      };
    };
    const lengthSeconds = Number.parseInt(player.videoDetails?.lengthSeconds ?? "0", 10) || 0;
    const description = player.videoDetails?.shortDescription ?? "";
    const categoryLabel = player.microformat?.playerMicroformatRenderer?.category;
    return {
      lengthSeconds,
      description,
      watchHtml: html,
      tags: Array.isArray(player.videoDetails?.keywords)
        ? player.videoDetails!.keywords.slice(0, 25)
        : undefined,
      youtubeCategoryLabel: typeof categoryLabel === "string" ? categoryLabel : undefined,
      isLiveContent: Boolean(player.videoDetails?.isLiveContent),
    };
  } catch {
    return null;
  }
}

async function fetchVideoPreviewMeta(videoId: string): Promise<{
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationMinutes: number;
  description: string;
  tags?: string[];
  youtubeCategoryId?: string;
  youtubeCategoryLabel?: string;
  topicCategories?: string[];
  isLiveContent?: boolean;
  chapters: ChapterTimestamp[];
  transcript: TranscriptSegment[];
} | null> {
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
  const [oembedRes, watchDetails] = await Promise.all([
    fetch(oembedUrl, {
      headers: { "User-Agent": "Veyskill-CourseBuilder/2.0" },
      next: { revalidate: 3600 },
    }),
    fetchWatchVideoDetails(videoId),
  ]);
  if (!oembedRes.ok) return null;

  const oembed = (await oembedRes.json()) as {
    title?: string;
    author_name?: string;
    author_url?: string;
    thumbnail_url?: string;
  };
  const title = oembed.title?.trim() || `YouTube Lecture (${videoId})`;
  const authorName = oembed.author_name?.trim() || "YouTube Educator";
  const authorUrl = oembed.author_url?.trim() || canonicalUrl;
  const totalSeconds = watchDetails?.lengthSeconds ?? 0;
  const durationMinutes = totalSeconds > 0 ? Math.max(5, Math.round(totalSeconds / 60)) : 25;

  const ytChapters = extractChaptersFromWatchHtml(watchDetails?.watchHtml ?? "", Math.max(totalSeconds, 60));
  const parsedChapters =
    ytChapters.length >= 2
      ? ytChapters
      : parseDescriptionChapters(watchDetails?.description ?? "", Math.max(totalSeconds, 60));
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
    fetchCreatorAvatarUrl(authorUrl, authorName),
    fetchYoutubeTranscript(videoId, watchDetails?.watchHtml),
  ]);

  return {
    videoId,
    title,
    authorName,
    authorUrl,
    authorAvatarUrl,
    thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSeconds: totalSeconds,
    durationMinutes,
    description: watchDetails?.description ?? "",
    tags: watchDetails?.tags,
    youtubeCategoryId: watchDetails?.youtubeCategoryId,
    youtubeCategoryLabel: watchDetails?.youtubeCategoryLabel,
    topicCategories: watchDetails?.topicCategories,
    isLiveContent: watchDetails?.isLiveContent,
    chapters,
    transcript,
  };
}

function buildTranscriptTopicMarkers(
  transcript: TranscriptSegment[],
  totalSeconds: number,
  videoTitle: string
): LongVideoChapterMarker[] {
  if (transcript.length < 12 || totalSeconds < 1200) return [];
  const targetSec = Math.max(12 * 60, Math.min(22 * 60, Math.floor(totalSeconds / 6)));
  const count = Math.min(10, Math.max(3, Math.round(totalSeconds / targetSec)));
  const roughChunk = Math.floor(totalSeconds / count);

  const rawPoints: { startSeconds: number; title: string }[] = [];
  for (let i = 0; i < count; i++) {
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
  // Layer 1: Native YouTube chapters from ytInitialData
  const ytChapters = extractChaptersFromWatchHtml(watchHtml, totalSeconds);
  if (ytChapters.length >= 2) {
    return { source: "youtube-chapters", markers: ytChapters };
  }

  // Layer 2: Multi-pattern description timestamps
  const descChapters = parseDescriptionChapters(description, totalSeconds);
  if (descChapters.length >= 2) {
    return { source: "description-timestamps", markers: descChapters };
  }

  // Layer 3: Transcript topic-window concept divider
  const transcriptMarkers = buildTranscriptTopicMarkers(transcript, totalSeconds, videoTitle);
  if (transcriptMarkers.length >= 2) {
    return { source: "transcript-topics", markers: transcriptMarkers };
  }

  // Layer 4: Even fallback slices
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

  let partDrafts: LongVideoPartDraft[];
  if (Array.isArray(customSegments) && customSegments.length >= 1) {
    partDrafts = normalizePartBoundaries(
      customSegments.map((seg, idx) => ({
        id: `custom-${idx + 1}-${seg.startSeconds}`,
        title: seg.title,
        startSeconds: seg.startSeconds,
        endSeconds: seg.endSeconds ?? safeTotal,
        subChapters: Array.isArray(seg.subChapters) ? seg.subChapters : undefined,
      })),
      safeTotal
    );
  } else {
    partDrafts = buildPartsFromMarkers(safeTotal, resolvedMarkers, "official", "Part");
  }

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
      const existing = lesson.transcriptSegments;
      const sliced =
        existing && existing.length > 0
          ? existing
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

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ImportPayload;

    // Preview single video metadata cleanly for Batch Multi-Creator builder
    if (body.action === "inspect") {
      const { videoId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!videoId) {
        return NextResponse.json(
          { ok: false, error: "Paste a valid YouTube video URL or 11-character ID." },
          { status: 400 }
        );
      }
      const meta = await fetchVideoPreviewMeta(videoId);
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
          eduScore: eduCheck.score,
        },
      });
    }

    // Preview public playlist metadata before creating course
    if (body.action === "inspect-playlist") {
      const { listId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!listId) {
        return NextResponse.json(
          { ok: false, error: "Paste a valid public YouTube playlist URL containing ?list=..." },
          { status: 400 }
        );
      }
      const playlist = await fetchPlaylistFromYoutube(listId);
      if (!playlist || playlist.entries.length === 0) {
        return NextResponse.json(
          { ok: false, error: `Could not read public playlist "${listId}". Check that it is public.` },
          { status: 422 }
        );
      }
      const lead = playlist.entries[0];
      const playlistTitleCheck = await evaluateEducationalContent({
        videoId: lead.videoId,
        title: playlist.playlistTitle,
        authorName: lead.authorName,
        authorUrl: lead.authorUrl,
        isPartOfPlaylist: true,
      });
      if (!playlistTitleCheck.allowed && playlistTitleCheck.score <= 20) {
        return buildBlockedResponse(playlistTitleCheck, playlist.playlistTitle);
      }

      const entryChecks = playlist.entries.map((entry) =>
        evaluateEducationalHeuristics({
          videoId: entry.videoId,
          title: entry.title,
          authorName: entry.authorName,
          authorUrl: entry.authorUrl,
          isPartOfPlaylist: true,
        })
      );
      const hardBlockedEntries = entryChecks
        .map((res, idx) => ({ res, title: playlist.entries[idx].title }))
        .filter((item) => !item.res.allowed && item.res.score <= 20);
      const allowedCount = entryChecks.filter((r) => r.allowed).length;

      if (
        hardBlockedEntries.length > 0 &&
        (hardBlockedEntries.length / playlist.entries.length >= 0.2 ||
          hardBlockedEntries.length >= 2 ||
          allowedCount === 0)
      ) {
        return buildBlockedResponse(hardBlockedEntries[0].res, hardBlockedEntries[0].title);
      }
      if (!playlistTitleCheck.allowed && allowedCount === 0) {
        return buildBlockedResponse(playlistTitleCheck, playlist.playlistTitle);
      }

      const authorAvatarUrl = await fetchCreatorAvatarUrl(lead.authorUrl, lead.authorName);
      return NextResponse.json({
        ok: true,
        playlist: {
          listId,
          title: playlist.playlistTitle,
          authorName: lead.authorName,
          authorUrl: lead.authorUrl,
          authorAvatarUrl,
          thumbnailUrl: lead.thumbnailUrl,
          episodeCount: playlist.entries.length,
          estimatedHours: Math.max(1, Math.round((playlist.entries.length * 25) / 60)),
          eduScore: playlistTitleCheck.score,
          entries: playlist.entries.slice(0, 30).map((e) => ({
            videoId: e.videoId,
            title: e.title,
            authorName: e.authorName,
            thumbnailUrl: e.thumbnailUrl,
          })),
        },
      });
    }

    // Inspect long-form lecture chapters, transcript topics & duration for interactive splitting
    if (body.action === "inspect-long") {
      const { videoId } = extractYoutubeIdentifiers(body.url ?? "");
      if (!videoId) {
        return NextResponse.json(
          { ok: false, error: "Paste a valid YouTube lecture URL or 11-character video ID." },
          { status: 400 }
        );
      }
      const canonicalWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
      const [oembedRes, watchDetails] = await Promise.all([
        fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalWatchUrl)}&format=json`,
          { headers: { "User-Agent": "Veyskill-CourseBuilder/2.0" }, next: { revalidate: 3600 } }
        ),
        fetchWatchVideoDetails(videoId),
      ]);
      if (!oembedRes.ok) {
        return NextResponse.json(
          { ok: false, error: `Could not load video "${videoId}". Make sure it is public and embeddable.` },
          { status: 422 }
        );
      }
      const oembed = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        author_url?: string;
        thumbnail_url?: string;
      };
      const title = oembed.title?.trim() || `YouTube Lecture (${videoId})`;
      const authorName = oembed.author_name?.trim() || "YouTube Educator";
      const authorUrl = oembed.author_url?.trim() || canonicalWatchUrl;
      let totalSeconds = watchDetails?.lengthSeconds ?? 0;
      const [authorAvatarUrl, transcript] = await Promise.all([
        fetchCreatorAvatarUrl(authorUrl, authorName),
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
        // Tier 3: Reuse previously cached chapters & exact duration from Firestore
        const cachedMeta = await readCachedLongVideoMarkers(videoId);
        if (cachedMeta) {
          totalSeconds = cachedMeta.durationSeconds;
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

      const durationUnavailable = totalSeconds <= 60;
      if (!durationUnavailable && markers.length >= 2) {
        // Cache clean chapter index so future serverless requests never lose chapter data
        void saveCachedCourseImport(`inspect_${videoId}`, {
          sourceId: `inspect_${videoId}`,
          importType: "long-video-playlist",
          episodeCount: markers.length,
          moduleCount: 1,
          course: {
            slug: `inspect-${videoId}`,
            title,
            subtitle: "",
            category: "software-dev",
            categoryLabel: "Software Engineering",
            instructor: authorName,
            creatorHandle: authorUrl,
            partnerBadge: "Cached Chapters",
            level: "Beginner",
            format: "Full Course",
            durationHours: Math.max(1, Math.round(totalSeconds / 3600)),
            thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            primaryYoutubeId: videoId,
            skills: [],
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
        video: {
          videoId,
          title,
          authorName,
          authorUrl,
          authorAvatarUrl,
          thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          durationSeconds: Math.max(totalSeconds, 0),
          durationLabel: durationUnavailable ? "Enter length" : formatSecondsCompact(totalSeconds),
          durationUnavailable,
          chapterSource: source,
          markers,
          transcriptCount: transcript.length,
        },
      });
    }

    // Custom cover thumbnail is strictly scoped to Multi-Creator Batch courses only.
    const isBatchMode =
      body.mode === "multi-creator" || (Array.isArray(body.urls) && body.urls.length > 0);
    const customThumb = isBatchMode ? sanitizeCoverThumbnail(body.coverThumbnailUrl) : undefined;

    // MODE 3: Batch Multi-Creator Course (combine multiple creators' videos into one course)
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

      // Fetch in bounded waves of 6 so large 20-30 video batches stay fast and avoid throttling
      const fetchedMetas: (Awaited<ReturnType<typeof fetchVideoPreviewMeta>>)[] = [];
      for (let i = 0; i < uniqueVideoIds.length; i += 6) {
        const wave = uniqueVideoIds.slice(i, i + 6);
        const waveResults = await Promise.all(wave.map((vid) => fetchVideoPreviewMeta(vid)));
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

      // Strictly verify EVERY video in the batch independently (ignores user customTitle anti-spoof!)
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
      const courseTitle =
        body.customTitle?.trim() ||
        `${metas[0].title.split(/[-|:]/)[0].trim()} — Mixed Course`;
      const category = inferCategoryFromTitle(courseTitle, body.category);
      const level: DifficultyLevel = body.level ?? "Beginner";
      const skills = buildSkillsFromTitle(courseTitle, category.id);
      const hashTag = crypto
        .createHash("sha1")
        .update(uniqueVideoIds.join(","))
        .digest("hex")
        .slice(0, 8);
      const slug = slugifyTitle(courseTitle, hashTag);

      const groupSize = metas.length <= 5 ? metas.length : 4;
      const modules: Module[] = [];
      for (let i = 0; i < metas.length; i += groupSize) {
        const chunk = metas.slice(i, i + groupSize);
        const modIndex = modules.length + 1;
        const modId = `${slug}-m${modIndex}`;
        modules.push({
          id: modId,
          title:
            modules.length === 0
              ? `Module 1: Core Perspectives (${chunk.length} Videos)`
              : `Module ${modIndex}: Deepening Practice`,
          summary: `${chunk.length} selected YouTube lessons combined into a unified progression.`,
          lessons: chunk.map((meta, idx) => {
            const lessonId = `${modId}-l${idx + 1}`;
            const lessonSkills = Array.from(
              new Set([...skills, ...extractTranscriptKeyConcepts(meta.transcript, meta.title, 2)])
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
              summary: `Lesson ${i + idx + 1} of ${metas.length} by ${meta.authorName}. Uses YouTube's official player with full creator attribution.`,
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
              defensePrompt: `Summarize the core point from ${meta.authorName} in "${meta.title}" and how it connects to ${skills[0] ?? "this track"}.`,
            };
          }),
        });
      }

      const totalMinutes = metas.reduce((sum, m) => sum + m.durationMinutes, 0);
      const leadMeta = metas[0];
      const instructorDisplay = uniqueCreators.join(", ");

      const chosenThumb = customThumb || leadMeta.thumbnailUrl;
      const course: Course = {
        slug,
        title: courseTitle,
        subtitle:
          body.customSummary?.trim() ||
          `Curated ${metas.length}-video course combining ${uniqueCreators.join(
            ", "
          )} with interactive quizzes, study notes, and AI Q&A.`,
        category: category.id,
        categoryLabel: category.label,
        instructor: instructorDisplay,
        creatorNames: uniqueCreators,
        creatorProfiles,
        creatorHandle: leadMeta.authorUrl,
        creatorAvatarUrl: leadMeta.authorAvatarUrl,
        partnerBadge: `Multi-Creator · ${uniqueCreators.length} Channels`,
        level,
        format: "Specialization Track",
        durationHours: Math.max(1, Math.round(totalMinutes / 60)),
        thumbnailUrl: chosenThumb,
        ...(customThumb ? { coverThumbnailUrl: customThumb } : {}),
        primaryYoutubeId: leadMeta.videoId,
        skills,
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
          contentType: "course",
          source: batchEduChecks[0]?.source ?? "metadata-rules",
          reason: `All ${metas.length} videos automatically verified as educational content.`,
          checkedAt: new Date().toISOString(),
        },
        modules,
      };

      await saveCloudCourse(course);
      return attachOwnerCookie(
        NextResponse.json({
          ok: true,
          importType: "multi-creator",
          episodeCount: metas.length,
          moduleCount: modules.length,
          creatorCount: uniqueCreators.length,
          course,
        }),
        ownership.newOwnerCookieValue
      );
    }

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
    const cacheKey = `${listId ? `pl_${listId}` : `vid_${videoId}`}_${body.level ?? "default"}_${body.category ?? "auto"}`;
    if (!customThumb && !body.customTitle && !hasCustomSegments) {
      const cached = await getCachedCourseImport(cacheKey);
      if (cached?.course?.slug && cached.course.eduGate?.verdict !== "blocked") {
        const ownership = await resolveCourseOwnership();
        return attachOwnerCookie(
          NextResponse.json({
            ok: true,
            importType: cached.importType,
            episodeCount: cached.episodeCount,
            moduleCount: cached.moduleCount,
            transcriptSegmentsCount: cached.transcriptSegments?.length ?? 0,
            course: cached.course,
            cached: true,
          }),
          ownership.newOwnerCookieValue
        );
      }
    }

    // MODE 1: Public Playlist Import (?list=...)
    if (listId && body.mode !== "long-video") {
      const playlist = await fetchPlaylistFromYoutube(listId);
      if (playlist && playlist.entries.length > 0) {
        const primary = playlist.entries[0];
        const playlistEduCheck = await evaluateEducationalContent({
          videoId: primary.videoId,
          title: playlist.playlistTitle,
          authorName: primary.authorName,
          authorUrl: primary.authorUrl,
          isPartOfPlaylist: true,
        });
        if (!playlistEduCheck.allowed && playlistEduCheck.score <= 20) {
          return buildBlockedResponse(playlistEduCheck, playlist.playlistTitle);
        }
        const entryChecks = playlist.entries.map((entry) =>
          evaluateEducationalHeuristics({
            videoId: entry.videoId,
            title: entry.title,
            authorName: entry.authorName,
            authorUrl: entry.authorUrl,
            isPartOfPlaylist: true,
          })
        );
        const hardBlockedEntries = entryChecks
          .map((res, idx) => ({ res, title: playlist.entries[idx].title }))
          .filter((item) => !item.res.allowed && item.res.score <= 20);
        const allowedCount = entryChecks.filter((r) => r.allowed).length;
        if (
          hardBlockedEntries.length > 0 &&
          (hardBlockedEntries.length / playlist.entries.length >= 0.3 || allowedCount === 0)
        ) {
          return buildBlockedResponse(hardBlockedEntries[0].res, hardBlockedEntries[0].title);
        }
        if (!playlistEduCheck.allowed && allowedCount === 0) {
          return buildBlockedResponse(playlistEduCheck, playlist.playlistTitle);
        }

        const ownership = await resolveCourseOwnership();
        const authorName = primary.authorName || "YouTube Educator";
        const courseTitle = body.customTitle?.trim() || playlist.playlistTitle;
        const category = inferCategoryFromTitle(courseTitle, body.category);
        const level: DifficultyLevel = body.level ?? "Beginner";
        const skills = buildSkillsFromTitle(courseTitle, category.id);
        const slug = slugifyTitle(courseTitle, listId);
        const canonicalUrl = `https://www.youtube.com/playlist?list=${listId}`;

        const groupSize = playlist.entries.length <= 5 ? playlist.entries.length : 4;
        const modules: Module[] = [];
        for (let i = 0; i < playlist.entries.length; i += groupSize) {
          const chunk = playlist.entries.slice(i, i + groupSize);
          const modIndex = modules.length + 1;
          const modId = `${slug}-m${modIndex}`;
          modules.push({
            id: modId,
            title: `Module ${modIndex}: ${
              modIndex === 1
                ? "Core Foundations"
                : modIndex === 2
                ? "Building Depth"
                : `Series Part ${modIndex}`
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
                durationMinutes: 25,
                youtubeId: entry.videoId,
                authorName: entry.authorName,
                authorUrl: entry.authorUrl,
                summary: `Episode ${i + idx + 1} of ${playlist.entries.length} in "${courseTitle}" by ${entry.authorName}.`,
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

        const [creatorAvatarUrl, primaryTranscript] = await Promise.all([
          fetchCreatorAvatarUrl(primary.authorUrl, authorName),
          fetchYoutubeTranscript(primary.videoId),
        ]);
        const extractedConcepts = extractTranscriptKeyConcepts(
          primaryTranscript,
          courseTitle,
          6
        );
        const groundedSkills = Array.from(
          new Set([
            ...skills,
            ...extractedConcepts
              .slice(0, 2)
              .map((c) => c.charAt(0).toUpperCase() + c.slice(1)),
          ])
        ).slice(0, 6);
        const groundedModules = attachTranscriptGrounding(
          modules,
          primaryTranscript,
          extractedConcepts
        );

        const uniqueAuthors = Array.from(
          new Set(playlist.entries.map((e) => e.authorName).filter(Boolean))
        );
        const totalMinutes = playlist.entries.length * 25;
        const chosenThumb = primary.thumbnailUrl;
        const course: Course = {
          slug,
          title: courseTitle,
          subtitle:
            body.customSummary?.trim() ||
            `${playlist.entries.length}-episode structured playlist from ${authorName} with auto-advance, study notes, and checkpoint quizzes.`,
          category: category.id,
          categoryLabel: category.label,
          instructor: uniqueAuthors.length > 1 ? uniqueAuthors.slice(0, 3).join(", ") : authorName,
          creatorNames: uniqueAuthors.length > 1 ? uniqueAuthors : undefined,
          creatorProfiles: (() => {
            const pMap = new Map<string, { name: string; avatarUrl?: string; channelUrl?: string }>();
            for (const entry of playlist.entries) {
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
          partnerBadge: `Playlist · ${playlist.entries.length} Lessons`,
          level,
          format: "Specialization Track",
          durationHours: Math.max(1, Math.round(totalMinutes / 60)),
          thumbnailUrl: chosenThumb,
          primaryYoutubeId: primary.videoId,
          skills: groundedSkills,
          outcomes: [
            `Work through all ${playlist.entries.length} playlist episodes in clear order`,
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
            ? playlistEduCheck.summary
            : {
                verdict: "approved",
                score: Math.max(
                  65,
                  Math.round(entryChecks.reduce((s, r) => s + r.score, 0) / entryChecks.length)
                ),
                contentType: "course",
                source: "metadata-rules",
                reason: "Verified as an educational playlist across its lesson titles.",
                checkedAt: new Date().toISOString(),
              },
          modules: groundedModules,
        };

        const responsePayload = {
          ok: true,
          importType: "playlist" as const,
          episodeCount: playlist.entries.length,
          moduleCount: groundedModules.length,
          transcriptSegmentsCount: primaryTranscript.length,
          course,
        };
        const shouldCacheCanonical = !body.customTitle?.trim() && !customThumb;
        await Promise.allSettled([
          ...(shouldCacheCanonical
            ? [
                saveCachedCourseImport(cacheKey, {
                  sourceId: cacheKey,
                  importType: "playlist",
                  episodeCount: playlist.entries.length,
                  moduleCount: groundedModules.length,
                  transcriptSegments: primaryTranscript,
                  course,
                  updatedAt: new Date().toISOString(),
                }),
              ]
            : []),
          saveCloudCourse(course),
        ]);

        return attachOwnerCookie(
          NextResponse.json(responsePayload),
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

    // MODE 2: Single / Long-Format Video Auto-Splitter
    const activeVideoId = videoId!;
    const canonicalWatchUrl = `https://www.youtube.com/watch?v=${activeVideoId}`;
    const oembedEndpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      canonicalWatchUrl
    )}&format=json`;

    const [oembedRes, watchDetails] = await Promise.all([
      fetch(oembedEndpoint, {
        headers: { "User-Agent": "Veyskill-CourseBuilder/2.0" },
        next: { revalidate: 3600 },
      }),
      fetchWatchVideoDetails(activeVideoId),
    ]);

    if (!oembedRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `YouTube could not return metadata for video "${activeVideoId}". Check that the video is public and embeddable.`,
        },
        { status: 422 }
      );
    }

    const oembed = (await oembedRes.json()) as {
      title?: string;
      author_name?: string;
      author_url?: string;
      thumbnail_url?: string;
    };

    const title =
      body.customTitle?.trim() || oembed.title?.trim() || `YouTube Course (${activeVideoId})`;
    const authorName = oembed.author_name?.trim() || "YouTube Educator";
    const category = inferCategoryFromTitle(title, body.category);
    const level: DifficultyLevel = body.level ?? "Beginner";
    const skills = buildSkillsFromTitle(title, category.id);
    const slug = slugifyTitle(title, activeVideoId);

    let totalSeconds = watchDetails?.lengthSeconds ?? 0;
    const cachedMetaForBuild =
      totalSeconds <= 60 ? await readCachedLongVideoMarkers(activeVideoId) : null;
    if (totalSeconds <= 60 && cachedMetaForBuild) {
      totalSeconds = cachedMetaForBuild.durationSeconds;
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
      fetchCreatorAvatarUrl(oembed.author_url, authorName),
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

    // Strict automated educational gate against the REAL YouTube title/metadata (ignores user override!)
    const singleEduCheck = await evaluateEducationalContent({
      videoId: activeVideoId,
      title: oembed.title?.trim() || title,
      authorName,
      authorUrl: oembed.author_url ?? canonicalWatchUrl,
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
      return buildBlockedResponse(singleEduCheck, oembed.title?.trim() || title);
    }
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
        skills,
        resolvedMarkers,
        body.customSegments
      );
      episodeCount = splitLessons.length;

      const shouldGroup = body.groupIntoModules !== false && splitLessons.length >= 6;
      if (shouldGroup) {
        modules = [];
        const perMod = splitLessons.length <= 8 ? 3 : 4;
        for (let i = 0; i < splitLessons.length; i += perMod) {
          const chunk = splitLessons.slice(i, i + perMod);
          const mNum = modules.length + 1;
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
                takeaway: `Introduces the main ideas of ${skills[0] ?? "this lecture"}.`,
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
              durationMinutes:
                totalSeconds > 0 ? Math.max(5, Math.round(totalSeconds / 60)) : 25,
              youtubeId: activeVideoId,
              summary: `Full embedded lecture from ${authorName}. Ask the AI Tutor anytime or jump straight to the quiz.`,
              chapters,
              quiz: buildLessonQuiz(lessonId, title, authorName, skills, "00:00", chapters),
            },
          ],
        },
      ];
    }

    const totalHours =
      totalSeconds > 0 ? Math.max(1, Math.round((totalSeconds / 3600) * 10) / 10) : 1;

    const extractedConcepts = extractTranscriptKeyConcepts(transcript, title, 6);
    const enrichedSkills = Array.from(
      new Set([
        ...skills,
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

    const chosenThumb =
      oembed.thumbnail_url ||
      `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`;

    const course: Course = {
      slug,
      title,
      subtitle:
        body.customSummary?.trim() ||
        (importType === "long-video-playlist"
          ? `Long-form ${totalHours}-hour lecture split into ${episodeCount} sequential chapters with quizzes and AI Q&A.`
          : `Structured course from ${authorName}'s YouTube lecture with AI Q&A and comprehension checks.`),
      category: category.id,
      categoryLabel: category.label,
      instructor: authorName,
      creatorProfiles: [
        {
          name: authorName,
          ...(creatorAvatarUrl ? { avatarUrl: creatorAvatarUrl } : {}),
          ...(oembed.author_url ?? canonicalWatchUrl
            ? { channelUrl: oembed.author_url ?? canonicalWatchUrl }
            : {}),
        },
      ],
      creatorHandle: oembed.author_url ?? canonicalWatchUrl,
      creatorAvatarUrl,
      partnerBadge:
        importType === "long-video-playlist"
          ? `Auto-Split · ${episodeCount} Parts`
          : "YouTube Structured Track",
      level,
      format: importType === "long-video-playlist" ? "Full Course" : "Deep Dive Lecture",
      durationHours: Math.max(1, Math.round(totalHours)),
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

    const singleResponse = {
      ok: true,
      importType,
      episodeCount,
      moduleCount: groundedModules.length,
      durationSeconds: totalSeconds,
      transcriptSegmentsCount: transcript.length,
      course,
      oembed: {
        videoId: activeVideoId,
        title,
        authorName,
        authorUrl: oembed.author_url ?? canonicalWatchUrl,
        thumbnailUrl: course.thumbnailUrl,
      },
    };
    const shouldCacheSingle = !body.customTitle?.trim() && !hasCustomSegments && !customThumb;
    await Promise.allSettled([
      ...(shouldCacheSingle
        ? [
            saveCachedCourseImport(cacheKey, {
              sourceId: cacheKey,
              importType,
              episodeCount,
              moduleCount: groundedModules.length,
              transcriptSegments: transcript,
              course,
              updatedAt: new Date().toISOString(),
            }),
          ]
        : []),
      saveCloudCourse(course),
    ]);

    return attachOwnerCookie(
      NextResponse.json(singleResponse),
      ownership.newOwnerCookieValue
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to import YouTube course",
      },
      { status: 500 }
    );
  }
}
