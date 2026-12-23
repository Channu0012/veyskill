"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Flag,
  GraduationCap,
  Lock,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { getModuleAssessmentQuestions } from "@/lib/storage";
import { triggerCompanionEvent } from "@/lib/activity";
import type { CourseProgress, Module } from "@/lib/types";

interface ModuleAssessmentStageProps {
  moduleIndex: number;
  mod: Module;
  progress: CourseProgress;
  unlocked: boolean;
  learnerName: string;
  darkSurface?: boolean;
  nextLabel: string | null;
  isLastModule: boolean;
  onLearnerNameChange: (name: string) => void;
  onGraded: (scorePercent: number) => void;
  onBackToLesson: (lessonId?: string, jumpTimeLabel?: string) => void;
  onContinueNext: () => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function ModuleAssessmentStage({
  moduleIndex,
  mod,
  progress,
  unlocked,
  learnerName,
  darkSurface = false,
  nextLabel,
  isLastModule,
  onLearnerNameChange,
  onGraded,
  onBackToLesson,
  onContinueNext,
}: ModuleAssessmentStageProps) {
  const items = useMemo(() => getModuleAssessmentQuestions(mod), [mod]);
  const total = items.length;

  const [step, setStep] = useState<"question" | "review" | "results">("question");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [result, setResult] = useState<{
    correct: number;
    total: number;
    percent: number;
    passed: boolean;
  } | null>(null);

  const prevScores = mod.lessons
    .map((l) => progress.quizScores[l.id])
    .filter((s): s is number => typeof s === "number");
  const bestPriorScore =
    prevScores.length === mod.lessons.length && prevScores.length > 0
      ? Math.round(prevScores.reduce((a, b) => a + b, 0) / prevScores.length)
      : null;

  const cardBg = darkSurface
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/90 text-[#0B1220]";
  const subtleBg = darkSurface ? "bg-slate-800/70 border-slate-700" : "bg-[#F8FAFC] border-slate-200/80";
  const muted = darkSurface ? "text-slate-400" : "text-[#526071]";

  const answeredCount = items.filter((item) => typeof answers[item.question.id] === "number").length;
  const allAnswered = total > 0 && answeredCount === total;
  const effectiveName = learnerName.trim();

  // Locked state — friendly step-by-step gate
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
            Module {moduleIndex + 1} Assessment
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
            to unlock this {total}-question graded assessment (70% to pass).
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

  const handleSubmit = () => {
    if (!allAnswered || !confirmChecked || !effectiveName) return;
    let correct = 0;
    for (const item of items) {
      if (answers[item.question.id] === item.question.correctIndex) {
        correct += 1;
      }
    }
    const percent = Math.round((correct / total) * 100);
    const passed = percent >= 70;
    setResult({ correct, total, percent, passed });
    setStep("results");
    triggerCompanionEvent(
      passed ? "celebrate" : "heart",
      passed ? `Passed ${percent}%! Amazing!` : `${percent}% — review & retry!`
    );
    onGraded(percent);
  };

  const handleRetake = () => {
    setAnswers({});
    setFlagged({});
    setConfirmChecked(false);
    setResult(null);
    setCurrentIdx(0);
    setStep("question");
  };

  const activeItem = items[Math.min(currentIdx, Math.max(0, total - 1))];
  const progressPct =
    step === "question" ? Math.round(((currentIdx + 1) / Math.max(1, total)) * 100) : 100;

  return (
    <section
      aria-label={`Module ${moduleIndex + 1} graded assessment`}
      data-testid="module-assessment-stage"
      className={`rounded-2xl border overflow-hidden shadow-[0_20px_50px_-28px_rgba(11,18,32,0.18)] ${cardBg}`}
    >
      {/* Clean Assessment Header */}
      <div
        className={`px-5 sm:px-7 py-4 border-b flex flex-wrap items-center justify-between gap-3 ${
          darkSurface ? "border-slate-800 bg-slate-900" : "border-slate-200/80 bg-[#F8FAFC]"
        }`}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Module {moduleIndex + 1} Assessment</span>
            <span className="text-slate-300">·</span>
            <span className="text-[#0D9488]">Pass 70%</span>
          </div>
          <h2 className="font-display font-bold text-base sm:text-lg truncate">
            {mod.title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {bestPriorScore !== null && step !== "results" && (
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

      {/* Slim Top Progress Track */}
      <div className={`h-1 w-full ${darkSurface ? "bg-slate-800" : "bg-slate-100"}`}>
        <div
          className={`h-full transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            step === "results"
              ? result?.passed
                ? "bg-emerald-500"
                : "bg-amber-500"
              : "bg-[#4F46E5]"
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* === STEP 1: FOCUSED ONE-QUESTION-AT-A-TIME VIEW === */}
      {step === "question" && activeItem && (
        <div className="p-5 sm:p-8 space-y-6">
          {/* Question Stepper Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Assessment questions">
              {items.map((item, idx) => {
                const isCurr = idx === currentIdx;
                const isDone = typeof answers[item.question.id] === "number";
                const isFlagged = Boolean(flagged[item.question.id]);
                return (
                  <button
                    key={item.question.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurr}
                    onClick={() => setCurrentIdx(idx)}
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

          {/* Prompt */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display font-bold text-lg sm:text-xl leading-snug">
                {activeItem.question.prompt}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setFlagged((prev) => ({
                    ...prev,
                    [activeItem.question.id]: !prev[activeItem.question.id],
                  }))
                }
                aria-label="Mark question for review"
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  flagged[activeItem.question.id]
                    ? "bg-amber-50 border-amber-300 text-amber-700"
                    : darkSurface
                    ? "border-slate-700 text-slate-400 hover:text-slate-200"
                    : "border-slate-200 text-slate-500 hover:text-[#0B1220]"
                }`}
              >
                <Flag className="w-3 h-3" />
                <span className="hidden sm:inline">
                  {flagged[activeItem.question.id] ? "Flagged" : "Flag"}
                </span>
              </button>
            </div>
            <p className={`text-xs ${muted}`}>
              From: {activeItem.lessonTitle}
            </p>
          </div>

          {/* Option Cards */}
          <div className="space-y-2.5" role="radiogroup" aria-label="Answer choices">
            {activeItem.question.options.map((opt, oIdx) => {
              const selected = answers[activeItem.question.id] === oIdx;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`assessment-opt-${currentIdx}-${oIdx}`}
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, [activeItem.question.id]: oIdx }))
                  }
                  className={`w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.99] cursor-pointer ${
                    selected
                      ? darkSurface
                        ? "border-indigo-400 bg-indigo-500/15 text-white"
                        : "border-[#4F46E5] bg-indigo-50/55 text-[#0B1220]"
                      : darkSurface
                      ? "border-slate-800 bg-slate-800/40 text-slate-200 hover:border-slate-600"
                      : "border-slate-200 bg-white text-[#0B1220] hover:border-slate-300 hover:bg-slate-50/60"
                  }`}
                >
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
                className="h-10 px-5 rounded-xl bg-gradient-to-b from-[#6366F1] to-[#4338CA] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-[0_8px_18px_-8px_rgba(67,56,202,0.6)] transition-transform duration-150 active:scale-[0.97] cursor-pointer"
              >
                <span>Review &amp; Submit</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* === STEP 2: REVIEW, LEARNER NAME & HONOR TICK BOX === */}
      {step === "review" && (
        <div className="p-5 sm:p-8 space-y-6" data-testid="assessment-review-screen">
          <div className="space-y-1">
            <h3 className="font-display font-bold text-xl">Review before submitting</h3>
            <p className={`text-sm ${muted}`}>
              Check every question below, confirm your name, and tick the box to grade your score.
            </p>
          </div>

          <div className={`rounded-2xl border divide-y overflow-hidden ${subtleBg} ${darkSurface ? "divide-slate-700" : "divide-slate-200/80"}`}>
            {items.map((item, idx) => {
              const isAnswered = typeof answers[item.question.id] === "number";
              const isFlagged = Boolean(flagged[item.question.id]);
              return (
                <button
                  key={item.question.id}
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
                    <span className="truncate font-medium">{item.question.prompt}</span>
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

          {/* Learner Name & Confirmation Tick Box */}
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
                , confirm these answers reflect my own understanding and I am ready to review my score.
              </span>
            </label>
          </div>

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
              disabled={!allAnswered || !confirmChecked || !effectiveName}
              onClick={handleSubmit}
              className="h-11 px-6 rounded-xl bg-gradient-to-b from-[#6366F1] to-[#4338CA] disabled:from-slate-100 disabled:to-slate-100 disabled:text-slate-400 disabled:border disabled:border-slate-200 disabled:shadow-none text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(67,56,202,0.7)] inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.97]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Submit &amp; Check Score</span>
            </button>
          </div>
        </div>
      )}

      {/* === STEP 3: GRADED RESULTS & REVIEW === */}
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
                  strokeDashoffset={2 * Math.PI * 40 * (1 - result.percent / 100)}
                  className="transition-[stroke-dashoffset] duration-700 ease-out"
                />
              </svg>
              <span className="absolute font-display font-extrabold text-2xl tabular-nums">
                {result.percent}%
              </span>
            </div>

            <div className="space-y-1.5 text-center sm:text-left flex-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                {result.passed ? (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Passed · Module Complete
                  </span>
                ) : (
                  <span className="text-amber-700 inline-flex items-center gap-1">
                    <XCircle className="w-4 h-4" />
                    Below 70% · Retake Ready
                  </span>
                )}
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl">
                {result.passed
                  ? `Great work, ${effectiveName}!`
                  : `Keep going, ${effectiveName} — you scored ${result.percent}%.`}
              </h3>
              <p className={`text-sm ${muted}`}>
                {result.passed
                  ? `You answered ${result.correct} of ${result.total} correctly and unlocked the next step.`
                  : `You got ${result.correct} of ${result.total} right. Review the concepts below and retake the exact same questions to pass at 70% or above.`}
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3">
            {result.passed ? (
              <button
                type="button"
                onClick={onContinueNext}
                className="h-11 px-6 rounded-xl bg-gradient-to-b from-[#10B981] to-[#059669] text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(5,150,105,0.65)] inline-flex items-center gap-2 cursor-pointer active:scale-[0.97]"
              >
                {isLastModule ? (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    <span>{nextLabel ?? "Claim Verified Certificate"}</span>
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
                onClick={handleRetake}
                className="h-11 px-6 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer active:scale-[0.97]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retake Same Assessment</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRetake}
              className={`h-11 px-4 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                darkSurface
                  ? "border-slate-700 text-slate-300 hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{result.passed ? "Practice Again" : "Reset Answers"}</span>
            </button>
          </div>

          {/* Per-Question Review Breakdown */}
          <div className="space-y-3 pt-2">
            <h4 className="font-display font-bold text-sm">Question Review</h4>
            {items.map((item, idx) => {
              const chosen = answers[item.question.id];
              const isCorrect = chosen === item.question.correctIndex;
              return (
                <div
                  key={item.question.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    isCorrect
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
                      Q{idx + 1}. {item.question.prompt}
                    </p>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        isCorrect
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {isCorrect ? "Correct" : "Review"}
                    </span>
                  </div>
                  <p className={`text-xs ${muted}`}>
                    <strong>Your answer:</strong>{" "}
                    {typeof chosen === "number" ? item.question.options[chosen] : "None"}
                  </p>
                  {result.passed && !isCorrect && (
                    <p className="text-xs text-emerald-700">
                      <strong>Correct answer:</strong>{" "}
                      {item.question.options[item.question.correctIndex]}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <span className={muted}>{item.question.explanation}</span>
                    {item.question.timestampRef && (
                      <button
                        type="button"
                        onClick={() =>
                          onBackToLesson(item.lessonId, item.question.timestampRef)
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-[#4F46E5] font-mono-code font-semibold shrink-0 cursor-pointer"
                      >
                        <Clock className="w-3 h-3" />
                        Rewatch {item.question.timestampRef}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
