"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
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
  ImagePlus,
  Layers,
  ListVideo,
  Loader2,
  Play,
  Plus,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import {
  LongVideoSplitter,
  type InspectedLongVideo,
} from "@/components/LongVideoSplitter";
import { getAllLessonsCount } from "@/data/courses";
import { resolveCourseCreators } from "@/data/creators";
import { triggerCompanionEvent } from "@/lib/activity";
import { deleteCustomCourse, getCustomCourses, saveCustomCourse } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import {
  buildPartsFromMarkers,
  formatDurationBadge,
  formatSecondsCompact,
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
}

interface InspectedPlaylist {
  listId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  episodeCount: number;
  estimatedHours: number;
  entries: {
    videoId: string;
    title: string;
    authorName: string;
    thumbnailUrl: string;
  }[];
}

const MAX_BATCH_VIDEOS = 30;

const LONG_VIDEO_SAMPLES = [
  {
    label: "Docker 3-Hr Full Course",
    url: "https://www.youtube.com/watch?v=3c-iBn73dDE",
  },
  {
    label: "Build GPT 2-Hr Lecture",
    url: "https://www.youtube.com/watch?v=kCc8FmEb1nY",
  },
];

const SAMPLE_MULTI_CREATOR_URLS = [
  "https://www.youtube.com/watch?v=aircAruvnKk",
  "https://www.youtube.com/watch?v=kCc8FmEb1nY",
  "https://www.youtube.com/watch?v=zjkBMFhNj_g",
];

const BUILD_STAGES = [
  "Verifying YouTube metadata and creator credit...",
  "Structuring modules, timestamps, and caption windows...",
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
  const [inspectedLong, setInspectedLong] = useState<InspectedLongVideo | null>(null);
  const [longParts, setLongParts] = useState<LongVideoPartDraft[]>([]);
  const [groupIntoModules, setGroupIntoModules] = useState(true);
  const [inspectingLong, setInspectingLong] = useState(false);

  // Multi-Creator Batch state (ONLY mode with custom thumbnail picker!)
  const [batchInputUrl, setBatchInputUrl] = useState("");
  const [batchVideos, setBatchVideos] = useState<InspectedBatchVideo[]>([]);
  const [inspectingBatch, setInspectingBatch] = useState(false);
  const [batchCoverUrl, setBatchCoverUrl] = useState("");

  // Shared metadata
  const [customTitle, setCustomTitle] = useState("");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [level, setLevel] = useState<DifficultyLevel>("Beginner");

  // Build status
  const [loading, setLoading] = useState(false);
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [blockedMeta, setBlockedMeta] = useState<{
    contentType: string;
    reason: string;
    offendingTitle?: string;
  } | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [importMeta, setImportMeta] = useState<{
    importType?: string;
    episodeCount?: number;
    moduleCount?: number;
    creatorCount?: number;
  } | null>(null);
  const [createdCourse, setCreatedCourse] = useState<Course | null>(null);

  const handleApiErrorResponse = (data: {
    code?: string;
    error?: string;
    eduGate?: {
      contentType?: string;
      reason?: string;
      offendingTitle?: string;
    };
  }, fallback: string) => {
    if (data.code === "NON_EDUCATIONAL_CONTENT" && data.eduGate) {
      setBlockedMeta({
        contentType: data.eduGate.contentType || "non-educational",
        reason: data.eduGate.reason || data.error || fallback,
        offendingTitle: data.eduGate.offendingTitle,
      });
      setError(null);
      triggerCompanionEvent("thinking", "Educational videos only!");
      return;
    }
    setBlockedMeta(null);
    setError(data.error || fallback);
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedCustomCourses = rev >= 0 ? getCustomCourses() : [];
  const createdCreators = createdCourse ? resolveCourseCreators(createdCourse) : [];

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

  // Inspect Playlist
  const handleInspectPlaylist = async (overrideUrl?: string) => {
    const candidate = (overrideUrl ?? playlistUrl).trim();
    if (!candidate) {
      setError("Paste a public YouTube playlist link (?list=...) first.");
      return;
    }
    setError(null);
    setBlockedMeta(null);
    setInspectingPlaylist(true);
    setCreatedCourse(null);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect-playlist", url: candidate }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        playlist?: InspectedPlaylist;
        error?: string;
        eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
      };
      if (!res.ok || !data.playlist) {
        handleApiErrorResponse(data, "Could not load that playlist. Make sure it is public.");
        return;
      }
      setInspectedPlaylist(data.playlist);
      setCustomTitle("");
      triggerCompanionEvent("create", "Playlist ready to build!");
    } catch {
      setError("Network issue checking that playlist link. Please retry.");
    } finally {
      setInspectingPlaylist(false);
    }
  };

  // Inspect Long Lecture for interactive chapter division
  const handleInspectLongVideo = async (overrideUrl?: string) => {
    const candidate = (overrideUrl ?? longUrl).trim();
    if (!candidate) {
      setError("Paste a YouTube lecture link first.");
      return;
    }
    setError(null);
    setBlockedMeta(null);
    setInspectingLong(true);
    setCreatedCourse(null);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect-long", url: candidate }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        video?: InspectedLongVideo;
        error?: string;
        eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
      };
      if (!res.ok || !data.video) {
        handleApiErrorResponse(data, "Could not inspect that YouTube video.");
        return;
      }
      const vid = data.video;
      setInspectedLong(vid);
      if (vid.durationUnavailable) {
        setLongParts([]);
      } else {
        const initialPreset = vid.markers.length >= 2 ? "official" : "25";
        const initialParts = normalizePartBoundaries(
          buildPartsFromMarkers(vid.durationSeconds, vid.markers, initialPreset, "Lesson"),
          vid.durationSeconds
        );
        setLongParts(initialParts);
      }
      setCustomTitle("");
      triggerCompanionEvent("create", "Chapters split cleanly!");
    } catch {
      setError("Network issue analyzing that lecture. Please retry.");
    } finally {
      setInspectingLong(false);
    }
  };

  // Batch video add
  const handleAddBatchVideo = async (rawToAdd?: string) => {
    const candidate = (rawToAdd ?? batchInputUrl).trim();
    if (!candidate || inspectingBatch) return;
    setError(null);
    setBlockedMeta(null);
    setInspectingBatch(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect", url: candidate }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        video?: InspectedBatchVideo;
        error?: string;
        eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
      };
      if (!res.ok || !data.video) {
        handleApiErrorResponse(data, "Could not load that YouTube video link.");
        return;
      }
      setBatchVideos((prev) => {
        if (prev.some((v) => v.videoId === data.video!.videoId)) return prev;
        return [...prev, data.video!].slice(0, MAX_BATCH_VIDEOS);
      });
      if (!batchCoverUrl) {
        setBatchCoverUrl(data.video.thumbnailUrl);
      }
      if (!rawToAdd) setBatchInputUrl("");
      triggerCompanionEvent("create", "Added video to your course!");
    } catch {
      setError("Network issue checking that YouTube link. Please retry.");
    } finally {
      setInspectingBatch(false);
    }
  };

  const handleLoadSampleMix = async () => {
    setError(null);
    setInspectingBatch(true);
    try {
      const loaded: InspectedBatchVideo[] = [];
      for (const sampleUrl of SAMPLE_MULTI_CREATOR_URLS) {
        const res = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "inspect", url: sampleUrl }),
        });
        const data = (await res.json()) as { ok?: boolean; video?: InspectedBatchVideo };
        if (res.ok && data.video) loaded.push(data.video);
      }
      if (loaded.length > 0) {
        setBatchVideos(loaded);
        setCustomTitle("Neural Networks & Transformers Across Top Educators");
        setBatchCoverUrl(loaded[0].thumbnailUrl);
      }
    } catch {
      setError("Could not load sample videos right now.");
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

  // Build final course for any of the 3 modes
  const handleBuildCourse = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "playlist" && !playlistUrl.trim()) {
      setError("Paste a public YouTube playlist link (?list=...) first.");
      return;
    }
    if (mode === "long-video" && !longUrl.trim()) {
      setError("Paste a YouTube lecture link and analyze its chapters first.");
      return;
    }
    if (mode === "multi-creator" && batchVideos.length < 2) {
      setError("Add at least 2 YouTube videos from one or more creators first.");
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
              level,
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
              level,
            }
          : {
              mode: "playlist",
              url: playlistUrl.trim(),
              category: category || undefined,
              level,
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
      });
    } catch {
      setError("Network timeout while contacting YouTube. Please retry.");
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setLoading(false);
    }
  };

  // Derive authentic live card preview data (auto-titled from YouTube for Playlist & Long Split!)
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
        hours: inspectedPlaylist.estimatedHours,
        badge: `${inspectedPlaylist.episodeCount} episodes · Official YouTube thumbnail`,
      };
    }
    if (mode === "long-video" && inspectedLong) {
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
        hours: Math.max(1, Math.round(inspectedLong.durationSeconds / 3600)),
        badge: `${longParts.length} divided lessons · Official YouTube thumbnail`,
      };
    }
    if (mode === "multi-creator" && batchVideos.length > 0) {
      const lead = batchVideos[0];
      const names = uniqueBatchCreators.map((c) => c.name).join(", ");
      const mins = batchVideos.reduce((s, v) => s + v.durationMinutes, 0);
      return {
        thumbnailUrl: batchCoverUrl.trim() || lead.thumbnailUrl,
        title: customTitle.trim() || `${lead.title.split(/[-|:]/)[0].trim()} — Mixed Course`,
        creators: uniqueBatchCreators,
        creatorLabel: names,
        hours: Math.max(1, Math.round(mins / 60)),
        badge: `${batchVideos.length} videos across ${uniqueBatchCreators.length} ${uniqueBatchCreators.length === 1 ? "creator" : "creators"}`,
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
    batchCoverUrl,
    customTitle,
  ]);

  const canSubmit =
    !loading &&
    ((mode === "playlist" && Boolean(playlistUrl.trim())) ||
      (mode === "long-video" &&
        Boolean(longUrl.trim()) &&
        (!inspectedLong || (!inspectedLong.durationUnavailable && longParts.length >= 1))) ||
      (mode === "multi-creator" && batchVideos.length >= 2));

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />

      <main className="relative flex-1 overflow-x-clip">
        {/* Crisp architectural dot-field spotlight so workspace cards lift cleanly */}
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
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
                Course Studio
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-[2.6rem] leading-[1.08] tracking-tight text-[#0B1220] text-balance">
                Turn YouTube into a structured course.
              </h2>
              <p className="text-sm sm:text-base text-[#526071] max-w-2xl">
                Titles, thumbnails, and creator credits load straight from YouTube. Just pick a
                mode and build.
              </p>
            </div>

            {/* Clean Segmented Mode Switcher */}
            <div
              role="tablist"
              aria-label="Course builder mode"
              className="inline-flex gap-1 rounded-2xl bg-white/80 backdrop-blur-sm border border-slate-200/90 shadow-[0_2px_10px_-6px_rgba(11,18,32,0.10)] p-1 w-full sm:w-auto"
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
                      setError(null);
                    }}
                    className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] cursor-pointer ${
                      active
                        ? "bg-[#0B1220] text-white shadow-[0_4px_12px_-4px_rgba(11,18,32,0.35)]"
                        : "text-slate-600 hover:text-[#0B1220] hover:bg-slate-100/70"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${active ? "text-white" : tab.accent}`} />
                    <span className="sm:hidden">{tab.shortLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                );
              })}
            </div>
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
                      <label htmlFor="playlist-url-input" className="block text-sm font-bold text-[#0B1220]">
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
                          className="h-11 px-5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 text-xs font-semibold text-[#4338CA] inline-flex items-center justify-center gap-1.5 shrink-0 transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer"
                        >
                          {inspectingPlaylist ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ListVideo className="w-3.5 h-3.5" />
                          )}
                          <span>Preview Playlist</span>
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 pt-0.5">
                        Title &amp; thumbnail load automatically from YouTube.
                      </p>
                    </div>

                    {inspectedPlaylist && (
                      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#0B1220]">
                            {inspectedPlaylist.episodeCount} episodes ready ·{" "}
                            <span className="text-slate-500 font-medium">
                              ~{inspectedPlaylist.estimatedHours}h total
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setInspectedPlaylist(null)}
                            className="font-semibold text-slate-500 hover:text-[#0B1220] cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                        <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {inspectedPlaylist.entries.map((entry, idx) => (
                            <li
                              key={entry.videoId}
                              className="flex items-center gap-2.5 text-xs text-slate-700 bg-white border border-slate-200/70 rounded-xl px-2.5 py-2"
                            >
                              <span className="font-mono-code text-[11px] text-slate-400 w-5 shrink-0">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate font-medium flex-1">{entry.title}</span>
                              <span className="text-[11px] text-slate-400 truncate max-w-[140px] shrink-0">
                                {entry.authorName}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* === MODE 2: LONG LECTURE SPLIT === */}
                {mode === "long-video" && (
                  <div className="space-y-5">
                    {!inspectedLong ? (
                      <div className="space-y-3">
                        <label htmlFor="long-url-input" className="block text-sm font-bold text-[#0B1220]">
                          Paste a long-form YouTube lecture to divide into lessons
                        </label>
                        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#0D9488] focus-within:ring-4 focus-within:ring-teal-500/10 transition-[background-color,border-color,box-shadow] duration-150">
                          <input
                            id="long-url-input"
                            type="text"
                            value={longUrl}
                            onChange={(e) => {
                              setLongUrl(e.target.value);
                              if (error) setError(null);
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
                            className="h-11 px-5 rounded-xl bg-gradient-to-b from-[#14B8A6] to-[#0D9488] hover:from-[#0D9488] hover:to-[#0F766E] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:border disabled:border-slate-200 text-white text-xs font-semibold shadow-[0_6px_16px_-6px_rgba(13,148,136,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] inline-flex items-center justify-center gap-2 shrink-0 transition-[background-color,box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer"
                          >
                            {inspectingLong ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Analyzing chapters...</span>
                              </>
                            ) : (
                              <>
                                <Scissors className="w-3.5 h-3.5" />
                                <span>Analyze &amp; Split</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-0.5">
                          <span>Try example:</span>
                          {LONG_VIDEO_SAMPLES.map((s) => (
                            <button
                              key={s.url}
                              type="button"
                              disabled={inspectingLong}
                              onClick={() => {
                                setLongUrl(s.url);
                                void handleInspectLongVideo(s.url);
                              }}
                              className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-[#0D9488] font-medium transition-colors cursor-pointer"
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>

                        <div className="rounded-2xl bg-[#F9FAFB] border border-dashed border-slate-200 p-5 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-3 gap-4 mt-2">
                          <div className="space-y-1">
                            <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                              <Video className="w-3.5 h-3.5 text-[#0D9488]" />
                              Real chapter scan
                            </p>
                            <p className="leading-relaxed">
                              Reads YouTube chapters, description timestamps, or spoken topic shifts.
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                              <Scissors className="w-3.5 h-3.5 text-[#4F46E5]" />
                              Editable timeline
                            </p>
                            <p className="leading-relaxed">
                              Pick 15m/25m/45m pacing, rename parts, merge intros, or insert custom cuts.
                            </p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-slate-700" />
                              Official thumbnail
                            </p>
                            <p className="leading-relaxed">
                              Keeps the video&apos;s authentic YouTube thumbnail and creator attribution.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <LongVideoSplitter
                        video={inspectedLong}
                        parts={longParts}
                        groupIntoModules={groupIntoModules}
                        onPartsChange={setLongParts}
                        onGroupChange={setGroupIntoModules}
                        onVideoUpdated={setInspectedLong}
                        onResetVideo={() => {
                          setInspectedLong(null);
                          setLongParts([]);
                          setCustomTitle("");
                        }}
                      />
                    )}
                  </div>
                )}

                {/* === MODE 3: MULTI-CREATOR BATCH (ONLY mode with custom thumbnail!) === */}
                {mode === "multi-creator" && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label htmlFor="batch-url-input" className="block text-sm font-bold text-[#0B1220]">
                        1. Add videos from one or more YouTube creators
                      </label>
                      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-indigo-500/15 transition-colors">
                        <input
                          id="batch-url-input"
                          type="text"
                          value={batchInputUrl}
                          onChange={(e) => {
                            setBatchInputUrl(e.target.value);
                            if (error) setError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleAddBatchVideo();
                            }
                          }}
                          placeholder="Paste any YouTube video URL to add..."
                          aria-label="Add YouTube video to batch course"
                          className="flex-1 h-10 px-3 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={
                            inspectingBatch ||
                            !batchInputUrl.trim() ||
                            batchVideos.length >= MAX_BATCH_VIDEOS
                          }
                          onClick={() => void handleAddBatchVideo()}
                          className="h-11 px-5 rounded-xl bg-gradient-to-b from-[#6366F1] to-[#4F46E5] hover:from-[#4F46E5] hover:to-[#4338CA] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:shadow-none disabled:border disabled:border-slate-200 text-white text-xs font-semibold shadow-[0_6px_16px_-6px_rgba(79,70,229,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] inline-flex items-center justify-center gap-1.5 shrink-0 transition-[box-shadow,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer"
                        >
                          {inspectingBatch ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          <span>Add Video</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-0.5">
                        <span>
                          Added <strong className="text-[#0B1220]">{batchVideos.length}</strong> of {MAX_BATCH_VIDEOS} max videos (add at least 2)
                        </span>
                        <button
                          type="button"
                          disabled={inspectingBatch}
                          onClick={() => void handleLoadSampleMix()}
                          className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                        >
                          Load 3-video sample mix
                        </button>
                      </div>
                    </div>

                    {/* Batch Queue */}
                    {batchVideos.length > 0 && (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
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
                              className="w-20 aspect-video object-cover rounded-lg bg-slate-200 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#0B1220] truncate">
                                {idx + 1}. {vid.title}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-600 mt-1">
                                <CreatorAvatar
                                  name={vid.authorName}
                                  avatarUrl={vid.authorAvatarUrl}
                                  sizeClass="h-4 w-4 text-[8px]"
                                />
                                <span className="truncate font-semibold">{vid.authorName}</span>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-500 tabular-nums shrink-0">
                                  {vid.durationMinutes}m
                                </span>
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

                    {/* Creators Included Chip Row with real profile photos */}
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
                        <label htmlFor="create-cover-thumb" className="block text-sm font-bold text-[#0B1220]">
                          2. Course cover thumbnail (Batch only)
                        </label>
                        <p className="text-xs text-slate-500">
                          Because this course mixes multiple creators, choose one clean cover image
                          for Explore. Creators&apos; names stay clearly shown below it.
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
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-slate-500">
                            Or pick a frame from your added videos:
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {batchVideos.slice(0, 6).map((v) => {
                              const thumb = `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
                              const active = batchCoverUrl === thumb || batchCoverUrl === v.thumbnailUrl;
                              return (
                                <button
                                  key={v.videoId}
                                  type="button"
                                  onClick={() => setBatchCoverUrl(thumb)}
                                  title={`Use frame from ${v.authorName}`}
                                  className={`rounded-lg overflow-hidden border-2 transition-[border-color,opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] cursor-pointer ${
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
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Shared Topic + Level + Submit Bar (Title ONLY shown in Batch mode!) */}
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
                        className="h-10 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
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
                        onChange={(e) => setLevel(e.target.value as DifficultyLevel)}
                        aria-label="Difficulty level"
                        className="h-10 px-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                      >
                        <option value="Beginner">Beginner</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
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
                      className="h-11 px-6 rounded-xl bg-gradient-to-b from-[#6366F1] to-[#4338CA] hover:from-[#5B52F0] hover:to-[#3730A3] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none text-white text-xs sm:text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(67,56,202,0.7),inset_0_1px_0_rgba(255,255,255,0.22)] inline-flex items-center gap-2 transition-[box-shadow,transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer disabled:cursor-not-allowed"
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
                        className="h-full bg-gradient-to-r from-[#4F46E5] to-[#0D9488] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]"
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

                {previewCard ? (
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
                          {previewCard.hours}h
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm leading-snug text-[#0B1220] line-clamp-2">
                        {previewCard.title}
                      </h3>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-dashed border-slate-300 overflow-hidden">
                    <div className="aspect-video w-full bg-slate-100/80 flex items-center justify-center p-4 text-center">
                      <p className="text-xs font-medium text-slate-400 max-w-[200px]">
                        {mode === "multi-creator"
                          ? "Add 2+ videos to preview your cover and creator names"
                          : mode === "long-video"
                          ? "Analyze a lecture to see its thumbnail and split chapters"
                          : "Preview a playlist to see its official YouTube card"}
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
                  <p className="text-[11px] font-semibold text-slate-600">
                    {previewCard.badge}
                  </p>
                )}

                <ul className="space-y-2 pt-2 border-t border-slate-200/80 text-xs text-[#526071]">
                  {[
                    "Official privacy-enhanced YouTube embed",
                    "Auto-advance countdown & transcript AI Q&A",
                    "Original creator views and credit preserved",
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
                      ? `Multi-Creator Course Ready: ${importMeta.episodeCount} Videos Across ${importMeta.creatorCount ?? 1} Channels`
                      : importMeta?.importType === "playlist"
                      ? `Playlist Imported: ${importMeta.episodeCount} Episodes Across ${importMeta.moduleCount} Modules`
                      : importMeta?.importType === "long-video-playlist"
                      ? `Long Lecture Split: ${importMeta.episodeCount} Structured Lessons`
                      : "Course Ready"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
                  Creators Credited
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
                      · {createdCourse.durationHours}h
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
                                {typeof l.startSeconds === "number" && typeof l.endSeconds === "number"
                                  ? `${formatSecondsCompact(l.startSeconds)}–${formatSecondsCompact(l.endSeconds)}`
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
                              {rowCreators.map((cr) => cr.name).join(", ")} · {getAllLessonsCount(c)} lessons · {c.durationHours}h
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
