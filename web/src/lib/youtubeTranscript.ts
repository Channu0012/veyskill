import type { TranscriptSegment } from "@/lib/types";

const STOP_WORDS = new Set([
  "about", "after", "again", "against", "almost", "already", "also", "always",
  "among", "another", "answer", "around", "because", "become", "before", "being",
  "below", "between", "both", "build", "building", "cannot", "chapter", "could",
  "course", "create", "doing", "during", "each", "either", "enough", "every",
  "example", "first", "found", "going", "great", "having", "hence", "here",
  "however", "important", "inside", "into", "just", "know", "large", "learn",
  "lecture", "lesson", "like", "little", "look", "make", "many", "might", "more",
  "most", "much", "must", "need", "never", "next", "number", "only", "order",
  "other", "over", "part", "people", "place", "point", "probably", "really",
  "right", "said", "same", "section", "several", "should", "shown", "since",
  "single", "small", "some", "something", "start", "still", "such", "sure",
  "system", "take", "talk", "talking", "than", "that", "their", "them", "then",
  "there", "these", "they", "thing", "things", "think", "this", "those", "though",
  "three", "through", "time", "today", "together", "understand", "using", "very",
  "video", "want", "watch", "water", "ways", "well", "were", "what", "when",
  "where", "which", "while", "will", "with", "within", "without", "work",
  "working", "would", "write", "your", "yourself",
]);

function decodeEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatSecondsLabel(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

interface RawCaptionTrack {
  baseUrl?: string;
  languageCode?: string;
  kind?: string;
}

export async function fetchYoutubeTranscript(
  videoId: string,
  existingHtml?: string
): Promise<TranscriptSegment[]> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return [];

  try {
    let html = existingHtml;
    if (!html) {
      const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
        cache: "no-store",
      });
      if (!watchRes.ok) return [];
      html = await watchRes.text();
    }

    const trackMatch = html.match(/"captionTracks"\s*:\s*(\[[\s\S]*?\])\s*,\s*"/);
    if (!trackMatch) return [];

    let tracks: RawCaptionTrack[] = [];
    try {
      tracks = JSON.parse(trackMatch[1]) as RawCaptionTrack[];
    } catch {
      return [];
    }
    if (!Array.isArray(tracks) || tracks.length === 0) return [];

    // Prefer manual English -> auto English -> first track
    const preferred =
      tracks.find((t) => t.languageCode?.startsWith("en") && t.kind !== "asr") ||
      tracks.find((t) => t.languageCode?.startsWith("en")) ||
      tracks[0];

    if (!preferred?.baseUrl) return [];

    const jsonUrl = preferred.baseUrl.includes("fmt=")
      ? preferred.baseUrl
      : `${preferred.baseUrl}&fmt=json3`;

    const capRes = await fetch(jsonUrl, { cache: "no-store" });
    if (!capRes.ok) return [];
    const capText = await capRes.text();

    const segments: TranscriptSegment[] = [];

    if (capText.trim().startsWith("{")) {
      try {
        const json = JSON.parse(capText) as {
          events?: {
            tStartMs?: number;
            dDurationMs?: number;
            segs?: { utf8?: string }[];
          }[];
        };
        for (const ev of json.events ?? []) {
          if (!ev.segs || typeof ev.tStartMs !== "number") continue;
          const text = decodeEntities(ev.segs.map((s) => s.utf8 ?? "").join(""));
          if (!text || text === "[Music]") continue;
          const startSeconds = Math.floor(ev.tStartMs / 1000);
          const durationSeconds = Math.max(2, Math.round((ev.dDurationMs ?? 4000) / 1000));
          segments.push({
            startSeconds,
            durationSeconds,
            timeLabel: formatSecondsLabel(startSeconds),
            text,
          });
        }
      } catch {
        // Fallback to XML parsing below if JSON parse failed
      }
    }

    if (segments.length === 0) {
      const xmlMatches = capText.matchAll(
        /<text\s+start="([\d.]+)"(?:\s+dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g
      );
      for (const m of xmlMatches) {
        const startSeconds = Math.floor(parseFloat(m[1] || "0"));
        const durationSeconds = Math.max(2, Math.round(parseFloat(m[2] || "4")));
        const text = decodeEntities(m[3] || "");
        if (!text) continue;
        segments.push({
          startSeconds,
          durationSeconds,
          timeLabel: formatSecondsLabel(startSeconds),
          text,
        });
      }
    }

    return mergeShortSegments(segments, 400);
  } catch {
    return [];
  }
}

function mergeShortSegments(
  input: TranscriptSegment[],
  maxItems: number
): TranscriptSegment[] {
  if (input.length === 0) return [];
  const merged: TranscriptSegment[] = [];
  let current = { ...input[0] };

  for (let i = 1; i < input.length; i++) {
    const item = input[i];
    const gap = item.startSeconds - current.startSeconds;
    if (gap < 22 && current.text.length < 220) {
      current = {
        ...current,
        durationSeconds: Math.max(current.durationSeconds, item.startSeconds - current.startSeconds + item.durationSeconds),
        text: `${current.text} ${item.text}`.trim(),
      };
    } else {
      merged.push(current);
      current = { ...item };
    }
  }
  merged.push(current);

  if (merged.length <= maxItems) return merged;
  const stride = Math.ceil(merged.length / maxItems);
  return merged.filter((_, idx) => idx % stride === 0).slice(0, maxItems);
}

export function sliceTranscriptForWindow(
  segments: TranscriptSegment[],
  startSec: number,
  endSec?: number
): TranscriptSegment[] {
  if (segments.length === 0) return [];
  const upper = endSec ?? startSec + 600;
  const matched = segments.filter(
    (s) => s.startSeconds >= startSec - 5 && s.startSeconds <= upper
  );
  if (matched.length > 0) return matched.slice(0, 12);
  return segments.slice(0, 8);
}

export function extractTranscriptKeyConcepts(
  segments: TranscriptSegment[],
  fallbackTopic: string,
  limit = 8
): string[] {
  if (segments.length === 0) {
    return fallbackTopic
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
      .slice(0, limit);
  }

  const freq = new Map<string, number>();
  for (const seg of segments) {
    const tokens = seg.text.toLowerCase().split(/[^a-z0-9-]+/);
    for (const token of tokens) {
      if (token.length < 4 || /^\d+$/.test(token) || STOP_WORDS.has(token)) continue;
      freq.set(token, (freq.get(token) ?? 0) + 1);
    }
  }

  const sorted = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);

  return sorted.length > 0 ? sorted : ["architecture", "implementation", "verification"];
}
