"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Code2,
  Flag,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Loader2,
  Lock,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { triggerCompanionEvent } from "@/lib/activity";
import type {
  ConceptDefenseRecord,
  CourseProgress,
  Module,
  QuizAttemptSummary,
  QuizBloomLevel,
  QuizQuestionType,
  QuizStartResponse,
  QuizSubmitResponse,
  SanitizedQuizQuestion,
} from "@/lib/types";

interface ModuleAssessmentStageProps {
  courseSlug: string;
  courseTitle: string;
  courseSkills: string[];
  moduleIndex: number;
  mod: Module;
  progress: CourseProgress;
  unlocked: boolean;
  isSignedIn: boolean;
  learnerName: string;
  darkSurface?: boolean;
  nextLabel: string | null;
  isLastModule: boolean;
  onLearnerNameChange: (name: string) => void;
  onRequestSignIn: () => void;
  onVerifiedProgress: (nextProgress: CourseProgress) => void;
  onDefenseRecorded: (lessonId: string, record: ConceptDefenseRecord) => void;
  onBackToLesson: (lessonId?: string, jumpTimeLabel?: string) => void;
  onContinueNext: () => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

const BLOOM_LABEL: Record<QuizBloomLevel, { label: string; cls: string; darkCls: string }> = {
  remember: {
    label: "Concept",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
    darkCls: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  apply: {
    label: "Applied",
    cls: "bg-indigo-50 text-[#4F46E5] border-indigo-200",
    darkCls: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  },
  analyze: {
    label: "Analysis",
    cls: "bg-purple-50 text-purple-700 border-purple-200",
    darkCls: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  },
};

const TYPE_LABEL: Record<QuizQuestionType, string> = {
  single: "Single Choice",
  multi: "Multi-Select",
  scenario: "Scenario",
};

export function ModuleAssessmentStage({
  courseSlug,
  courseTitle,
  courseSkills,
  moduleIndex,
  mod,
  progress,
  unlocked,
  isSignedIn,
  learnerName,
  darkSurface = false,
  nextLabel,
  isLastModule,
  onLearnerNameChange,
  onRequestSignIn,
  onVerifiedProgress,
  onDefenseRecorded,
  onBackToLesson,
  onContinueNext,
}: ModuleAssessmentStageProps) {
  const [step, setStep] = useState<"briefing" | "question" | "review" | "results">("briefing");
  const [loadingStart, setLoadingStart] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const [session, setSession] = useState<QuizStartResponse | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [result, setResult] = useState<QuizSubmitResponse | null>(null);
  const [attemptHistory, setAttemptHistory] = useState<QuizAttemptSummary[]>([]);
  const [lastQuestionIds, setLastQuestionIds] = useState<string[]>([]);

  // Elapsed assessment timer
  const startedAtRef = useRef<number>(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Inline report question state
  const [reportOpenFor, setReportOpenFor] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<Record<string, boolean>>({});

  // Optional Honors Concept Defense state (final module)
  const [defenseOpen, setDefenseOpen] = useState(false);
  const [defenseText, setDefenseText] = useState("");
  const [defenseBusy, setDefenseBusy] = useState(false);
  const [defenseResult, setDefenseResult] = useState<ConceptDefenseRecord | null>(null);
  const [defenseError, setDefenseError] = useState<string | null>(null);

  const prevScores = mod.lessons
    .map((l) => progress.quizScores[l.id])
    .filter((s): s is number => typeof s === "number");
  const bestPriorScore =
    prevScores.length === mod.lessons.length && prevScores.length > 0
      ? Math.round(prevScores.reduce((a, b) => a + b, 0) / prevScores.length)
      : null;

  const estimatedQuestions = useMemo(() => {
    const rawCount = mod.lessons.reduce((sum, l) => sum + (l.quiz?.length ?? 0), 0);
    return Math.min(8, Math.max(5, rawCount || 6));
  }, [mod.lessons]);

  const cardBg = darkSurface
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/90 text-[#0B1220]";
  const subtleBg = darkSurface
    ? "bg-slate-800/70 border-slate-700"
    : "bg-[#F8FAFC] border-slate-200/80";
  const muted = darkSurface ? "text-slate-400" : "text-[#526071]";

  const questions: SanitizedQuizQuestion[] = session?.questions ?? [];
  const total = questions.length;
  const activeQ = questions[Math.min(currentIdx, Math.max(0, total - 1))];

  const answeredCount = questions.filter(
    (q) => Array.isArray(answers[q.id]) && answers[q.id].length > 0
  ).length;
  const allAnswered = total > 0 && answeredCount === total;
  const effectiveName = learnerName.trim();

  // Cooldown countdown ticker
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setInterval(() => {
      setCooldownSec((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldownSec]);

  // Elapsed timer during active question/review flow
  useEffect(() => {
    if (step !== "question" && step !== "review") return;
    const t = setInterval(() => {
      if (startedAtRef.current > 0) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
      }
    }, 1000);
    return () => clearInterval(t);
  }, [step]);

  const toggleOption = useCallback((q: SanitizedQuizQuestion, oIdx: number) => {
    setAnswers((prev) => {
      const existing = prev[q.id] ?? [];
      if (q.type === "multi") {
        if (existing.includes(oIdx)) {
          return { ...prev, [q.id]: existing.filter((x) => x !== oIdx) };
        }
        return { ...prev, [q.id]: [...existing, oIdx].sort((a, b) => a - b) };
      }
      return { ...prev, [q.id]: [oIdx] };
    });
  }, []);

  // Keyboard shortcuts: A-E / 1-5 select, ArrowLeft/Right move, F flag
  useEffect(() => {
    if (step !== "question" || !activeQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const key = e.key.toLowerCase();
      if (key === "arrowright" && currentIdx < total - 1) {
        e.preventDefault();
        setCurrentIdx((i) => Math.min(total - 1, i + 1));
        return;
      }
      if (key === "arrowleft" && currentIdx > 0) {
        e.preventDefault();
        setCurrentIdx((i) => Math.max(0, i - 1));
        return;
      }
      if (key === "f") {
        e.preventDefault();
        setFlagged((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }));
        return;
      }

      const letterIdx = OPTION_LETTERS.map((l) => l.toLowerCase()).indexOf(key);
      const digitIdx = /^[1-5]$/.test(key) ? Number(key) - 1 : -1;
      const pick = letterIdx >= 0 ? letterIdx : digitIdx;
      if (pick >= 0 && pick < activeQ.options.length) {
        e.preventDefault();
        toggleOption(activeQ, pick);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, activeQ, currentIdx, total, toggleOption]);

  const startAssessment = async (mode: "fresh" | "retry-same" = "fresh") => {
    setErrorMsg(null);
    setLoadingStart(true);
    try {
      const res = await fetch("/api/quiz/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseSlug,
          moduleId: mod.id,
          mode,
          previousQuestionIds: mode === "retry-same" ? lastQuestionIds : undefined,
        }),
      });
      const data = (await res.json()) as QuizStartResponse & {
        ok: boolean;
        error?: string;
        code?: string;
        cooldownSeconds?: number;
      };
      if (!res.ok || !data.ok) {
        if (data.code === "COOLDOWN_ACTIVE" && typeof data.cooldownSeconds === "number") {
          setCooldownSec(data.cooldownSeconds);
        }
        setErrorMsg(data.error || "Could not start this assessment right now.");
        return;
      }

      setSession(data);
      setAttemptHistory(data.attemptHistory ?? []);
      setLastQuestionIds(data.questions.map((q) => q.id));
      setAnswers({});
      setFlagged({});
      setConfirmChecked(false);
      setResult(null);
      setCurrentIdx(0);
      setReportOpenFor(null);
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setStep("question");
    } catch {
      setErrorMsg("Network error while loading your assessment. Please try again.");
    } finally {
      setLoadingStart(false);
    }
  };

  const handleSubmit = async () => {
    if (!session || !allAnswered || !confirmChecked || !effectiveName || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const timeSpentSeconds =
        startedAtRef.current > 0
          ? Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000))
          : elapsedSec;
      const res = await fetch("/api/quiz/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attemptId: session.attemptId,
          courseSlug,
          moduleId: mod.id,
          answers,
          learnerName: effectiveName,
          honorConfirmed: true,
          timeSpentSeconds,
        }),
      });
      const data = (await res.json()) as QuizSubmitResponse & { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Could not grade your submission. Please try again.");
        return;
      }

      setResult(data);
      setAttemptHistory(data.attemptHistory ?? []);
      if (data.progress) {
        onVerifiedProgress(data.progress);
      }
      setStep("results");
      triggerCompanionEvent(
        data.passed ? "celebrate" : "heart",
        data.passed
          ? `Passed ${data.scorePercent}%! Well earned!`
          : `${data.scorePercent}% — check your concept hints & retry!`
      );
    } catch {
      setErrorMsg("Network error while grading. Your answers are still here — please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportQuestion = async (
    questionId: string,
    reason: "unclear" | "wrong-answer" | "off-topic" | "typo"
  ) => {
    setReportOpenFor(null);
    setReportedIds((prev) => ({ ...prev, [questionId]: true }));
    try {
      await fetch("/api/quiz/flag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseSlug,
          moduleId: mod.id,
          questionId,
          reason,
        }),
      });
    } catch {
      // Non-blocking feedback
    }
  };

  const handleSubmitDefense = async () => {
    const anchorLesson = mod.lessons[mod.lessons.length - 1] ?? mod.lessons[0];
    if (!anchorLesson || defenseText.trim().length < 12 || defenseBusy) return;
    setDefenseBusy(true);
    setDefenseError(null);
    try {
      const res = await fetch("/api/assess-defense", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseTitle,
          lessonTitle: anchorLesson.title,
          lessonSummary: anchorLesson.summary,
          skills: courseSkills,
          chapters: anchorLesson.chapters,
          transcriptSegments: anchorLesson.transcriptSegments,
          responseText: defenseText.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        record?: ConceptDefenseRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.record) {
        setDefenseError(data.error || "Could not evaluate your explanation right now.");
        return;
      }
      setDefenseResult(data.record);
      onDefenseRecorded(anchorLesson.id, data.record);
    } catch {
      setDefenseError("Network error while evaluating your explanation.");
    } finally {
      setDefenseBusy(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Locked state
  if (!unlocked) {
    const remainingLessons = mod.lessons.filter(
      (l) => !progress.completedLessonIds.includes(l.id)
    );
    return (
      <section
        aria-label="Module assessment locked"
        className={`rounded-2xl border p-6 sm:p-10 shadow-[0_18px_48px_-28px_rgba(11,18,32,0.18)] text-center space-y-5 ${cardBg}`}
      >
        <div className="h-14 w-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-500">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
            Module {moduleIndex + 1} Graded Assessment
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl">
            Finish this module&apos;s lessons first
          </h2>
          <p className={`text-sm ${muted}`}>
            Complete the remaining{" "}
            <strong className={darkSurface ? "text-white" : "text-[#0B1220]"}>
              {remainingLessons.length}{" "}
              {remainingLessons.length === 1 ? "lesson" : "lessons"}
            </strong>{" "}
            to unlock this graded assessment (70% to pass).
          </p>
        </div>

        <div className="max-w-md mx-auto text-left space-y-2">
          {remainingLessons.slice(0, 4).map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              onClick={() => onBackToLesson(lesson.id)}
              className={`w-full rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                darkSurface
                  ? "bg-slate-800 border-slate-700 hover:border-[#4F46E5] text-slate-200"
                  : "bg-[#F8FAFC] border-slate-200 hover:border-[#4F46E5] text-[#0B1220]"
              }`}
            >
              <span className="truncate">{lesson.title}</span>
              <span className="text-[#4F46E5] shrink-0 inline-flex items-center gap-1">
                Resume
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  const progressPct =
    step === "briefing"
      ? 0
      : step === "question"
      ? Math.round(((currentIdx + 1) / Math.max(1, total)) * 100)
      : 100;

  return (
    <section
      aria-label={`Module ${moduleIndex + 1} graded assessment`}
      data-testid="module-assessment-stage"
      className={`rounded-2xl border overflow-hidden shadow-[0_20px_50px_-28px_rgba(11,18,32,0.18)] ${cardBg}`}
    >
      {/* Header Bar */}
      <div
        className={`px-5 sm:px-7 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${
          darkSurface ? "border-slate-800 bg-slate-900" : "border-slate-200/80 bg-[#F8FAFC]"
        }`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Module {moduleIndex + 1} Assessment</span>
            <span className="opacity-40">·</span>
            <span className="text-[#0D9488]">Pass 70%</span>
            {session && step !== "briefing" && (
              <>
                <span className="hidden sm:inline opacity-40">·</span>
                <span className={muted}>Attempt #{session.attemptNumber}</span>
              </>
            )}
          </div>
          <h2 className="font-display font-bold text-base sm:text-lg truncate">
            {mod.title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(step === "question" || step === "review") && (
            <span
              className={`h-8 px-2.5 rounded-lg border text-xs font-mono-code font-semibold tabular-nums inline-flex items-center gap-1.5 ${
                darkSurface
                  ? "border-slate-700 bg-slate-800 text-slate-300"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {formatTimer(elapsedSec)}
            </span>
          )}
          {bestPriorScore !== null && step === "briefing" && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                bestPriorScore >= 70
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              Best: {bestPriorScore}%
            </span>
          )}
          <button
            type="button"
            onClick={() => onBackToLesson(mod.lessons[0]?.id)}
            className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              darkSurface
                ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to video</span>
          </button>
        </div>
      </div>

      {/* Slim Top Progress Rail */}
      <div className={`h-1 w-full ${darkSurface ? "bg-slate-800" : "bg-slate-100"}`}>
        <div
          className={`h-full transition-[width] duration-300 ease-out ${
            step === "results"
              ? result?.passed
                ? "bg-emerald-500"
                : "bg-amber-500"
              : "bg-[#4F46E5]"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* === STAGE 1: COURSERA-GRADE BRIEFING COVER === */}
      {step === "briefing" && (
        <div className="p-6 sm:p-8 space-y-6" data-testid="assessment-briefing">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-[11px] font-bold text-[#4F46E5]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Server-graded · Shuffled per attempt</span>
            </div>
            <h3 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
              Ready to prove your mastery?
            </h3>
            <p className={`text-sm sm:text-base leading-relaxed ${muted}`}>
              Questions are grounded in this module&apos;s lectures with randomized order and answer positions. Pass at{" "}
              <strong className={darkSurface ? "text-white" : "text-[#0B1220]"}>70% or higher</strong>{" "}
              to complete Module {moduleIndex + 1} and earn credit toward your QR-verified certificate.
            </p>
          </div>

          {/* Key Assessment Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={`rounded-xl border p-3.5 ${subtleBg}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>
                Questions
              </p>
              <p className="mt-1 font-display font-extrabold text-lg tabular-nums">
                {estimatedQuestions} items
              </p>
            </div>
            <div className={`rounded-xl border p-3.5 ${subtleBg}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>
                Est. Time
              </p>
              <p className="mt-1 font-display font-extrabold text-lg tabular-nums">
                ~{Math.max(4, Math.ceil(estimatedQuestions * 0.9))} min
              </p>
            </div>
            <div className={`rounded-xl border p-3.5 ${subtleBg}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>
                Pass Bar
              </p>
              <p className="mt-1 font-display font-extrabold text-lg tabular-nums text-[#0D9488]">
                70%
              </p>
            </div>
            <div className={`rounded-xl border p-3.5 ${subtleBg}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>
                Formats
              </p>
              <p className="mt-1 font-display font-bold text-sm leading-snug">
                Single · Multi · Scenario
              </p>
            </div>
          </div>

          {!isSignedIn && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-amber-900 leading-relaxed">
                <strong>Practice preview mode:</strong> Sign in to record verified assessment scores toward your official certificate.
              </p>
              <button
                type="button"
                onClick={onRequestSignIn}
                className="h-8 px-3.5 rounded-full bg-[#0B1220] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              data-testid="assessment-start-btn"
              disabled={loadingStart || cooldownSec > 0}
              onClick={() => void startAssessment("fresh")}
              className="h-12 px-7 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4338CA] hover:brightness-105 disabled:opacity-55 text-white text-sm font-semibold shadow-[0_12px_24px_-12px_rgba(67,56,202,0.7)] inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.98] transition-transform"
            >
              {loadingStart ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {loadingStart
                  ? "Preparing Assessment..."
                  : cooldownSec > 0
                  ? `Retry ready in ${cooldownSec}s`
                  : bestPriorScore !== null
                  ? "Start New Attempt"
                  : "Start Assessment"}
              </span>
              {!loadingStart && cooldownSec === 0 && <ArrowRight className="w-4 h-4" />}
            </button>

            <span className={`text-xs ${muted}`}>
              Shortcuts: <kbd className="font-mono-code font-bold">A–D</kbd> answer ·{" "}
              <kbd className="font-mono-code font-bold">← / →</kbd> navigate ·{" "}
              <kbd className="font-mono-code font-bold">F</kbd> flag
            </span>
          </div>
        </div>
      )}

      {/* === STAGE 2: FOCUSED QUESTION VIEW === */}
      {step === "question" && activeQ && (
        <div className="p-5 sm:p-8 space-y-6">
          {/* Stepper Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="tablist"
              aria-label="Assessment questions"
            >
              {questions.map((q, idx) => {
                const isCurr = idx === currentIdx;
                const isDone = Array.isArray(answers[q.id]) && answers[q.id].length > 0;
                const isFlagged = Boolean(flagged[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurr}
                    onClick={() => {
                      setCurrentIdx(idx);
                      setReportOpenFor(null);
                    }}
                    className={`h-8 w-8 rounded-lg text-xs font-bold tabular-nums border transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.95] cursor-pointer relative ${
                      isCurr
                        ? "bg-[#0B1220] text-white border-[#0B1220]"
                        : isDone
                        ? darkSurface
                          ? "bg-indigo-500/20 border-indigo-400/50 text-indigo-200"
                          : "bg-indigo-50 border-indigo-200 text-[#4F46E5]"
                        : darkSurface
                        ? "bg-slate-800 border-slate-700 text-slate-400"
                        : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                    }`}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <span className={`text-xs font-semibold tabular-nums ${muted}`}>
              Question {currentIdx + 1} of {total} · {answeredCount}/{total} answered
            </span>
          </div>

          {/* Badges Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${
                  darkSurface
                    ? BLOOM_LABEL[activeQ.bloomLevel].darkCls
                    : BLOOM_LABEL[activeQ.bloomLevel].cls
                }`}
              >
                {BLOOM_LABEL[activeQ.bloomLevel].label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${
                  darkSurface
                    ? "bg-slate-800 border-slate-700 text-slate-300"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                {TYPE_LABEL[activeQ.type]}
              </span>
              <span className={`text-[11px] font-semibold ${muted}`}>
                · {activeQ.conceptTag}
              </span>
            </div>

            <div className="flex items-center gap-1.5 relative">
              <button
                type="button"
                onClick={() =>
                  setFlagged((prev) => ({ ...prev, [activeQ.id]: !prev[activeQ.id] }))
                }
                aria-label="Mark question for review"
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  flagged[activeQ.id]
                    ? "bg-amber-50 border-amber-300 text-amber-700"
                    : darkSurface
                    ? "border-slate-700 text-slate-400 hover:text-slate-200"
                    : "border-slate-200 text-slate-500 hover:text-[#0B1220]"
                }`}
              >
                <Flag className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {flagged[activeQ.id] ? "Flagged" : "Flag"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setReportOpenFor((prev) => (prev === activeQ.id ? null : activeQ.id))
                }
                aria-label="Report question issue"
                className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  reportedIds[activeQ.id]
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : darkSurface
                    ? "border-slate-700 text-slate-400 hover:text-slate-200"
                    : "border-slate-200 text-slate-500 hover:text-[#0B1220]"
                }`}
              >
                <HelpCircle className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {reportedIds[activeQ.id] ? "Reported" : "Report"}
                </span>
              </button>

              {reportOpenFor === activeQ.id && !reportedIds[activeQ.id] && (
                <div className="absolute right-0 top-9 z-20 w-40 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 text-left">
                  {(
                    [
                      ["unclear", "Unclear phrasing"],
                      ["wrong-answer", "Suspected wrong key"],
                      ["off-topic", "Off-topic"],
                      ["typo", "Typo"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => void handleReportQuestion(activeQ.id, val)}
                      className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-100 text-left cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Prompt */}
          <div className="space-y-3">
            <h3 className="font-display font-bold text-lg sm:text-xl leading-snug">
              {activeQ.prompt}
            </h3>

            {activeQ.type === "multi" && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] bg-indigo-50 border border-indigo-200/80 px-2.5 py-1 rounded-lg">
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Select all that apply (choose {activeQ.selectCount})</span>
              </p>
            )}

            {activeQ.codeSnippet && (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0B1220] text-slate-100">
                <div className="px-3.5 py-2 border-b border-slate-800 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <Code2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{activeQ.scenarioLabel || "Scenario Reference"}</span>
                </div>
                <pre className="p-4 text-xs sm:text-[13px] font-mono-code overflow-x-auto leading-relaxed">
                  {activeQ.codeSnippet}
                </pre>
              </div>
            )}

            {activeQ.lessonTitle && (
              <p className={`text-xs ${muted}`}>From: {activeQ.lessonTitle}</p>
            )}
          </div>

          {/* Option Cards */}
          <div
            className="space-y-2.5"
            role={activeQ.type === "multi" ? "group" : "radiogroup"}
            aria-label="Answer choices"
          >
            {activeQ.options.map((opt, oIdx) => {
              const selected = (answers[activeQ.id] ?? []).includes(oIdx);
              return (
                <button
                  key={`${activeQ.id}-opt-${oIdx}`}
                  type="button"
                  role={activeQ.type === "multi" ? "checkbox" : "radio"}
                  aria-checked={selected}
                  data-testid={`assessment-opt-${currentIdx}-${oIdx}`}
                  onClick={() => toggleOption(activeQ, oIdx)}
                  className={`w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.99] cursor-pointer ${
                    selected
                      ? darkSurface
                        ? "border-indigo-400 bg-indigo-500/15 text-white"
                        : "border-[#4F46E5] bg-indigo-50/55 text-[#0B1220]"
                      : darkSurface
                      ? "border-slate-800 bg-slate-800/40 text-slate-200 hover:border-slate-600"
                      : "border-slate-200 bg-white text-[#0B1220] hover:border-slate-300 hover:bg-slate-50/60"
                  }`}
                >
                  {activeQ.type === "multi" ? (
                    <span className="mt-0.5 shrink-0 text-[#4F46E5]">
                      {selected ? (
                        <CheckSquare className="w-5 h-5" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-400" />
                      )}
                    </span>
                  ) : (
                    <span
                      className={`h-7 w-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 border ${
                        selected
                          ? "bg-[#4F46E5] text-white border-[#4F46E5]"
                          : darkSurface
                          ? "bg-slate-800 border-slate-700 text-slate-400"
                          : "bg-slate-50 border-slate-200 text-slate-600"
                      }`}
                    >
                      {OPTION_LETTERS[oIdx] ?? oIdx + 1}
                    </span>
                  )}
                  <span className="text-sm leading-relaxed font-medium pt-0.5">{opt}</span>
                </button>
              );
            })}
          </div>

          {/* Navigation Bar */}
          <div className="pt-4 border-t border-slate-200/60 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className={`h-10 px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                darkSurface
                  ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            {currentIdx < total - 1 ? (
              <button
                type="button"
                data-testid="assessment-next-btn"
                onClick={() => setCurrentIdx((i) => Math.min(total - 1, i + 1))}
                className="h-10 px-5 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
              >
                <span>Next Question</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="assessment-review-btn"
                onClick={() => setStep("review")}
                className="h-10 px-5 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4338CA] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_18px_-8px_rgba(67,56,202,0.6)] inline-flex items-center gap-1.5 transition-transform duration-150 active:scale-[0.97] cursor-pointer"
              >
                <span>Review &amp; Submit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* === STAGE 3: REVIEW & HONOR CODE === */}
      {step === "review" && (
        <div className="p-5 sm:p-8 space-y-6" data-testid="assessment-review-screen">
          <div className="space-y-1">
            <h3 className="font-display font-bold text-xl">Review before grading</h3>
            <p className={`text-sm ${muted}`}>
              Confirm every item below, verify your full name, and tick the Honor Code to grade securely on our servers.
            </p>
          </div>

          <div
            className={`rounded-2xl border divide-y overflow-hidden ${subtleBg} ${
              darkSurface ? "divide-slate-700" : "divide-slate-200/80"
            }`}
          >
            {questions.map((q, idx) => {
              const isAnswered = Array.isArray(answers[q.id]) && answers[q.id].length > 0;
              const isFlagged = Boolean(flagged[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCurrentIdx(idx);
                    setStep("question");
                  }}
                  className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs sm:text-sm cursor-pointer transition-colors ${
                    darkSurface ? "hover:bg-slate-800" : "hover:bg-white"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-code font-bold text-[#4F46E5] w-7 shrink-0">
                      Q{idx + 1}
                    </span>
                    <span className="truncate font-medium">{q.prompt}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isFlagged && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Flagged
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isAnswered
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-rose-50 text-rose-700 border border-rose-200"
                      }`}
                    >
                      {isAnswered ? "Answered" : "Unanswered"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className={`rounded-2xl border p-5 space-y-4 ${subtleBg}`}>
            <div className="space-y-1.5">
              <label
                htmlFor="assessment-learner-name"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Your Full Name (recorded with this assessment)
              </label>
              <input
                id="assessment-learner-name"
                type="text"
                value={learnerName}
                onChange={(e) => onLearnerNameChange(e.target.value)}
                placeholder="Enter your full name"
                className={`w-full max-w-md h-10 px-3.5 rounded-xl border text-sm focus:outline-none focus:border-[#4F46E5] ${
                  darkSurface
                    ? "bg-slate-900 border-slate-700 text-white"
                    : "bg-white border-slate-200 text-[#0B1220]"
                }`}
              />
            </div>

            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="assessment-confirm-checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#4F46E5] cursor-pointer"
              />
              <span className="text-xs sm:text-sm leading-relaxed font-medium">
                I,{" "}
                <strong className="text-[#4F46E5]">
                  {effectiveName || "your name"}
                </strong>
                , confirm these answers reflect my own understanding (Veyskill Honor Code).
              </span>
            </label>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setCurrentIdx(total - 1);
                setStep("question");
              }}
              className={`h-10 px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                darkSurface
                  ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to questions</span>
            </button>

            <button
              type="button"
              data-testid="assessment-submit-btn"
              disabled={!allAnswered || !confirmChecked || !effectiveName || submitting}
              onClick={() => void handleSubmit()}
              className="h-11 px-6 rounded-xl bg-linear-to-b from-[#6366F1] to-[#4338CA] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(67,56,202,0.7)] inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.97]"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{submitting ? "Grading Securely..." : "Submit & Check Score"}</span>
            </button>
          </div>
        </div>
      )}

      {/* === STAGE 4: COURSERA-GRADE RESULTS, MASTERY BARS & HONORS DEFENSE === */}
      {step === "results" && result && (
        <div className="p-5 sm:p-8 space-y-6" data-testid="assessment-results-screen">
          {/* Score Hero */}
          <div
            className={`rounded-2xl border p-6 flex flex-col sm:flex-row items-center gap-6 ${
              result.passed
                ? darkSurface
                  ? "bg-emerald-950/30 border-emerald-500/40"
                  : "bg-emerald-50/60 border-emerald-200"
                : darkSurface
                ? "bg-amber-950/30 border-amber-500/40"
                : "bg-amber-50/60 border-amber-200"
            }`}
          >
            <div className="relative h-24 w-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="opacity-10"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke={result.passed ? "#059669" : "#D97706"}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 40}
                  strokeDashoffset={2 * Math.PI * 40 * (1 - result.scorePercent / 100)}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <span className="absolute font-display font-extrabold text-2xl tabular-nums">
                {result.scorePercent}%
              </span>
            </div>

            <div className="space-y-1.5 text-center sm:text-left flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs font-bold uppercase tracking-wider">
                {result.passed ? (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Passed · Module Complete
                  </span>
                ) : (
                  <span className="text-amber-700 inline-flex items-center gap-1">
                    <XCircle className="w-4 h-4" />
                    Below {result.passThreshold}% · Retake Ready
                  </span>
                )}
                {result.previousBest !== null &&
                  result.scorePercent > result.previousBest && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] normal-case inline-flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />+
                      {result.scorePercent - result.previousBest}% personal best
                    </span>
                  )}
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl">
                {result.passed
                  ? `Well earned, ${effectiveName}!`
                  : `Keep going, ${effectiveName} — you scored ${result.scorePercent}%.`}
              </h3>
              <p className={`text-sm ${muted}`}>
                {result.correctCount} of {result.totalCount} correct
                {result.mode === "practice"
                  ? " (practice mode — sign in to save verified credit)."
                  : result.passed
                  ? " · Verified on your learning record."
                  : " · Review the hints and rewatch timestamps below before retrying."}
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {result.passed ? (
              <button
                type="button"
                data-testid="assessment-continue-btn"
                onClick={onContinueNext}
                className="h-11 px-6 rounded-xl bg-linear-to-b from-[#10B981] to-[#059669] text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(5,150,105,0.65)] inline-flex items-center gap-2 cursor-pointer active:scale-[0.97]"
              >
                {isLastModule ? (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    <span>{nextLabel ?? "View & Claim Certificate"}</span>
                  </>
                ) : (
                  <>
                    <span>{nextLabel ?? "Continue to Next Module"}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                data-testid="assessment-retake-btn"
                disabled={loadingStart}
                onClick={() => void startAssessment("fresh")}
                className="h-11 px-6 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-[0.97]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake (Fresh Variation)</span>
              </button>
            )}

            <button
              type="button"
              disabled={loadingStart}
              onClick={() => void startAssessment("retry-same")}
              className={`h-11 px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                darkSurface
                  ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Same Set</span>
            </button>
          </div>

          {/* Concept Mastery Breakdown */}
          {result.masteryBreakdown.length > 0 && (
            <div className={`rounded-2xl border p-5 space-y-3 ${subtleBg}`} data-testid="concept-mastery-bars">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-sm">Concept Mastery Breakdown</h4>
                <span className={`text-[11px] font-semibold ${muted}`}>
                  Target: {result.passThreshold}%+ per topic
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.masteryBreakdown.map((m) => (
                  <div key={m.concept} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold truncate">{m.concept}</span>
                      <span
                        className={`font-mono-code font-bold tabular-nums shrink-0 ${
                          m.percent >= result.passThreshold
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {m.correct}/{m.total} ({m.percent}%)
                      </span>
                    </div>
                    <div
                      className={`h-2 w-full rounded-full overflow-hidden ${
                        darkSurface ? "bg-slate-700" : "bg-slate-200/80"
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-500 ease-out ${
                          m.percent >= result.passThreshold
                            ? "bg-emerald-500"
                            : "bg-amber-500"
                        }`}
                        style={{ width: `${Math.max(4, m.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Optional Honors Concept Defense (Final Module Only — never blocks completion!) */}
          {isLastModule && result.passed && (
            <div className={`rounded-2xl border p-5 space-y-3 ${subtleBg}`}>
              <button
                type="button"
                onClick={() => setDefenseOpen((o) => !o)}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-indigo-50 border border-indigo-200 text-[#4F46E5] flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#4F46E5] uppercase tracking-wider">
                      Optional · Honors Distinction
                    </p>
                    <p className="font-display font-bold text-sm truncate">
                      Explain a core idea in your own words
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#4F46E5] shrink-0">
                  {defenseOpen ? "Hide" : defenseResult ? "View feedback" : "Try it"}
                </span>
              </button>

              {defenseOpen && (
                <div className="space-y-3 pt-2 border-t border-slate-200/70">
                  <p className={`text-xs ${muted}`}>
                    Write 2–3 sentences explaining how the core concepts from{" "}
                    <strong>{mod.title}</strong> connect and one edge case to watch for.
                  </p>
                  <textarea
                    rows={3}
                    value={defenseText}
                    onChange={(e) => setDefenseText(e.target.value)}
                    placeholder="In my own words, ..."
                    className={`w-full rounded-xl border p-3 text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5] ${
                      darkSurface
                        ? "bg-slate-900 border-slate-700 text-white"
                        : "bg-white border-slate-200 text-[#0B1220]"
                    }`}
                  />
                  {defenseError && (
                    <p className="text-xs font-semibold text-rose-600">{defenseError}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={defenseBusy || defenseText.trim().length < 12}
                      onClick={() => void handleSubmitDefense()}
                      className="h-9 px-4 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {defenseBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageSquareText className="w-3.5 h-3.5" />
                      )}
                      <span>Evaluate Explanation</span>
                    </button>
                  </div>
                  {defenseResult && (
                    <div
                      className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                        defenseResult.passed
                          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                          : "bg-amber-50 border-amber-200 text-amber-900"
                      }`}
                    >
                      <p className="font-bold">
                        Score: {defenseResult.score}% ·{" "}
                        {defenseResult.passed ? "Honors Passed" : "Keep Refining"}
                      </p>
                      <p className="leading-relaxed">{defenseResult.feedback}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Per-Question Review Cards */}
          <div className="space-y-3 pt-1">
            <h4 className="font-display font-bold text-sm">Question Review</h4>
            {result.outcomes.map((item, idx) => (
              <div
                key={item.questionId}
                className={`rounded-xl border p-4 space-y-2 ${
                  item.isCorrect
                    ? darkSurface
                      ? "border-emerald-500/30 bg-emerald-950/15"
                      : "border-emerald-200 bg-emerald-50/40"
                    : darkSurface
                    ? "border-amber-500/30 bg-amber-950/15"
                    : "border-amber-200 bg-amber-50/40"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold leading-snug">
                    Q{idx + 1}. {item.prompt}
                  </p>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 inline-flex items-center gap-1 ${
                      item.isCorrect
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {item.isCorrect && <Check className="w-3 h-3" />}
                    {item.isCorrect ? "Correct" : "Review"}
                  </span>
                </div>

                <p className={`text-xs ${muted}`}>
                  <strong>Your answer:</strong>{" "}
                  {item.selectedTexts.length > 0 ? item.selectedTexts.join(" · ") : "None"}
                </p>

                {/* Anti-cheat: show exact answer only after passing */}
                {result.passed && !item.isCorrect && item.correctOptions && (
                  <p className="text-xs text-emerald-700">
                    <strong>Correct answer:</strong> {item.correctOptions.join(" · ")}
                  </p>
                )}

                {/* Hint shown when missed and not yet passed */}
                {!item.isCorrect && !result.passed && item.hint && (
                  <p className="text-xs text-amber-800 bg-amber-100/60 border border-amber-200/80 rounded-lg px-3 py-2 flex items-start gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      <strong>Hint:</strong> {item.hint}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className={muted}>
                    {item.explanation || "Pass at 70% to unlock full worked explanations."}
                  </span>
                  {item.timestampRef && (
                    <button
                      type="button"
                      onClick={() => onBackToLesson(item.lessonId, item.timestampRef)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-[#4F46E5] font-mono-code font-semibold shrink-0 cursor-pointer"
                    >
                      <Clock className="w-3 h-3" />
                      Rewatch {item.timestampRef}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Attempt History Strip */}
          {attemptHistory.length > 1 && (
            <div className={`rounded-2xl border p-4 space-y-2 ${subtleBg}`}>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Recent Attempts
              </h4>
              <div className="flex flex-wrap gap-2">
                {attemptHistory.slice(0, 6).map((h) => (
                  <span
                    key={h.attemptId}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-mono-code font-semibold ${
                      h.passed
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    #{h.attemptNumber}: {h.scorePercent}%
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
