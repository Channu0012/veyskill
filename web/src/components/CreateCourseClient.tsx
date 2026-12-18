"use client";

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  ImagePlus,
  Layers,
  ListVideo,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import {
  VeyskillAiPrismIcon,
  VeyskillPlayOrbIcon,
} from "@/components/VeyskillIcons";
import { getAllLessonsCount } from "@/data/courses";
import { resolveCreatorAttribution } from "@/data/creators";
import { getCustomCourses, saveCustomCourse } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

type BuilderMode = "playlist" | "long-video" | "multi-creator";

interface InspectedVideo {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  durationMinutes: number;
}

const SAMPLE_IMPORTS: {
  mode: BuilderMode;
  label: string;
  url: string;
}[] = [
  {
    mode: "playlist",
    label: "Playlist: Karpathy Neural Nets",
    url: "https://www.youtube.com/playlist?list=PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ",
  },
  {
    mode: "long-video",
    label: "Long Lecture: Docker 3-Hr Split",
    url: "https://www.youtube.com/watch?v=3c-iBn73dDE",
  },
  {
    mode: "long-video",
    label: "Deep Dive: Build GPT 2-Hr Split",
    url: "https://www.youtube.com/watch?v=kCc8FmEb1nY",
  },
];

const SAMPLE_MULTI_CREATOR_URLS = [
  "https://www.youtube.com/watch?v=aircAruvnKk",
  "https://www.youtube.com/watch?v=kCc8FmEb1nY",
  "https://www.youtube.com/watch?v=zjkBMFhNj_g",
];

const BUILD_STAGES = [
  "Reading official YouTube video details...",
  "Organizing modules, timestamps, and creator credit...",
  "Generating checkpoints and finishing course card...",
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
        const offsetX = (targetW - drawW) / 2;
        const offsetY = (targetH - drawH) / 2;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        resolve(dataUrl);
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
  const [url, setUrl] = useState(initialUrl);
  const [batchInputUrl, setBatchInputUrl] = useState("");
  const [batchVideos, setBatchVideos] = useState<InspectedVideo[]>([]);
  const [inspectingBatch, setInspectingBatch] = useState(false);

  const [customTitle, setCustomTitle] = useState("");
  const [coverThumbnailUrl, setCoverThumbnailUrl] = useState("");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [level, setLevel] = useState<DifficultyLevel>("Beginner");

  const [loading, setLoading] = useState(false);
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [importMeta, setImportMeta] = useState<{
    importType?: string;
    episodeCount?: number;
    moduleCount?: number;
    creatorCount?: number;
  } | null>(null);
  const [createdCourse, setCreatedCourse] = useState<Course | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const savedCustomCourses = rev >= 0 ? getCustomCourses() : [];
  const createdCreator = createdCourse ? resolveCreatorAttribution(createdCourse) : null;

  const trimmedUrl = url.trim();
  const detectedSingleVidId = useMemo(() => {
    const match = trimmedUrl.match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (match?.[1]) return match[1];
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmedUrl)) return trimmedUrl;
    return null;
  }, [trimmedUrl]);

  const suggestedThumbnails = useMemo(() => {
    if (mode === "multi-creator") {
      return batchVideos.map((v) => ({
        label: v.authorName,
        url: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      }));
    }
    if (detectedSingleVidId) {
      return [
        {
          label: "Video Frame",
          url: `https://i.ytimg.com/vi/${detectedSingleVidId}/hqdefault.jpg`,
        },
        {
          label: "Chapter Frame",
          url: `https://i.ytimg.com/vi/${detectedSingleVidId}/mqdefault.jpg`,
        },
      ];
    }
    return [];
  }, [mode, batchVideos, detectedSingleVidId]);

  const effectivePreviewThumb =
    coverThumbnailUrl.trim() ||
    suggestedThumbnails[0]?.url ||
    "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg";

  const previewTitle =
    customTitle.trim() ||
    (mode === "multi-creator" && batchVideos.length > 0
      ? `${batchVideos[0].title.split(/[-|:]/)[0].trim()} & More`
      : mode === "playlist"
      ? "Structured Playlist Course"
      : "Split Long-Format Course");

  const previewCreatorLabel =
    mode === "multi-creator" && batchVideos.length > 0
      ? Array.from(new Set(batchVideos.map((v) => v.authorName))).join(", ")
      : "Original YouTube Creator";

  const previewHours =
    mode === "multi-creator" && batchVideos.length > 0
      ? Math.max(
          1,
          Math.round(batchVideos.reduce((s, v) => s + v.durationMinutes, 0) / 60)
        )
      : 2;

  const handleAddBatchVideo = async (rawToAdd?: string) => {
    const candidate = (rawToAdd ?? batchInputUrl).trim();
    if (!candidate || inspectingBatch) return;
    setError(null);
    setInspectingBatch(true);
    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "inspect", url: candidate }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        video?: InspectedVideo;
        error?: string;
      };
      if (!res.ok || !data.video) {
        setError(data.error || "Could not load that YouTube video link.");
        return;
      }
      setBatchVideos((prev) => {
        if (prev.some((v) => v.videoId === data.video!.videoId)) return prev;
        return [...prev, data.video!].slice(0, 15);
      });
      if (!coverThumbnailUrl) {
        setCoverThumbnailUrl(data.video.thumbnailUrl);
      }
      if (!rawToAdd) setBatchInputUrl("");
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
      const loaded: InspectedVideo[] = [];
      for (const sampleUrl of SAMPLE_MULTI_CREATOR_URLS) {
        const res = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "inspect", url: sampleUrl }),
        });
        const data = (await res.json()) as { ok?: boolean; video?: InspectedVideo };
        if (res.ok && data.video) {
          loaded.push(data.video);
        }
      }
      if (loaded.length > 0) {
        setBatchVideos(loaded);
        setCustomTitle("Neural Networks & Transformers Across Top Educators");
        setCoverThumbnailUrl(loaded[0].thumbnailUrl);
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
      setCoverThumbnailUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process thumbnail image.");
    }
  };

  const handleBuildCourse = async (
    e: FormEvent,
    overrideUrl?: string,
    overrideMode?: BuilderMode
  ) => {
    e.preventDefault();
    const activeMode = overrideMode ?? mode;

    if (activeMode === "multi-creator") {
      if (batchVideos.length < 2) {
        setError("Add at least 2 YouTube videos from one or more creators first.");
        return;
      }
    } else {
      const targetUrl = (overrideUrl ?? url).trim();
      if (!targetUrl) {
        setError(
          activeMode === "playlist"
            ? "Paste a public YouTube playlist link (?list=...) first."
            : "Paste a YouTube video link first."
        );
        return;
      }
    }

    setLoading(true);
    setBuildStepIdx(0);
    setError(null);

    const stepTimer1 = setTimeout(() => setBuildStepIdx(1), 650);
    const stepTimer2 = setTimeout(() => setBuildStepIdx(2), 1400);

    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          activeMode === "multi-creator"
            ? {
                mode: "multi-creator",
                urls: batchVideos.map((v) => `https://www.youtube.com/watch?v=${v.videoId}`),
                customTitle: customTitle.trim() || undefined,
                coverThumbnailUrl: coverThumbnailUrl.trim() || undefined,
                category: category || undefined,
                level,
              }
            : {
                mode: activeMode,
                url: (overrideUrl ?? url).trim(),
                customTitle: customTitle.trim() || undefined,
                coverThumbnailUrl: coverThumbnailUrl.trim() || undefined,
                category: category || undefined,
                level,
              }
        ),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        importType?: string;
        episodeCount?: number;
        moduleCount?: number;
        creatorCount?: number;
        course?: Course;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.course) {
        setError(data.error || "Unable to fetch metadata from YouTube.");
        setLoading(false);
        return;
      }

      saveCustomCourse(data.course);
      setCreatedCourse(data.course);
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

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="animate-aurora pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[44rem] rounded-full bg-indigo-400/10 blur-3xl"
        />

        <div className="relative max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          {/* Header */}
          <div className="space-y-3 text-center max-w-2xl mx-auto">
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
              Build a Structured Course From YouTube
            </h1>
            <p className="text-sm sm:text-base text-[#526071]">
              Pick how you want to start: import a playlist, split a long lecture into clean parts,
              or combine videos from multiple creators with your own cover thumbnail.
            </p>
          </div>

          {/* 3-Mode Studio Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: 3-MODE FORM & COVER CONTROLS */}
            <section className="lg:col-span-8 prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-5 sm:p-8 space-y-6">
              {/* 3 Mode Selector Tabs */}
              <div
                role="tablist"
                aria-label="Course builder mode"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl bg-slate-100/90 p-1.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "playlist"}
                  onClick={() => {
                    setMode("playlist");
                    setError(null);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    mode === "playlist"
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <ListVideo className="w-4 h-4 text-[#4F46E5] shrink-0" />
                  <div>
                    <p className="text-xs font-bold">YouTube Playlist</p>
                    <p className="text-[10px] text-slate-500">Series in order</p>
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "long-video"}
                  onClick={() => {
                    setMode("long-video");
                    setError(null);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    mode === "long-video"
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <Video className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div>
                    <p className="text-xs font-bold">Long Lecture Split</p>
                    <p className="text-[10px] text-slate-500">Break 1+ hr talks</p>
                  </div>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "multi-creator"}
                  data-testid="tab-multi-creator"
                  onClick={() => {
                    setMode("multi-creator");
                    setError(null);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    mode === "multi-creator"
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <Users className="w-4 h-4 text-amber-600 shrink-0" />
                  <div>
                    <p className="text-xs font-bold">Multi-Creator Batch</p>
                    <p className="text-[10px] text-slate-500">Mix different channels</p>
                  </div>
                </button>
              </div>

              <form onSubmit={(e) => void handleBuildCourse(e)} className="space-y-5">
                {mode !== "multi-creator" ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-white border border-slate-200 p-2 shadow-xs flex flex-col sm:flex-row gap-2 focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-indigo-500/15">
                      <div className="flex-1 flex items-center gap-2.5 pl-3">
                        <VeyskillPlayOrbIcon className="w-5 h-5 shrink-0" />
                        <input
                          type="text"
                          value={url}
                          onChange={(e) => {
                            setUrl(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder={
                            mode === "playlist"
                              ? "Paste YouTube playlist link (?list=...)..."
                              : "Paste a long YouTube lecture link (youtube.com/watch?v=...)..."
                          }
                          aria-label="YouTube Playlist or Video URL"
                          className="w-full h-11 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="btn-press h-11 px-6 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-70 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Building...</span>
                          </>
                        ) : (
                          <>
                            <VeyskillAiPrismIcon className="w-4 h-4" />
                            <span>Create Course</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Quick Test Examples */}
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                      <span className="font-semibold text-slate-500">Quick test:</span>
                      {SAMPLE_IMPORTS.map((item) => (
                        <button
                          key={item.url}
                          type="button"
                          disabled={loading}
                          onClick={() => {
                            setMode(item.mode);
                            setUrl(item.url);
                            void handleBuildCourse(
                              { preventDefault: () => {} } as FormEvent,
                              item.url,
                              item.mode
                            );
                          }}
                          className="btn-press px-3 py-1.5 rounded-full bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-[#4F46E5] font-medium cursor-pointer"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-white border border-slate-200 p-2 shadow-xs flex flex-col sm:flex-row gap-2 focus-within:border-[#4F46E5]">
                      <input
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
                        placeholder="Paste any YouTube video URL to add to this course..."
                        aria-label="Add YouTube video to batch course"
                        className="flex-1 h-10 px-3 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={inspectingBatch || !batchInputUrl.trim()}
                        onClick={() => void handleAddBatchVideo()}
                        className="btn-press h-10 px-4 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {inspectingBatch ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>Add Video</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">
                        Added <strong>{batchVideos.length}</strong> of 15 max videos (add at least 2)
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

                    {batchVideos.length > 0 && (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {batchVideos.map((vid, idx) => (
                          <div
                            key={vid.videoId}
                            className="rounded-xl bg-white border border-slate-200 p-2.5 flex items-center gap-3"
                          >
                            <Image
                              src={vid.thumbnailUrl}
                              alt={vid.title}
                              width={88}
                              height={50}
                              unoptimized
                              className="w-20 aspect-video object-cover rounded-lg bg-slate-100 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#0B1220] truncate">
                                {idx + 1}. {vid.title}
                              </p>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                                <span className="truncate font-medium">{vid.authorName}</span>
                                <span>·</span>
                                <span>{vid.durationMinutes} min</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveBatchItem(idx, -1)}
                                aria-label="Move video up"
                                className="h-7 w-7 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === batchVideos.length - 1}
                                onClick={() => moveBatchItem(idx, 1)}
                                aria-label="Move video down"
                                className="h-7 w-7 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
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
                                className="h-7 w-7 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Title, Topic & Cover Thumbnail Picker */}
                <div className="pt-4 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="create-course-title"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Course Title {mode === "multi-creator" ? "(Recommended)" : "(Optional override)"}
                    </label>
                    <input
                      id="create-course-title"
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={
                        mode === "multi-creator"
                          ? "e.g., Full-Stack React + Cloud Crash Course"
                          : "Leave blank to keep YouTube title"
                      }
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-[#0B1220] focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="create-cover-thumb"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Cover Thumbnail URL or Upload Image
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="create-cover-thumb"
                        type="url"
                        value={coverThumbnailUrl.startsWith("data:") ? "" : coverThumbnailUrl}
                        onChange={(e) => setCoverThumbnailUrl(e.target.value)}
                        placeholder="https://... or choose image →"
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
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#4F46E5]" />
                        <span>Upload</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Auto-Picked Video Frames from Added / Detected Videos */}
                {suggestedThumbnails.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Pick a thumbnail from included videos:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {suggestedThumbnails.slice(0, 5).map((item) => (
                        <button
                          key={item.url}
                          type="button"
                          onClick={() => setCoverThumbnailUrl(item.url)}
                          className={`rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                            coverThumbnailUrl === item.url
                              ? "border-[#4F46E5] ring-2 ring-indigo-500/20"
                              : "border-slate-200 opacity-80 hover:opacity-100"
                          }`}
                        >
                          <Image
                            src={item.url}
                            alt={item.label}
                            width={96}
                            height={54}
                            unoptimized
                            className="w-20 aspect-video object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Topic + Level + Multi-Creator Submit */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CategoryId | "")}
                      aria-label="Course topic"
                      className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                    >
                      <option value="">Topic: Auto-Detect</option>
                      <option value="ai-ml">AI &amp; Deep Learning</option>
                      <option value="computer-science">Computer Science</option>
                      <option value="software-dev">Software Engineering</option>
                      <option value="devops-cloud">Cloud &amp; DevOps</option>
                      <option value="data-science">Data &amp; SQL</option>
                      <option value="design-ux">UI/UX &amp; Design</option>
                    </select>

                    <select
                      value={level}
                      onChange={(e) => setLevel(e.target.value as DifficultyLevel)}
                      aria-label="Difficulty level"
                      className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                    >
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </div>

                  {mode === "multi-creator" && (
                    <button
                      type="submit"
                      disabled={loading || batchVideos.length < 2}
                      data-testid="build-multi-creator-btn"
                      className="btn-press h-10 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Building Course...</span>
                        </>
                      ) : (
                        <>
                          <VeyskillAiPrismIcon className="w-4 h-4" />
                          <span>Publish Multi-Creator Course</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {loading && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-2xl bg-white border border-indigo-200 p-4 space-y-2.5"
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
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#4F46E5] to-[#0EA597] transition-all duration-500"
                        style={{ width: `${Math.round(((buildStepIdx + 1) / 3) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium"
                  >
                    {error}
                  </div>
                )}
              </form>
            </section>

            {/* RIGHT: LIVE CLEAN EXPLORE CARD PREVIEW */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-3xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0B1220]">Card Preview</span>
                  <span className="text-[11px] font-medium text-slate-500">Shown on Explore</span>
                </div>

                {/* Live Mirror of Pure Zero-Overlay CourseCard */}
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
                  <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
                    <Image
                      src={effectivePreviewThumb}
                      alt={previewTitle}
                      width={480}
                      height={270}
                      unoptimized
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span className="h-5 w-5 rounded-full bg-indigo-50 text-[#4F46E5] text-[9px] font-bold flex items-center justify-center shrink-0">
                          YT
                        </span>
                        <span className="truncate font-medium">{previewCreatorLabel}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500 shrink-0 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {previewHours}h
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-sm leading-snug text-[#0B1220] line-clamp-2">
                      {previewTitle}
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-[#526071] leading-relaxed">
                  Cover thumbnails stay clean with zero overlaid badges. Every participating YouTuber
                  keeps direct credit and official video views inside the player.
                </p>
              </div>
            </aside>
          </div>

          {/* Live Generated Course Launch Preview */}
          {createdCourse && (
            <section
              aria-label="Generated structured course preview"
              className="animate-fade-up rounded-3xl bg-white border-2 border-[#0D9488]/40 p-6 sm:p-8 shadow-sm space-y-6"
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
                      ? `Long Lecture Split: ${importMeta.episodeCount} Study Parts`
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
                      {getAllLessonsCount(createdCourse)} Parts
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
                    {createdCourse.title}
                  </h2>
                  <div className="flex items-center gap-2.5 text-sm text-[#526071]">
                    {createdCreator && (
                      <CreatorAvatar
                        name={createdCreator.name}
                        avatarUrl={createdCreator.avatarUrl}
                        initials={createdCreator.initials}
                        accentColor={createdCreator.accentColor}
                        sizeClass="h-7 w-7 text-[10px]"
                      />
                    )}
                    <p>
                      <strong className="text-[#0B1220]">{createdCourse.instructor}</strong> ·{" "}
                      {createdCourse.durationHours}h
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 p-3.5 space-y-2 max-h-44 overflow-y-auto">
                    {createdCourse.modules.map((mod) => (
                      <div key={mod.id} className="text-xs">
                        <p className="font-bold text-[#0B1220]">{mod.title}</p>
                        <ul className="mt-1 space-y-1 text-slate-600 pl-2">
                          {mod.lessons.map((l) => (
                            <li key={l.id} className="truncate">
                              • {l.title} ({l.durationMinutes} min
                              {l.authorName ? ` · ${l.authorName}` : ""})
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

          {/* Saved Custom Courses */}
          {savedCustomCourses.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B1220]">
                Your Created Courses ({savedCustomCourses.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savedCustomCourses.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/learn/${c.slug}`}
                    className="card-lift rounded-2xl bg-[#F9FAFB] hover:bg-white border border-slate-200 p-4 flex items-center gap-4 hover:border-[#4F46E5]/40"
                  >
                    <Image
                      src={c.thumbnailUrl}
                      alt={c.title}
                      width={112}
                      height={63}
                      unoptimized
                      className="w-24 aspect-video object-cover rounded-lg bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm text-[#0B1220] line-clamp-2">
                        {c.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {c.instructor} · {getAllLessonsCount(c)} parts · {c.durationHours}h
                      </p>
                    </div>
                  </Link>
                ))}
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
