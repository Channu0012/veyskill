"use client";

import { Clock, Globe, GraduationCap, Layers, ShieldCheck, Tag } from "lucide-react";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";

interface AutoDetectedMetaStripProps {
  totalMinutes?: number;
  durationHours?: number;
  episodeCount: number;
  moduleCount?: number;
  categoryLabel: string;
  level: string;
  language: string;
  eduScore?: number;
  certificateFitScore?: number;
  matchedKeywords?: string[];
  durationSource?: string;
}

export function AutoDetectedMetaStrip({
  totalMinutes,
  durationHours = 1,
  episodeCount,
  moduleCount,
  categoryLabel,
  level,
  language,
  eduScore,
  certificateFitScore,
  matchedKeywords,
  durationSource,
}: AutoDetectedMetaStripProps) {
  const exactDuration = formatTotalMinutesExact(totalMinutes, durationHours);
  const isRealDuration =
    durationSource === "youtube-api" ||
    durationSource === "playlist-json" ||
    durationSource === "player-json" ||
    durationSource === "watch-html" ||
    durationSource === "cache";

  return (
    <div
      data-testid="auto-detected-meta-strip"
      className="rounded-2xl bg-[#F8FAFD] border border-slate-200/85 p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
          Auto-detected from YouTube
        </span>
        {typeof eduScore === "number" && (
          <span
            data-testid="edu-verified-badge"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-[11px] font-bold text-[#0F766E] tabular-nums"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Verified Edu · {certificateFitScore ?? eduScore}/100
            </span>
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-[#0B1220] font-semibold tabular-nums">
          <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
          <span>{exactDuration}</span>
          {!isRealDuration && (
            <span className="text-[10px] font-medium text-slate-400">(est.)</span>
          )}
        </span>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-[#0B1220] font-semibold tabular-nums">
          <Layers className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
          <span>
            {episodeCount} {episodeCount === 1 ? "lesson" : "lessons"}
            {moduleCount && moduleCount > 1 ? ` · ${moduleCount} modules` : ""}
          </span>
        </span>

        <span
          data-testid="detected-topic-chip"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-[#0B1220] font-semibold"
        >
          <Tag className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />
          <span>{categoryLabel}</span>
        </span>

        <span
          data-testid="detected-level-chip"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-[#0B1220] font-semibold"
        >
          <GraduationCap className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
          <span>{level}</span>
        </span>

        <span
          data-testid="detected-language-chip"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200/90 text-[#0B1220] font-semibold"
        >
          <Globe className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
          <span>{language}</span>
        </span>
      </div>

      {matchedKeywords && matchedKeywords.length > 0 && (
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Certificate signals:{" "}
          <span className="font-medium text-slate-700">
            {matchedKeywords.slice(0, 4).join(" · ")}
          </span>
        </p>
      )}
    </div>
  );
}
