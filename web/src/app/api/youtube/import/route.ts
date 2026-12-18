import { NextResponse } from "next/server";
import { FEATURED_CREATORS } from "@/data/creators";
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

interface ImportPayload {
  url?: string;
  category?: CategoryId;
  level?: DifficultyLevel;
}

interface ParsedTimestamp {
  seconds: number;
  timeLabel: string;
  title: string;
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
const LONG_VIDEO_THRESHOLD_SECONDS = 35 * 60; // 35 minutes
const TARGET_SEGMENT_SECONDS = 20 * 60; // 20 minutes per auto-split module lesson

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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
      if (markerIndex !== -1 && parts[markerIndex + 1] && YOUTUBE_ID_REGEX.test(parts[markerIndex + 1])) {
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

function inferCategoryFromTitle(title: string, explicit?: CategoryId): { id: CategoryId; label: string } {
  const lower = title.toLowerCase();
  if (explicit) {
    const labels: Record<CategoryId, string> = {
      "ai-ml": "AI & Deep Learning",
      "computer-science": "Computer Science",
      "software-dev": "Software Engineering",
      "devops-cloud": "Cloud & DevOps",
      "data-science": "Data & SQL",
      "design-ux": "UI/UX & Product Design",
    };
    return { id: explicit, label: labels[explicit] };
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
    "ai-ml": ["AI Architecture", "Model Intuition", "Training Pipelines", "Transformers & Backprop"],
    "computer-science": ["Algorithmic Thinking", "Complexity Bounds", "Systems Fundamentals", "Memory Models"],
    "software-dev": ["Clean Architecture", "API Integration", "Debugging Patterns", "Production Code"],
    "devops-cloud": ["Containers", "Cloud Infrastructure", "Service Reliability", "Observability"],
    "data-science": ["Exploratory Analysis", "Quantitative Reasoning", "Query Design", "Validation"],
    "design-ux": ["Visual Hierarchy", "User Flows", "Accessibility", "Component Systems"],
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
  anchorTimeLabel: string
): QuizQuestion[] {
  const primaryTopic = skills[0] ?? "the core architecture";
  const secondaryTopic = skills[1] ?? "practical system design";

  return [
    {
      id: `${lessonIdPrefix}-q1`,
      prompt: `After studying "${lessonTitle}" (${authorName}), what best demonstrates active mastery of ${primaryTopic}?`,
      options: [
        "Rebuilding the core mechanism from scratch and predicting edge-case outputs without peeking",
        "Watching at 2.5x speed passively without pausing for retrieval",
        "Memorizing slide headings without testing concrete inputs",
        "Skipping foundational motivation to copy final boilerplates",
      ],
      correctIndex: 0,
      explanation:
        "Active reconstruction and prediction lock in deep architectural mental models far better than passive viewing.",
      timestampRef: anchorTimeLabel,
    },
    {
      id: `${lessonIdPrefix}-q2`,
      prompt: `When combining ${primaryTopic} with ${secondaryTopic} cleanly, which diagnostic habit prevents silent regressions?`,
      options: [
        "Verifying boundary inputs and assertions on a minimal test case before scaling",
        "Removing all error handling so execution appears clean",
        "Evaluating metrics solely on training examples",
        "Hardcoding one happy-path fixture",
      ],
      correctIndex: 0,
      explanation:
        "Tight verification on edge-case boundaries exposes subtle logical gaps before complexity compounds.",
      timestampRef: anchorTimeLabel,
    },
    {
      id: `${lessonIdPrefix}-q3`,
      prompt: `How does Veyskill verify readiness across multi-part sessions for "${lessonTitle}"?`,
      options: [
        "Completing the sequential session and clearing the comprehension checkpoint at >= 70%",
        "Clicking skip immediately at second zero",
        "Opening duplicate tabs simultaneously",
        "Paying an upgrade paywall fee",
      ],
      correctIndex: 0,
      explanation:
        "Every structured module checks sequential comprehension while keeping open learning accessible to everyone.",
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
    const playlistTitle = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : `YouTube Playlist (${listId})`;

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
          authorUrl: aUriMatch ? decodeXmlEntities(aUriMatch[1].trim()) : `https://www.youtube.com/playlist?list=${listId}`,
          thumbnailUrl: thumbMatch?.[1] ?? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        });
      }
    }

    return entries.length > 0 ? { playlistTitle, entries } : null;
  } catch {
    return null;
  }
}

function parseDescriptionTimestamps(description: string, totalSeconds: number): ParsedTimestamp[] {
  const lines = description.split(/\r?\n/);
  const found: ParsedTimestamp[] = [];
  const regex = /(?:^|\s)(\d{1,2}:)?(\d{1,2}):(\d{2})(?:\s+[-–—|•]?\s*|\s*[-–—|•]\s*)(.+)$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const match = line.match(regex);
    if (!match) continue;
    const hrs = match[1] ? Number.parseInt(match[1].replace(":", ""), 10) : 0;
    const mins = Number.parseInt(match[2], 10);
    const secs = Number.parseInt(match[3], 10);
    const seconds = hrs * 3600 + mins * 60 + secs;
    const cleanTitle = match[4].trim().replace(/^[-–—:|•\s]+/, "");
    if (
      Number.isFinite(seconds) &&
      seconds < Math.max(totalSeconds, 86400) &&
      cleanTitle.length >= 2
    ) {
      found.push({
        seconds,
        timeLabel: formatSeconds(seconds),
        title: cleanTitle.slice(0, 96),
      });
    }
  }

  // Deduplicate ascending timestamps
  const unique: ParsedTimestamp[] = [];
  let lastSec = -1;
  for (const item of found.sort((a, b) => a.seconds - b.seconds)) {
    if (item.seconds > lastSec) {
      unique.push(item);
      lastSec = item.seconds;
    }
  }
  return unique;
}

async function fetchCreatorAvatarUrl(
  channelUrl?: string,
  authorName?: string
): Promise<string | undefined> {
  const normalizedUrl = channelUrl?.trim().replace(/^http:\/\//i, "https://");
  if (normalizedUrl && normalizedUrl.includes("youtube.com/")) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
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
      // Fallback below if channel fetch timed out or blocked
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

async function fetchWatchVideoDetails(videoId: string): Promise<{
  lengthSeconds: number;
  description: string;
  watchHtml: string;
} | null> {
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
      };
    };
    const lengthSeconds = Number.parseInt(player.videoDetails?.lengthSeconds ?? "0", 10) || 0;
    const description = player.videoDetails?.shortDescription ?? "";
    return { lengthSeconds, description, watchHtml: html };
  } catch {
    return null;
  }
}

function buildSegmentedLongVideoLessons(
  slug: string,
  videoId: string,
  videoTitle: string,
  authorName: string,
  totalSeconds: number,
  description: string,
  skills: string[]
): Lesson[] {
  const timestamps = parseDescriptionTimestamps(description, totalSeconds);

  // Strategy A: Group real description chapters cleanly into 15-30 minute parts
  if (timestamps.length >= 4) {
    const groupedParts: {
      title: string;
      startSeconds: number;
      endSeconds: number;
      chapters: ChapterTimestamp[];
    }[] = [];

    let partChapters: ParsedTimestamp[] = [];
    let partStart = timestamps[0].seconds === 0 ? 0 : 0;

    for (let i = 0; i < timestamps.length; i++) {
      const curr = timestamps[i];
      partChapters.push(curr);
      const next = timestamps[i + 1];
      const nextSec = next ? next.seconds : totalSeconds;
      const span = nextSec - partStart;

      if ((span >= 15 * 60 && partChapters.length >= 2) || !next) {
        const titleHead = partChapters[0]?.title ?? "Core Concepts";
        groupedParts.push({
          title: `Part ${groupedParts.length + 1}: ${titleHead}`,
          startSeconds: partStart,
          endSeconds: next ? next.seconds : totalSeconds,
          chapters: partChapters.map((c) => ({
            label: c.title,
            timeLabel: c.timeLabel,
            seconds: c.seconds,
            takeaway: `Focus checkpoint for "${c.title}" inside ${videoTitle}.`,
          })),
        });
        partChapters = [];
        partStart = next ? next.seconds : totalSeconds;
      }
    }

    if (groupedParts.length >= 2) {
      return groupedParts.map((part, idx) => {
        const durMins = Math.max(5, Math.round((part.endSeconds - part.startSeconds) / 60));
        const id = `${slug}-part-${idx + 1}`;
        const anchor = formatSeconds(part.startSeconds);
        return {
          id,
          title: part.title,
          durationMinutes: durMins,
          youtubeId: videoId,
          startSeconds: part.startSeconds,
          endSeconds: part.endSeconds,
          summary: `Auto-structured segment ${idx + 1} of ${groupedParts.length} extracted from "${videoTitle}" (${authorName}). Auto-advances smoothly into the next episode upon completion.`,
          chapters: part.chapters.slice(0, 5),
          quiz: buildLessonQuiz(id, part.title, authorName, skills, anchor),
        };
      });
    }
  }

  // Strategy B: Partition unmarked long-form video into balanced ~20 minute sequential playlist parts
  const partCount = Math.min(12, Math.max(2, Math.round(totalSeconds / TARGET_SEGMENT_SECONDS)));
  const chunkSec = Math.floor(totalSeconds / partCount);

  const stageNames = [
    "Foundations & Mental Models",
    "Core Architecture & Syntax",
    "Building Interactive Components",
    "State, Data & Pipeline Flow",
    "Edge Cases & Reliability Patterns",
    "Applied Walkthrough & Synthesis",
  ];

  const lessons: Lesson[] = [];
  for (let i = 0; i < partCount; i++) {
    const startSec = i * chunkSec;
    const endSec = i === partCount - 1 ? totalSeconds : (i + 1) * chunkSec;
    const durMins = Math.max(10, Math.round((endSec - startSec) / 60));
    const stageLabel = stageNames[i % stageNames.length];
    const partTitle = `Part ${i + 1} of ${partCount}: ${stageLabel}`;
    const id = `${slug}-part-${i + 1}`;
    const anchor = formatSeconds(startSec);
    const midSec = startSec + Math.floor((endSec - startSec) / 2);

    lessons.push({
      id,
      title: partTitle,
      durationMinutes: durMins,
      youtubeId: videoId,
      startSeconds: startSec,
      endSeconds: endSec,
      summary: `Sequential ${durMins}-minute study segment (${anchor} – ${formatSeconds(
        endSec
      )}) generated automatically from "${videoTitle}" by ${authorName}.`,
      chapters: [
        {
          label: `${stageLabel} — Opening Concepts`,
          timeLabel: anchor,
          seconds: startSec,
          takeaway: `Establish goals for segment ${i + 1} starting at ${anchor}.`,
        },
        {
          label: `${stageLabel} — Deep Walkthrough`,
          timeLabel: formatSeconds(midSec),
          seconds: midSec,
          takeaway: `Synthesize examples before the automatic segment transition at ${formatSeconds(endSec)}.`,
        },
      ],
      quiz: buildLessonQuiz(id, partTitle, authorName, skills, anchor),
    });
  }
  return lessons;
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
      const sliced = sliceTranscriptForWindow(transcript, start, end);
      return {
        ...lesson,
        ...(sliced.length > 0 ? { transcriptSegments: sliced } : {}),
        defensePrompt: focusPair
          ? `Explain in your own words how "${lesson.title}" connects ${focusPair} and when edge-case failures occur.`
          : `Explain in your own words the core mechanism behind "${lesson.title}" and why boundary verification matters.`,
      };
    }),
  }));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ImportPayload;
    const rawUrl = body.url?.trim() ?? "";

    const { videoId, listId } = extractYoutubeIdentifiers(rawUrl);
    if (!videoId && !listId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter a valid public YouTube Playlist URL (youtube.com/playlist?list=...), Video URL (youtube.com/watch?v=...), or 11-character Video ID.",
        },
        { status: 400 }
      );
    }

    const cacheKey = `${listId ? `pl_${listId}` : `vid_${videoId}`}_${body.level ?? "default"}_${body.category ?? "auto"}`;
    const cached = await getCachedCourseImport(cacheKey);
    if (cached?.course?.slug) {
      return NextResponse.json({
        ok: true,
        importType: cached.importType,
        episodeCount: cached.episodeCount,
        moduleCount: cached.moduleCount,
        transcriptSegmentsCount: cached.transcriptSegments?.length ?? 0,
        course: cached.course,
        cached: true,
      });
    }

    // MODE 1: Full Public Playlist Import (?list=...)
    if (listId) {
      const playlist = await fetchPlaylistFromYoutube(listId);
      if (playlist && playlist.entries.length > 0) {
        const primary = playlist.entries[0];
        const authorName = primary.authorName || "YouTube Educator";
        const category = inferCategoryFromTitle(playlist.playlistTitle, body.category);
        const level: DifficultyLevel = body.level ?? "Beginner";
        const skills = buildSkillsFromTitle(playlist.playlistTitle, category.id);
        const slug = slugifyTitle(playlist.playlistTitle, listId);
        const canonicalUrl = `https://www.youtube.com/playlist?list=${listId}`;

        // Group playlist episodes into clean Modules (4 videos per module)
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
                ? "Core Playlist Foundations"
                : modIndex === 2
                ? "Applied Architectures & Patterns"
                : `Advanced Series (${modIndex})`
            }`,
            summary: `${chunk.length} sequential YouTube playlist lessons curated under "${playlist.playlistTitle}".`,
            lessons: chunk.map((entry, idx) => {
              const lessonId = `${modId}-l${idx + 1}`;
              return {
                id: lessonId,
                title: entry.title,
                durationMinutes: 25,
                youtubeId: entry.videoId,
                summary: `Episode ${i + idx + 1} of ${playlist.entries.length} in "${playlist.playlistTitle}" by ${entry.authorName}. Seamless auto-play with 3-second blur countdown advances cleanly to the next lecture.`,
                chapters: [
                  {
                    label: "Start of episode",
                    timeLabel: "00:00",
                    seconds: 0,
                    takeaway: `Core walkthrough and ideas covered inside "${entry.title}".`,
                  },
                ],
                quiz: buildLessonQuiz(lessonId, entry.title, entry.authorName, skills, "00:00"),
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
          playlist.playlistTitle,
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

        const totalMinutes = playlist.entries.length * 25;
        const course: Course = {
          slug,
          title: playlist.playlistTitle,
          subtitle: `Structured ${playlist.entries.length}-episode playlist course converted directly from ${authorName}'s YouTube series with auto-advancing playback, synced AI tutor, and comprehension quizzes.`,
          category: category.id,
          categoryLabel: category.label,
          instructor: authorName,
          creatorHandle: primary.authorUrl,
          creatorAvatarUrl,
          partnerBadge: `Playlist · ${playlist.entries.length} Lessons`,
          level,
          format: "Specialization Track",
          durationHours: Math.max(1, Math.round(totalMinutes / 60)),
          rating: 4.9,
          reviewCount: playlist.entries.length * 120,
          learnersCount: "Imported Playlist",
          thumbnailUrl: primary.thumbnailUrl,
          primaryYoutubeId: primary.videoId,
          skills: groundedSkills,
          outcomes: [
            `Complete all ${playlist.entries.length} sequential lectures from "${playlist.playlistTitle}" cleanly without algorithmic distractions`,
            "Reinforce each module with AI Study Tutor explanations, checkpoint quizzes, and concept defenses",
          ],
          prerequisites: ["Self-paced — auto-advances smoothly across the entire playlist"],
          verifiedYoutubeUrl: canonicalUrl,
          isCustomImported: true,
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
        void Promise.allSettled([
          saveCachedCourseImport(cacheKey, {
            sourceId: cacheKey,
            importType: "playlist",
            episodeCount: playlist.entries.length,
            moduleCount: groundedModules.length,
            transcriptSegments: primaryTranscript,
            course,
            updatedAt: new Date().toISOString(),
          }),
          saveCloudCourse(course),
        ]);

        return NextResponse.json(responsePayload);
      }

      if (!videoId) {
        return NextResponse.json(
          {
            ok: false,
            error: `Could not read public playlist "${listId}". Ensure the playlist is public (not private/unlisted feed-disabled) or paste one of its video links.`,
          },
          { status: 422 }
        );
      }
    }

    // MODE 2: Single Video (Auto-splits long lectures >= 35m into multi-part playlist modules)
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
          error: `YouTube could not return metadata for video "${activeVideoId}" (status ${oembedRes.status}). Verify the video is public and embeddable.`,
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

    const title = oembed.title?.trim() || `YouTube Course (${activeVideoId})`;
    const authorName = oembed.author_name?.trim() || "YouTube Educator";
    const category = inferCategoryFromTitle(title, body.category);
    const level: DifficultyLevel = body.level ?? "Beginner";
    const skills = buildSkillsFromTitle(title, category.id);
    const slug = slugifyTitle(title, activeVideoId);

    const totalSeconds = watchDetails?.lengthSeconds ?? 0;
    const isLongFormat = totalSeconds >= LONG_VIDEO_THRESHOLD_SECONDS;

    let modules: Module[];
    let episodeCount = 1;
    let importType: "long-video-playlist" | "single-video" = "single-video";

    if (isLongFormat) {
      importType = "long-video-playlist";
      const splitLessons = buildSegmentedLongVideoLessons(
        slug,
        activeVideoId,
        title,
        authorName,
        totalSeconds,
        watchDetails?.description ?? "",
        skills
      );
      episodeCount = splitLessons.length;

      // Group segmented parts into clean Modules of up to 4 lessons
      modules = [];
      for (let i = 0; i < splitLessons.length; i += 4) {
        const chunk = splitLessons.slice(i, i + 4);
        const mNum = modules.length + 1;
        modules.push({
          id: `${slug}-m${mNum}`,
          title: `Module ${mNum}: ${chunk[0]?.title.replace(/^Part \d+(?: of \d+)?:\s*/, "") ?? "Core Study"}`,
          summary: `Auto-generated playlist module (${chunk.length} timed segments from this ${Math.round(
            totalSeconds / 60
          )}-minute lecture).`,
          lessons: chunk,
        });
      }
    } else {
      const lessonId = `${slug}-l1`;
      modules = [
        {
          id: `${slug}-m1`,
          title: "Module 1: Core Lecture Breakdown & Active Mastery",
          summary: `Verified lecture by ${authorName} paired with chapter checkpoints and comprehension verification.`,
          lessons: [
            {
              id: lessonId,
              title,
              durationMinutes: totalSeconds > 0 ? Math.max(5, Math.round(totalSeconds / 60)) : 25,
              youtubeId: activeVideoId,
              summary: `Full embedded lecture from ${authorName}. Use the AI Tutor panel anytime to simplify concepts or test yourself before taking the mastery quiz.`,
              chapters: [
                {
                  label: "Foundations & problem framing",
                  timeLabel: "00:00",
                  seconds: 0,
                  takeaway: `Establish why ${skills[0] ?? "this topic"} matters before diving into mechanics.`,
                },
              ],
              quiz: buildLessonQuiz(lessonId, title, authorName, skills, "00:00"),
            },
          ],
        },
      ];
    }

    const totalHours =
      totalSeconds > 0 ? Math.max(1, Math.round((totalSeconds / 3600) * 10) / 10) : 1;

    const [creatorAvatarUrl, transcript] = await Promise.all([
      fetchCreatorAvatarUrl(oembed.author_url, authorName),
      fetchYoutubeTranscript(activeVideoId, watchDetails?.watchHtml),
    ]);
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

    const course: Course = {
      slug,
      title,
      subtitle: isLongFormat
        ? `Long-form ${totalHours}-hour lecture automatically split into ${episodeCount} sequential playlist lessons with 3-second transitions, AI Study Tutor support, and graded quizzes.`
        : `Structured course converted from ${authorName}'s YouTube lecture with AI Study Tutor guidance and comprehension checkpoints.`,
      category: category.id,
      categoryLabel: category.label,
      instructor: authorName,
      creatorHandle: oembed.author_url ?? canonicalWatchUrl,
      creatorAvatarUrl,
      partnerBadge: isLongFormat
        ? `Auto-Playlist · ${episodeCount} Parts`
        : "YouTube Structured Track",
      level,
      format: isLongFormat ? "Full Course" : "Deep Dive Lecture",
      durationHours: Math.max(1, Math.round(totalHours)),
      rating: 4.9,
      reviewCount: 1,
      learnersCount: isLongFormat ? `${episodeCount}-Part Track` : "Focused Track",
      thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${activeVideoId}/hqdefault.jpg`,
      primaryYoutubeId: activeVideoId,
      skills: enrichedSkills,
      outcomes: [
        `Master "${title}" step-by-step across structured checkpoints`,
        "Use AI Study Tutor transcript clarification without leaving the flow",
        "Validate understanding via graded quizzes and Concept Defense",
      ],
      prerequisites: ["Follow sequentially — player auto-advances between parts cleanly"],
      verifiedYoutubeUrl: canonicalWatchUrl,
      isCustomImported: true,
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
    void Promise.allSettled([
      saveCachedCourseImport(cacheKey, {
        sourceId: cacheKey,
        importType,
        episodeCount,
        moduleCount: groundedModules.length,
        transcriptSegments: transcript,
        course,
        updatedAt: new Date().toISOString(),
      }),
      saveCloudCourse(course),
    ]);

    return NextResponse.json(singleResponse);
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
