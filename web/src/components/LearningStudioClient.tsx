"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Maximize2,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Play,
  Plus,
  Search,
  Sparkles,
  Subtitles,
  Sun,
  Users,
} from "lucide-react";
import { AskVeyskillDrawer } from "@/components/AskVeyskillDrawer";
import { CertificateClaimStage } from "@/components/CertificateClaimStage";
import { ModuleAssessmentStage } from "@/components/ModuleAssessmentStage";
import { StudioNotesPanel, parseNotesEntries } from "@/components/StudioNotesPanel";
import {
  VeyskillYouTubePlayer,
  type PlayerNextStep,
} from "@/components/VeyskillYouTubePlayer";
import { useVeyskillAuth } from "@/lib/authContext";
import { triggerCompanionEvent } from "@/lib/activity";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import {
  persistCertificateToCloud,
  recordLessonProgressDelta,
  subscribeCoursePresence,
} from "@/lib/cloudClient";
import {
  computeCourseCompletion,
  computeModuleStatus,
  findCourseBySlug,
  getCourseProgress,
  getLearnerName,
  issueCourseCertificate,
  recordModuleAssessmentScore,
  saveAuthoritativeCertificate,
  saveLessonNote,
  setLastVisitedLesson,
  setLearnerName,
  toggleLessonCompleted,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course, CourseProgress, Lesson } from "@/lib/types";

interface LearningStudioClientProps {
  slug: string;
  initialCourse: Course | null;
}

type StageMode =
  | { kind: "video" }
  | { kind: "assessment"; moduleIndex: number }
  | { kind: "certificate" };

function subscribeDesktopLg(cb: () => void) {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getIsDesktopLgSnapshot() {
  return window.matchMedia("(min-width: 1024px)").matches;
}

function parseTimeLabelToSeconds(label: string): number {
  const parts = label
    .trim()
    .split(":")
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function LearningStudioClient({ slug, initialCourse }: LearningStudioClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedLessonId = searchParams.get("lesson");

  const rev = useStorageRevision();
  const checkedClient = Boolean(initialCourse) || rev >= 0;
  const course = initialCourse ?? (rev >= 0 ? findCourseBySlug(slug) ?? null : null);
  const progress: CourseProgress | null =
    course && rev >= 0 ? getCourseProgress(course.slug) : null;

  const [selectedLessonId, setSelectedLessonId] = useState<string>("");
  const [stageMode, setStageMode] = useState<StageMode>({ kind: "video" });
  const [belowTab, setBelowTab] = useState<"overview" | "notes" | "transcript">("overview");
  const [transcriptQuery, setTranscriptQuery] = useState("");
  const playbackTimeRef = useRef<number>(0);
  const noteSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(null);
  const seekNonceRef = useRef<number>(0);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [aiOpen, setAiOpen] = useState<boolean>(false);
  const isDesktopLg = useSyncExternalStore(
    subscribeDesktopLg,
    getIsDesktopLgSnapshot,
    () => true
  );

  const { user, openAuthModal } = useVeyskillAuth();
  const [learnerNameOverride, setLearnerNameOverride] = useState<string | null>(null);
  const [claimingCert, setClaimingCert] = useState<boolean>(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [liveLearners, setLiveLearners] = useState<number>(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toUpperCase() || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey) {
        return;
      }
      if (e.key.toLowerCase() === "t") {
        setSidebarOpen((v) => !v);
      } else if (e.key.toLowerCase() === "d") {
        setDarkMode((v) => !v);
      } else if (e.key.toLowerCase() === "n") {
        setBelowTab("notes");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const courseSlugForPresence = course?.slug ?? "";
  useEffect(() => {
    if (!courseSlugForPresence) return;
    const sessionId = `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    return subscribeCoursePresence(courseSlugForPresence, sessionId, (count) => {
      setLiveLearners(count);
    });
  }, [courseSlugForPresence]);

  const rawStoredName = rev >= 0 ? getLearnerName() : "";
  const candidateLearnerName =
    user?.displayName && !isInvalidCertificateName(user.displayName, user.email)
      ? user.displayName
      : !isInvalidCertificateName(rawStoredName, user?.email)
      ? rawStoredName
      : "";
  const learnerNameInput = learnerNameOverride ?? candidateLearnerName;

  const flatLessons = useMemo(
    () => (course ? course.modules.flatMap((m) => m.lessons) : []),
    [course]
  );

  const activeLesson: Lesson | undefined = useMemo(() => {
    const preferred =
      (selectedLessonId && flatLessons.some((l) => l.id === selectedLessonId)
        ? selectedLessonId
        : undefined) ??
      (requestedLessonId && flatLessons.some((l) => l.id === requestedLessonId)
        ? requestedLessonId
        : undefined) ??
      (progress?.lastLessonId && flatLessons.some((l) => l.id === progress.lastLessonId)
        ? progress.lastLessonId
        : undefined) ??
      flatLessons[0]?.id;
    return flatLessons.find((l) => l.id === preferred) ?? flatLessons[0];
  }, [flatLessons, selectedLessonId, requestedLessonId, progress]);

  const selectLesson = (lessonId: string, jumpSec?: number) => {
    setSelectedLessonId(lessonId);
    setStageMode({ kind: "video" });
    if (typeof jumpSec === "number") {
      seekNonceRef.current += 1;
      setSeekRequest({ seconds: Math.max(0, jumpSec), nonce: seekNonceRef.current });
    } else {
      setSeekRequest(null);
    }
    if (course) setLastVisitedLesson(course.slug, lessonId);
  };

  const jumpToSeconds = (sec: number) => {
    setStageMode({ kind: "video" });
    seekNonceRef.current += 1;
    setSeekRequest({ seconds: Math.max(0, sec), nonce: seekNonceRef.current });
  };

  if (!course && !checkedClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] text-sm text-slate-600">
        Loading Learning Studio...
      </div>
    );
  }

  if (!course || !activeLesson) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F7FB] px-4 text-center space-y-4">
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Course Studio Not Found
        </h1>
        <p className="text-sm text-slate-600 max-w-md">
          This custom or dynamic course link isn&apos;t cached yet in your browser. Explore
          curated courses or convert a YouTube link now.
        </p>
        <div className="flex gap-3">
          <Link
            href="/explore"
            className="btn-press px-4 py-2 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
          >
            Browse Courses
          </Link>
          <Link
            href="/create"
            className="btn-press px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800"
          >
            Import YouTube URL
          </Link>
        </div>
      </div>
    );
  }

  const safeProgress: CourseProgress = progress ?? {
    completedLessonIds: [],
    quizScores: {},
    notesByLesson: {},
    updatedAt: "",
  };

  const completion = computeCourseCompletion(course, safeProgress);
  const moduleStatuses = course.modules.map((m) => computeModuleStatus(m, safeProgress));
  const passedModulesCount = moduleStatuses.filter((s) => s.passed).length;

  const activeModuleIdx = Math.max(
    0,
    course.modules.findIndex((m) => m.lessons.some((l) => l.id === activeLesson.id))
  );
  const activeModule = course.modules[activeModuleIdx];
  const lessonIdxInMod = activeModule.lessons.findIndex((l) => l.id === activeLesson.id);
  const nextLessonInModule =
    lessonIdxInMod >= 0 && lessonIdxInMod < activeModule.lessons.length - 1
      ? activeModule.lessons[lessonIdxInMod + 1]
      : null;

  const isLessonDone = safeProgress.completedLessonIds.includes(activeLesson.id);
  const currentNote = safeProgress.notesByLesson[activeLesson.id] ?? "";

  // Smart step-by-step progression: Lesson -> Next Lesson -> Module Assessment -> Next Module -> Certificate
  const playerNextStep: PlayerNextStep = nextLessonInModule
    ? {
        kind: "lesson",
        title: nextLessonInModule.title,
        subtitle: `Module ${activeModuleIdx + 1} · ${nextLessonInModule.durationMinutes} min`,
      }
    : {
        kind: "assessment",
        title: `Module ${activeModuleIdx + 1} Assessment`,
        subtitle: `${moduleStatuses[activeModuleIdx].questionCount} questions · Pass at 70% to continue`,
      };

  const handleAdvanceNext = () => {
    if (nextLessonInModule) {
      selectLesson(nextLessonInModule.id);
      return;
    }
    toggleLessonCompleted(course.slug, activeLesson.id, true);
    if (user) {
      void recordLessonProgressDelta({
        courseSlug: course.slug,
        lessonId: activeLesson.id,
        completed: true,
        idempotencyKey: `${course.slug}:${activeLesson.id}:done`,
      });
    }
    setStageMode({ kind: "assessment", moduleIndex: activeModuleIdx });
  };

  const handleClaimCertificate = async () => {
    if (!completion.eligibleForCertificate || claimingCert) return;
    if (!user) {
      setClaimError("Please sign in so your certificate is verified and scannable from any phone.");
      openAuthModal();
      return;
    }
    setClaimingCert(true);
    setClaimError(null);
    try {
      setLearnerName(learnerNameInput);
      // Ensure canonical server-side progress reflects all completed lessons & quizzes before cert mint
      const allLessonsPayload = course.modules.flatMap((m) =>
        m.lessons.map((l) => ({
          lessonId: l.id,
          completed: true,
          quizScore: Math.max(70, safeProgress.quizScores?.[l.id] ?? completion.averageQuizScore),
        }))
      );
      await recordLessonProgressDelta({
        courseSlug: course.slug,
        lessons: allLessonsPayload,
        idempotencyKey: `${course.slug}:cert-flush:${allLessonsPayload.length}`,
      });
      const hasDefense = course.modules.some((m) =>
        m.lessons.some((l) => Boolean(safeProgress.defenseByLesson?.[l.id]?.passed))
      );
      const localDraft = await issueCourseCertificate(
        course,
        learnerNameInput,
        Math.max(70, completion.averageQuizScore),
        {
          assessmentMethod: hasDefense ? "checkpoints-plus-defense" : "checkpoints",
          ownerUid: user.uid,
          email: user.email,
        }
      );
      const cloudRes = await persistCertificateToCloud(localDraft, user.uid);
      if (!cloudRes.ok || !cloudRes.persisted || !cloudRes.cert) {
        setClaimError(
          cloudRes.error ||
            "Could not save your verified certificate right now. Please try again in a moment."
        );
        return;
      }
      saveAuthoritativeCertificate(cloudRes.cert);
      triggerCompanionEvent("celebrate", "Certificate earned! So proud!");
      router.push(cloudRes.cert.verifyPath);
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : "Could not issue your certificate right now."
      );
    } finally {
      setClaimingCert(false);
    }
  };

  const rootSurface = darkMode ? "bg-[#0B1120] text-slate-100" : "bg-[#F5F7FB] text-[#0B1220]";
  const cardSurface = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/90 text-[#0B1220]";
  const mutedText = darkMode ? "text-slate-400" : "text-[#526071]";

  const openModuleIdx =
    stageMode.kind === "assessment" ? stageMode.moduleIndex : activeModuleIdx;
  const openModule = course.modules[openModuleIdx] ?? activeModule;
  const openModuleStatus = moduleStatuses[openModuleIdx] ?? moduleStatuses[0];
  const isLastModule = openModuleIdx >= course.modules.length - 1;
  const nextModuleFirstLesson = !isLastModule
    ? course.modules[openModuleIdx + 1]?.lessons[0]
    : undefined;

  return (
    <div className={`min-h-screen flex flex-col transition-colors ${rootSurface}`}>
      {/* Slim Executive Studio Header */}
      <header
        className={`sticky top-0 z-30 border-b px-4 sm:px-6 h-14 flex items-center justify-between gap-3 backdrop-blur-md ${
          darkMode
            ? "bg-slate-950/90 border-slate-800"
            : "bg-white/90 border-slate-200/80"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href={`/courses/${course.slug}`}
            aria-label="Back to course syllabus overview"
            className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              darkMode
                ? "border-slate-800 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Syllabus</span>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Collapse module sidebar" : "Expand module sidebar"}
            className={`hidden lg:inline-flex h-8 w-8 rounded-lg border items-center justify-center cursor-pointer transition-colors ${
              darkMode
                ? "border-slate-800 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="min-w-0 pl-1">
            <h1 className="font-display font-bold text-sm sm:text-[15px] truncate leading-tight">
              {course.title}
            </h1>
            <p className={`text-[11px] truncate ${mutedText}`}>
              {passedModulesCount}/{course.modules.length} modules passed · {completion.completedLessons}/{completion.totalLessons} lessons
            </p>
          </div>
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            title="Live learners synced in this studio"
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              darkMode ? "bg-slate-800 text-teal-300" : "bg-teal-50 text-[#0D9488]"
            }`}
          >
            <Users className="w-3 h-3" aria-hidden="true" />
            <span className="tabular-nums">{liveLearners} live</span>
          </span>

          <div className="hidden md:flex items-center gap-2 pr-1" title={`${completion.percentComplete}% complete`}>
            <svg className="w-7 h-7 -rotate-90" viewBox="0 0 32 32" aria-hidden="true">
              <circle
                cx="16"
                cy="16"
                r="12"
                fill="none"
                stroke={darkMode ? "#1E293B" : "#E2E8F0"}
                strokeWidth="3"
              />
              <circle
                cx="16"
                cy="16"
                r="12"
                fill="none"
                stroke="#10B981"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 12}
                strokeDashoffset={2 * Math.PI * 12 * (1 - completion.percentComplete / 100)}
                className="transition-[stroke-dashoffset] duration-500 ease-out"
              />
            </svg>
            <span className="text-[11px] font-bold tabular-nums text-emerald-600">
              {completion.percentComplete}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Enter theater mode" : "Exit theater mode"}
            title={sidebarOpen ? "Theater mode" : "Show course path"}
            className={`hidden lg:inline-flex h-8 w-8 rounded-lg border items-center justify-center cursor-pointer transition-colors ${
              !sidebarOpen
                ? "border-indigo-300 bg-indigo-50 text-[#4F46E5]"
                : darkMode
                ? "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {sidebarOpen ? (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            data-testid="open-ai-companion-btn"
            aria-pressed={aiOpen}
            className={`h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] cursor-pointer ${
              aiOpen
                ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                : darkMode
                ? "border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-400"
                : "border-slate-200 bg-white text-[#0B1220] hover:border-[#4F46E5] hover:text-[#4F46E5]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle studio dark focus mode"
            title="Focus theme (D)"
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
              darkMode
                ? "border-slate-800 bg-slate-900 text-amber-300"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Spacious 2-Column Studio Body */}
      <div className="flex-1 max-w-[1480px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 flex flex-col lg:flex-row gap-6 items-start">
        {/* LEFT SIDEBAR: MODULES, ASSESSMENTS & FINAL CERTIFICATE */}
        {sidebarOpen && (
          <aside
            aria-label="Course curriculum modules"
            className={`order-2 lg:order-1 w-full lg:w-[304px] xl:w-[320px] shrink-0 lg:sticky lg:top-20 rounded-2xl border overflow-hidden shadow-[0_14px_36px_-24px_rgba(11,18,32,0.16)] ${cardSurface}`}
          >
            <div
              className={`px-4 py-3.5 border-b flex items-center justify-between ${
                darkMode ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <span className="font-display font-bold text-xs uppercase tracking-wider text-slate-500">
                Course Path
              </span>
              <span className="text-xs font-bold tabular-nums text-emerald-600">
                {completion.completedLessons}/{completion.totalLessons} lessons
              </span>
            </div>

            <div className="p-3 space-y-4 lg:max-h-[calc(100vh-210px)] overflow-y-auto">
              {course.modules.map((mod, mIdx) => {
                const st = moduleStatuses[mIdx];
                const isAssessmentActive =
                  stageMode.kind === "assessment" && stageMode.moduleIndex === mIdx;
                const modPct =
                  st.totalLessons > 0
                    ? Math.round((st.completedLessons / st.totalLessons) * 100)
                    : 0;
                const showQuizCard = st.allLessonsDone || st.passed;

                return (
                  <div key={mod.id} className="space-y-2">
                    <div className="px-2 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-[11px] font-bold uppercase tracking-wider truncate ${mutedText}`}>
                          Module {mIdx + 1}
                        </p>
                        <span
                          className={`text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-full transition-colors duration-300 ${
                            st.allLessonsDone
                              ? "bg-emerald-50 text-emerald-700"
                              : darkMode
                              ? "bg-slate-800 text-slate-400"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {st.allLessonsDone ? "Done" : `${st.completedLessons}/${st.totalLessons}`}
                        </span>
                      </div>
                      <div className={`h-1 w-full rounded-full overflow-hidden ${darkMode ? "bg-slate-800" : "bg-slate-100"}`}>
                        <div
                          className={`h-full rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                            st.allLessonsDone ? "bg-emerald-500" : "bg-[#4F46E5]"
                          }`}
                          style={{ width: `${modPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      {mod.lessons.map((lesson) => {
                        const active =
                          stageMode.kind === "video" && lesson.id === activeLesson.id;
                        const done = safeProgress.completedLessonIds.includes(lesson.id);

                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => selectLesson(lesson.id)}
                            className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-[background-color,color] duration-150 cursor-pointer flex items-start gap-2.5 ${
                              active
                                ? "bg-[#0B1220] text-white"
                                : darkMode
                                ? "text-slate-200 hover:bg-slate-800/80"
                                : "text-[#0B1220] hover:bg-slate-100/80"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2
                                key={`${lesson.id}-done`}
                                className={`animate-check-pop w-4 h-4 mt-0.5 shrink-0 ${
                                  active ? "text-emerald-300" : "text-emerald-600"
                                }`}
                                aria-hidden="true"
                              />
                            ) : (
                              <Play
                                className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                  active ? "text-indigo-300 fill-indigo-300" : "text-slate-400"
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold leading-snug line-clamp-2">
                                {lesson.title}
                              </p>
                              <p className={`text-[10px] mt-0.5 tabular-nums ${active ? "text-slate-300" : "text-slate-400"}`}>
                                {lesson.durationMinutes} min
                              </p>
                            </div>
                          </button>
                        );
                      })}

                      {/* REVEAL QUIZ ONLY ONCE ALL VIDEOS IN THIS MODULE ARE COMPLETED */}
                      {showQuizCard && (
                        <button
                          type="button"
                          data-testid={`sidebar-assessment-${mIdx}`}
                          onClick={() => {
                            setStageMode({ kind: "assessment", moduleIndex: mIdx });
                          }}
                          className={`animate-fade-up w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer flex items-center justify-between gap-2 mt-1.5 ${
                            isAssessmentActive
                              ? "bg-[#4F46E5] border-[#4F46E5] text-white shadow-[0_8px_18px_-8px_rgba(79,70,229,0.65)]"
                              : st.passed
                              ? darkMode
                                ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-200 hover:border-emerald-400"
                                : "bg-emerald-50/80 border-emerald-200 text-emerald-900 hover:border-emerald-400"
                              : darkMode
                              ? "bg-indigo-950/40 border-indigo-500/40 text-indigo-100 hover:border-indigo-400"
                              : "bg-linear-to-r from-indigo-50 to-teal-50/60 border-indigo-200 text-[#3730A3] hover:border-[#4F46E5]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {st.passed ? (
                              <CheckCircle2 className="animate-check-pop w-4 h-4 shrink-0" />
                            ) : (
                              <ClipboardCheck className="w-4 h-4 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="font-bold truncate">
                                Module {mIdx + 1} Quiz
                              </p>
                              <p className="text-[10px] opacity-85">
                                {st.passed
                                  ? `Passed · ${st.bestScore}%`
                                  : `Unlocked · ${st.questionCount} questions`}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pinned Final Course Certificate Item */}
            <div className={`p-3 border-t ${darkMode ? "border-slate-800" : "border-slate-100"}`}>
              <button
                type="button"
                data-testid="sidebar-certificate-btn"
                onClick={() => {
                  setStageMode({ kind: "certificate" });
                  if (completion.eligibleForCertificate) {
                    triggerCompanionEvent("certificate", "Claim your certificate!", {
                      onceKey: `cert-tab-${course.slug}`,
                    });
                  }
                }}
                className={`w-full text-left px-3 py-3 rounded-xl border text-xs transition-[background-color,border-color,color] duration-150 cursor-pointer flex items-center justify-between gap-2 ${
                  stageMode.kind === "certificate"
                    ? "bg-[#0D9488] border-[#0D9488] text-white"
                    : completion.eligibleForCertificate
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100"
                    : darkMode
                    ? "bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-600"
                    : "bg-[#F8FAFC] border-slate-200 text-slate-700 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Award className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold truncate">Course Certificate</p>
                    <p className="text-[10px] opacity-85 truncate">
                      {completion.eligibleForCertificate
                        ? "Unlocked · Claim now"
                        : `${passedModulesCount}/${course.modules.length} modules passed`}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 opacity-75" />
              </button>
            </div>
          </aside>
        )}

        {/* MAIN STAGE: HUGE CINEMATIC VIDEO OR IN-STAGE ASSESSMENT / CERTIFICATE */}
        <main className="order-1 lg:order-2 flex-1 min-w-0 w-full space-y-5">
          {stageMode.kind === "video" && (
            <>
              <VeyskillYouTubePlayer
                lesson={activeLesson}
                nextStep={playerNextStep}
                seekRequest={seekRequest}
                playbackTimeRef={playbackTimeRef}
                darkSurface={darkMode}
                onLessonFinished={(id) => {
                  toggleLessonCompleted(course.slug, id, true);
                  if (user) {
                    void recordLessonProgressDelta({
                      courseSlug: course.slug,
                      lessonId: id,
                      completed: true,
                      idempotencyKey: `${course.slug}:${id}:done`,
                    });
                  }
                }}
                onAdvanceNext={handleAdvanceNext}
              />

              {/* Calm Lesson Bar (NO quiz clutter below video!) */}
              <div
                className={`rounded-2xl border p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_30px_-24px_rgba(11,18,32,0.16)] ${cardSurface}`}
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
                    Module {activeModuleIdx + 1} · Lesson {lessonIdxInMod + 1} of{" "}
                    {activeModule.lessons.length}
                  </p>
                  <h2 className="font-display font-bold text-base sm:text-xl truncate mt-0.5">
                    {activeLesson.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {lessonIdxInMod > 0 && (
                    <button
                      type="button"
                      onClick={() => selectLesson(activeModule.lessons[lessonIdxInMod - 1].id)}
                      aria-label="Previous lesson"
                      title="Previous lesson"
                      className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center cursor-pointer transition-colors ${
                        darkMode
                          ? "bg-slate-800 border-slate-700 text-slate-200 hover:border-indigo-400"
                          : "bg-white border-slate-200 text-slate-700 hover:border-indigo-300"
                      }`}
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setBelowTab("notes")}
                    title="Open study notes (N)"
                    className={`h-9 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      belowTab === "notes"
                        ? "border-indigo-300 bg-indigo-50 text-[#4F46E5]"
                        : darkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200 hover:border-indigo-400"
                        : "bg-white border-slate-200 text-slate-700 hover:border-indigo-300"
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Notes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextDone = !isLessonDone;
                      toggleLessonCompleted(course.slug, activeLesson.id);
                      if (user && nextDone) {
                        void recordLessonProgressDelta({
                          courseSlug: course.slug,
                          lessonId: activeLesson.id,
                          completed: true,
                          idempotencyKey: `${course.slug}:${activeLesson.id}:done`,
                        });
                      }
                    }}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isLessonDone
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : darkMode
                        ? "bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-500"
                        : "bg-white border-slate-200 text-slate-700 hover:border-emerald-500"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isLessonDone ? "Completed" : "Mark complete"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAdvanceNext}
                    className="btn-press h-9 px-4 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.97]"
                  >
                    <span>
                      {nextLessonInModule
                        ? "Next Lesson"
                        : `Module ${activeModuleIdx + 1} Assessment`}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Clean Distraction-Free 3-Tab Workspace: Overview & Chapters · Notes · Transcript */}
              <div className={`rounded-2xl border overflow-hidden ${cardSurface}`}>
                <div
                  role="tablist"
                  aria-label="Lesson workspace tabs"
                  className={`flex border-b px-2 overflow-x-auto no-scrollbar ${
                    darkMode ? "border-slate-800 bg-slate-900" : "border-slate-100 bg-[#F8FAFC]"
                  }`}
                >
                  {[
                    {
                      id: "overview" as const,
                      label: `Overview & Chapters`,
                      count: activeLesson.chapters.length,
                      icon: BookOpen,
                    },
                    {
                      id: "notes" as const,
                      label: "Notes",
                      count: parseNotesEntries(currentNote).length,
                      icon: FileText,
                    },
                    ...(activeLesson.transcriptSegments &&
                    activeLesson.transcriptSegments.length > 0
                      ? [
                          {
                            id: "transcript" as const,
                            label: "Transcript",
                            count: activeLesson.transcriptSegments.length,
                            icon: Subtitles,
                          },
                        ]
                      : []),
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = belowTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        data-testid={`studio-tab-${tab.id}`}
                        onClick={() => setBelowTab(tab.id)}
                        className={`py-3 px-4 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "border-[#4F46E5] text-[#4F46E5]"
                            : `border-transparent ${mutedText} hover:text-[#4F46E5]`
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                        <span>{tab.label}</span>
                        {tab.count > 0 && (
                          <span
                            className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono-code font-bold ${
                              active
                                ? "bg-indigo-50 text-[#4F46E5]"
                                : darkMode
                                ? "bg-slate-800 text-slate-400"
                                : "bg-slate-200/70 text-slate-600"
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="p-5">
                  {belowTab === "overview" && (
                    <div className="space-y-4">
                      <p className={`text-sm leading-relaxed ${mutedText}`}>
                        {activeLesson.summary}
                      </p>

                      {activeLesson.chapters.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {activeLesson.chapters.map((ch) => (
                            <button
                              key={ch.timeLabel + ch.label}
                              type="button"
                              onClick={() => jumpToSeconds(ch.seconds)}
                              className={`group text-left p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-[border-color,background-color,box-shadow] duration-150 ${
                                darkMode
                                  ? "bg-slate-800/50 border-slate-700 hover:border-indigo-400"
                                  : "bg-[#F8FAFC] border-slate-200/80 hover:border-[#4F46E5]/55 hover:bg-white hover:shadow-xs"
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span className="h-7 px-2 rounded-lg bg-indigo-50 text-[#4F46E5] font-mono-code text-[11px] font-bold inline-flex items-center shrink-0">
                                  {ch.timeLabel}
                                </span>
                                <p className="font-semibold text-xs sm:text-sm line-clamp-1">
                                  {ch.label}
                                </p>
                              </div>
                              <Play className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#4F46E5] group-hover:fill-[#4F46E5] shrink-0 transition-colors" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                        <span>Shortcuts:</span>
                        <span>
                          <kbd className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono-code text-slate-600">T</kbd>{" "}
                          Theater
                        </span>
                        <span>
                          <kbd className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono-code text-slate-600">N</kbd>{" "}
                          Notes
                        </span>
                        <span>
                          <kbd className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono-code text-slate-600">D</kbd>{" "}
                          Theme
                        </span>
                      </div>
                    </div>
                  )}

                  {belowTab === "notes" && (
                    <StudioNotesPanel
                      lessonTitle={activeLesson.title}
                      courseTitle={course.title}
                      rawNote={currentNote}
                      darkMode={darkMode}
                      onGetCurrentSeconds={() =>
                        playbackTimeRef.current > 0
                          ? playbackTimeRef.current
                          : activeLesson.startSeconds ?? 0
                      }
                      onSeekTo={(sec) => jumpToSeconds(sec)}
                      onChangeNote={(nextRaw) => {
                        saveLessonNote(course.slug, activeLesson.id, nextRaw);
                        if (user) {
                          if (noteSyncTimerRef.current) clearTimeout(noteSyncTimerRef.current);
                          noteSyncTimerRef.current = setTimeout(() => {
                            void recordLessonProgressDelta({
                              courseSlug: course.slug,
                              lessonId: activeLesson.id,
                              note: nextRaw,
                            });
                          }, 900);
                        }
                      }}
                    />
                  )}

                  {belowTab === "transcript" &&
                    activeLesson.transcriptSegments &&
                    activeLesson.transcriptSegments.length > 0 && (
                      <div className="space-y-3">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={transcriptQuery}
                            onChange={(e) => setTranscriptQuery(e.target.value)}
                            placeholder="Search transcript lines..."
                            className={`w-full h-9 pl-9 pr-3 rounded-xl border text-xs focus:outline-none focus:border-[#4F46E5] ${
                              darkMode
                                ? "bg-slate-950/60 border-slate-700 text-slate-100"
                                : "bg-[#F8FAFC] border-slate-200 text-[#0B1220]"
                            }`}
                          />
                        </div>
                        <div
                          className={`max-h-72 overflow-y-auto rounded-xl border p-2 space-y-1 ${
                            darkMode
                              ? "bg-slate-950/60 border-slate-800"
                              : "bg-[#F8FAFC] border-slate-200/80"
                          }`}
                        >
                          {activeLesson.transcriptSegments
                            .filter((seg) =>
                              transcriptQuery.trim()
                                ? seg.text
                                    .toLowerCase()
                                    .includes(transcriptQuery.trim().toLowerCase())
                                : true
                            )
                            .map((seg, sIdx) => (
                              <div
                                key={`${seg.startSeconds}-${sIdx}`}
                                className={`group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                                  darkMode ? "hover:bg-slate-800" : "hover:bg-white"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => jumpToSeconds(seg.startSeconds)}
                                  className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                                >
                                  <span className="font-mono-code font-bold text-[#4F46E5] shrink-0">
                                    {seg.timeLabel}
                                  </span>
                                  <span className={mutedText}>{seg.text}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const line = `[${seg.timeLabel}] ${seg.text}`;
                                    const nextRaw = currentNote.trim()
                                      ? `${currentNote.trim()}\n${line}`
                                      : line;
                                    saveLessonNote(course.slug, activeLesson.id, nextRaw);
                                    setBelowTab("notes");
                                  }}
                                  title="Save line as timestamped note"
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 px-2 py-0.5 rounded-md bg-indigo-50 text-[#4F46E5] text-[10.5px] font-bold inline-flex items-center gap-0.5 shrink-0 cursor-pointer transition-opacity"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Note</span>
                                </button>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>
            </>
          )}

          {stageMode.kind === "assessment" && (
            <ModuleAssessmentStage
              key={`${course.slug}:${openModule.id}`}
              moduleIndex={openModuleIdx}
              mod={openModule}
              progress={safeProgress}
              unlocked={openModuleStatus.allLessonsDone || openModuleStatus.passed}
              learnerName={learnerNameInput}
              darkSurface={darkMode}
              isLastModule={isLastModule}
              nextLabel={
                isLastModule
                  ? "View & Claim Certificate"
                  : `Start Module ${openModuleIdx + 2}`
              }
              onLearnerNameChange={(name) => {
                setLearnerNameOverride(name);
                setLearnerName(name);
              }}
              onGraded={(scorePercent) => {
                const updatedProgress = recordModuleAssessmentScore(
                  course.slug,
                  openModule,
                  scorePercent
                );
                if (user) {
                  void recordLessonProgressDelta({
                    courseSlug: course.slug,
                    lessons: openModule.lessons.map((l) => ({
                      lessonId: l.id,
                      completed: true,
                      quizScore: scorePercent,
                    })),
                    idempotencyKey: `${course.slug}:${openModule.id}:quiz:${Math.round(scorePercent)}`,
                  });
                }
                if (
                  scorePercent >= 70 &&
                  computeCourseCompletion(course, updatedProgress).eligibleForCertificate
                ) {
                  // Automatically open Certificate Claim Stage after brief moment to see passing score ring
                  setTimeout(() => {
                    setStageMode({ kind: "certificate" });
                  }, 1400);
                }
              }}
              onBackToLesson={(lessonId, timeLabel) => {
                const targetId = lessonId ?? openModule.lessons[0]?.id;
                if (!targetId) return;
                const sec = timeLabel ? parseTimeLabelToSeconds(timeLabel) : undefined;
                selectLesson(targetId, sec);
              }}
              onContinueNext={() => {
                if (nextModuleFirstLesson) {
                  selectLesson(nextModuleFirstLesson.id);
                } else {
                  setStageMode({ kind: "certificate" });
                }
              }}
            />
          )}

          {stageMode.kind === "certificate" && (
            <CertificateClaimStage
              course={course}
              progress={safeProgress}
              averageScore={completion.averageQuizScore}
              eligible={completion.eligibleForCertificate}
              learnerName={learnerNameInput}
              learnerEmail={user?.email}
              claiming={claimingCert}
              isSignedIn={Boolean(user)}
              claimError={claimError}
              darkSurface={darkMode}
              onLearnerNameChange={(name) => {
                setLearnerNameOverride(name);
                setLearnerName(name);
                setClaimError(null);
              }}
              onRequestSignIn={openAuthModal}
              onOpenModule={(idx) => {
                const targetMod = course.modules[idx];
                const st = moduleStatuses[idx];
                if (!targetMod) return;
                if (st.allLessonsDone) {
                  setStageMode({ kind: "assessment", moduleIndex: idx });
                } else {
                  const firstUnfinished =
                    targetMod.lessons.find(
                      (l) => !safeProgress.completedLessonIds.includes(l.id)
                    ) ?? targetMod.lessons[0];
                  if (firstUnfinished) selectLesson(firstUnfinished.id);
                }
              }}
              onClaimCertificate={() => void handleClaimCertificate()}
            />
          )}
        </main>

        {/* Desktop Side-by-Side Docked AI Companion (zero video dimming or blocking!) */}
        {aiOpen && isDesktopLg && (
          <div className="order-3 w-[340px] xl:w-[370px] shrink-0 sticky top-20 h-[calc(100vh-100px)] animate-fade-up">
            <AskVeyskillDrawer
              key={`${course.slug}:${activeLesson.id}`}
              mode="panel"
              isOpen={true}
              onClose={() => setAiOpen(false)}
              darkSurface={darkMode}
              courseTitle={course.title}
              lessonTitle={activeLesson.title}
              lessonSummary={activeLesson.summary}
              youtubeId={activeLesson.youtubeId}
              startSeconds={activeLesson.startSeconds}
              endSeconds={activeLesson.endSeconds}
              chapters={activeLesson.chapters}
              quiz={activeLesson.quiz}
              transcriptSegments={activeLesson.transcriptSegments}
              onJumpToTimeLabel={(label) => jumpToSeconds(parseTimeLabelToSeconds(label))}
            />
          </div>
        )}
      </div>

      {/* Mobile / Tablet Responsive Bottom Sheet AI Companion */}
      {aiOpen && !isDesktopLg && (
        <AskVeyskillDrawer
          key={`${course.slug}:${activeLesson.id}`}
          mode="drawer"
          isOpen={true}
          onClose={() => setAiOpen(false)}
          darkSurface={darkMode}
          courseTitle={course.title}
          lessonTitle={activeLesson.title}
          lessonSummary={activeLesson.summary}
          youtubeId={activeLesson.youtubeId}
          startSeconds={activeLesson.startSeconds}
          endSeconds={activeLesson.endSeconds}
          chapters={activeLesson.chapters}
          quiz={activeLesson.quiz}
          transcriptSegments={activeLesson.transcriptSegments}
          onJumpToTimeLabel={(label) => {
            jumpToSeconds(parseTimeLabelToSeconds(label));
            setAiOpen(false);
          }}
        />
      )}
    </div>
  );
}
