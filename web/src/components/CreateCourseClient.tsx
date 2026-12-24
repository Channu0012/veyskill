"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  ImagePlus,
  Layers,
  ListVideo,
  Loader2,
  Play,
  Plus,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AutoDetectedMetaStrip } from "@/components/AutoDetectedMetaStrip";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import {
  BatchOverlapInfoBanner,
  DuplicateCourseCard,
} from "@/components/DuplicateCourseCard";
import {
  LongVideoSplitter,
  type InspectedLongVideo,
} from "@/components/LongVideoSplitter";
import { getAllLessonsCount } from "@/data/courses";
import { resolveCourseCreators } from "@/data/creators";
import { triggerCompanionEvent } from "@/lib/activity";
import {
  extractYoutubeIdentifiers,
  extractYoutubeIdsFromBulkText,
  type DuplicateCourseSummary,
} from "@/lib/courseDedupe";
import { SUPPORTED_COURSE_LANGUAGES } from "@/lib/languageDetect";
import { deleteCustomCourse, getCustomCourses, saveCustomCourse } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import {
  buildPartsFromMarkers,
  formatDurationBadge,
  formatSecondsCompact,
  formatTotalMinutesExact,
  normalizePartBoundaries,
  type LongVideoPartDraft,
} from "@/lib/youtubeLongSplitter";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

type BuilderMode = "playlist" | "long-video" | "multi-creator";

interface InspectedBatchVideo {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  durationMinutes: number;
  durationSeconds?: number;
  language?: string;
  languageCode?: string;
  category?: CategoryId;
  categoryLabel?: string;
  level?: DifficultyLevel;
  eduScore?: number;
  certificateFitScore?: number;
  matchedKeywords?: string[];
  standaloneMatch?: DuplicateCourseSummary;
}

interface InspectedPlaylist {
  listId: string;
  title: string;
  certificateTitle?: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  episodeCount: number;
  totalMinutes: number;
  estimatedHours: number;
  durationSource?: string;
  language: string;
  languageCode: string;
  category: CategoryId;
  categoryLabel: string;
  level: DifficultyLevel;
  eduScore?: number;
  certificateFitScore?: number;
  matchedKeywords?: string[];
  skippedNonEduCount?: number;
  skippedNonEduTitles?: string[];
  entries: {
    videoId: string;
    title: string;
    authorName: string;
    thumbnailUrl: string;
    durationMinutes?: number;
    durationSeconds?: number;
  }[];
}

interface EnrichedLongVideo extends InspectedLongVideo {
  certificateTitle?: string;
  durationSource?: string;
  language?: string;
  languageCode?: string;
  category?: CategoryId;
  categoryLabel?: string;
  level?: DifficultyLevel;
  eduScore?: number;
  certificateFitScore?: number;
  matchedKeywords?: string[];
}

const MAX_BATCH_VIDEOS = 30;

const BUILD_STAGES = [
  "Checking duplicates and verifying YouTube metadata...",
  "Structuring modules, timestamps, language, and caption windows...",
  "Generating checkpoints and publishing your course...",
];

async function resizeCoverImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const targetW = 960;
        const targetH = 540;
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(img, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function CreateCourseInner({ initialUrl }: { initialUrl: string }) {
  const rev = useStorageRevision();
  const initialMode: BuilderMode =
    initialUrl && !initialUrl.includes("list=") ? "long-video" : "playlist";

  const [mode, setMode] = useState<BuilderMode>(initialMode);
  const [autoSwitchNotice, setAutoSwitchNotice] = useState<string | null>(null);

  // Playlist state
  const [playlistUrl, setPlaylistUrl] = useState(
    initialMode === "playlist" ? initialUrl : ""
  );
  const [inspectedPlaylist, setInspectedPlaylist] = useState<InspectedPlaylist | null>(null);
  const [inspectingPlaylist, setInspectingPlaylist] = useState(false);

  // Long Lecture Split state
  const [longUrl, setLongUrl] = useState(
    initialMode === "long-video" ? initialUrl : ""
  );
  const [inspectedLong, setInspectedLong] = useState<EnrichedLongVideo | null>(null);
  const [longParts, setLongParts] = useState<LongVideoPartDraft[]>([]);
  const [groupIntoModules, setGroupIntoModules] = useState(true);
  const [inspectingLong, setInspectingLong] = useState(false);
  const [inBatchOverlap, setInBatchOverlap] = useState<DuplicateCourseSummary[]>([]);

  // Multi-Creator Batch state (ONLY mode with custom thumbnail picker!)
  const [batchInputUrl, setBatchInputUrl] = useState("");
  const [batchVideos, setBatchVideos] = useState<InspectedBatchVideo[]>([]);
  const [inspectingBatch, setInspectingBatch] = useState(false);
  const [batchCoverUrl, setBatchCoverUrl] = useState("");
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // Shared optional overrides (default "" => strictly auto-detected from YouTube!)
  const [customTitle, setCustomTitle] = useState("");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [level, setLevel] = useState<DifficultyLevel | "">("");
  const [languageCode, setLanguageCode] = useState<string>("");

  // Duplicate, Error & Blocked states
  const [duplicateCourse, setDuplicateCourse] = useState<DuplicateCourseSummary | null>(null);
  const [duplicateHeadline, setDuplicateHeadline] = useState<string>("Already on Veyskill");
  const [blockedMeta, setBlockedMeta] = useState<{
    contentType: string;
    reason: string;
    offendingTitle?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Build & Delete status
  const [loading, setLoading] = useState(false);
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [importMeta, setImportMeta] = useState<{
    importType?: string;
    episodeCount?: number;
    moduleCount?: number;
    creatorCount?: number;
    totalMinutes?: number;
    language?: string;
    skippedNonEduCount?: number;
  } | null>(null);
  const [createdCourse, setCreatedCourse] = useState<Course | null>(null);

  // AbortController refs prevent stale auto-fetch responses overwriting new pastes
  const playlistAbortRef = useRef<AbortController | null>(null);
  const longAbortRef = useRef<AbortController | null>(null);
  const lastFetchedPlaylistRef = useRef<string>("");
  const lastFetchedLongRef = useRef<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const savedCustomCourses = rev >= 0 ? getCustomCourses() : [];
  const createdCreators = createdCourse ? resolveCourseCreators(createdCourse) : [];

  const clearFeedback = useCallback(() => {
    setError(null);
    setBlockedMeta(null);
    setDuplicateCourse(null);
    setInBatchOverlap([]);
  }, []);

  const handleApiErrorResponse = useCallback(
    (
      data: {
        code?: string;
        error?: string;
        existingCourse?: DuplicateCourseSummary;
        eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
      },
      fallback: string
    ) => {
      if (data.code === "DUPLICATE_COURSE" && data.existingCourse) {
        setDuplicateHeadline("Already on Veyskill");
        setDuplicateCourse(data.existingCourse);
        setBlockedMeta(null);
        setError(null);
        return;
      }
      if (data.code === "NON_EDUCATIONAL_CONTENT" && data.eduGate) {
        setBlockedMeta({
          contentType: data.eduGate.contentType || "non-educational",
          reason: data.eduGate.reason || data.error || fallback,
          offendingTitle: data.eduGate.offendingTitle,
        });
        setDuplicateCourse(null);
        setError(null);
        return;
      }
      setBlockedMeta(null);
      setError(data.error || fallback);
    },
    []
  );

  const uniqueBatchCreators = useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl?: string }>();
    for (const v of batchVideos) {
      const key = v.authorName.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: v.authorName.trim(), avatarUrl: v.authorAvatarUrl });
      }
    }
    return Array.from(map.values());
  }, [batchVideos]);

  const batchSummaryStats = useMemo(() => {
    const totalMinutes = batchVideos.reduce((s, v) => s + (v.durationMinutes || 0), 0);
    const langCounts = new Map<string, { label: string; code: string; count: number }>();
    for (const v of batchVideos) {
      if (v.languageCode && v.language) {
        const cur = langCounts.get(v.languageCode);
        if (cur) cur.count += 1;
        else langCounts.set(v.languageCode, { label: v.language, code: v.languageCode, count: 1 });
      }
    }
    const topLang = Array.from(langCounts.values()).sort((a, b) => b.count - a.count)[0];
    const lead = batchVideos[0];
    const avgEdu =
      batchVideos.length > 0
        ? Math.round(
            batchVideos.reduce((s, v) => s + (v.certificateFitScore ?? v.eduScore ?? 75), 0) /
              batchVideos.length
          )
        : undefined;
    return {
      totalMinutes,
      durationHours: Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10),
      language: topLang?.label ?? "English",
      languageCode: topLang?.code ?? "en",
      categoryLabel: lead?.categoryLabel ?? "Software Engineering",
      level: lead?.level ?? "Beginner",
      eduScore: avgEdu,
    };
  }, [batchVideos]);

  // === Inspect Playlist (with race guard & O(1) duplicate detection) ===
  const handleInspectPlaylist = useCallback(
    async (overrideUrl?: string) => {
      const candidate = (overrideUrl ?? playlistUrl).trim();
      if (!candidate) return;

      const { listId, videoId } = extractYoutubeIdentifiers(candidate);
      if (!listId && videoId) {
        // Smart auto-switch to Long Split when user pastes a single video link
        setMode("long-video");
        setLongUrl(candidate);
        setAutoSwitchNotice("Detected a single YouTube lecture — switched to Long Lecture Split.");
        setTimeout(() => setAutoSwitchNotice(null), 4500);
        return;
      }
      if (!listId) {
        setError("Paste a public YouTube playlist link containing ?list=...");
        return;
      }

      playlistAbortRef.current?.abort();
      const ctrl = new AbortController();
      playlistAbortRef.current = ctrl;
      lastFetchedPlaylistRef.current = listId;

      clearFeedback();
      setInspectedPlaylist(null);
      setCreatedCourse(null);
      setInspectingPlaylist(true);

      try {
        const res = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({ action: "inspect-playlist", url: candidate }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          duplicate?: DuplicateCourseSummary;
          playlist?: InspectedPlaylist;
          error?: string;
          eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
        };
        if (ctrl.signal.aborted) return;

        if (data.duplicate) {
          setDuplicateHeadline("This playlist is already on Veyskill");
          setDuplicateCourse(data.duplicate);
          return;
        }
        if (!res.ok || !data.playlist) {
          handleApiErrorResponse(data, "Could not load that playlist. Make sure it is public.");
          return;
        }
        setInspectedPlaylist(data.playlist);
        setCustomTitle("");
        setCategory("");
        setLevel("");
        setLanguageCode("");
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError("Network issue checking that playlist link. Please retry.");
      } finally {
        if (!ctrl.signal.aborted) setInspectingPlaylist(false);
      }
    },
    [playlistUrl, clearFeedback, handleApiErrorResponse]
  );

  // === Inspect Long Lecture (with race guard & standalone-vs-batch rule) ===
  const handleInspectLongVideo = useCallback(
    async (overrideUrl?: string) => {
      const candidate = (overrideUrl ?? longUrl).trim();
      if (!candidate) return;

      const { videoId, listId } = extractYoutubeIdentifiers(candidate);
      if (!videoId && listId) {
        // Smart auto-switch to Playlist when user pastes a playlist link
        setMode("playlist");
        setPlaylistUrl(candidate);
        setAutoSwitchNotice("Detected a YouTube playlist — switched to Playlist mode.");
        setTimeout(() => setAutoSwitchNotice(null), 4500);
        return;
      }
      if (!videoId) {
        setError("Paste a valid YouTube lecture URL or 11-character video ID.");
        return;
      }

      longAbortRef.current?.abort();
      const ctrl = new AbortController();
      longAbortRef.current = ctrl;
      lastFetchedLongRef.current = videoId;

      clearFeedback();
      setInspectedLong(null);
      setLongParts([]);
      setCreatedCourse(null);
      setInspectingLong(true);

      try {
        const res = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({ action: "inspect-long", url: candidate }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          duplicate?: DuplicateCourseSummary;
          inBatchCourses?: DuplicateCourseSummary[];
          video?: EnrichedLongVideo;
          error?: string;
          eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
        };
        if (ctrl.signal.aborted) return;

        if (data.duplicate) {
          setDuplicateHeadline("This video is already a course on Veyskill");
          setDuplicateCourse(data.duplicate);
          if (data.inBatchCourses?.length) setInBatchOverlap(data.inBatchCourses);
          return;
        }
        if (!res.ok || !data.video) {
          handleApiErrorResponse(data, "Could not inspect that YouTube video.");
          return;
        }
        const vid = data.video;
        setInspectedLong(vid);
        if (data.inBatchCourses?.length) setInBatchOverlap(data.inBatchCourses);
        if (!vid.durationUnavailable && vid.durationSeconds > 60) {
          const initialPreset = vid.markers.length >= 2 ? "official" : "25";
          setLongParts(
            normalizePartBoundaries(
              buildPartsFromMarkers(vid.durationSeconds, vid.markers, initialPreset, "Lesson"),
              vid.durationSeconds
            )
          );
        }
        setCustomTitle("");
        setCategory("");
        setLevel("");
        setLanguageCode("");
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError("Network issue analyzing that lecture. Please retry.");
      } finally {
        if (!ctrl.signal.aborted) setInspectingLong(false);
      }
    },
    [longUrl, clearFeedback, handleApiErrorResponse]
  );

  // Debounced auto-fetch on Playlist paste (zero extra button click needed!)
  useEffect(() => {
    if (mode !== "playlist") return;
    const { listId, videoId } = extractYoutubeIdentifiers(playlistUrl);
    if (!listId && !videoId) return;
    if (listId && listId === lastFetchedPlaylistRef.current && (inspectedPlaylist || duplicateCourse)) {
      return;
    }
    const timer = setTimeout(() => {
      void handleInspectPlaylist(playlistUrl);
    }, 350);
    return () => clearTimeout(timer);
  }, [mode, playlistUrl, handleInspectPlaylist, inspectedPlaylist, duplicateCourse]);

  // Debounced auto-fetch on Long Lecture paste
  useEffect(() => {
    if (mode !== "long-video") return;
    const { videoId, listId } = extractYoutubeIdentifiers(longUrl);
    if (!videoId && !listId) return;
    if (videoId && videoId === lastFetchedLongRef.current && (inspectedLong || duplicateCourse)) {
      return;
    }
    const timer = setTimeout(() => {
      void handleInspectLongVideo(longUrl);
    }, 350);
    return () => clearTimeout(timer);
  }, [mode, longUrl, handleInspectLongVideo, inspectedLong, duplicateCourse]);

  // Live duplicate check for identical multi-creator batch sets (order-independent)
  useEffect(() => {
    if (mode !== "multi-creator" || batchVideos.length < 2) return;
    let active = true;
    const t = setTimeout(() => {
      fetch("/api/youtube/check-duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "multi-creator",
          urls: batchVideos.map((v) => `https://www.youtube.com/watch?v=${v.videoId}`),
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { match?: { kind?: string; course?: DuplicateCourseSummary } } | null) => {
          if (!active || !data?.match) return;
          if (data.match.kind === "exact-batch" && data.match.course) {
            setDuplicateHeadline("This exact batch is already on Veyskill");
            setDuplicateCourse(data.match.course);
          } else {
            setDuplicateCourse((prev) =>
              prev && prev.isMultiCreator ? null : prev
            );
          }
        })
        .catch(() => {});
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [mode, batchVideos]);

  // Single or Bulk Paste Add inside Multi-Creator Batch (auto-removes duplicates!)
  const handleAddBatchInput = async (rawToAdd?: string) => {
    const candidate = (rawToAdd ?? batchInputUrl).trim();
    if (!candidate || inspectingBatch) return;

    const parsed = extractYoutubeIdsFromBulkText(candidate, MAX_BATCH_VIDEOS);
    if (parsed.videoIds.length === 0) {
      setError("Paste one or more valid YouTube video URLs.");
      return;
    }

    setError(null);
    setBlockedMeta(null);
    setBatchNotice(null);
    setInspectingBatch(true);

    try {
      const existingIds = batchVideos.map((v) => v.videoId);
      if (parsed.videoIds.length === 1 && parsed.duplicateCount === 0) {
        const singleVid = parsed.videoIds[0];
        if (existingIds.includes(singleVid)) {
          setBatchNotice("Already in your batch — duplicate video skipped.");
          setBatchInputUrl("");
          return;
        }
        const res = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "inspect",
            url: singleVid,
            excludeVideoIds: existingIds,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          code?: string;
          video?: InspectedBatchVideo;
          error?: string;
          eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
        };
        if (data.code === "ALREADY_IN_BATCH") {
          setBatchNotice("Already in your batch — duplicate video skipped.");
          setBatchInputUrl("");
          return;
        }
        if (!res.ok || !data.video) {
          handleApiErrorResponse(data, "Could not load that YouTube video link.");
          return;
        }
        setBatchVideos((prev) =>
          prev.some((v) => v.videoId === data.video!.videoId)
            ? prev
            : [...prev, data.video!].slice(0, MAX_BATCH_VIDEOS)
        );
        if (!batchCoverUrl) setBatchCoverUrl(data.video.thumbnailUrl);
        if (!rawToAdd) setBatchInputUrl("");
        return;
      }

      // Bulk multi-URL import wave
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "inspect-batch-bulk",
          bulkText: candidate,
          excludeVideoIds: existingIds,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        added?: InspectedBatchVideo[];
        skippedDuplicatesCount?: number;
        blocked?: { videoId: string; title: string; contentType: string; reason: string }[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not inspect those video links.");
        return;
      }

      const incoming = data.added ?? [];
      if (incoming.length > 0) {
        setBatchVideos((prev) => {
          const seen = new Set(prev.map((v) => v.videoId));
          const merged = [...prev];
          for (const item of incoming) {
            if (!seen.has(item.videoId) && merged.length < MAX_BATCH_VIDEOS) {
              seen.add(item.videoId);
              merged.push(item);
            }
          }
          return merged;
        });
        if (!batchCoverUrl) setBatchCoverUrl(incoming[0].thumbnailUrl);
      }

      const notes: string[] = [];
      if (incoming.length > 0) notes.push(`Added ${incoming.length} verified ${incoming.length === 1 ? "video" : "videos"}`);
      if ((data.skippedDuplicatesCount ?? 0) > 0) {
        notes.push(`removed ${data.skippedDuplicatesCount} ${data.skippedDuplicatesCount === 1 ? "duplicate" : "duplicates"}`);
      }
      if ((data.blocked?.length ?? 0) > 0) {
        notes.push(`blocked ${data.blocked!.length} non-educational ${data.blocked!.length === 1 ? "clip" : "clips"}`);
        setBlockedMeta({
          contentType: data.blocked![0].contentType,
          reason: data.blocked![0].reason,
          offendingTitle: data.blocked![0].title,
        });
      }
      if (notes.length > 0) setBatchNotice(`${notes.join(" · ")}.`);
      if (!rawToAdd) setBatchInputUrl("");
    } catch {
      setError("Network issue checking those YouTube links. Please retry.");
    } finally {
      setInspectingBatch(false);
    }
  };

  const moveBatchItem = (idx: number, delta: -1 | 1) => {
    setBatchVideos((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleThumbnailUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeCoverImageFile(file);
      setBatchCoverUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process thumbnail image.");
    }
  };

  const handleDeleteCreatedCourse = async (slugToDelete: string) => {
    if (deletingSlug) return;
    setDeletingSlug(slugToDelete);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(slugToDelete)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 404) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setDeleteError(
          body?.error || "Could not remove this course from Veyskill right now."
        );
        return;
      }
      deleteCustomCourse(slugToDelete);
      if (createdCourse?.slug === slugToDelete) {
        setCreatedCourse(null);
      }
      setConfirmDeleteSlug(null);
    } catch {
      setDeleteError("Network error while removing this course. Please try again.");
    } finally {
      setDeletingSlug(null);
    }
  };

  // Publish structured course
  const handleBuildCourse = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (duplicateCourse) return;
    if (mode === "playlist" && !playlistUrl.trim()) {
      setError("Paste a public YouTube playlist link (?list=...) first.");
      return;
    }
    if (mode === "long-video" && !longUrl.trim()) {
      setError("Paste a YouTube lecture link first.");
      return;
    }
    if (mode === "multi-creator" && batchVideos.length < 2) {
      setError("Add at least 2 different YouTube videos from one or more creators first.");
      return;
    }

    setLoading(true);
    setBuildStepIdx(0);
    const stepTimer1 = setTimeout(() => setBuildStepIdx(1), 650);
    const stepTimer2 = setTimeout(() => setBuildStepIdx(2), 1400);

    try {
      const payload =
        mode === "multi-creator"
          ? {
              mode: "multi-creator",
              urls: batchVideos.map((v) => `https://www.youtube.com/watch?v=${v.videoId}`),
              customTitle: customTitle.trim() || undefined,
              coverThumbnailUrl: batchCoverUrl.trim() || undefined,
              category: category || undefined,
              level: level || undefined,
              languageCode: languageCode || undefined,
            }
          : mode === "long-video"
          ? {
              mode: "long-video",
              url: longUrl.trim(),
              customSegments:
                inspectedLong && longParts.length >= 1
                  ? longParts.map((p) => ({
                      title: p.title,
                      startSeconds: p.startSeconds,
                      endSeconds: p.endSeconds,
                      subChapters: p.subChapters,
                    }))
                  : undefined,
              customDurationSeconds:
                inspectedLong && inspectedLong.durationSeconds > 60
                  ? inspectedLong.durationSeconds
                  : undefined,
              groupIntoModules,
              category: category || undefined,
              level: level || undefined,
              languageCode: languageCode || undefined,
            }
          : {
              mode: "playlist",
              url: playlistUrl.trim(),
              category: category || undefined,
              level: level || undefined,
              languageCode: languageCode || undefined,
            };

      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        importType?: string;
        episodeCount?: number;
        moduleCount?: number;
        creatorCount?: number;
        totalMinutes?: number;
        language?: string;
        skippedNonEduCount?: number;
        existingCourse?: DuplicateCourseSummary;
        course?: Course;
        error?: string;
        eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
      };

      if (!res.ok || !data.ok || !data.course) {
        handleApiErrorResponse(data, "Unable to fetch metadata from YouTube.");
        return;
      }

      saveCustomCourse(data.course);
      setCreatedCourse(data.course);
      triggerCompanionEvent("celebrate", "Course built! Let's learn");
      setImportMeta({
        importType: data.importType,
        episodeCount: data.episodeCount,
        moduleCount: data.moduleCount,
        creatorCount: data.creatorCount,
        totalMinutes: data.totalMinutes,
        language: data.language,
        skippedNonEduCount: data.skippedNonEduCount,
      });
    } catch {
      setError("Network timeout while contacting YouTube. Please retry.");
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setLoading(false);
    }
  };

  // Authentic live Explore card preview
  const previewCard = useMemo(() => {
    if (mode === "playlist" && inspectedPlaylist) {
      return {
        thumbnailUrl: inspectedPlaylist.thumbnailUrl,
        title: inspectedPlaylist.title,
        creators: [
          {
            name: inspectedPlaylist.authorName,
            avatarUrl: inspectedPlaylist.authorAvatarUrl,
          },
        ],
        creatorLabel: inspectedPlaylist.authorName,
        totalMinutes: inspectedPlaylist.totalMinutes,
        hours: inspectedPlaylist.estimatedHours,
        language: languageCode
          ? SUPPORTED_COURSE_LANGUAGES.find((l) => l.code === languageCode)?.label ??
            inspectedPlaylist.language
          : inspectedPlaylist.language,
        badge: `${inspectedPlaylist.episodeCount} episodes · ${formatTotalMinutesExact(
          inspectedPlaylist.totalMinutes,
          inspectedPlaylist.estimatedHours
        )} real length`,
      };
    }
    if (mode === "long-video" && inspectedLong) {
      const totalMins = Math.max(1, Math.round(inspectedLong.durationSeconds / 60));
      return {
        thumbnailUrl: inspectedLong.thumbnailUrl,
        title: inspectedLong.title,
        creators: [
          {
            name: inspectedLong.authorName,
            avatarUrl: inspectedLong.authorAvatarUrl,
          },
        ],
        creatorLabel: inspectedLong.authorName,
        totalMinutes: totalMins,
        hours: Math.max(0.5, Math.round((totalMins / 60) * 10) / 10),
        language: languageCode
          ? SUPPORTED_COURSE_LANGUAGES.find((l) => l.code === languageCode)?.label ??
            inspectedLong.language ??
            "English"
          : inspectedLong.language ?? "English",
        badge: `${longParts.length} structured lessons · Official YouTube thumbnail`,
      };
    }
    if (mode === "multi-creator" && batchVideos.length > 0) {
      const lead = batchVideos[0];
      const names = uniqueBatchCreators.map((c) => c.name).join(", ");
      return {
        thumbnailUrl: batchCoverUrl.trim() || lead.thumbnailUrl,
        title: customTitle.trim() || `${lead.title.split(/[-|:]/)[0].trim()} — Mixed Course`,
        creators: uniqueBatchCreators,
        creatorLabel: names,
        totalMinutes: batchSummaryStats.totalMinutes,
        hours: batchSummaryStats.durationHours,
        language: languageCode
          ? SUPPORTED_COURSE_LANGUAGES.find((l) => l.code === languageCode)?.label ??
            batchSummaryStats.language
          : batchSummaryStats.language,
        badge: `${batchVideos.length} videos across ${uniqueBatchCreators.length} ${
          uniqueBatchCreators.length === 1 ? "creator" : "creators"
        }`,
      };
    }
    return null;
  }, [
    mode,
    inspectedPlaylist,
    inspectedLong,
    longParts.length,
    batchVideos,
    uniqueBatchCreators,
    batchSummaryStats,
    batchCoverUrl,
    customTitle,
    languageCode,
  ]);

  const activeAutoMeta = useMemo(() => {
    if (mode === "playlist" && inspectedPlaylist) {
      return {
        totalMinutes: inspectedPlaylist.totalMinutes,
        durationHours: inspectedPlaylist.estimatedHours,
        episodeCount: inspectedPlaylist.episodeCount,
        moduleCount:
          inspectedPlaylist.episodeCount <= 5
            ? 1
            : Math.max(2, Math.round(inspectedPlaylist.episodeCount / 4)),
        categoryLabel: inspectedPlaylist.categoryLabel,
        level: inspectedPlaylist.level,
        language: inspectedPlaylist.language,
        eduScore: inspectedPlaylist.eduScore,
        certificateFitScore: inspectedPlaylist.certificateFitScore,
        matchedKeywords: inspectedPlaylist.matchedKeywords,
        durationSource: inspectedPlaylist.durationSource,
      };
    }
    if (mode === "long-video" && inspectedLong && !inspectedLong.durationUnavailable) {
      return {
        totalMinutes: Math.max(1, Math.round(inspectedLong.durationSeconds / 60)),
        durationHours: Math.max(0.5, Math.round((inspectedLong.durationSeconds / 3600) * 10) / 10),
        episodeCount: Math.max(1, longParts.length),
        moduleCount:
          groupIntoModules && longParts.length >= 6
            ? Math.max(2, Math.round(longParts.length / 4))
            : 1,
        categoryLabel: inspectedLong.categoryLabel ?? "Software Engineering",
        level: inspectedLong.level ?? "Beginner",
        language: inspectedLong.language ?? "English",
        eduScore: inspectedLong.eduScore,
        certificateFitScore: inspectedLong.certificateFitScore,
        matchedKeywords: inspectedLong.matchedKeywords,
        durationSource: inspectedLong.durationSource,
      };
    }
    if (mode === "multi-creator" && batchVideos.length > 0) {
      return {
        totalMinutes: batchSummaryStats.totalMinutes,
        durationHours: batchSummaryStats.durationHours,
        episodeCount: batchVideos.length,
        moduleCount:
          batchVideos.length <= 5 ? 1 : Math.max(2, Math.round(batchVideos.length / 4)),
        categoryLabel: batchSummaryStats.categoryLabel,
        level: batchSummaryStats.level,
        language: batchSummaryStats.language,
        eduScore: batchSummaryStats.eduScore,
        certificateFitScore: batchSummaryStats.eduScore,
        durationSource: "player-json",
      };
    }
    return null;
  }, [
    mode,
    inspectedPlaylist,
    inspectedLong,
    longParts.length,
    groupIntoModules,
    batchVideos.length,
    batchSummaryStats,
  ]);

  const canSubmit =
    !loading &&
    !duplicateCourse &&
    ((mode === "playlist" && Boolean(playlistUrl.trim()) && !inspectingPlaylist) ||
      (mode === "long-video" &&
        Boolean(longUrl.trim()) &&
        !inspectingLong &&
        (!inspectedLong || (!inspectedLong.durationUnavailable && longParts.length >= 1))) ||
      (mode === "multi-creator" && batchVideos.length >= 2 && !inspectingBatch));

  const isInspecting = inspectingPlaylist || inspectingLong;

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />

      <main className="relative flex-1 overflow-x-clip">
        <div
          aria-hidden="true"
          className="vey-hero-canvas pointer-events-none absolute inset-x-0 top-0 h-[28rem]"
        />
        <div
          aria-hidden="true"
          className="vey-dot-field pointer-events-none absolute inset-x-0 top-0 h-[24rem]"
        />

        <div className="relative max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-7">
          {/* Calm Studio Header */}
          <header className="space-y-4 max-w-4xl">
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Autonomous Course Studio</span>
              </p>
              <h1 className="font-display font-extrabold text-3xl sm:text-[2.6rem] leading-[1.08] tracking-tight text-[#0B1220] text-balance">
                Paste a link. Everything builds itself.
              </h1>
              <p className="text-sm sm:text-base text-[#526071] max-w-2xl">
                Real hours, topic, difficulty, language, chapters, duplicate checks, and education
                verification all run automatically straight from YouTube.
              </p>
            </div>

            {/* Clean Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Course builder mode"
              className="inline-flex gap-1 rounded-2xl bg-white/85 backdrop-blur-sm border border-slate-200/90 shadow-[0_2px_10px_-6px_rgba(11,18,32,0.10)] p-1 w-full sm:w-auto"
            >
              {(
                [
                  {
                    id: "playlist" as const,
                    label: "YouTube Playlist",
                    shortLabel: "Playlist",
                    Icon: ListVideo,
                    accent: "text-[#4F46E5]",
                    testId: "tab-playlist",
                  },
                  {
                    id: "long-video" as const,
                    label: "Long Lecture Split",
                    shortLabel: "Long Split",
                    Icon: Scissors,
                    accent: "text-[#0D9488]",
                    testId: "tab-long-video",
                  },
                  {
                    id: "multi-creator" as const,
                    label: "Multi-Creator Batch",
                    shortLabel: "Batch Mix",
                    Icon: Users,
                    accent: "text-amber-600",
                    testId: "tab-multi-creator",
                  },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                const Icon = tab.Icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={tab.testId}
                    aria-selected={active}
                    onClick={() => {
                      setMode(tab.id);
                      clearFeedback();
                      setBatchNotice(null);
                      setAutoSwitchNotice(null);
                    }}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-150 ease-(--ease-out) active:scale-[0.98] cursor-pointer ${
                      active
                        ? "bg-[#0B1220] text-white shadow-[0_4px_12px_-4px_rgba(11,18,32,0.35)]"
                        : "text-slate-600 hover:text-[#0B1220] hover:bg-slate-100/70"
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                        active ? "text-white" : tab.accent
                      }`}
                    />
                    <span className="sm:hidden">{tab.shortLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {autoSwitchNotice && (
              <p
                role="status"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-[#3730A3]"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {autoSwitchNotice}
              </p>
            )}
          </header>

          {/* 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* LEFT: Active Studio Builder */}
            <section className="lg:col-span-8 rounded-3xl bg-white border border-slate-200/80 shadow-[0_18px_48px_-28px_rgba(11,18,32,0.22),0_1px_2px_rgba(11,18,32,0.04)] p-5 sm:p-7">
              <form onSubmit={handleBuildCourse} className="space-y-6">
                {/* === MODE 1: PLAYLIST === */}
                {mode === "playlist" && (
                  <div className="space-y-5">
                    <div className="space-y-2.5">
                      <label
                        htmlFor="playlist-url-input"
                        className="block text-sm font-bold text-[#0B1220]"
                      >
                        Paste a public YouTube playlist link
                      </label>
                      <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-indigo-500/10 transition-[background-color,border-color,box-shadow] duration-150">
                        <input
                          id="playlist-url-input"
                          type="text"
                          value={playlistUrl}
                          onChange={(e) => {
                            setPlaylistUrl(e.target.value);
                            if (error) setError(null);
                            if (duplicateCourse) setDuplicateCourse(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !inspectedPlaylist) {
                              e.preventDefault();
                              void handleInspectPlaylist();
                            }
                          }}
                          placeholder="https://www.youtube.com/playlist?list=..."
                          aria-label="YouTube Playlist or Video URL"
                          className="flex-1 h-11 px-3.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={inspectingPlaylist || !playlistUrl.trim()}
                          onClick={() => void handleInspectPlaylist()}
                          className="h-11 px-5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 text-xs font-semibold text-[#4338CA] inline-flex items-center justify-center gap-1.5 shrink-0 transition-[background-color,border-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] cursor-pointer"
                        >
                          {inspectingPlaylist ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ListVideo className="w-3.5 h-3.5" />
                          )}
                          <span>{inspectingPlaylist ? "Fetching..." : "Auto-Fetch"}</span>
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 pt-0.5">
                        Auto-loads up to 100 episodes with exact total hours, topic, level, and
                        language as soon as you paste.
                      </p>
                    </div>

                    {inspectingPlaylist && (
                      <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-4 space-y-2.5 animate-pulse">
                        <div className="h-4 w-56 rounded-full bg-slate-200" />
                        <div className="h-9 w-full rounded-xl bg-slate-200/75" />
                        <div className="h-9 w-full rounded-xl bg-slate-200/60" />
                        <div className="h-9 w-4/5 rounded-xl bg-slate-200/50" />
                      </div>
                    )}

                    {inspectedPlaylist && (
                      <div className="space-y-3">
                        {Boolean(inspectedPlaylist.skippedNonEduCount) && (
                          <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                            Automatically skipped{" "}
                            <strong>{inspectedPlaylist.skippedNonEduCount}</strong> non-educational{" "}
                            {inspectedPlaylist.skippedNonEduCount === 1 ? "clip" : "clips"} to keep
                            this course certificate-eligible.
                          </div>
                        )}

                        <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0B1220]">
                              {inspectedPlaylist.episodeCount} episodes ready ·{" "}
                              <span className="text-slate-500 font-medium tabular-nums">
                                {formatTotalMinutesExact(
                                  inspectedPlaylist.totalMinutes,
                                  inspectedPlaylist.estimatedHours
                                )}{" "}
                                total
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedPlaylist(null);
                                lastFetchedPlaylistRef.current = "";
                              }}
                              className="font-semibold text-slate-500 hover:text-[#0B1220] cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                          <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                            {inspectedPlaylist.entries.map((entry, idx) => (
                              <li
                                key={entry.videoId}
                                className="flex items-center gap-2.5 text-xs text-slate-700 bg-white border border-slate-200/70 rounded-xl px-2.5 py-2"
                              >
                                <span className="font-mono-code text-[11px] text-slate-400 w-5 shrink-0">
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                                <span className="truncate font-medium flex-1">{entry.title}</span>
                                <span className="text-[11px] font-mono-code text-slate-400 shrink-0 tabular-nums">
                                  {entry.durationMinutes ? `${entry.durationMinutes}m` : ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* === MODE 2: LONG LECTURE SPLIT === */}
                {mode === "long-video" && (
                  <div className="space-y-5">
                    {!inspectedLong ? (
                      <div className="space-y-3">
                        <label
                          htmlFor="long-url-input"
                          className="block text-sm font-bold text-[#0B1220]"
                        >
                          Paste a long-form YouTube lecture to auto-split into lessons
                        </label>
                        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#0D9488] focus-within:ring-4 focus-within:ring-teal-500/10 transition-[background-color,border-color,box-shadow] duration-150">
                          <input
                            id="long-url-input"
                            type="text"
                            value={longUrl}
                            onChange={(e) => {
                              setLongUrl(e.target.value);
                              if (error) setError(null);
                              if (duplicateCourse) setDuplicateCourse(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleInspectLongVideo();
                              }
                            }}
                            placeholder="https://www.youtube.com/watch?v=..."
                            aria-label="YouTube long-form lecture URL"
                            className="flex-1 h-11 px-3.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={inspectingLong || !longUrl.trim()}
                            data-testid="analyze-long-btn"
                            onClick={() => void handleInspectLongVideo()}
                            className="h-11 px-5 rounded-xl bg-linear-to-b from-[#14B8A6] to-[#0D9488] hover:from-[#0D9488] hover:to-[#0F766E] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:border disabled:border-slate-200 text-white text-xs font-semibold shadow-[0_6px_16px_-6px_rgba(13,148,136,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] inline-flex items-center justify-center gap-2 shrink-0 transition-[background-color,box-shadow,transform] duration-150 ease-(--ease-out) active:scale-[0.97] cursor-pointer"
                          >
                            {inspectingLong ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Analyzing...</span>
                              </>
                            ) : (
                              <>
                                <Scissors className="w-3.5 h-3.5" />
                                <span>Analyze &amp; Split</span>
                              </>
                            )}
                          </button>
                        </div>

                        {inspectingLong ? (
                          <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-4 space-y-2.5 animate-pulse">
                            <div className="h-4 w-48 rounded-full bg-slate-200" />
                            <div className="h-14 w-full rounded-xl bg-slate-200/70" />
                            <div className="h-9 w-5/6 rounded-xl bg-slate-200/50" />
                          </div>
                        ) : (
                          <div className="rounded-2xl bg-[#F9FAFB] border border-dashed border-slate-200 p-5 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-3 gap-4 mt-2">
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Video className="w-3.5 h-3.5 text-[#0D9488]" />
                                Real chapter scan
                              </p>
                              <p className="leading-relaxed">
                                Reads official YouTube chapters, description timestamps, or spoken
                                topic shifts automatically.
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Scissors className="w-3.5 h-3.5 text-[#4F46E5]" />
                                Balanced modules
                              </p>
                              <p className="leading-relaxed">
                                Splits hours-long lectures into structured modules with editable
                                cuts and timestamps.
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-sky-600" />
                                Auto topic &amp; language
                              </p>
                              <p className="leading-relaxed">
                                Detects course discipline, difficulty level, language, and verifies
                                education automatically.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <LongVideoSplitter
                        video={inspectedLong}
                        parts={longParts}
                        groupIntoModules={groupIntoModules}
                        onPartsChange={setLongParts}
                        onGroupChange={setGroupIntoModules}
                        onVideoUpdated={(v) => setInspectedLong(v as EnrichedLongVideo)}
                        onResetVideo={() => {
                          setInspectedLong(null);
                          setLongParts([]);
                          setCustomTitle("");
                          setInBatchOverlap([]);
                          lastFetchedLongRef.current = "";
                        }}
                      />
                    )}
                  </div>
                )}

                {/* === MODE 3: MULTI-CREATOR BATCH (ONLY mode with custom thumbnail!) === */}
                {mode === "multi-creator" && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label
                        htmlFor="batch-url-input"
                        className="block text-sm font-bold text-[#0B1220]"
                      >
                        1. Paste one or multiple YouTube video URLs
                      </label>
                      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-2 flex flex-col gap-2 focus-within:bg-white focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-indigo-500/15 transition-colors">
                        <textarea
                          id="batch-url-input"
                          rows={2}
                          value={batchInputUrl}
                          onChange={(e) => {
                            setBatchInputUrl(e.target.value);
                            if (error) setError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void handleAddBatchInput();
                            }
                          }}
                          placeholder="Paste 1 link — or paste up to 30 YouTube URLs (one per line) to auto-fetch all at once..."
                          aria-label="Add YouTube videos to batch course"
                          className="w-full px-2.5 py-1.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none resize-none"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <span className="text-[11px] text-slate-500">
                            Added <strong className="text-[#0B1220]">{batchVideos.length}</strong>{" "}
                            / {MAX_BATCH_VIDEOS} · Duplicates auto-removed
                          </span>
                          <button
                            type="button"
                            disabled={
                              inspectingBatch ||
                              !batchInputUrl.trim() ||
                              batchVideos.length >= MAX_BATCH_VIDEOS
                            }
                            data-testid="batch-add-btn"
                            onClick={() => void handleAddBatchInput()}
                            className="h-9 px-4 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4F46E5] hover:from-[#4F46E5] hover:to-[#4338CA] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:border disabled:border-slate-200 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            {inspectingBatch ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Fetching...</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Fetch &amp; Add</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {batchNotice && (
                        <p
                          role="status"
                          data-testid="batch-notice"
                          className="text-xs font-semibold text-[#0F766E] bg-teal-50/80 border border-teal-200/80 rounded-xl px-3 py-2"
                        >
                          {batchNotice}
                        </p>
                      )}
                    </div>

                    {/* Batch Queue */}
                    {batchVideos.length > 0 && (
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {batchVideos.map((vid, idx) => (
                          <div
                            key={vid.videoId}
                            className="rounded-xl bg-[#F9FAFB] border border-slate-200/90 p-2.5 flex items-center gap-3"
                          >
                            <Image
                              src={vid.thumbnailUrl}
                              alt={vid.title}
                              width={96}
                              height={54}
                              unoptimized
                              className="w-20 h-11.25 aspect-video object-cover rounded-lg bg-slate-200 shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-xs font-bold text-[#0B1220] truncate">
                                {idx + 1}. {vid.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                                <CreatorAvatar
                                  name={vid.authorName}
                                  avatarUrl={vid.authorAvatarUrl}
                                  sizeClass="h-4 w-4 text-[8px]"
                                />
                                <span className="truncate font-semibold max-w-[140px]">
                                  {vid.authorName}
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-500 tabular-nums shrink-0">
                                  {vid.durationMinutes}m
                                </span>
                                {vid.language && (
                                  <>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-sky-700 font-medium">{vid.language}</span>
                                  </>
                                )}
                                {vid.standaloneMatch && (
                                  <Link
                                    href={`/courses/${vid.standaloneMatch.slug}`}
                                    target="_blank"
                                    className="px-1.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200/70 text-[10px] font-semibold text-[#4338CA] hover:underline"
                                  >
                                    Also standalone
                                  </Link>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveBatchItem(idx, -1)}
                                aria-label="Move video up"
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === batchVideos.length - 1}
                                onClick={() => moveBatchItem(idx, 1)}
                                aria-label="Move video down"
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setBatchVideos((prev) =>
                                    prev.filter((item) => item.videoId !== vid.videoId)
                                  )
                                }
                                aria-label="Remove video"
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Creators Included Chip Row */}
                    {uniqueBatchCreators.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-500 font-medium">Creators credited:</span>
                        {uniqueBatchCreators.map((creator) => (
                          <span
                            key={creator.name}
                            className="pl-1 pr-2.5 py-0.5 rounded-full bg-indigo-50/80 border border-indigo-200/70 text-[#3730A3] font-semibold inline-flex items-center gap-1.5"
                          >
                            <CreatorAvatar
                              name={creator.name}
                              avatarUrl={creator.avatarUrl}
                              sizeClass="h-5 w-5 text-[8px]"
                            />
                            <span>{creator.name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* DEDICATED COVER THUMBNAIL PICKER (Batch Mode ONLY) */}
                    <div
                      data-testid="batch-thumbnail-picker"
                      className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-4 space-y-3"
                    >
                      <div className="space-y-0.5">
                        <label
                          htmlFor="create-cover-thumb"
                          className="block text-sm font-bold text-[#0B1220]"
                        >
                          2. Course cover thumbnail (Batch only)
                        </label>
                        <p className="text-xs text-slate-500">
                          Because this course mixes multiple creators, choose one clean cover image
                          for Explore. Creators&apos; profiles stay clearly shown below it.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="create-cover-thumb"
                          type="url"
                          value={batchCoverUrl.startsWith("data:") ? "" : batchCoverUrl}
                          onChange={(e) => setBatchCoverUrl(e.target.value)}
                          placeholder="Paste image URL (https://...) or upload →"
                          className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-[#0B1220] focus:outline-none focus:border-[#4F46E5]"
                        />
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleThumbnailUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer active:scale-[0.97]"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-[#4F46E5]" />
                          <span>Upload 16:9</span>
                        </button>
                      </div>

                      {batchVideos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {batchVideos.slice(0, 6).map((v) => {
                            const thumb = `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
                            const active =
                              batchCoverUrl === thumb || batchCoverUrl === v.thumbnailUrl;
                            return (
                              <button
                                key={v.videoId}
                                type="button"
                                onClick={() => setBatchCoverUrl(thumb)}
                                title={`Use frame from ${v.authorName}`}
                                className={`rounded-lg overflow-hidden border-2 transition-[border-color,opacity,transform] duration-150 ease-(--ease-out) active:scale-[0.96] cursor-pointer ${
                                  active
                                    ? "border-[#4F46E5] opacity-100 ring-2 ring-indigo-500/20"
                                    : "border-transparent opacity-75 hover:opacity-100"
                                }`}
                              >
                                <Image
                                  src={thumb}
                                  alt={v.authorName}
                                  width={96}
                                  height={54}
                                  unoptimized
                                  className="w-20 aspect-video object-cover"
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Calm Standalone-from-Batch info note */}
                {inBatchOverlap.length > 0 && !duplicateCourse && (
                  <BatchOverlapInfoBanner courses={inBatchOverlap} />
                )}

                {/* Duplicate Course Card (hard-blocks duplicate publishing) */}
                {duplicateCourse && (
                  <DuplicateCourseCard
                    course={duplicateCourse}
                    headline={duplicateHeadline}
                  />
                )}

                {/* Auto-Detected Metadata Strip */}
                {activeAutoMeta && !duplicateCourse && (
                  <AutoDetectedMetaStrip {...activeAutoMeta} />
                )}

                {/* Optional Overrides + Submit Bar */}
                <div className="pt-5 border-t border-slate-100 space-y-4">
                  {mode === "multi-creator" && (
                    <div>
                      <label
                        htmlFor="create-course-title"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Batch Course Title{" "}
                        <span className="font-normal text-slate-400">
                          (auto-suggested if left blank)
                        </span>
                      </label>
                      <input
                        id="create-course-title"
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="e.g., Neural Networks & Transformers Masterclass"
                        className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0B1220] focus:outline-none focus:border-[#4F46E5] focus:ring-4 focus:ring-indigo-500/10"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CategoryId | "")}
                        aria-label="Course topic"
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="">Topic: Auto-Detect</option>
                        <option value="ai-ml">AI &amp; Deep Learning</option>
                        <option value="computer-science">Computer Science</option>
                        <option value="software-dev">Software Engineering</option>
                        <option value="devops-cloud">Cloud &amp; DevOps</option>
                        <option value="data-science">Data &amp; SQL</option>
                        <option value="design-ux">UI/UX &amp; Design</option>
                        <option value="business-marketing">Digital Marketing &amp; Business</option>
                      </select>

                      <select
                        value={level}
                        onChange={(e) => setLevel(e.target.value as DifficultyLevel | "")}
                        aria-label="Difficulty level"
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="">Level: Auto-Detect</option>
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>

                      <select
                        value={languageCode}
                        onChange={(e) => setLanguageCode(e.target.value)}
                        aria-label="Course language"
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="">Language: Auto-Detect</option>
                        {SUPPORTED_COURSE_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={!canSubmit}
                      data-testid={
                        mode === "multi-creator"
                          ? "build-multi-creator-btn"
                          : mode === "long-video"
                          ? "build-long-video-btn"
                          : "build-playlist-btn"
                      }
                      className="h-11 px-6 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4338CA] hover:from-[#5B52F0] hover:to-[#3730A3] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none text-white text-xs sm:text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(67,56,202,0.7),inset_0_1px_0_rgba(255,255,255,0.22)] inline-flex items-center gap-2 transition-[box-shadow,transform,background-color] duration-150 ease-(--ease-out) active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Building Course...</span>
                        </>
                      ) : (
                        <>
                          <span>
                            {mode === "multi-creator"
                              ? "Publish Batch Course"
                              : mode === "long-video"
                              ? "Create Structured Course"
                              : "Create Course"}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {loading && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-2xl bg-[#F9FAFB] border border-indigo-200 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-[#4F46E5]">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        {BUILD_STAGES[buildStepIdx]}
                      </span>
                      <span className="font-mono-code">
                        {Math.round(((buildStepIdx + 1) / 3) * 100)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-linear-to-r from-[#4F46E5] to-[#0D9488] transition-[width] duration-500 ease-(--ease-out)"
                        style={{ width: `${Math.round(((buildStepIdx + 1) / 3) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {blockedMeta && (
                  <div
                    role="alert"
                    data-testid="edu-gate-blocked-banner"
                    className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 flex items-start gap-3"
                  >
                    <span className="h-9 w-9 rounded-xl bg-white border border-amber-200/90 text-amber-700 inline-flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs sm:text-sm font-bold text-[#0B1220]">
                          Educational Content Only
                        </p>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          {blockedMeta.contentType === "short"
                            ? "Too Short"
                            : blockedMeta.contentType}
                        </span>
                      </div>
                      {blockedMeta.offendingTitle && (
                        <p className="text-xs font-semibold text-amber-900 truncate">
                          {blockedMeta.offendingTitle}
                        </p>
                      )}
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {blockedMeta.reason}
                      </p>
                    </div>
                  </div>
                )}

                {error && !blockedMeta && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium"
                  >
                    {error}
                  </div>
                )}
              </form>
            </section>

            {/* RIGHT: STICKY CLEAN EXPLORE CARD PREVIEW */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-3xl bg-white border border-slate-200/80 shadow-[0_18px_48px_-28px_rgba(11,18,32,0.18),0_1px_2px_rgba(11,18,32,0.04)] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0B1220]">Explore Card Preview</span>
                  <span className="text-[11px] font-medium text-slate-500">Zero overlays</span>
                </div>

                {isInspecting ? (
                  <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden animate-pulse">
                    <div className="aspect-video w-full bg-slate-200/75" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-3 w-32 rounded-full bg-slate-200/80" />
                      <div className="h-4 w-4/5 rounded-full bg-slate-200" />
                    </div>
                  </div>
                ) : previewCard ? (
                  <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
                    <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                      <Image
                        src={previewCard.thumbnailUrl}
                        alt={previewCard.title}
                        width={480}
                        height={270}
                        unoptimized
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <CreatorAvatarStack
                            creators={previewCard.creators}
                            sizeClass="h-5 w-5 text-[9px]"
                            maxVisible={6}
                          />
                          <span
                            className="truncate font-medium"
                            title={previewCard.creatorLabel}
                          >
                            {previewCard.creatorLabel}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-500 shrink-0 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {formatTotalMinutesExact(previewCard.totalMinutes, previewCard.hours)}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm leading-snug text-[#0B1220] line-clamp-2">
                        {previewCard.title}
                      </h3>
                      {previewCard.language && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700">
                          <Globe className="w-3 h-3" aria-hidden="true" />
                          <span>{previewCard.language}</span>
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-dashed border-slate-300 overflow-hidden">
                    <div className="aspect-video w-full bg-slate-100/80 flex items-center justify-center p-4 text-center">
                      <p className="text-xs font-medium text-slate-400 max-w-[210px]">
                        {mode === "multi-creator"
                          ? "Paste 1 or 30 links to auto-fetch hours, language, and creators"
                          : mode === "long-video"
                          ? "Paste a long lecture to auto-split chapters and modules"
                          : "Paste any playlist link to auto-fetch episodes and real hours"}
                      </p>
                    </div>
                    <div className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="h-3 w-28 rounded-full bg-slate-100" />
                        <div className="h-3 w-8 rounded-full bg-slate-100" />
                      </div>
                      <div className="h-4 w-4/5 rounded-full bg-slate-100" />
                    </div>
                  </div>
                )}

                {previewCard && (
                  <p className="text-[11px] font-semibold text-slate-600">{previewCard.badge}</p>
                )}

                <ul className="space-y-2 pt-2 border-t border-slate-200/80 text-xs text-[#526071]">
                  {[
                    "Real durations, topic, level & language auto-detected",
                    "Duplicate courses blocked automatically across Veyskill",
                    "Strict educational verification for certificates",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>

          {/* Generated Course Launch Card */}
          {createdCourse && (
            <section
              aria-label="Generated structured course preview"
              data-testid="created-course-banner"
              className="animate-fade-up rounded-3xl bg-white border border-[#0D9488]/40 p-6 sm:p-8 shadow-sm space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {importMeta?.importType === "multi-creator"
                      ? `Batch Course Ready: ${importMeta.episodeCount} Videos · ${formatTotalMinutesExact(
                          importMeta.totalMinutes,
                          createdCourse.durationHours
                        )}`
                      : importMeta?.importType === "playlist"
                      ? `Playlist Ready: ${importMeta.episodeCount} Episodes · ${formatTotalMinutesExact(
                          importMeta.totalMinutes,
                          createdCourse.durationHours
                        )}`
                      : importMeta?.importType === "long-video-playlist"
                      ? `Lecture Split: ${importMeta.episodeCount} Lessons · ${importMeta.moduleCount} Modules`
                      : "Course Ready"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
                  Verified Edu · Creators Credited
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-5 relative aspect-video rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                  <Image
                    src={createdCourse.thumbnailUrl}
                    alt={createdCourse.title}
                    width={480}
                    height={270}
                    loading="eager"
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="md:col-span-7 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5]">
                      {createdCourse.categoryLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      {getAllLessonsCount(createdCourse)} Lessons
                    </span>
                    {createdCourse.language && (
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 inline-flex items-center gap-1">
                        <Globe className="w-3 h-3" aria-hidden="true" />
                        {createdCourse.language}
                      </span>
                    )}
                  </div>

                  <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
                    {createdCourse.title}
                  </h2>

                  <div className="flex items-center gap-2.5 text-sm text-[#526071]">
                    <CreatorAvatarStack
                      creators={createdCreators}
                      sizeClass="h-6 w-6 text-[10px]"
                      maxVisible={8}
                    />
                    <p className="truncate">
                      <strong className="text-[#0B1220]">
                        {createdCreators.map((c) => c.name).join(", ")}
                      </strong>{" "}
                      · {formatTotalMinutesExact(createdCourse.totalMinutes, createdCourse.durationHours)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 p-3.5 space-y-2 max-h-48 overflow-y-auto">
                    {createdCourse.modules.map((mod) => (
                      <div key={mod.id} className="text-xs">
                        <p className="font-bold text-[#0B1220]">{mod.title}</p>
                        <ul className="mt-1 space-y-1 text-slate-600 pl-2">
                          {mod.lessons.map((l) => (
                            <li key={l.id} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {l.title}
                                {l.authorName ? ` · ${l.authorName}` : ""}
                              </span>
                              <span className="font-mono-code text-[11px] text-slate-400 shrink-0">
                                {typeof l.startSeconds === "number" &&
                                typeof l.endSeconds === "number"
                                  ? `${formatSecondsCompact(l.startSeconds)}–${formatSecondsCompact(
                                      l.endSeconds
                                    )}`
                                  : formatDurationBadge(l.durationMinutes * 60)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex flex-wrap gap-3">
                    <Link
                      href={`/learn/${createdCourse.slug}`}
                      className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
                    >
                      <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                      <span>Start Learning</span>
                    </Link>
                    <Link
                      href={`/courses/${createdCourse.slug}`}
                      className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
                    >
                      <span>View Syllabus</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Saved Custom Courses with safe delete */}
          {savedCustomCourses.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B1220]">
                Your Created Courses ({savedCustomCourses.length})
              </h2>
              {deleteError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  {deleteError}
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedCustomCourses.map((c) => {
                  const rowCreators = resolveCourseCreators(c);
                  const isConfirming = confirmDeleteSlug === c.slug;
                  const isDeleting = deletingSlug === c.slug;
                  return (
                    <div
                      key={c.slug}
                      data-testid={`saved-course-${c.slug}`}
                      className="rounded-2xl bg-white border border-slate-200/90 hover:border-[#4F46E5]/45 overflow-hidden flex flex-col transition-colors"
                    >
                      <Link href={`/learn/${c.slug}`} className="flex flex-col flex-1">
                        <div className="aspect-video w-full bg-slate-100 overflow-hidden">
                          <Image
                            src={c.thumbnailUrl}
                            alt={c.title}
                            width={400}
                            height={225}
                            unoptimized
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3.5 pb-2 space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 min-w-0">
                            <CreatorAvatarStack
                              creators={rowCreators}
                              sizeClass="h-4 w-4 text-[8px]"
                              maxVisible={5}
                            />
                            <span className="truncate">
                              {rowCreators.map((cr) => cr.name).join(", ")} ·{" "}
                              {getAllLessonsCount(c)} lessons ·{" "}
                              {formatTotalMinutesExact(c.totalMinutes, c.durationHours)}
                            </span>
                          </div>
                          <p className="font-display font-bold text-sm text-[#0B1220] line-clamp-2">
                            {c.title}
                          </p>
                        </div>
                      </Link>

                      <div className="px-3.5 py-2.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-[#FAFBFD]">
                        {isConfirming ? (
                          <>
                            <span className="text-[11px] font-semibold text-rose-700">
                              Remove course?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteSlug(null)}
                                className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                data-testid={`confirm-delete-${c.slug}`}
                                onClick={() => void handleDeleteCreatedCourse(c.slug)}
                                className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {isDeleting ? "Removing..." : "Delete"}
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488]">
                              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Verified Edu</span>
                            </span>
                            <button
                              type="button"
                              data-testid={`delete-course-${c.slug}`}
                              onClick={() => setConfirmDeleteSlug(c.slug)}
                              aria-label={`Delete ${c.title}`}
                              className="h-7 px-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export function CreateCourseClient() {
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") ?? "";
  return <CreateCourseInner key={initialUrl} initialUrl={initialUrl} />;
}
