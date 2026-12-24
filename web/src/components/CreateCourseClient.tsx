"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Globe,
  ImagePlus,
  Layers,
  Link2,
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
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  AutonomousBuildPipeline,
  type PipelinePreviewCard,
  type PipelineStepItem,
} from "@/components/AutonomousBuildPipeline";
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
  formatTotalMinutesExact,
  normalizePartBoundaries,
  type LongVideoPartDraft,
} from "@/lib/youtubeLongSplitter";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

type BuilderMode = "auto" | "playlist" | "long-video" | "multi-creator";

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
const AUTO_OPEN_DELAY_SEC = 2;

const INITIAL_PIPELINE_STEPS = (modeLabel: string): PipelineStepItem[] => [
  { id: "detect", label: "Detect source & format", detail: modeLabel, status: "done" },
  { id: "timing", label: "Fetch exact timing, chapters & creators", status: "active" },
  { id: "meta", label: "Detect topic, level & language", status: "pending" },
  { id: "edu", label: "Verify educational content (EduGate)", status: "pending" },
  { id: "dedupe", label: "Check catalog for existing course", status: "pending" },
  { id: "build", label: "Structure modules, quizzes & open course", status: "pending" },
];

const BUILD_STAGES = [
  "Checking duplicates and verifying YouTube metadata...",
  "Structuring modules, timestamps, language, and caption windows...",
  "Generating checkpoints and opening your course...",
];

function detectInputKind(raw: string): {
  kind: "playlist" | "long-video" | "multi-creator" | null;
  listId?: string;
  videoId?: string;
  videoIds: string[];
  duplicateCount: number;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: null, videoIds: [], duplicateCount: 0 };

  const bulk = extractYoutubeIdsFromBulkText(trimmed, MAX_BATCH_VIDEOS);
  const single = extractYoutubeIdentifiers(trimmed);

  // If 2+ distinct YouTube video IDs appear in pasted text -> Multi-Creator Batch!
  if (bulk.videoIds.length >= 2) {
    return {
      kind: "multi-creator",
      videoIds: bulk.videoIds,
      duplicateCount: bulk.duplicateCount,
    };
  }
  // Playlist URL (?list=...)
  if (single.listId) {
    return {
      kind: "playlist",
      listId: single.listId,
      videoId: single.videoId ?? undefined,
      videoIds: bulk.videoIds,
      duplicateCount: bulk.duplicateCount,
    };
  }
  // Single YouTube video / lecture
  if (single.videoId) {
    return {
      kind: "long-video",
      videoId: single.videoId,
      videoIds: [single.videoId],
      duplicateCount: bulk.duplicateCount,
    };
  }
  return { kind: null, videoIds: [], duplicateCount: 0 };
}

function summarizeBatchStats(videos: InspectedBatchVideo[]) {
  const totalMinutes = videos.reduce((s, v) => s + (v.durationMinutes || 0), 0);
  const langCounts = new Map<string, { label: string; code: string; count: number }>();
  for (const v of videos) {
    if (v.languageCode && v.language) {
      const cur = langCounts.get(v.languageCode);
      if (cur) cur.count += 1;
      else langCounts.set(v.languageCode, { label: v.language, code: v.languageCode, count: 1 });
    }
  }
  const topLang = Array.from(langCounts.values()).sort((a, b) => b.count - a.count)[0];
  const lead = videos[0];
  const avgEdu =
    videos.length > 0
      ? Math.round(
          videos.reduce((s, v) => s + (v.certificateFitScore ?? v.eduScore ?? 75), 0) /
            videos.length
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
}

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
  const router = useRouter();
  const rev = useStorageRevision();

  // Default to ZERO-CLICK "auto" mode!
  const [mode, setMode] = useState<BuilderMode>("auto");
  const [omniInput, setOmniInput] = useState(initialUrl);
  const [clipboardError, setClipboardError] = useState<string | null>(null);

  // Autonomous Pipeline state
  const [pipelineActive, setPipelineActive] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState<
    "running" | "ready-new" | "ready-existing" | "blocked" | "error" | "paused"
  >("running");
  const [pipelineModeLabel, setPipelineModeLabel] = useState("Auto-Detecting");
  const [pipelineHeadline, setPipelineHeadline] = useState("Reading YouTube link...");
  const [pipelineSubline, setPipelineSubline] = useState<string | undefined>(undefined);
  const [pipelineProgress, setPipelineProgress] = useState(12);
  const [pipelineSteps, setPipelineSteps] = useState<PipelineStepItem[]>([]);
  const [pipelinePreview, setPipelinePreview] = useState<PipelinePreviewCard | null>(null);
  const [pipelineSkippedNote, setPipelineSkippedNote] = useState<string | null>(null);
  const [pipelineTargetSlug, setPipelineTargetSlug] = useState<string | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);

  // Manual Power Mode state
  const [playlistUrl, setPlaylistUrl] = useState("");
  const [inspectedPlaylist, setInspectedPlaylist] = useState<InspectedPlaylist | null>(null);
  const [inspectingPlaylist, setInspectingPlaylist] = useState(false);

  const [longUrl, setLongUrl] = useState("");
  const [inspectedLong, setInspectedLong] = useState<EnrichedLongVideo | null>(null);
  const [longParts, setLongParts] = useState<LongVideoPartDraft[]>([]);
  const [groupIntoModules, setGroupIntoModules] = useState(true);
  const [inspectingLong, setInspectingLong] = useState(false);
  const [inBatchOverlap, setInBatchOverlap] = useState<DuplicateCourseSummary[]>([]);

  const [batchInputUrl, setBatchInputUrl] = useState("");
  const [batchVideos, setBatchVideos] = useState<InspectedBatchVideo[]>([]);
  const [inspectingBatch, setInspectingBatch] = useState(false);
  const [batchCoverUrl, setBatchCoverUrl] = useState("");
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // Optional overrides (default "" => strictly auto-detected)
  const [customTitle, setCustomTitle] = useState("");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [level, setLevel] = useState<DifficultyLevel | "">("");
  const [languageCode, setLanguageCode] = useState<string>("");

  // Shared error/blocked/dup state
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
  const [createdCourse, setCreatedCourse] = useState<Course | null>(null);

  const pipelineRunIdRef = useRef(0);
  const pipelineAbortRef = useRef<AbortController | null>(null);
  const pipelineCustomizeRef = useRef<(() => void) | null>(null);
  const autoLaunchedKeyRef = useRef<string>("");
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const redirectPausedRef = useRef(false);

  const playlistAbortRef = useRef<AbortController | null>(null);
  const longAbortRef = useRef<AbortController | null>(null);
  const lastFetchedPlaylistRef = useRef<string>("");
  const lastFetchedLongRef = useRef<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const savedCustomCourses = rev >= 0 ? getCustomCourses() : [];
  const detectedOmni = useMemo(() => detectInputKind(omniInput), [omniInput]);

  const stopCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSeconds(null);
  }, []);

  const openCourseSlug = useCallback(
    (slug: string) => {
      stopCountdown();
      router.push(`/learn/${slug}`);
    },
    [router, stopCountdown]
  );

  const startAutoOpenCountdown = useCallback(
    (slug: string) => {
      stopCountdown();
      if (redirectPausedRef.current) return;
      let left = AUTO_OPEN_DELAY_SEC;
      setCountdownSeconds(left);
      countdownTimerRef.current = setInterval(() => {
        if (redirectPausedRef.current) {
          stopCountdown();
          return;
        }
        left -= 1;
        if (left <= 0) {
          stopCountdown();
          router.push(`/learn/${slug}`);
        } else {
          setCountdownSeconds(left);
        }
      }, 1000);
    },
    [router, stopCountdown]
  );

  useEffect(() => {
    return () => {
      pipelineAbortRef.current?.abort();
      playlistAbortRef.current?.abort();
      longAbortRef.current?.abort();
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    };
  }, []);

  const clearFeedback = useCallback(() => {
    setError(null);
    setBlockedMeta(null);
    setDuplicateCourse(null);
    setInBatchOverlap([]);
    setClipboardError(null);
  }, []);

  const resetAutoPipeline = useCallback(() => {
    pipelineRunIdRef.current += 1;
    pipelineAbortRef.current?.abort();
    stopCountdown();
    redirectPausedRef.current = false;
    autoLaunchedKeyRef.current = "";
    setPipelineActive(false);
    setPipelineStatus("running");
    setPipelineProgress(12);
    setPipelineSteps([]);
    setPipelinePreview(null);
    setPipelineSkippedNote(null);
    setPipelineTargetSlug(null);
    setOmniInput("");
    clearFeedback();
  }, [stopCountdown, clearFeedback]);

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

  // =========================================================
  // ZERO-CLICK AUTONOMOUS PIPELINE (Paste -> Detect -> Build -> Open!)
  // =========================================================
  const runAutoPipeline = useCallback(
    async (rawText: string) => {
      const detected = detectInputKind(rawText);
      if (!detected.kind) {
        setError("Paste any valid YouTube playlist URL, video URL, or multiple video links.");
        return;
      }

      const dedupeKey =
        detected.kind === "playlist"
          ? `pl:${detected.listId}`
          : detected.kind === "multi-creator"
          ? `batch:${[...detected.videoIds].sort().join(",")}`
          : `vid:${detected.videoId}`;
      if (autoLaunchedKeyRef.current === dedupeKey && pipelineActive) return;

      pipelineAbortRef.current?.abort();
      const ctrl = new AbortController();
      pipelineAbortRef.current = ctrl;
      const runId = ++pipelineRunIdRef.current;
      autoLaunchedKeyRef.current = dedupeKey;
      redirectPausedRef.current = false;
      stopCountdown();
      clearFeedback();

      const alive = () => pipelineRunIdRef.current === runId && !ctrl.signal.aborted;

      const modeLabel =
        detected.kind === "playlist"
          ? "YouTube Playlist"
          : detected.kind === "multi-creator"
          ? `Multi-Creator Batch · ${detected.videoIds.length} videos`
          : "Long Lecture / Video Auto-Split";

      setMode("auto");
      setPipelineActive(true);
      setPipelineStatus("running");
      setPipelineModeLabel(modeLabel);
      setPipelineHeadline("Auto-detecting everything from YouTube...");
      setPipelineSubline("Zero manual input needed — fetching exact timing, topic, language & quizzes.");
      setPipelineProgress(18);
      setPipelinePreview(null);
      setPipelineSkippedNote(null);
      setPipelineTargetSlug(null);
      setPipelineSteps(INITIAL_PIPELINE_STEPS(modeLabel));

      const updateStep = (
        id: string,
        patch: Partial<Pick<PipelineStepItem, "status" | "detail" | "label">>
      ) => {
        setPipelineSteps((prev) =>
          prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
        );
      };

      const failPipeline = (
        kind: "blocked" | "error",
        stepId: string,
        msg: string,
        blocked?: { contentType: string; reason: string; offendingTitle?: string }
      ) => {
        setPipelineSteps((prev) => {
          const errIdx = prev.findIndex((s) => s.id === stepId);
          return prev.map((s, idx) => {
            if (idx === errIdx) return { ...s, status: "error", detail: msg };
            if (idx < errIdx && (s.status === "active" || s.status === "pending")) {
              return { ...s, status: "done", detail: s.detail || (kind === "blocked" ? "Metadata checked" : undefined) };
            }
            if (s.status === "active") return { ...s, status: "pending" };
            return s;
          });
        });
        setPipelineStatus(kind);
        setPipelineProgress(100);
        setPipelineHeadline(
          kind === "blocked" ? "Blocked to protect course quality" : "Couldn't read that link"
        );
        setPipelineSubline(
          kind === "blocked"
            ? "Only educational courses, lectures, tutorials, and learning podcasts are allowed."
            : "Make sure the YouTube link is public and embeddable, then paste again."
        );
        if (blocked) setBlockedMeta(blocked);
        else setError(msg);
      };

      try {
        // ---- CASE A: YOUTUBE PLAYLIST ----
        if (detected.kind === "playlist") {
          pipelineCustomizeRef.current = () => {
            pipelineRunIdRef.current += 1;
            pipelineAbortRef.current?.abort();
            stopCountdown();
            setMode("playlist");
            setPlaylistUrl(rawText.trim());
            setPipelineActive(false);
          };

          const inspectRes = await fetch("/api/youtube/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({ action: "inspect-playlist", url: rawText.trim() }),
          });
          const inspectData = (await inspectRes.json()) as {
            ok?: boolean;
            code?: string;
            duplicate?: DuplicateCourseSummary;
            playlist?: InspectedPlaylist;
            error?: string;
            eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
          };
          if (!alive()) return;

          if (inspectData.duplicate) {
            const dup = inspectData.duplicate;
            updateStep("timing", {
              status: "done",
              detail: `${formatTotalMinutesExact(dup.totalMinutes, dup.durationHours)} · ${dup.lessonCount} lessons`,
            });
            updateStep("meta", { status: "done", detail: dup.language || "Detected" });
            updateStep("edu", { status: "done", detail: "Previously verified educational course" });
            updateStep("dedupe", { status: "done", detail: "Already published on Veyskill" });
            updateStep("build", { status: "done", detail: "Skipping rebuild — opening existing course!" });
            setPipelinePreview({
              thumbnailUrl: dup.thumbnailUrl,
              title: dup.title,
              creators: [{ name: dup.instructor }],
              totalMinutes: dup.totalMinutes,
              durationHours: dup.durationHours,
              episodeCount: dup.lessonCount,
              language: dup.language,
            });
            setPipelineTargetSlug(dup.slug);
            setPipelineProgress(100);
            setPipelineStatus("ready-existing");
            setPipelineHeadline("This course is already live on Veyskill!");
            setPipelineSubline("Taking you straight into it — zero rebuild needed.");
            startAutoOpenCountdown(dup.slug);
            return;
          }

          if (!inspectRes.ok || !inspectData.playlist) {
            if (inspectData.code === "NON_EDUCATIONAL_CONTENT" && inspectData.eduGate) {
              failPipeline("blocked", "edu", inspectData.eduGate.reason || "Blocked", {
                contentType: inspectData.eduGate.contentType || "entertainment",
                reason: inspectData.eduGate.reason || inspectData.error || "Not educational.",
                offendingTitle: inspectData.eduGate.offendingTitle,
              });
              return;
            }
            failPipeline(
              "error",
              "timing",
              inspectData.error || "Could not load that playlist. Verify it is public."
            );
            return;
          }

          const pl = inspectData.playlist;
          const exactDur = formatTotalMinutesExact(pl.totalMinutes, pl.estimatedHours);
          updateStep("timing", {
            status: "done",
            detail: `${exactDur} across ${pl.episodeCount} episodes`,
          });
          updateStep("meta", {
            status: "done",
            detail: `${pl.categoryLabel} · ${pl.level} · ${pl.language}`,
          });
          updateStep("edu", {
            status: "done",
            detail: `Approved · ${pl.certificateFitScore ?? pl.eduScore ?? 80}/100 educational score`,
          });
          updateStep("dedupe", { status: "done", detail: "New playlist — building course" });
          updateStep("build", {
            status: "active",
            detail: "Creating balanced modules, quizzes & transcript Q&A...",
          });
          setPipelineProgress(68);
          setPipelinePreview({
            thumbnailUrl: pl.thumbnailUrl,
            title: pl.title,
            creators: [{ name: pl.authorName, avatarUrl: pl.authorAvatarUrl }],
            totalMinutes: pl.totalMinutes,
            durationHours: pl.estimatedHours,
            episodeCount: pl.episodeCount,
            categoryLabel: pl.categoryLabel,
            level: pl.level,
            language: pl.language,
            eduScore: pl.certificateFitScore ?? pl.eduScore,
          });
          if (pl.skippedNonEduCount) {
            setPipelineSkippedNote(
              `Skipped ${pl.skippedNonEduCount} non-educational ${
                pl.skippedNonEduCount === 1 ? "clip" : "clips"
              } automatically.`
            );
          }
          setPipelineHeadline("Building your structured course...");
          setPipelineSubline(`${exactDur} · ${pl.categoryLabel} · ${pl.language}`);

          if (redirectPausedRef.current) return;

          const buildRes = await fetch("/api/youtube/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({ mode: "playlist", url: rawText.trim() }),
          });
          const buildData = (await buildRes.json()) as {
            ok?: boolean;
            code?: string;
            course?: Course;
            existingCourse?: DuplicateCourseSummary;
            error?: string;
          };
          if (!alive()) return;

          if (buildData.code === "DUPLICATE_COURSE" && buildData.existingCourse) {
            const dup = buildData.existingCourse;
            setPipelineTargetSlug(dup.slug);
            setPipelineStatus("ready-existing");
            setPipelineProgress(100);
            updateStep("build", { status: "done", detail: "Opening existing course!" });
            startAutoOpenCountdown(dup.slug);
            return;
          }
          if (!buildRes.ok || !buildData.course) {
            failPipeline("error", "build", buildData.error || "Could not finalize playlist course.");
            return;
          }

          saveCustomCourse(buildData.course);
          setCreatedCourse(buildData.course);
          setPipelineTargetSlug(buildData.course.slug);
          setPipelineProgress(100);
          setPipelineStatus("ready-new");
          setPipelineHeadline("Everything is ready — opening your course!");
          const builtMods = buildData.course.modules.length;
          const builtLessons = getAllLessonsCount(buildData.course);
          setPipelineSubline(
            `${builtMods} ${builtMods === 1 ? "module" : "modules"} · ${builtLessons} ${
              builtLessons === 1 ? "lesson" : "lessons"
            } · ${exactDur}`
          );
          updateStep("build", {
            status: "done",
            detail: `${buildData.course.modules.length} modules built & verified!`,
          });
          setPipelinePreview((prev) =>
            prev
              ? {
                  ...prev,
                  moduleCount: buildData.course!.modules.length,
                  episodeCount: getAllLessonsCount(buildData.course!),
                }
              : prev
          );
          triggerCompanionEvent("certificate", "Your course is ready! Let's jump right in.");
          startAutoOpenCountdown(buildData.course.slug);
          return;
        }

        // ---- CASE B: SINGLE LONG LECTURE / VIDEO ----
        if (detected.kind === "long-video") {
          pipelineCustomizeRef.current = () => {
            pipelineRunIdRef.current += 1;
            pipelineAbortRef.current?.abort();
            stopCountdown();
            setMode("long-video");
            setLongUrl(rawText.trim());
            setPipelineActive(false);
          };

          const inspectRes = await fetch("/api/youtube/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({ action: "inspect-long", url: rawText.trim() }),
          });
          const inspectData = (await inspectRes.json()) as {
            ok?: boolean;
            code?: string;
            duplicate?: DuplicateCourseSummary;
            video?: EnrichedLongVideo;
            error?: string;
            eduGate?: { contentType?: string; reason?: string; offendingTitle?: string };
          };
          if (!alive()) return;

          if (inspectData.duplicate) {
            const dup = inspectData.duplicate;
            updateStep("timing", {
              status: "done",
              detail: `${formatTotalMinutesExact(dup.totalMinutes, dup.durationHours)} · ${dup.lessonCount} lessons`,
            });
            updateStep("meta", { status: "done", detail: dup.language || "Detected" });
            updateStep("edu", { status: "done", detail: "Previously verified educational course" });
            updateStep("dedupe", { status: "done", detail: "Already published on Veyskill" });
            updateStep("build", { status: "done", detail: "Skipping rebuild — opening existing course!" });
            setPipelinePreview({
              thumbnailUrl: dup.thumbnailUrl,
              title: dup.title,
              creators: [{ name: dup.instructor }],
              totalMinutes: dup.totalMinutes,
              durationHours: dup.durationHours,
              episodeCount: dup.lessonCount,
              language: dup.language,
            });
            setPipelineTargetSlug(dup.slug);
            setPipelineProgress(100);
            setPipelineStatus("ready-existing");
            setPipelineHeadline("This course is already live on Veyskill!");
            setPipelineSubline("Taking you straight into it — zero rebuild needed.");
            startAutoOpenCountdown(dup.slug);
            return;
          }

          if (!inspectRes.ok || !inspectData.video) {
            if (inspectData.code === "NON_EDUCATIONAL_CONTENT" && inspectData.eduGate) {
              failPipeline("blocked", "edu", inspectData.eduGate.reason || "Blocked", {
                contentType: inspectData.eduGate.contentType || "entertainment",
                reason: inspectData.eduGate.reason || inspectData.error || "Not educational.",
                offendingTitle: inspectData.eduGate.offendingTitle,
              });
              return;
            }
            failPipeline(
              "error",
              "timing",
              inspectData.error || "Could not analyze that YouTube lecture."
            );
            return;
          }

          const vid = inspectData.video;
          if (vid.durationUnavailable || vid.durationSeconds <= 60) {
            // Switch seamlessly to manual splitter if YouTube hid video length
            setMode("long-video");
            setLongUrl(rawText.trim());
            setInspectedLong(vid);
            setPipelineActive(false);
            setError("YouTube did not publish exact length for this video — enter its duration to split it.");
            return;
          }

          const totalMins = Math.max(1, Math.round(vid.durationSeconds / 60));
          const hours = Math.max(0.5, Math.round((totalMins / 60) * 10) / 10);
          const chapterLabel =
            vid.chapterSource === "youtube-chapters"
              ? `${vid.markers.length} official chapters`
              : vid.chapterSource === "description-timestamps"
              ? `${vid.markers.length} description chapters`
              : vid.chapterSource === "transcript-topics"
              ? `${vid.markers.length} transcript topic splits`
              : "Auto-balanced sections";

          updateStep("timing", {
            status: "done",
            detail: `${formatTotalMinutesExact(totalMins, hours)} · ${chapterLabel}`,
          });
          updateStep("meta", {
            status: "done",
            detail: `${vid.categoryLabel ?? "General"} · ${vid.level ?? "Beginner"} · ${vid.language ?? "English"}`,
          });
          updateStep("edu", {
            status: "done",
            detail: `Approved · ${vid.certificateFitScore ?? vid.eduScore ?? 80}/100 educational score`,
          });
          updateStep("dedupe", { status: "done", detail: "Unique lecture — creating structured course" });
          updateStep("build", {
            status: "active",
            detail: "Splitting into modules, timestamp chapters & checkpoint quizzes...",
          });
          setPipelineProgress(68);
          setPipelinePreview({
            thumbnailUrl: vid.thumbnailUrl,
            title: vid.title,
            creators: [{ name: vid.authorName, avatarUrl: vid.authorAvatarUrl }],
            totalMinutes: totalMins,
            durationHours: hours,
            episodeCount: Math.max(1, vid.markers.length || 1),
            categoryLabel: vid.categoryLabel,
            level: vid.level,
            language: vid.language,
            eduScore: vid.certificateFitScore ?? vid.eduScore,
          });
          setPipelineHeadline("Auto-splitting lecture into structured lessons...");
          setPipelineSubline(`${formatTotalMinutesExact(totalMins, hours)} · ${chapterLabel}`);

          if (redirectPausedRef.current) return;

          const buildRes = await fetch("/api/youtube/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({
              mode: "long-video",
              url: rawText.trim(),
              groupIntoModules: true,
            }),
          });
          const buildData = (await buildRes.json()) as {
            ok?: boolean;
            code?: string;
            course?: Course;
            existingCourse?: DuplicateCourseSummary;
            error?: string;
          };
          if (!alive()) return;

          if (buildData.code === "DUPLICATE_COURSE" && buildData.existingCourse) {
            const dup = buildData.existingCourse;
            setPipelineTargetSlug(dup.slug);
            setPipelineStatus("ready-existing");
            setPipelineProgress(100);
            updateStep("build", { status: "done", detail: "Opening existing course!" });
            startAutoOpenCountdown(dup.slug);
            return;
          }
          if (!buildRes.ok || !buildData.course) {
            failPipeline("error", "build", buildData.error || "Could not finalize this lecture course.");
            return;
          }

          saveCustomCourse(buildData.course);
          setCreatedCourse(buildData.course);
          setPipelineTargetSlug(buildData.course.slug);
          setPipelineProgress(100);
          setPipelineStatus("ready-new");
          setPipelineHeadline("Everything is ready — opening your course!");
          const builtModsL = buildData.course.modules.length;
          const builtLessonsL = getAllLessonsCount(buildData.course);
          setPipelineSubline(
            `${builtModsL} ${builtModsL === 1 ? "module" : "modules"} · ${builtLessonsL} ${
              builtLessonsL === 1 ? "lesson" : "lessons"
            } · ${formatTotalMinutesExact(totalMins, hours)}`
          );
          updateStep("build", {
            status: "done",
            detail: `${getAllLessonsCount(buildData.course)} lessons built & verified!`,
          });
          setPipelinePreview((prev) =>
            prev
              ? {
                  ...prev,
                  moduleCount: buildData.course!.modules.length,
                  episodeCount: getAllLessonsCount(buildData.course!),
                }
              : prev
          );
          triggerCompanionEvent("certificate", "Lecture split complete! Opening your course.");
          startAutoOpenCountdown(buildData.course.slug);
          return;
        }

        // ---- CASE C: MULTI-CREATOR BATCH (2-30 links pasted at once!) ----
        pipelineCustomizeRef.current = () => {
          pipelineRunIdRef.current += 1;
          pipelineAbortRef.current?.abort();
          stopCountdown();
          setMode("multi-creator");
          setBatchInputUrl(rawText.trim());
          setPipelineActive(false);
        };

        const bulkRes = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            action: "inspect-batch-bulk",
            bulkText: rawText,
          }),
        });
        const bulkData = (await bulkRes.json()) as {
          ok?: boolean;
          added?: InspectedBatchVideo[];
          skippedDuplicatesCount?: number;
          blocked?: { videoId: string; title: string; contentType: string; reason: string }[];
          error?: string;
        };
        if (!alive()) return;

        const verified = bulkData.added ?? [];
        if (verified.length < 2) {
          if (bulkData.blocked && bulkData.blocked.length > 0) {
            failPipeline("blocked", "edu", bulkData.blocked[0].reason, {
              contentType: bulkData.blocked[0].contentType,
              reason: bulkData.blocked[0].reason,
              offendingTitle: bulkData.blocked[0].title,
            });
            return;
          }
          failPipeline(
            "error",
            "timing",
            "Need at least 2 valid public educational videos to form a multi-creator course."
          );
          return;
        }

        const stats = summarizeBatchStats(verified);
        const creatorMap = new Map<string, { name: string; avatarUrl?: string }>();
        for (const v of verified) {
          const k = v.authorName.trim().toLowerCase();
          if (!creatorMap.has(k)) {
            creatorMap.set(k, { name: v.authorName.trim(), avatarUrl: v.authorAvatarUrl });
          }
        }
        const creators = Array.from(creatorMap.values());
        const exactDur = formatTotalMinutesExact(stats.totalMinutes, stats.durationHours);

        updateStep("timing", {
          status: "done",
          detail: `${exactDur} across ${verified.length} videos (${creators.length} ${creators.length === 1 ? "creator" : "creators"})`,
        });
        updateStep("meta", {
          status: "done",
          detail: `${stats.categoryLabel} · ${stats.level} · ${stats.language}`,
        });
        updateStep("edu", {
          status: "done",
          detail: `Verified ${verified.length} educational videos`,
        });
        setPipelineProgress(56);
        setPipelinePreview({
          thumbnailUrl: verified[0].thumbnailUrl,
          title: verified[0].title,
          creators,
          totalMinutes: stats.totalMinutes,
          durationHours: stats.durationHours,
          episodeCount: verified.length,
          categoryLabel: stats.categoryLabel,
          level: stats.level,
          language: stats.language,
          eduScore: stats.eduScore,
        });

        const notes: string[] = [];
        if ((bulkData.skippedDuplicatesCount ?? 0) > 0) {
          notes.push(`Removed ${bulkData.skippedDuplicatesCount} duplicate links`);
        }
        if ((bulkData.blocked?.length ?? 0) > 0) {
          notes.push(`Skipped ${bulkData.blocked!.length} non-educational clips`);
        }
        if (notes.length > 0) setPipelineSkippedNote(`${notes.join(" · ")}.`);

        // Duplicate batch check
        const urls = verified.map((v) => `https://www.youtube.com/watch?v=${v.videoId}`);
        const dupRes = await fetch("/api/youtube/check-duplicate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({ mode: "multi-creator", urls }),
        });
        const dupData = (await dupRes.json()) as {
          match?: { kind?: string; course?: DuplicateCourseSummary };
        };
        if (!alive()) return;

        if (dupData?.match?.kind === "exact-batch" && dupData.match.course) {
          const dup = dupData.match.course;
          updateStep("dedupe", { status: "done", detail: "Exact batch already on Veyskill!" });
          updateStep("build", { status: "done", detail: "Skipping rebuild — opening existing course!" });
          setPipelinePreview((prev) =>
            prev ? { ...prev, title: dup.title, thumbnailUrl: dup.thumbnailUrl } : prev
          );
          setPipelineTargetSlug(dup.slug);
          setPipelineProgress(100);
          setPipelineStatus("ready-existing");
          setPipelineHeadline("This exact batch course is already live!");
          setPipelineSubline("Taking you straight into it now.");
          startAutoOpenCountdown(dup.slug);
          return;
        }

        updateStep("dedupe", { status: "done", detail: "Unique mix — building combined track" });
        updateStep("build", {
          status: "active",
          detail: "Combining creators, auto-titling & generating checkpoints...",
        });
        setPipelineProgress(76);
        setPipelineHeadline("Publishing your multi-creator track...");

        const buildRes = await fetch("/api/youtube/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({ mode: "multi-creator", urls }),
        });
        const buildData = (await buildRes.json()) as {
          ok?: boolean;
          course?: Course;
          error?: string;
        };
        if (!alive()) return;

        if (!buildRes.ok || !buildData.course) {
          failPipeline("error", "build", buildData.error || "Could not build multi-creator course.");
          return;
        }

        saveCustomCourse(buildData.course);
        setCreatedCourse(buildData.course);
        setPipelineTargetSlug(buildData.course.slug);
        setPipelineProgress(100);
        setPipelineStatus("ready-new");
        setPipelineHeadline("Everything is ready — opening your course!");
        const builtModsB = buildData.course.modules.length;
        setPipelineSubline(
          `${builtModsB} ${builtModsB === 1 ? "module" : "modules"} · ${verified.length} ${
            verified.length === 1 ? "video" : "videos"
          } · ${exactDur}`
        );
        updateStep("build", {
          status: "done",
          detail: `${creators.length} creators credited & course live!`,
        });
        setPipelinePreview((prev) =>
          prev
            ? {
                ...prev,
                title: buildData.course!.title,
                moduleCount: buildData.course!.modules.length,
              }
            : prev
        );
        triggerCompanionEvent("certificate", "Your multi-creator track is live! Opening now.");
        startAutoOpenCountdown(buildData.course.slug);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        failPipeline("error", "timing", "Network issue contacting YouTube. Please paste again.");
      }
    },
    [pipelineActive, stopCountdown, clearFeedback, startAutoOpenCountdown]
  );

  // Auto-start when redirected from Navbar search (`/create?url=...`)
  const initialTriggeredRef = useRef(false);
  useEffect(() => {
    if (!initialUrl || initialTriggeredRef.current) return;
    initialTriggeredRef.current = true;
    const t = setTimeout(() => {
      void runAutoPipeline(initialUrl);
    }, 60);
    return () => clearTimeout(t);
  }, [initialUrl, runAutoPipeline]);

  // Debounced auto-start when user types a valid URL into Auto Omni-Box
  useEffect(() => {
    if (mode !== "auto" || pipelineActive) return;
    if (!detectedOmni.kind) return;
    const timer = setTimeout(() => {
      void runAutoPipeline(omniInput);
    }, 450);
    return () => clearTimeout(timer);
  }, [mode, omniInput, detectedOmni.kind, pipelineActive, runAutoPipeline]);

  const handleOmniPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData?.getData("text") ?? "";
    if (pasted && detectInputKind(pasted).kind) {
      e.preventDefault();
      setOmniInput(pasted);
      setClipboardError(null);
      setTimeout(() => {
        void runAutoPipeline(pasted);
      }, 20);
    }
  };

  const handleClipboardButton = async () => {
    setClipboardError(null);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setClipboardError("Your clipboard is empty — copy a YouTube link first.");
        return;
      }
      setOmniInput(text);
      void runAutoPipeline(text);
    } catch {
      setClipboardError("Allow clipboard permission or press Ctrl+V inside the box.");
    }
  };

  const handleOmniSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runAutoPipeline(omniInput);
  };

  // =========================================================
  // MANUAL POWER MODES (Playlist, Long Split, Batch Mix)
  // =========================================================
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

  const batchSummaryStats = useMemo(
    () => summarizeBatchStats(batchVideos),
    [batchVideos]
  );

  const handleInspectPlaylist = useCallback(
    async (overrideUrl?: string) => {
      const candidate = (overrideUrl ?? playlistUrl).trim();
      if (!candidate) return;
      const { listId, videoId } = extractYoutubeIdentifiers(candidate);
      if (!listId && videoId) {
        setMode("long-video");
        setLongUrl(candidate);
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
          duplicate?: DuplicateCourseSummary;
          playlist?: InspectedPlaylist;
          code?: string;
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
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError("Network issue checking that playlist link. Please retry.");
      } finally {
        if (!ctrl.signal.aborted) setInspectingPlaylist(false);
      }
    },
    [playlistUrl, clearFeedback, handleApiErrorResponse]
  );

  const handleInspectLongVideo = useCallback(
    async (overrideUrl?: string) => {
      const candidate = (overrideUrl ?? longUrl).trim();
      if (!candidate) return;
      const { videoId, listId } = extractYoutubeIdentifiers(candidate);
      if (!videoId && listId) {
        setMode("playlist");
        setPlaylistUrl(candidate);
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
          duplicate?: DuplicateCourseSummary;
          inBatchCourses?: DuplicateCourseSummary[];
          video?: EnrichedLongVideo;
          code?: string;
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
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setError("Network issue analyzing that lecture. Please retry.");
      } finally {
        if (!ctrl.signal.aborted) setInspectingLong(false);
      }
    },
    [longUrl, clearFeedback, handleApiErrorResponse]
  );

  useEffect(() => {
    if (mode !== "playlist") return;
    const { listId, videoId } = extractYoutubeIdentifiers(playlistUrl);
    if (!listId && !videoId) return;
    if (listId && listId === lastFetchedPlaylistRef.current && (inspectedPlaylist || duplicateCourse)) {
      return;
    }
    const timer = setTimeout(() => {
      void handleInspectPlaylist(playlistUrl);
    }, 300);
    return () => clearTimeout(timer);
  }, [mode, playlistUrl, handleInspectPlaylist, inspectedPlaylist, duplicateCourse]);

  useEffect(() => {
    if (mode !== "long-video") return;
    const { videoId, listId } = extractYoutubeIdentifiers(longUrl);
    if (!videoId && !listId) return;
    if (videoId && videoId === lastFetchedLongRef.current && (inspectedLong || duplicateCourse)) {
      return;
    }
    const timer = setTimeout(() => {
      void handleInspectLongVideo(longUrl);
    }, 300);
    return () => clearTimeout(timer);
  }, [mode, longUrl, handleInspectLongVideo, inspectedLong, duplicateCourse]);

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
      if (incoming.length > 0)
        notes.push(`Added ${incoming.length} verified ${incoming.length === 1 ? "video" : "videos"}`);
      if ((data.skippedDuplicatesCount ?? 0) > 0)
        notes.push(
          `removed ${data.skippedDuplicatesCount} ${data.skippedDuplicatesCount === 1 ? "duplicate" : "duplicates"}`
        );
      if ((data.blocked?.length ?? 0) > 0) {
        notes.push(`blocked ${data.blocked!.length} non-educational clips`);
        setBlockedMeta({
          contentType: data.blocked![0].contentType,
          reason: data.blocked![0].reason,
          offendingTitle: data.blocked![0].title,
        });
      }
      if (notes.length > 0) setBatchNotice(`${notes.join(" · ")}.`);
      setBatchInputUrl("");
    } catch {
      setError("Network issue checking those YouTube links. Please retry.");
    } finally {
      setInspectingBatch(false);
    }
  };

  const handleBatchPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData?.getData("text") ?? "";
    if (pasted && detectInputKind(pasted).videoIds.length > 0) {
      e.preventDefault();
      setBatchInputUrl(pasted);
      void handleAddBatchInput(pasted);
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
        setDeleteError(body?.error || "Could not remove this course right now.");
        return;
      }
      deleteCustomCourse(slugToDelete);
      if (createdCourse?.slug === slugToDelete) setCreatedCourse(null);
      setConfirmDeleteSlug(null);
    } catch {
      setDeleteError("Network error while removing this course. Please try again.");
    } finally {
      setDeletingSlug(null);
    }
  };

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
      setError("Add at least 2 different YouTube videos first.");
      return;
    }

    setLoading(true);
    setBuildStepIdx(0);
    const t1 = setTimeout(() => setBuildStepIdx(1), 650);
    const t2 = setTimeout(() => setBuildStepIdx(2), 1400);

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
      triggerCompanionEvent("certificate", "Course ready! Taking you right in.");
      router.push(`/learn/${data.course.slug}`);
    } catch {
      setError("Network timeout while contacting YouTube. Please retry.");
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      setLoading(false);
    }
  };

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

  const manualPreviewCard = useMemo(() => {
    if (mode === "playlist" && inspectedPlaylist) {
      return {
        thumbnailUrl: inspectedPlaylist.thumbnailUrl,
        title: inspectedPlaylist.title,
        creators: [{ name: inspectedPlaylist.authorName, avatarUrl: inspectedPlaylist.authorAvatarUrl }],
        totalMinutes: inspectedPlaylist.totalMinutes,
        hours: inspectedPlaylist.estimatedHours,
        language: inspectedPlaylist.language,
      };
    }
    if (mode === "long-video" && inspectedLong) {
      const m = Math.max(1, Math.round(inspectedLong.durationSeconds / 60));
      return {
        thumbnailUrl: inspectedLong.thumbnailUrl,
        title: inspectedLong.title,
        creators: [{ name: inspectedLong.authorName, avatarUrl: inspectedLong.authorAvatarUrl }],
        totalMinutes: m,
        hours: Math.max(0.5, Math.round((m / 60) * 10) / 10),
        language: inspectedLong.language ?? "English",
      };
    }
    if (mode === "multi-creator" && batchVideos.length > 0) {
      const lead = batchVideos[0];
      return {
        thumbnailUrl: batchCoverUrl.trim() || lead.thumbnailUrl,
        title: customTitle.trim() || `${lead.title.split(/[-|:]/)[0].trim()} — Curated Track`,
        creators: uniqueBatchCreators,
        totalMinutes: batchSummaryStats.totalMinutes,
        hours: batchSummaryStats.durationHours,
        language: languageCode
          ? SUPPORTED_COURSE_LANGUAGES.find((l) => l.code === languageCode)?.label ??
            batchSummaryStats.language
          : batchSummaryStats.language,
      };
    }
    return null;
  }, [
    mode,
    inspectedPlaylist,
    inspectedLong,
    batchVideos,
    batchCoverUrl,
    customTitle,
    uniqueBatchCreators,
    batchSummaryStats,
    languageCode,
  ]);

  const canSubmitManual =
    !loading &&
    !duplicateCourse &&
    ((mode === "playlist" && Boolean(playlistUrl.trim()) && !inspectingPlaylist) ||
      (mode === "long-video" &&
        Boolean(longUrl.trim()) &&
        !inspectingLong &&
        (!inspectedLong || (!inspectedLong.durationUnavailable && longParts.length >= 1))) ||
      (mode === "multi-creator" && batchVideos.length >= 2 && !inspectingBatch));

  const OmniLeadIcon =
    detectedOmni.kind === "playlist"
      ? ListVideo
      : detectedOmni.kind === "multi-creator"
      ? Users
      : detectedOmni.kind === "long-video"
      ? Scissors
      : Link2;

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />

      <main className="relative flex-1 overflow-x-clip">
        <div
          aria-hidden="true"
          className="vey-hero-canvas pointer-events-none absolute inset-x-0 top-0 h-[34rem]"
        />
        <div
          aria-hidden="true"
          className="vey-dot-field pointer-events-none absolute inset-x-0 top-0 h-[28rem]"
        />

        <div className="relative max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
          {/* Calm Architectural Centered Hero */}
          <header className="text-center space-y-5 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200/90 shadow-2xs text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Zero-Click Course Studio</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display font-extrabold text-3xl sm:text-[3.1rem] leading-[1.06] tracking-tight text-[#0B1220] text-balance">
                Paste a link. Everything builds &amp; opens itself.
              </h1>
              <p className="text-sm sm:text-base text-[#526071] max-w-2xl mx-auto leading-relaxed">
                Drop any public YouTube playlist, long lecture, or batch of up to 30 video links.
                Timing, chapters, topic, language, EduGate checks, and quizzes all detect
                automatically — zero typing required.
              </p>
            </div>

            {/* Clean Mode Switcher — single horizontal bar on mobile & desktop */}
            <div className="flex justify-center">
              <div
                role="tablist"
                aria-label="Course builder mode"
                className="grid grid-cols-4 sm:inline-flex gap-0.5 sm:gap-1 rounded-2xl bg-white/90 backdrop-blur-sm border border-slate-200/90 shadow-[0_2px_12px_-6px_rgba(11,18,32,0.1)] p-1 w-full sm:w-auto max-w-md sm:max-w-none"
              >
                {(
                  [
                    { id: "auto" as const, label: "Auto", shortLabel: "Auto", Icon: Sparkles, accent: "text-[#4F46E5]", testId: "tab-auto" },
                    { id: "playlist" as const, label: "Playlist", shortLabel: "Playlist", Icon: ListVideo, accent: "text-[#4F46E5]", testId: "tab-playlist" },
                    { id: "long-video" as const, label: "Long Split", shortLabel: "Split", Icon: Scissors, accent: "text-[#0D9488]", testId: "tab-long-video" },
                    { id: "multi-creator" as const, label: "Batch Mix", shortLabel: "Batch", Icon: Users, accent: "text-amber-600", testId: "tab-multi-creator" },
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
                        pipelineAbortRef.current?.abort();
                        stopCountdown();
                        setPipelineActive(false);
                        setMode(tab.id);
                        clearFeedback();
                        setBatchNotice(null);
                      }}
                      className={`btn-press px-2 sm:px-4 py-2 rounded-xl text-[11.5px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer ${
                        active
                          ? "bg-[#0B1220] text-white shadow-[0_4px_12px_-4px_rgba(11,18,32,0.35)]"
                          : "text-slate-600 hover:text-[#0B1220] hover:bg-slate-100/70"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-teal-300" : tab.accent}`} aria-hidden="true" />
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          {/* === DEFAULT MODE: ZERO-CLICK AUTONOMOUS OMNI-STUDIO === */}
          {mode === "auto" && (
            <div className="max-w-4xl mx-auto space-y-6">
              {!pipelineActive && (
                <form onSubmit={handleOmniSubmit} className="space-y-5">
                  <div className="relative rounded-[1.75rem] bg-white border border-slate-200/95 shadow-[0_24px_64px_-28px_rgba(79,70,229,0.22),0_4px_14px_-6px_rgba(11,18,32,0.08)] p-2 sm:p-2.5 focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-indigo-500/12 transition-[border-color,box-shadow] duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0 pl-3 sm:pl-4 pr-2 py-1.5">
                        <span
                          className={`mt-1 sm:mt-0 h-10 w-10 rounded-2xl inline-flex items-center justify-center shrink-0 transition-colors ${
                            detectedOmni.kind === "playlist"
                              ? "bg-indigo-50 text-[#4F46E5]"
                              : detectedOmni.kind === "long-video"
                              ? "bg-teal-50 text-[#0D9488]"
                              : detectedOmni.kind === "multi-creator"
                              ? "bg-amber-50 text-amber-600"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <OmniLeadIcon className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <textarea
                          rows={omniInput.includes("\n") ? 3 : 1}
                          value={omniInput}
                          onPaste={handleOmniPaste}
                          onChange={(e) => {
                            setOmniInput(e.target.value);
                            if (error) setError(null);
                            if (clipboardError) setClipboardError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void runAutoPipeline(omniInput);
                            }
                          }}
                          data-testid="auto-omni-input"
                          placeholder="Paste YouTube link(s) here..."
                          aria-label="Paste YouTube playlist, video, or multiple video links"
                          className="w-full min-h-[44px] bg-transparent text-sm sm:text-base font-medium text-[#0B1220] placeholder:text-slate-400 focus:outline-none resize-none leading-relaxed py-2"
                        />
                      </div>

                      <div className="flex items-center justify-end gap-2 px-2 pb-1 sm:p-0 shrink-0">
                        {omniInput ? (
                          <button
                            type="button"
                            onClick={() => {
                              setOmniInput("");
                              setError(null);
                            }}
                            aria-label="Clear link"
                            className="h-10 w-10 rounded-2xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleClipboardButton()}
                            data-testid="auto-paste-btn"
                            className="btn-press h-10 px-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ClipboardPaste className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                            <span>Paste</span>
                          </button>
                        )}

                        <button
                          type="submit"
                          disabled={!omniInput.trim()}
                          data-testid="auto-go-btn"
                          className="btn-press h-11 px-5 rounded-2xl bg-linear-to-b from-[#6366F1] to-[#4338CA] hover:from-[#5B52F0] hover:to-[#3730A3] disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-[0_10px_22px_-10px_rgba(67,56,202,0.65)] cursor-pointer disabled:shadow-none disabled:cursor-not-allowed"
                        >
                          <span>Launch</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {(error || clipboardError) && (
                    <p
                      role="alert"
                      className="text-center text-xs sm:text-sm font-semibold text-rose-600"
                    >
                      {error || clipboardError}
                    </p>
                  )}

                  {/* Subtle capability pills (zero clutter, zero fake samples) */}
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-600">
                    {[
                      { label: "Exact timing & hours", Icon: Clock, color: "text-[#4F46E5]" },
                      { label: "Auto chapter splitting", Icon: Scissors, color: "text-[#0D9488]" },
                      { label: "Topic, level & language", Icon: Globe, color: "text-sky-600" },
                      { label: "EduGate verified", Icon: ShieldCheck, color: "text-emerald-600" },
                      { label: "Auto-opens course", Icon: Play, color: "text-amber-600" },
                    ].map(({ label, Icon, color }) => (
                      <span
                        key={label}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 border border-slate-200/80 shadow-2xs"
                      >
                        <Icon className={`w-3.5 h-3.5 ${color}`} aria-hidden="true" />
                        <span>{label}</span>
                      </span>
                    ))}
                  </div>
                </form>
              )}

              {pipelineActive && (
                <AutonomousBuildPipeline
                  modeLabel={pipelineModeLabel}
                  steps={pipelineSteps}
                  progressPct={pipelineProgress}
                  preview={pipelinePreview}
                  status={pipelineStatus}
                  targetSlug={pipelineTargetSlug}
                  countdownSeconds={countdownSeconds}
                  headline={pipelineHeadline}
                  subline={pipelineSubline}
                  blockedMeta={blockedMeta}
                  errorText={error}
                  skippedNote={pipelineSkippedNote}
                  onOpenNow={() => {
                    if (pipelineTargetSlug) openCourseSlug(pipelineTargetSlug);
                  }}
                  onPauseToggle={() => {
                    if (countdownSeconds !== null) {
                      redirectPausedRef.current = true;
                      stopCountdown();
                    } else if (pipelineTargetSlug) {
                      redirectPausedRef.current = false;
                      startAutoOpenCountdown(pipelineTargetSlug);
                    }
                  }}
                  onCustomize={() => {
                    redirectPausedRef.current = true;
                    pipelineCustomizeRef.current?.();
                  }}
                  onReset={resetAutoPipeline}
                />
              )}
            </div>
          )}

          {/* === POWER MODES (Playlist / Long Split / Batch Mix) === */}
          {mode !== "auto" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              <section className="lg:col-span-8 rounded-3xl bg-white border border-slate-200/80 shadow-[0_18px_48px_-28px_rgba(11,18,32,0.22),0_1px_2px_rgba(11,18,32,0.04)] p-5 sm:p-7">
                <form onSubmit={handleBuildCourse} className="space-y-6">
                  {/* PLAYLIST POWER MODE */}
                  {mode === "playlist" && (
                    <div className="space-y-5">
                      <div className="space-y-2.5">
                        <label htmlFor="playlist-url-input" className="block text-sm font-bold text-[#0B1220]">
                          Public YouTube playlist link
                        </label>
                        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#4F46E5] focus-within:ring-4 focus-within:ring-indigo-500/10">
                          <input
                            id="playlist-url-input"
                            type="text"
                            value={playlistUrl}
                            onChange={(e) => {
                              setPlaylistUrl(e.target.value);
                              if (error) setError(null);
                              if (duplicateCourse) setDuplicateCourse(null);
                            }}
                            placeholder="https://www.youtube.com/playlist?list=..."
                            className="flex-1 h-11 px-3.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={inspectingPlaylist || !playlistUrl.trim()}
                            onClick={() => void handleInspectPlaylist()}
                            className="h-11 px-5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 disabled:bg-slate-100 disabled:text-slate-400 text-xs font-semibold text-[#4338CA] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            {inspectingPlaylist ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ListVideo className="w-3.5 h-3.5" />
                            )}
                            <span>{inspectingPlaylist ? "Fetching..." : "Auto-Fetch"}</span>
                          </button>
                        </div>
                      </div>
                      {inspectedPlaylist && (
                        <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0B1220]">
                              {inspectedPlaylist.episodeCount} episodes ·{" "}
                              {formatTotalMinutesExact(
                                inspectedPlaylist.totalMinutes,
                                inspectedPlaylist.estimatedHours
                              )}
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
                      )}
                    </div>
                  )}

                  {/* LONG LECTURE SPLIT POWER MODE */}
                  {mode === "long-video" && (
                    <div className="space-y-5">
                      {!inspectedLong ? (
                        <div className="space-y-3">
                          <label htmlFor="long-url-input" className="block text-sm font-bold text-[#0B1220]">
                            Paste a long-form lecture to customize its chapter splits
                          </label>
                          <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-1.5 flex flex-col sm:flex-row gap-2 focus-within:bg-white focus-within:border-[#0D9488] focus-within:ring-4 focus-within:ring-teal-500/10">
                            <input
                              id="long-url-input"
                              type="text"
                              value={longUrl}
                              onChange={(e) => {
                                setLongUrl(e.target.value);
                                if (error) setError(null);
                                if (duplicateCourse) setDuplicateCourse(null);
                              }}
                              placeholder="https://www.youtube.com/watch?v=..."
                              className="flex-1 h-11 px-3.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={inspectingLong || !longUrl.trim()}
                              data-testid="analyze-long-btn"
                              onClick={() => void handleInspectLongVideo()}
                              className="h-11 px-5 rounded-xl bg-linear-to-b from-[#14B8A6] to-[#0D9488] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {inspectingLong ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Scissors className="w-3.5 h-3.5" />
                              )}
                              <span>{inspectingLong ? "Analyzing..." : "Analyze & Split"}</span>
                            </button>
                          </div>
                          <div className="rounded-2xl bg-[#F9FAFB] border border-dashed border-slate-200 p-5 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Video className="w-3.5 h-3.5 text-[#0D9488]" />
                                Real chapter scan
                              </p>
                              <p>Reads official chapters, description timestamps, or transcript shifts.</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Scissors className="w-3.5 h-3.5 text-[#4F46E5]" />
                                Custom cuts
                              </p>
                              <p>Rename, merge, or adjust any section boundary before launching.</p>
                            </div>
                            <div className="space-y-1">
                              <p className="font-bold text-[#0B1220] inline-flex items-center gap-1.5">
                                <Globe className="w-3.5 h-3.5 text-sky-600" />
                                Auto topic &amp; language
                              </p>
                              <p>Detects topic, level, language, and verifies education automatically.</p>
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

                  {/* MULTI-CREATOR BATCH POWER MODE */}
                  {mode === "multi-creator" && (
                    <div className="space-y-5">
                      <div className="space-y-2">
                        <label htmlFor="batch-url-input" className="block text-sm font-bold text-[#0B1220]">
                          1. Paste 1 or up to 30 YouTube video links (auto-fetches on paste)
                        </label>
                        <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-2 flex flex-col gap-2 focus-within:bg-white focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-indigo-500/15">
                          <textarea
                            id="batch-url-input"
                            rows={2}
                            value={batchInputUrl}
                            onPaste={handleBatchPaste}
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
                            placeholder="Paste 1 link — or up to 30 links separated by newlines..."
                            className="w-full px-2.5 py-1.5 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none resize-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                            <span className="text-[11px] text-slate-500">
                              Added <strong className="text-[#0B1220]">{batchVideos.length}</strong> /{" "}
                              {MAX_BATCH_VIDEOS} · Duplicates auto-removed
                            </span>
                            <button
                              type="button"
                              disabled={inspectingBatch || !batchInputUrl.trim() || batchVideos.length >= MAX_BATCH_VIDEOS}
                              data-testid="batch-add-btn"
                              onClick={() => void handleAddBatchInput()}
                              className="h-9 px-4 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45"
                            >
                              {inspectingBatch ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )}
                              <span>{inspectingBatch ? "Fetching..." : "Fetch & Add"}</span>
                            </button>
                          </div>
                        </div>
                        {batchNotice && (
                          <p role="status" className="text-xs font-semibold text-[#0F766E] bg-teal-50/80 border border-teal-200/80 rounded-xl px-3 py-2">
                            {batchNotice}
                          </p>
                        )}
                      </div>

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
                                  <CreatorAvatar name={vid.authorName} avatarUrl={vid.authorAvatarUrl} sizeClass="h-4 w-4 text-[8px]" />
                                  <span className="truncate font-semibold max-w-[140px]">{vid.authorName}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-500 tabular-nums shrink-0">{vid.durationMinutes}m</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button type="button" disabled={idx === 0} onClick={() => moveBatchItem(idx, -1)} aria-label="Move video up" className="h-7 w-7 rounded-lg bg-white border border-slate-200 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer">
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" disabled={idx === batchVideos.length - 1} onClick={() => moveBatchItem(idx, 1)} aria-label="Move video down" className="h-7 w-7 rounded-lg bg-white border border-slate-200 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer">
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => setBatchVideos((p) => p.filter((x) => x.videoId !== vid.videoId))} aria-label="Remove video" className="h-7 w-7 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div data-testid="batch-thumbnail-picker" className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-4 space-y-3">
                        <div className="space-y-0.5">
                          <label htmlFor="create-cover-thumb" className="block text-sm font-bold text-[#0B1220]">
                            2. Optional course cover (Batch only)
                          </label>
                          <p className="text-xs text-slate-500">Auto-selected if left blank — upload a custom 16:9 image anytime.</p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id="create-cover-thumb"
                            type="url"
                            value={batchCoverUrl.startsWith("data:") ? "" : batchCoverUrl}
                            onChange={(e) => setBatchCoverUrl(e.target.value)}
                            placeholder="Paste image URL or upload →"
                            className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#4F46E5]"
                          />
                          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleThumbnailUpload} className="hidden" />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-[#4F46E5]" />
                            <span>Upload 16:9</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {inBatchOverlap.length > 0 && !duplicateCourse && (
                    <BatchOverlapInfoBanner courses={inBatchOverlap} />
                  )}
                  {duplicateCourse && (
                    <DuplicateCourseCard course={duplicateCourse} headline={duplicateHeadline} />
                  )}
                  {activeAutoMeta && !duplicateCourse && (
                    <AutoDetectedMetaStrip {...activeAutoMeta} />
                  )}

                  <div className="pt-5 border-t border-slate-100 space-y-4">
                    {mode === "multi-creator" && (
                      <input
                        id="create-course-title"
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="Optional batch title (auto-generated if blank)"
                        className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <select value={category} onChange={(e) => setCategory(e.target.value as CategoryId | "")} aria-label="Course topic" className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium">
                          <option value="">Topic: Auto-Detect</option>
                          <option value="ai-ml">AI &amp; Deep Learning</option>
                          <option value="computer-science">Computer Science</option>
                          <option value="software-dev">Software Engineering</option>
                          <option value="devops-cloud">Cloud &amp; DevOps</option>
                          <option value="data-science">Data &amp; SQL</option>
                          <option value="design-ux">UI/UX &amp; Design</option>
                          <option value="business-marketing">Digital Marketing &amp; Business</option>
                        </select>
                        <select value={level} onChange={(e) => setLevel(e.target.value as DifficultyLevel | "")} aria-label="Difficulty level" className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium">
                          <option value="">Level: Auto-Detect</option>
                          <option value="Beginner">Beginner</option>
                          <option value="Intermediate">Intermediate</option>
                          <option value="Advanced">Advanced</option>
                        </select>
                        <select value={languageCode} onChange={(e) => setLanguageCode(e.target.value)} aria-label="Course language" className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium">
                          <option value="">Language: Auto-Detect</option>
                          {SUPPORTED_COURSE_LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>{lang.label}</option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="submit"
                        disabled={!canSubmitManual}
                        className="h-11 px-6 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4338CA] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Building &amp; Opening...</span>
                          </>
                        ) : (
                          <>
                            <span>Build &amp; Open Course</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {loading && (
                    <div role="status" className="rounded-2xl bg-[#F9FAFB] border border-indigo-200 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#4F46E5]">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {BUILD_STAGES[buildStepIdx]}
                        </span>
                        <span className="font-mono-code">{Math.round(((buildStepIdx + 1) / 3) * 100)}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div className="h-full bg-linear-to-r from-[#4F46E5] to-[#0D9488] transition-[width] duration-500" style={{ width: `${Math.round(((buildStepIdx + 1) / 3) * 100)}%` }} />
                      </div>
                    </div>
                  )}

                  {blockedMeta && (
                    <div role="alert" className="rounded-2xl bg-amber-50/80 border border-amber-200 p-4 flex items-start gap-3">
                      <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-slate-700 space-y-1">
                        <p className="font-bold text-[#0B1220]">Educational Content Only</p>
                        <p>{blockedMeta.reason}</p>
                      </div>
                    </div>
                  )}

                  {error && !blockedMeta && (
                    <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                      {error}
                    </div>
                  )}
                </form>
              </section>

              <aside className="lg:col-span-4 lg:sticky lg:top-24">
                <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0B1220]">Explore Card Preview</span>
                    <span className="text-[11px] font-medium text-slate-500">Auto-synced</span>
                  </div>
                  {manualPreviewCard ? (
                    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                      <div className="aspect-video w-full bg-slate-100">
                        <Image src={manualPreviewCard.thumbnailUrl} alt={manualPreviewCard.title} width={480} height={270} unoptimized className="w-full h-full object-cover" />
                      </div>
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <CreatorAvatarStack creators={manualPreviewCard.creators} sizeClass="h-5 w-5 text-[9px]" maxVisible={6} />
                            <span className="truncate font-medium">{manualPreviewCard.creators.map((c) => c.name).join(", ")}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500 shrink-0 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {formatTotalMinutesExact(manualPreviewCard.totalMinutes, manualPreviewCard.hours)}
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-[#0B1220] line-clamp-2">{manualPreviewCard.title}</h3>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFD] aspect-video flex items-center justify-center p-4 text-center text-xs text-slate-400">
                      Paste a link to see exact timing &amp; card preview
                    </div>
                  )}
                  <ul className="space-y-2 pt-2 border-t border-slate-200/80 text-xs text-[#526071]">
                    {["Exact duration & chapter splitting", "Auto-detected topic, level & language", "Auto-opens your course once ready"].map((item) => (
                      <li key={item} className="flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            </div>
          )}

          {/* Saved Custom Courses */}
          {savedCustomCourses.length > 0 && (
            <section className="space-y-4 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-[#0B1220]">
                  Your Created Courses ({savedCustomCourses.length})
                </h2>
                <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                  Ready to resume
                </span>
              </div>
              {deleteError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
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
                          <Image src={c.thumbnailUrl} alt={c.title} width={400} height={225} unoptimized className="w-full h-full object-cover" />
                        </div>
                        <div className="p-3.5 pb-2 space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 min-w-0">
                            <CreatorAvatarStack creators={rowCreators} sizeClass="h-4 w-4 text-[8px]" maxVisible={5} />
                            <span className="truncate">
                              {rowCreators.map((cr) => cr.name).join(", ")} · {getAllLessonsCount(c)} lessons ·{" "}
                              {formatTotalMinutesExact(c.totalMinutes, c.durationHours)}
                            </span>
                          </div>
                          <p className="font-display font-bold text-sm text-[#0B1220] line-clamp-2">{c.title}</p>
                        </div>
                      </Link>
                      <div className="px-3.5 py-2.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-[#FAFBFD]">
                        {isConfirming ? (
                          <>
                            <span className="text-[11px] font-semibold text-rose-700">Remove course?</span>
                            <div className="flex items-center gap-1.5">
                              <button type="button" disabled={isDeleting} onClick={() => setConfirmDeleteSlug(null)} className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 cursor-pointer">Cancel</button>
                              <button type="button" disabled={isDeleting} onClick={() => void handleDeleteCreatedCourse(c.slug)} className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-semibold cursor-pointer">
                                {isDeleting ? "..." : "Delete"}
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488]">
                              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Verified Edu</span>
                            </span>
                            <button type="button" onClick={() => setConfirmDeleteSlug(c.slug)} className="h-7 px-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer">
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
