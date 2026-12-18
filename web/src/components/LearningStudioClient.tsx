"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  GraduationCap,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import { AskVeyskillDrawer } from "@/components/AskVeyskillDrawer";
import { useVeyskillAuth } from "@/lib/authContext";
import { CreatorAttributionCard } from "@/components/CreatorAttributionCard";
import { VeyskillYouTubePlayer } from "@/components/VeyskillYouTubePlayer";
import {
  VeyskillCredentialCrestIcon,
  VeyskillQuizNodeIcon,
} from "@/components/VeyskillIcons";
import { persistCertificateToCloud, subscribeCoursePresence } from "@/lib/cloudClient";
import {
  computeCourseCompletion,
  findCourseBySlug,
  getCourseProgress,
  getLearnerName,
  issueCourseCertificate,
  recordConceptDefense,
  recordLessonQuizScore,
  saveLessonNote,
  setLastVisitedLesson,
  setLearnerName,
  toggleLessonCompleted,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { ConceptDefenseRecord, Course, CourseProgress, Lesson } from "@/lib/types";

interface LearningStudioClientProps {
  slug: string;
  initialCourse: Course | null;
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
  const [activeTab, setActiveTab] = useState<"overview" | "quiz" | "notes">("overview");
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(null);
  const seekNonceRef = useRef<number>(0);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Quiz state per lesson interaction
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState<boolean>(false);
  const [lastQuizResult, setLastQuizResult] = useState<{
    correct: number;
    total: number;
    percent: number;
  } | null>(null);

  // Certificate & Concept Defense state
  const { user } = useVeyskillAuth();
  const [learnerNameOverride, setLearnerNameOverride] = useState<string | null>(null);
  const [claimingCert, setClaimingCert] = useState<boolean>(false);
  const [defenseInput, setDefenseInput] = useState<string>("");
  const [submittingDefense, setSubmittingDefense] = useState<boolean>(false);
  const [defenseError, setDefenseError] = useState<string | null>(null);
  const [liveLearners, setLiveLearners] = useState<number>(1);

  const courseSlugForPresence = course?.slug ?? "";
  useEffect(() => {
    if (!courseSlugForPresence) return;
    const sessionId = `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    return subscribeCoursePresence(courseSlugForPresence, sessionId, (count) => {
      setLiveLearners(count);
    });
  }, [courseSlugForPresence]);

  const learnerNameInput =
    learnerNameOverride ?? (rev >= 0 ? getLearnerName() : "Open Scholar");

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

  const selectLesson = (lessonId: string) => {
    setSelectedLessonId(lessonId);
    setSeekRequest(null);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setLastQuizResult(null);
    setDefenseError(null);
    if (course) {
      setLastVisitedLesson(course.slug, lessonId);
    }
  };

  const jumpToSeconds = (sec: number) => {
    seekNonceRef.current += 1;
    setSeekRequest({ seconds: Math.max(0, sec), nonce: seekNonceRef.current });
  };

  if (!course && !checkedClient) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Learning Studio...
      </div>
    );
  }

  if (!course || !activeLesson) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center space-y-4">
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
            className="btn-press px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800"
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
  const isLessonDone = safeProgress.completedLessonIds.includes(activeLesson.id);
  const bestLessonScore = safeProgress.quizScores[activeLesson.id];
  const currentNote = safeProgress.notesByLesson[activeLesson.id] ?? "";
  const activeIdx = flatLessons.findIndex((l) => l.id === activeLesson.id);
  const nextLesson =
    activeIdx >= 0 && activeIdx < flatLessons.length - 1 ? flatLessons[activeIdx + 1] : null;

  const handleToggleWatched = () => {
    toggleLessonCompleted(course.slug, activeLesson.id);
  };

  const handleSubmitQuiz = () => {
    const total = activeLesson.quiz.length;
    if (total === 0) return;

    let correct = 0;
    for (const q of activeLesson.quiz) {
      if (selectedAnswers[q.id] === q.correctIndex) {
        correct += 1;
      }
    }
    const percent = Math.round((correct / total) * 100);
    setLastQuizResult({ correct, total, percent });
    setQuizSubmitted(true);

    recordLessonQuizScore(course.slug, activeLesson.id, percent);
  };

  const handleRetakeQuiz = () => {
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setLastQuizResult(null);
  };

  const handleSubmitDefense = async () => {
    const trimmed = defenseInput.trim();
    if (!trimmed || submittingDefense) return;
    setDefenseError(null);
    setSubmittingDefense(true);
    try {
      const res = await fetch("/api/assess-defense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseTitle: course.title,
          lessonTitle: activeLesson.title,
          lessonSummary: activeLesson.summary,
          skills: course.skills,
          chapters: activeLesson.chapters,
          transcriptSegments: activeLesson.transcriptSegments,
          prompt: activeLesson.defensePrompt,
          responseText: trimmed,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        record?: ConceptDefenseRecord;
        error?: string;
      };
      if (!res.ok || !data.record) {
        setDefenseError(data.error || "Unable to evaluate explanation right now.");
        return;
      }
      recordConceptDefense(course.slug, activeLesson.id, data.record);
    } catch {
      setDefenseError("Network error while evaluating concept defense.");
    } finally {
      setSubmittingDefense(false);
    }
  };

  const handleClaimCertificate = async () => {
    if (!completion.eligibleForCertificate || claimingCert) return;
    setClaimingCert(true);
    try {
      setLearnerName(learnerNameInput);
      const hasDefense = course.modules.some((m) =>
        m.lessons.some((l) => Boolean(safeProgress.defenseByLesson?.[l.id]?.passed))
      );
      const cert = await issueCourseCertificate(
        course,
        learnerNameInput,
        Math.max(70, completion.averageQuizScore),
        {
          assessmentMethod: hasDefense ? "checkpoints-plus-defense" : "checkpoints",
          ownerUid: user?.uid,
        }
      );
      await persistCertificateToCloud(cert, user?.uid);
      router.push(cert.verifyPath);
    } finally {
      setClaimingCert(false);
    }
  };

  const rootSurface = darkMode ? "bg-[#0B1120] text-slate-100" : "bg-[#FFFFFF] text-[#0B1220]";
  const cardSurface = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-600";

  return (
    <div className={`min-h-screen flex flex-col transition-colors ${rootSurface}`}>
      {/* Studio Top Chrome */}
      <header
        className={`sticky top-0 z-30 border-b px-4 sm:px-6 h-16 flex items-center justify-between gap-3 ${
          darkMode ? "bg-slate-900/95 border-slate-800" : "bg-white/95 border-slate-200"
        } backdrop-blur-md`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/courses/${course.slug}`}
            aria-label="Back to course syllabus overview"
            className={`btn-press h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
              darkMode
                ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Syllabus</span>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Collapse module sidebar" : "Expand module sidebar"}
            className={`btn-press hidden lg:inline-flex h-9 w-9 rounded-lg border items-center justify-center cursor-pointer ${
              darkMode
                ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="min-w-0">
            <p className={`text-[11px] font-semibold uppercase tracking-wider truncate ${mutedText}`}>
              VEYSKILL Studio · {course.instructor}
            </p>
            <h1 className="font-display font-bold text-sm sm:text-base truncate">
              {course.title}
            </h1>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            title="Live learners synced in this studio via Firebase Realtime Database"
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              darkMode ? "bg-slate-800 text-teal-300" : "bg-teal-50 text-[#0D9488]"
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="tabular-nums">{liveLearners} live</span>
          </span>

          <div className="hidden md:flex flex-col items-end min-w-[140px]">
            <span className="text-xs font-semibold tabular-nums">
              {completion.completedLessons}/{completion.totalLessons} done · {completion.passedQuizzes}/
              {completion.totalLessons} quizzes passed
            </span>
            <div className="w-36 h-1.5 rounded-full bg-slate-200/30 border border-slate-300/40 overflow-hidden mt-1">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${completion.percentComplete}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle studio dark focus mode"
            className={`btn-press h-9 w-9 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
              darkMode
                ? "border-slate-700 bg-slate-800 text-amber-300"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <Link
            href="/explore"
            className="btn-press hidden sm:inline-flex h-9 px-3.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Explore</span>
          </Link>
        </div>
      </header>

      {/* Main Workspace Grid */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDEBAR: MODULES & CERTIFICATE PROGRESS */}
        {sidebarOpen && (
          <aside
            aria-label="Course curriculum modules"
            className={`lg:col-span-3 rounded-xl border p-4 space-y-4 ${cardSurface}`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/20 pb-3">
              <span className="font-display font-bold text-sm">Course Syllabus</span>
              <span className="text-xs font-bold text-emerald-600 tabular-nums">
                {completion.percentComplete}%
              </span>
            </div>

            <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
              {course.modules.map((mod) => (
                <div key={mod.id} className="space-y-2">
                  <p className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                    {mod.title}
                  </p>
                  <div className="space-y-1.5">
                    {mod.lessons.map((lesson) => {
                      const active = lesson.id === activeLesson.id;
                      const done = safeProgress.completedLessonIds.includes(lesson.id);
                      const score = safeProgress.quizScores[lesson.id];

                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => selectLesson(lesson.id)}
                          className={`btn-press w-full text-left p-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? "bg-[#4F46E5] text-white border-[#4F46E5] shadow-xs"
                              : darkMode
                              ? "bg-slate-800/70 border-slate-700/80 text-slate-200 hover:border-slate-500"
                              : "bg-[#F9FAFB] border-slate-200 text-[#0B1220] hover:border-[#4F46E5]/50"
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              done
                                ? active
                                  ? "text-emerald-300"
                                  : "text-emerald-600"
                                : active
                                ? "text-blue-200"
                                : "text-slate-400"
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold leading-snug line-clamp-2">
                              {lesson.title}
                            </p>
                            <div className="flex items-center justify-between gap-2 mt-1 text-[10px] opacity-85">
                              <span>{lesson.durationMinutes} min</span>
                              {typeof score === "number" && <span>Quiz: {score}%</span>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Claim Verified Certificate Widget */}
            <div
              className={`rounded-xl border p-3.5 space-y-3 ${
                completion.eligibleForCertificate
                  ? "bg-emerald-500/10 border-emerald-500/40"
                  : darkMode
                  ? "bg-slate-800/50 border-slate-700"
                  : "bg-[#F9FAFB] border-indigo-200/80"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <VeyskillCredentialCrestIcon className="w-4 h-4" />
                <span>
                  {completion.eligibleForCertificate
                    ? "Certificate Unlocked!"
                    : "Certificate Progress"}
                </span>
              </div>
              <p className={`text-[11px] leading-relaxed ${mutedText}`}>
                {completion.eligibleForCertificate
                  ? `You averaged ${completion.averageQuizScore}%! Enter your name cleanly below to mint your verifiable credential.`
                  : `Complete all lessons & score >= 70% on each quiz (${completion.passedQuizzes}/${completion.totalLessons} quizzes passed).`}
              </p>

              {completion.eligibleForCertificate && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={learnerNameInput}
                    onChange={(e) => setLearnerNameOverride(e.target.value)}
                    placeholder="Full name for certificate"
                    aria-label="Full name for certificate"
                    className={`w-full h-9 px-2.5 rounded-lg border text-xs ${
                      darkMode
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-white border-slate-300 text-slate-900"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleClaimCertificate()}
                    disabled={claimingCert}
                    className="btn-press w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4" aria-hidden="true" />
                    <span>{claimingCert ? "Minting SHA-256..." : "Mint Verified Certificate"}</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* CENTER STAGE: PLAYER + QUIZ / NOTES */}
        <section
          aria-label="Lesson video and comprehension tabs"
          className={`${
            sidebarOpen ? "lg:col-span-5 xl:col-span-6" : "lg:col-span-8"
          } space-y-4`}
        >
          {/* Embedded Official YouTube Player with Auto-Play & 3s Blur Countdown */}
          <VeyskillYouTubePlayer
            lesson={activeLesson}
            nextLesson={nextLesson}
            seekRequest={seekRequest}
            darkSurface={darkMode}
            onLessonFinished={(id) => toggleLessonCompleted(course.slug, id, true)}
            onAdvanceNext={() => {
              if (nextLesson) selectLesson(nextLesson.id);
            }}
            onOpenQuiz={() => setActiveTab("quiz")}
          />

          {/* Lesson Action Bar */}
          <div className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurface}`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#4F46E5]">Active Lecture</span>
                {typeof bestLessonScore === "number" && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      bestLessonScore >= 70
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    Best Quiz: {bestLessonScore}%
                  </span>
                )}
              </div>
              <h2 className="font-display font-bold text-base sm:text-lg truncate mt-0.5">
                {activeLesson.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleWatched}
                className={`btn-press h-10 px-3.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                  isLessonDone
                    ? "bg-emerald-600 border-emerald-600 text-white"
                    : darkMode
                    ? "bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-500"
                    : "bg-white border-slate-300 text-slate-800 hover:border-emerald-600"
                }`}
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{isLessonDone ? "Watched" : "Mark Complete"}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("quiz")}
                className="btn-press h-10 px-4 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <VeyskillQuizNodeIcon className="w-3.5 h-3.5" />
                <span>Take Quiz</span>
              </button>
            </div>
          </div>

          {/* Creator Credit, Biography & Zero-Copyright Security Notice */}
          <CreatorAttributionCard
            course={course}
            activeLesson={activeLesson}
            darkSurface={darkMode}
          />

          {/* Interactive Tabs */}
          <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
            <div
              role="tablist"
              aria-label="Lesson study tools"
              className={`flex border-b ${
                darkMode ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
              }`}
            >
              {[
                { id: "overview", label: "Overview & Chapters", icon: BookOpen },
                {
                  id: "quiz",
                  label: `Graded Quiz (${activeLesson.quiz.length})`,
                  icon: GraduationCap,
                },
                { id: "notes", label: "My Notes", icon: FileText },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id as "overview" | "quiz" | "notes")}
                    className={`flex-1 py-3 px-3 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? "border-[#4F46E5] text-[#4F46E5] bg-white/5"
                        : `border-transparent ${mutedText} hover:text-[#4F46E5]`
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-5">
              {/* TAB 1: OVERVIEW & TIMESTAMP JUMP CHAPTERS */}
              {activeTab === "overview" && (
                <div className="space-y-4">
                  <p className={`text-sm leading-relaxed ${mutedText}`}>{activeLesson.summary}</p>
                  <div className="space-y-2.5">
                    <h3 className="font-display font-bold text-sm">
                      Key Chapters (Click to Jump Player)
                    </h3>
                    {activeLesson.chapters.map((ch) => (
                      <button
                        key={ch.timeLabel + ch.label}
                        type="button"
                        onClick={() => jumpToSeconds(ch.seconds)}
                        className={`btn-press w-full text-left p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer ${
                          darkMode
                            ? "bg-slate-800/60 border-slate-700 hover:border-indigo-400"
                            : "bg-[#F9FAFB] border-slate-200 hover:border-[#4F46E5]"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-[#4F46E5] font-mono-code text-xs font-bold">
                              {ch.timeLabel}
                            </span>
                            <span className="font-semibold text-sm">{ch.label}</span>
                          </div>
                          <p className={`text-xs ${mutedText}`}>{ch.takeaway}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>

                  {activeLesson.transcriptSegments &&
                    activeLesson.transcriptSegments.length > 0 && (
                      <div className="pt-3 border-t border-slate-200/20 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display font-bold text-sm">
                            Synced Lecture Transcript ({activeLesson.transcriptSegments.length} captions)
                          </h3>
                          <span className="text-[11px] font-semibold text-[#0D9488]">
                            Click line to seek
                          </span>
                        </div>
                        <div
                          className={`max-h-56 overflow-y-auto rounded-xl border p-2.5 space-y-1.5 ${
                            darkMode
                              ? "bg-slate-950/60 border-slate-800"
                              : "bg-slate-50/80 border-slate-200"
                          }`}
                        >
                          {activeLesson.transcriptSegments.map((seg, sIdx) => (
                            <button
                              key={`${seg.startSeconds}-${sIdx}`}
                              type="button"
                              onClick={() => jumpToSeconds(seg.startSeconds)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-start gap-2.5 transition-colors cursor-pointer ${
                                darkMode ? "hover:bg-slate-800" : "hover:bg-white"
                              }`}
                            >
                              <span className="font-mono-code font-bold text-[#4F46E5] shrink-0">
                                {seg.timeLabel}
                              </span>
                              <span className={mutedText}>{seg.text}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* TAB 2: INTERACTIVE GRADED QUIZ */}
              {activeTab === "quiz" && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-base">
                        Lesson Comprehension Checkpoint
                      </h3>
                      <p className={`text-xs ${mutedText}`}>
                        Score &gt;= 70% to pass this module toward your verified SHA-256 certificate.
                      </p>
                    </div>
                    {quizSubmitted && lastQuizResult && (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          lastQuizResult.percent >= 70
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        Score: {lastQuizResult.percent}% ({lastQuizResult.correct}/
                        {lastQuizResult.total})
                      </span>
                    )}
                  </div>

                  <div className="space-y-5">
                    {activeLesson.quiz.map((q, qIdx) => {
                      const chosen = selectedAnswers[q.id];
                      const correct = q.correctIndex;

                      return (
                        <fieldset
                          key={q.id}
                          className={`p-4 rounded-xl border space-y-3 ${
                            darkMode
                              ? "border-slate-700 bg-slate-800/40"
                              : "border-slate-200 bg-slate-50/70"
                          }`}
                        >
                          <legend className="text-sm font-bold leading-snug">
                            Q{qIdx + 1}. {q.prompt}
                          </legend>

                          <div className="space-y-2">
                            {q.options.map((opt, oIdx) => {
                              const isSelected = chosen === oIdx;
                              let stateClass = darkMode
                                ? "bg-slate-900 border-slate-700 hover:border-slate-500"
                                : "bg-white border-slate-200 hover:border-[#4F46E5]";

                              if (quizSubmitted) {
                                if (oIdx === correct) {
                                  stateClass =
                                    "bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold";
                                } else if (isSelected && oIdx !== correct) {
                                  stateClass = "bg-red-50 border-red-400 text-red-900";
                                }
                              } else if (isSelected) {
                                stateClass =
                                  "bg-indigo-50/70 border-[#4F46E5] text-[#0B1220] font-semibold";
                              }

                              return (
                                <label
                                  key={opt}
                                  className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs sm:text-sm cursor-pointer transition-colors ${stateClass}`}
                                >
                                  <input
                                    type="radio"
                                    name={q.id}
                                    disabled={quizSubmitted}
                                    checked={isSelected}
                                    onChange={() =>
                                      setSelectedAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                    }
                                    className="mt-0.5 accent-[#4F46E5]"
                                  />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>

                          {quizSubmitted && (
                            <div className="text-xs leading-relaxed pt-1 flex flex-wrap items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300">
                              <span>
                                <strong>Explanation:</strong> {q.explanation}
                              </span>
                              {q.timestampRef && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    jumpToSeconds(parseTimeLabelToSeconds(q.timestampRef!))
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-[#4F46E5] font-mono-code font-semibold cursor-pointer"
                                >
                                  <Clock className="w-3 h-3" />
                                  Review [{q.timestampRef}]
                                </button>
                              )}
                            </div>
                          )}
                        </fieldset>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {!quizSubmitted ? (
                      <button
                        type="button"
                        onClick={handleSubmitQuiz}
                        disabled={
                          Object.keys(selectedAnswers).length < activeLesson.quiz.length
                        }
                        className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        Grade Quiz &amp; Save Score
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={handleRetakeQuiz}
                          className="btn-press h-10 px-4 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retake Quiz</span>
                        </button>
                        {completion.eligibleForCertificate && (
                          <button
                            type="button"
                            onClick={() => void handleClaimCertificate()}
                            className="btn-press h-10 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <VeyskillCredentialCrestIcon className="w-4 h-4" />
                            <span>Claim Verified Certificate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* EXPLAIN-BACK CONCEPT DEFENSE GATE */}
                  {(() => {
                    const defenseRecord = safeProgress.defenseByLesson?.[activeLesson.id];
                    return (
                      <div
                        data-testid="concept-defense-card"
                        className={`mt-6 rounded-2xl border p-4 sm:p-5 space-y-3 ${
                          darkMode
                            ? "border-indigo-500/30 bg-indigo-950/20"
                            : "border-indigo-200/80 bg-indigo-50/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                            <h4 className="font-display font-bold text-sm">
                              Proof-of-Work: Explain-Back Concept Defense
                            </h4>
                          </div>
                          {defenseRecord && (
                            <span
                              data-testid="concept-defense-badge"
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                defenseRecord.passed
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              Defense {defenseRecord.score}% ·{" "}
                              {defenseRecord.passed ? "Verified" : "Revise"}
                            </span>
                          )}
                        </div>

                        <p className={`text-xs leading-relaxed ${mutedText}`}>
                          {activeLesson.defensePrompt ||
                            `Explain in 1–3 sentences how "${activeLesson.title}" works cleanly without copy-pasting, and why edge-case testing prevents silent failure.`}
                        </p>

                        <textarea
                          rows={3}
                          data-testid="concept-defense-input"
                          value={defenseInput}
                          onChange={(e) => setDefenseInput(e.target.value)}
                          placeholder="In your own words: describe the core mechanism, design trade-off, or failure boundary..."
                          className={`w-full p-3 rounded-xl border text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5] ${
                            darkMode
                              ? "bg-slate-950 border-slate-700 text-slate-100"
                              : "bg-white border-slate-300 text-slate-900"
                          }`}
                        />

                        {defenseError && (
                          <p className="text-xs font-medium text-rose-600">{defenseError}</p>
                        )}

                        {defenseRecord && (
                          <div
                            className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                              darkMode
                                ? "bg-slate-900 border-slate-800 text-slate-200"
                                : "bg-white border-slate-200 text-slate-700"
                            }`}
                          >
                            <p className="font-medium leading-relaxed">{defenseRecord.feedback}</p>
                            {defenseRecord.matchedConcepts.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {defenseRecord.matchedConcepts.map((c) => (
                                  <span
                                    key={c}
                                    className="px-2 py-0.5 rounded-full bg-teal-50 text-[#0D9488] font-semibold text-[11px]"
                                  >
                                    #{c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            data-testid="submit-concept-defense"
                            disabled={submittingDefense || !defenseInput.trim()}
                            onClick={() => void handleSubmitDefense()}
                            className="btn-press h-9 px-4 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            {submittingDefense ? "Evaluating Defense..." : "Evaluate Concept Defense"}
                          </button>
                          <span className="text-[11px] text-slate-500">
                            Verified defenses stamp your credential audit badge
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB 3: PERSONAL PERSISTED STUDY NOTES */}
              {activeTab === "notes" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm">
                      Saved Study Notes (Auto-persisted locally)
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const marker = `\n[${
                          activeLesson.chapters[0]?.timeLabel ?? "00:00"
                        }] Key insight: `;
                        saveLessonNote(
                          course.slug,
                          activeLesson.id,
                          currentNote + marker
                        );
                      }}
                      className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      + Insert Timestamp Marker
                    </button>
                  </div>

                  <textarea
                    rows={8}
                    value={currentNote}
                    onChange={(e) => {
                      saveLessonNote(course.slug, activeLesson.id, e.target.value);
                    }}
                    placeholder="Write mental models, code snippets, or open questions while watching..."
                    aria-label="Personal lesson study notes"
                    className={`w-full p-3.5 rounded-xl border text-sm leading-relaxed focus:outline-none focus:border-[#4F46E5] ${
                      darkMode
                        ? "bg-slate-950 border-slate-700 text-slate-100"
                        : "bg-white border-slate-300 text-slate-900"
                    }`}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANE: AI STUDY TUTOR */}
        <div
          className={`${
            sidebarOpen ? "lg:col-span-4 xl:col-span-3" : "lg:col-span-4"
          } lg:sticky lg:top-20`}
        >
          <AskVeyskillDrawer
            key={`${course.slug}:${activeLesson.id}`}
            mode="panel"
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
      </div>
    </div>
  );
}
