export interface LongVideoChapterMarker {
  title: string;
  startSeconds: number;
  endSeconds: number;
}

export interface LongVideoPartDraft {
  id: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  subChapters?: { title: string; startSeconds: number }[];
}

export type ChapterSourceKind =
  | "youtube-chapters"
  | "description-timestamps"
  | "transcript-topics"
  | "even-slices";

export function formatSecondsCompact(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatDurationBadge(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.round((safe % 3600) / 60);
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${Math.max(1, mins)}m`;
}

export function formatTotalMinutesExact(totalMinutes?: number, fallbackHours = 1): string {
  if (typeof totalMinutes === "number" && totalMinutes > 0) {
    const hrs = Math.floor(totalMinutes / 60);
    const mins = Math.round(totalMinutes % 60);
    if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h`;
    return `${Math.max(1, mins)}m`;
  }
  return `${Math.max(0.5, fallbackHours)}h`;
}

/**
 * Balanced Coursera-style module grouping that never leaves a lonely 1-lesson trailing module.
 */
export function groupCountBalanced(totalItems: number, targetPerModule = 4): number[] {
  if (totalItems <= 0) return [];
  if (totalItems <= targetPerModule + 1) return [totalItems];
  const moduleCount = Math.max(2, Math.round(totalItems / targetPerModule));
  const base = Math.floor(totalItems / moduleCount);
  const remainder = totalItems % moduleCount;
  const sizes: number[] = [];
  for (let i = 0; i < moduleCount; i += 1) {
    sizes.push(base + (i < remainder ? 1 : 0));
  }
  return sizes;
}

export function parseTimeInputToSeconds(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\[|\]$/g, "");
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const num = Number.parseInt(cleaned, 10);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }
  const parts = cleaned.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  if (parts.some((p) => !/^\d{1,2}$/.test(p))) return null;

  const nums = parts.map((p) => Number.parseInt(p, 10));
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

function cleanChapterTitle(raw: string): string {
  return raw
    .replace(/^[\s\-–—:|•·▸►▶*#]+/, "")
    .replace(/[\s\-–—:|•·]+$/, "")
    .replace(/^\d{1,2}[.)]\s+(?=[A-Za-z])/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);
}

function normalizeMarkerList(
  raw: { startSeconds: number; title: string }[],
  totalSeconds: number
): LongVideoChapterMarker[] {
  const upper = Math.max(totalSeconds, 60);
  const sorted = raw
    .map((item) => ({
      startSeconds: Math.max(0, Math.floor(item.startSeconds)),
      title: cleanChapterTitle(item.title),
    }))
    .filter((item) => item.title.length >= 2 && item.startSeconds < upper - 15)
    .sort((a, b) => a.startSeconds - b.startSeconds);

  const unique: { startSeconds: number; title: string }[] = [];
  for (const item of sorted) {
    const prev = unique[unique.length - 1];
    if (prev && Math.abs(item.startSeconds - prev.startSeconds) < 10) {
      if (item.title.length > prev.title.length) {
        unique[unique.length - 1] = item;
      }
      continue;
    }
    unique.push(item);
  }

  if (unique.length === 0) return [];

  // Preserve opening segment if creator's first timestamp starts past 25s
  if (unique[0].startSeconds > 25) {
    unique.unshift({ startSeconds: 0, title: "Opening & Introduction" });
  } else if (unique[0].startSeconds > 0 && unique[0].startSeconds <= 25) {
    unique[0].startSeconds = 0;
  }

  return unique.map((item, idx) => ({
    title: item.title,
    startSeconds: item.startSeconds,
    endSeconds: idx < unique.length - 1 ? unique[idx + 1].startSeconds : upper,
  }));
}

function extractTextField(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const rec = node as Record<string, unknown>;
  if (typeof rec.simpleText === "string") return rec.simpleText;
  if (Array.isArray(rec.runs)) {
    return rec.runs
      .map((r) => (r && typeof r === "object" ? String((r as Record<string, unknown>).text ?? "") : ""))
      .join("");
  }
  return "";
}

/**
 * Layer 1: Extract official YouTube Studio / auto-generated chapters from ytInitialData.
 */
export function extractChaptersFromWatchHtml(
  watchHtml: string,
  totalSeconds: number
): LongVideoChapterMarker[] {
  const markers: { startSeconds: number; title: string }[] = [];

  try {
    const dataMatch =
      watchHtml.match(/var ytInitialData = (\{[\s\S]+?\});\s*<\/script>/) ??
      watchHtml.match(/window\["ytInitialData"\] = (\{[\s\S]+?\});/);
    if (!dataMatch) return [];

    const initialData = JSON.parse(dataMatch[1]) as unknown;
    const stack: unknown[] = [initialData];
    let visited = 0;

    while (stack.length > 0 && visited < 40000) {
      const curr = stack.pop();
      visited += 1;
      if (!curr || typeof curr !== "object") continue;

      if (Array.isArray(curr)) {
        for (let i = 0; i < curr.length; i++) stack.push(curr[i]);
        continue;
      }

      const rec = curr as Record<string, unknown>;

      // YouTube chapterRenderer inside playerBar
      if (rec.chapterRenderer && typeof rec.chapterRenderer === "object") {
        const ch = rec.chapterRenderer as Record<string, unknown>;
        const title = extractTextField(ch.title);
        const startMs = Number(ch.timeRangeStartMillis);
        if (title && Number.isFinite(startMs) && startMs >= 0) {
          markers.push({ startSeconds: Math.floor(startMs / 1000), title });
        }
      }

      // YouTube macroMarkersListItemRenderer inside engagement panel
      if (rec.macroMarkersListItemRenderer && typeof rec.macroMarkersListItemRenderer === "object") {
        const mm = rec.macroMarkersListItemRenderer as Record<string, unknown>;
        const title = extractTextField(mm.title);
        const timeText = extractTextField(mm.timeDescription);
        const timeSec = parseTimeInputToSeconds(timeText);
        if (title && timeSec !== null) {
          markers.push({ startSeconds: timeSec, title });
        }
      }

      for (const value of Object.values(rec)) {
        if (value && typeof value === "object") {
          stack.push(value);
        }
      }
    }
  } catch {
    return [];
  }

  return normalizeMarkerList(markers, totalSeconds);
}

/**
 * Layer 2: Multi-pattern description timestamp parser covering leading, bracketed, numbered, and trailing timestamps.
 */
export function parseDescriptionChapters(
  description: string,
  totalSeconds: number
): LongVideoChapterMarker[] {
  const lines = description.split(/\r?\n/);
  const found: { startSeconds: number; title: string }[] = [];

  const leadingRegex =
    /^(?:[-•·▸►▶*]\s*|\d{1,2}[.)]\s*)?[\[(]?(\d{1,2}:)?(\d{1,2}):(\d{2})[\])]?\s*(?:[-–—:|•·]\s*|\s+)(.+)$/;
  const trailingRegex =
    /^(.{3,90}?)\s*(?:[-–—:|•·]\s*|[\[(]\s*)(\d{1,2}:)?(\d{1,2}):(\d{2})\s*[\])]?$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.length > 160) continue;

    const lead = line.match(leadingRegex);
    if (lead) {
      const hrs = lead[1] ? Number.parseInt(lead[1].replace(":", ""), 10) : 0;
      const mins = Number.parseInt(lead[2], 10);
      const secs = Number.parseInt(lead[3], 10);
      const title = cleanChapterTitle(lead[4]);
      if (mins < 60 && secs < 60 && title.length >= 2) {
        found.push({ startSeconds: hrs * 3600 + mins * 60 + secs, title });
      }
      continue;
    }

    const trail = line.match(trailingRegex);
    if (trail && !/https?:\/\//i.test(trail[1])) {
      const hrs = trail[2] ? Number.parseInt(trail[2].replace(":", ""), 10) : 0;
      const mins = Number.parseInt(trail[3], 10);
      const secs = Number.parseInt(trail[4], 10);
      const title = cleanChapterTitle(trail[1]);
      if (mins < 60 && secs < 60 && title.length >= 3 && /[A-Za-z]/.test(title)) {
        found.push({ startSeconds: hrs * 3600 + mins * 60 + secs, title });
      }
    }
  }

  return normalizeMarkerList(found, totalSeconds);
}

/**
 * Group or slice real chapter markers or duration cleanly into balanced study parts.
 * Safe to run on both server and client for instant 0ms preset switching.
 */
export function buildPartsFromMarkers(
  totalSeconds: number,
  markers: LongVideoChapterMarker[],
  mode: "official" | "15" | "25" | "45",
  fallbackPrefix = "Lesson"
): LongVideoPartDraft[] {
  const safeTotal = Math.max(60, Math.floor(totalSeconds));

  if (mode === "official" && markers.length >= 2) {
    // If <= 18 official chapters, keep every chapter 1:1 for razor-sharp fidelity.
    if (markers.length <= 18) {
      return markers.map((m, idx) => ({
        id: `part-${idx + 1}-${m.startSeconds}`,
        title: m.title,
        startSeconds: m.startSeconds,
        endSeconds: m.endSeconds,
        subChapters: [{ title: m.title, startSeconds: m.startSeconds }],
      }));
    }
    // If > 18 tiny chapters (e.g., 45 micro-markers), group smoothly to ~15m chunks keeping sub-chapters intact.
    return groupMarkersToTargetMinutes(markers, safeTotal, 15);
  }

  const targetMinutes = mode === "official" ? 25 : Number(mode);
  if (markers.length >= 3) {
    return groupMarkersToTargetMinutes(markers, safeTotal, targetMinutes);
  }

  // No markers available: split cleanly into target-minute sections.
  const targetSec = Math.max(8 * 60, targetMinutes * 60);
  const count = Math.min(20, Math.max(2, Math.round(safeTotal / targetSec)));
  const chunkSec = Math.floor(safeTotal / count);
  const parts: LongVideoPartDraft[] = [];

  for (let i = 0; i < count; i++) {
    const start = i * chunkSec;
    const end = i === count - 1 ? safeTotal : (i + 1) * chunkSec;
    const markerInside = markers.find((m) => m.startSeconds >= start && m.startSeconds < end);
    parts.push({
      id: `part-${i + 1}-${start}`,
      title: markerInside
        ? markerInside.title
        : `${fallbackPrefix} ${i + 1} (${formatSecondsCompact(start)}–${formatSecondsCompact(end)})`,
      startSeconds: start,
      endSeconds: end,
      subChapters: markers
        .filter((m) => m.startSeconds >= start && m.startSeconds < end)
        .map((m) => ({ title: m.title, startSeconds: m.startSeconds })),
    });
  }
  return parts;
}

function groupMarkersToTargetMinutes(
  markers: LongVideoChapterMarker[],
  totalSeconds: number,
  targetMinutes: number
): LongVideoPartDraft[] {
  const minSpan = Math.max(4 * 60, Math.floor(targetMinutes * 60 * 0.72));
  const grouped: LongVideoPartDraft[] = [];
  let bucket: LongVideoChapterMarker[] = [];
  let bucketStart = markers[0]?.startSeconds ?? 0;

  for (let i = 0; i < markers.length; i++) {
    const curr = markers[i];
    bucket.push(curr);
    const next = markers[i + 1];
    const nextSec = next ? next.startSeconds : totalSeconds;
    const span = nextSec - bucketStart;

    if (span >= minSpan || !next) {
      const leadTitle = bucket[0]?.title ?? `Lesson ${grouped.length + 1}`;
      grouped.push({
        id: `part-${grouped.length + 1}-${bucketStart}`,
        title: leadTitle,
        startSeconds: bucketStart,
        endSeconds: next ? next.startSeconds : totalSeconds,
        subChapters: bucket.map((b) => ({ title: b.title, startSeconds: b.startSeconds })),
      });
      bucket = [];
      bucketStart = next ? next.startSeconds : totalSeconds;
    }
  }

  return grouped.length > 0
    ? grouped
    : [
        {
          id: "part-1-0",
          title: markers[0]?.title ?? "Full Lecture",
          startSeconds: 0,
          endSeconds: totalSeconds,
        },
      ];
}

/**
 * Re-normalize contiguous [startSeconds, endSeconds] boundaries after user edits/adds/deletes/merges.
 */
export function normalizePartBoundaries(
  drafts: LongVideoPartDraft[],
  totalSeconds: number
): LongVideoPartDraft[] {
  const safeTotal = Math.max(60, Math.floor(totalSeconds));
  const cleaned = drafts
    .map((d, idx) => ({
      ...d,
      title: d.title.trim() || `Lesson ${idx + 1}`,
      startSeconds: Math.max(0, Math.min(safeTotal - 20, Math.floor(d.startSeconds))),
    }))
    .sort((a, b) => a.startSeconds - b.startSeconds);

  const unique: LongVideoPartDraft[] = [];
  for (const item of cleaned) {
    const prev = unique[unique.length - 1];
    if (prev && item.startSeconds - prev.startSeconds < 20) continue;
    unique.push(item);
  }

  if (unique.length === 0) {
    return [
      {
        id: "part-1-0",
        title: "Full Lecture",
        startSeconds: 0,
        endSeconds: safeTotal,
      },
    ];
  }

  unique[0] = { ...unique[0], startSeconds: 0 };

  return unique.map((item, idx) => ({
    ...item,
    endSeconds: idx < unique.length - 1 ? unique[idx + 1].startSeconds : safeTotal,
  }));
}
