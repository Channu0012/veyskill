"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Globe,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";

export type PipelineStepStatus = "pending" | "active" | "done" | "error";

export interface PipelineStepItem {
  id: string;
  label: string;
  detail?: string;
  status: PipelineStepStatus;
}

export interface PipelinePreviewCard {
  thumbnailUrl: string;
  title: string;
  creators: { name: string; avatarUrl?: string }[];
  totalMinutes?: number;
  durationHours?: number;
  episodeCount: number;
  moduleCount?: number;
  categoryLabel?: string;
  level?: string;
  language?: string;
  eduScore?: number;
  badgeText?: string;
}

interface AutonomousBuildPipelineProps {
  modeLabel: string;
  steps: PipelineStepItem[];
  progressPct: number;
  preview: PipelinePreviewCard | null;
  status: "running" | "ready-new" | "ready-existing" | "blocked" | "error" | "paused";
  targetSlug: string | null;
  countdownSeconds: number | null;
  headline: string;
  subline?: string;
  blockedMeta?: {
    contentType: string;
    reason: string;
    offendingTitle?: string;
  } | null;
  errorText?: string | null;
  skippedNote?: string | null;
  onOpenNow: () => void;
  onPauseToggle: () => void;
  onCustomize?: () => void;
  onReset: () => void;
}

export function AutonomousBuildPipeline({
  modeLabel,
  steps,
  progressPct,
  preview,
  status,
  targetSlug,
  countdownSeconds,
  headline,
  subline,
  blockedMeta,
  errorText,
  skippedNote,
  onOpenNow,
  onPauseToggle,
  onCustomize,
  onReset,
}: AutonomousBuildPipelineProps) {
  const isReady = status === "ready-new" || status === "ready-existing";
  const isFailed = status === "blocked" || status === "error";

  return (
    <section
      data-testid="autonomous-pipeline-card"
      data-pipeline-status={status}
      aria-live="polite"
      className="animate-fade-up rounded-3xl bg-white border border-slate-200/85 shadow-[0_24px_64px_-32px_rgba(11,18,32,0.22),0_2px_6px_rgba(11,18,32,0.04)] overflow-hidden"
    >
      {/* Top gradient progress rail */}
      <div className="h-1.5 w-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-500 ease-(--ease-out) ${
            isFailed
              ? "bg-amber-500"
              : isReady
              ? "bg-linear-to-r from-[#0D9488] via-emerald-500 to-[#4F46E5]"
              : "bg-linear-to-r from-[#4F46E5] via-[#6366F1] to-[#0D9488]"
          }`}
          style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
        />
      </div>

      <div className="p-5 sm:p-7 space-y-6">
        {/* Status Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]">
              {isReady ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {status === "ready-existing" ? "Already Ready on Veyskill" : "Course Built"}
                  </span>
                </span>
              ) : isFailed ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{status === "blocked" ? "Blocked by EduGate" : "Needs Attention"}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[#4338CA]">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{modeLabel}</span>
                </span>
              )}
              <span className="font-mono-code text-slate-400 tabular-nums">
                {Math.round(progressPct)}%
              </span>
            </div>

            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#0B1220] tracking-tight leading-snug">
              {headline}
            </h2>
            {subline && <p className="text-xs sm:text-sm text-[#526071]">{subline}</p>}
          </div>

          <button
            type="button"
            onClick={onReset}
            className="btn-press self-start sm:self-center h-9 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Paste another</span>
          </button>
        </div>

        {/* 2-Column Body: Live Checklist + Clean Course Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Autonomous Steps */}
          <div className="lg:col-span-7 space-y-2.5">
            {steps.map((step) => {
              const isDone = step.status === "done";
              const isActive = step.status === "active";
              const isErr = step.status === "error";
              return (
                <div
                  key={step.id}
                  data-testid={`pipeline-step-${step.id}`}
                  data-step-status={step.status}
                  className={`rounded-2xl border px-4 py-3 flex items-start gap-3 transition-[background-color,border-color] duration-200 ${
                    isDone
                      ? "bg-teal-50/45 border-teal-200/70"
                      : isActive
                      ? "bg-indigo-50/55 border-indigo-200"
                      : isErr
                      ? "bg-amber-50/75 border-amber-200"
                      : "bg-[#F8FAFD] border-slate-200/70 opacity-70"
                  }`}
                >
                  <span
                    className={`mt-0.5 h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0 ${
                      isDone
                        ? "bg-[#0D9488] text-white"
                        : isActive
                        ? "bg-white border border-indigo-300 text-[#4F46E5]"
                        : isErr
                        ? "bg-amber-500 text-white"
                        : "bg-slate-200/80 text-slate-400"
                    }`}
                  >
                    {isDone ? (
                      <Check className="w-3 h-3 stroke-[2.8]" aria-hidden="true" />
                    ) : isActive ? (
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    ) : isErr ? (
                      <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p
                      className={`text-xs sm:text-[13px] font-bold leading-snug ${
                        isErr
                          ? "text-amber-900"
                          : isDone || isActive
                          ? "text-[#0B1220]"
                          : "text-slate-500"
                      }`}
                    >
                      {step.label}
                    </p>
                    {step.detail && (
                      <p className="text-[11.5px] text-[#526071] leading-snug break-words">
                        {step.detail}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {skippedNote && (
              <p className="rounded-xl bg-amber-50/75 border border-amber-200/80 px-3.5 py-2 text-xs text-amber-900">
                {skippedNote}
              </p>
            )}

            {blockedMeta && (
              <div
                role="alert"
                data-testid="edu-gate-blocked-banner"
                className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs sm:text-sm font-bold text-[#0B1220]">
                    Educational Content Only
                  </p>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    {blockedMeta.contentType === "short" ? "Too Short" : blockedMeta.contentType}
                  </span>
                </div>
                {blockedMeta.offendingTitle && (
                  <p className="text-xs font-semibold text-amber-900">
                    {blockedMeta.offendingTitle}
                  </p>
                )}
                <p className="text-xs text-slate-700 leading-relaxed">{blockedMeta.reason}</p>
              </div>
            )}

            {errorText && !blockedMeta && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs sm:text-sm font-medium text-rose-700"
              >
                {errorText}
              </div>
            )}
          </div>

          {/* Live Clean Preview Card */}
          <div className="lg:col-span-5">
            {preview ? (
              <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/90 overflow-hidden shadow-xs">
                <div className="aspect-video w-full bg-slate-200 overflow-hidden">
                  <Image
                    src={preview.thumbnailUrl}
                    alt={preview.title}
                    width={520}
                    height={292}
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <CreatorAvatarStack
                        creators={preview.creators}
                        sizeClass="h-5 w-5 text-[9px]"
                        maxVisible={6}
                      />
                      <span className="truncate font-semibold text-[#0B1220]">
                        {preview.creators.map((c) => c.name).join(", ")}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-code text-[11px] font-bold text-[#0B1220] shrink-0 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                      {formatTotalMinutesExact(preview.totalMinutes, preview.durationHours ?? 1)}
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-sm sm:text-[15px] leading-snug text-[#0B1220] line-clamp-2">
                    {preview.title}
                  </h3>

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[#0B1220] tabular-nums">
                      <Layers className="w-3 h-3 text-[#0D9488]" aria-hidden="true" />
                      {preview.episodeCount} {preview.episodeCount === 1 ? "lesson" : "lessons"}
                      {preview.moduleCount && preview.moduleCount > 1
                        ? ` · ${preview.moduleCount} modules`
                        : ""}
                    </span>
                    {preview.categoryLabel && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4338CA]">
                        {preview.categoryLabel}
                      </span>
                    )}
                    {preview.level && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">
                        {preview.level}
                      </span>
                    )}
                    {preview.language && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-800">
                        <Globe className="w-3 h-3" aria-hidden="true" />
                        {preview.language}
                      </span>
                    )}
                    {typeof preview.eduScore === "number" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 text-[#0F766E] tabular-nums">
                        <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                        Edu {preview.eduScore}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : isFailed ? (
              <div className="rounded-2xl bg-amber-50/55 border border-dashed border-amber-200 p-6 flex flex-col items-center justify-center text-center gap-2.5 min-h-[210px]">
                <span className="h-11 w-11 rounded-2xl bg-white border border-amber-200 inline-flex items-center justify-center text-amber-600">
                  <ShieldAlert className="w-5 h-5" aria-hidden="true" />
                </span>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  {status === "blocked" ? "Not eligible for a Veyskill course" : "Waiting for a valid link"}
                </p>
                <p className="text-xs text-[#526071] max-w-[230px]">
                  Paste a public educational playlist, tutorial, lecture, or course batch to continue.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F8FAFD] border border-dashed border-slate-300 overflow-hidden animate-pulse">
                <div className="aspect-video w-full bg-slate-200/75" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3.5 w-36 rounded-full bg-slate-200/80" />
                  <div className="h-4 w-4/5 rounded-full bg-slate-200" />
                  <div className="flex gap-2 pt-1">
                    <div className="h-5 w-16 rounded-full bg-slate-200/70" />
                    <div className="h-5 w-20 rounded-full bg-slate-200/60" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Auto-Launch Footer Bar */}
        {isReady && targetSlug && (
          <div
            data-testid="auto-launch-bar"
            className="rounded-2xl bg-linear-to-r from-[#0B1220] via-[#172038] to-[#1E1B4B] p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-0.5">
              <p className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
                {countdownSeconds !== null ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-300" aria-hidden="true" />
                    <span>
                      Opening your course in {countdownSeconds}s...
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-teal-300" aria-hidden="true" />
                    <span>Your course is ready — launch whenever you want</span>
                  </>
                )}
              </p>
              <p className="text-xs text-slate-300">
                All timing, modules, quizzes, and transcripts are wired automatically.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onPauseToggle}
                data-testid="auto-launch-pause-btn"
                className="btn-press h-10 px-4 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {countdownSeconds !== null ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Stay here</span>
                  </>
                ) : (
                  <>
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Paused</span>
                  </>
                )}
              </button>

              <Link
                href={`/courses/${targetSlug}`}
                className="btn-press h-10 px-4 rounded-full bg-white/12 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <span>Syllabus</span>
              </Link>

              <button
                type="button"
                onClick={onOpenNow}
                data-testid="auto-launch-open-btn"
                className="btn-press h-10 px-5 rounded-full bg-white hover:bg-teal-50 text-[#0B1220] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current text-[#0D9488]" aria-hidden="true" />
                <span>Open Course</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Pause & Customize button while running */}
        {status === "running" && onCustomize && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={onCustomize}
              data-testid="pipeline-customize-btn"
              className="text-xs font-semibold text-slate-500 hover:text-[#4F46E5] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pause &amp; customize manually</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
