"use client";

import { CheckCircle2, Clock, Play, Sparkles } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillSplitTimelineIcon,
} from "@/components/VeyskillIcons";
import { FEATURED_CREATORS } from "@/data/creators";

/**
 * Pure coded web product visuals (Stripe / Linear / Apple aesthetic) — zero AI stock art.
 */

export function WorkspaceStudioVisual() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden text-left">
      {/* Minimal Browser Chrome */}
      <div className="px-3.5 py-2.5 bg-[#F9FAFB] border-b border-slate-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </div>
        <span className="px-3 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-mono-code text-slate-500">
          veyskill.app / learn / studio
        </span>
        <span className="text-[10px] font-semibold text-[#0D9488]">Synced</span>
      </div>

      {/* Realistic Studio Layout Preview */}
      <div className="p-3.5 grid grid-cols-12 gap-3 bg-white">
        {/* Mini Syllabus */}
        <div className="hidden sm:flex sm:col-span-4 flex-col gap-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
            Curriculum
          </p>
          {[
            { t: "01 · Core Intuition", s: "Done", active: false },
            { t: "02 · Gradient Mechanics", s: "Playing", active: true },
            { t: "03 · Assessment Quiz", s: "70% Pass", active: false },
          ].map((item) => (
            <div
              key={item.t}
              className={`rounded-xl px-2.5 py-2 border text-[11px] flex items-center justify-between gap-1 ${
                item.active
                  ? "bg-indigo-50/80 border-[#4F46E5]/50 text-[#0B1220] font-semibold"
                  : "bg-[#F9FAFB] border-slate-200/70 text-slate-600"
              }`}
            >
              <span className="truncate">{item.t}</span>
              <span className="text-[9px] font-mono-code text-[#4F46E5] shrink-0">{item.s}</span>
            </div>
          ))}
        </div>

        {/* Mini Player & Synced AI Note */}
        <div className="col-span-12 sm:col-span-8 space-y-2.5">
          <div className="relative rounded-xl bg-gradient-to-br from-[#0B1220] via-[#172136] to-[#1E1B4B] p-3.5 text-white space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-teal-300">
                Official YouTube Embed
              </span>
              <span className="text-[10px] font-mono-code text-slate-300">11:24 / 22:00</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 rounded-full bg-white text-[#0B1220] inline-flex items-center justify-center shrink-0 shadow-sm">
                <Play className="w-3.5 h-3.5 fill-[#0B1220] ml-0.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display font-bold text-xs sm:text-sm truncate">
                  Backpropagation &amp; Chain Rule Intuition
                </p>
                <p className="text-[10px] text-slate-300 truncate">
                  Chapter 2 of 6 · Distraction-controlled focus
                </p>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#4F46E5] to-[#0EA597]" />
            </div>
          </div>

          <div className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <VeyskillAiPrismIcon className="w-4 h-4 shrink-0" />
              <p className="text-[11px] text-[#0B1220] truncate font-medium">
                AI Tutor: Local derivative scales upstream loss cleanly.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-[#4F46E5] text-[10px] font-mono-code font-bold shrink-0">
              [11:24]
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SplitterPipelineVisual() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-3.5 text-left">
      {/* Input URL Bar */}
      <div className="rounded-xl bg-[#F9FAFB] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <VeyskillSplitTimelineIcon className="w-4 h-4 shrink-0" />
          <span className="text-xs font-mono-code text-[#0B1220] truncate">
            youtube.com/watch?v=... · 02:46:18
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-bold text-[#0D9488] shrink-0">
          Auto-Split
        </span>
      </div>

      {/* Sequential Output Modules */}
      <div className="space-y-2 pl-2 border-l-2 border-indigo-200">
        {[
          { part: "Part 1", title: "Foundations & Architecture Overview", range: "00:00 – 20:00", pct: "w-full", tone: "bg-[#0D9488]" },
          { part: "Part 2", title: "Hands-On Implementation & State Flow", range: "20:00 – 40:00", pct: "w-2/3", tone: "bg-[#4F46E5]" },
          { part: "Part 3", title: "Optimization & Mastery Quiz Check", range: "40:00 – 60:00", pct: "w-1/4", tone: "bg-slate-300" },
        ].map((row) => (
          <div
            key={row.part}
            className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 p-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#4F46E5]">
                  {row.part}
                </span>
                <span className="text-[10px] font-mono-code text-slate-400">{row.range}</span>
              </div>
              <p className="text-xs font-semibold text-[#0B1220] truncate">{row.title}</p>
              <div className="h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                <div className={`h-full rounded-full ${row.pct} ${row.tone}`} />
              </div>
            </div>
            <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CalmAutoFlowVisual() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3 text-left">
      <div className="relative rounded-xl overflow-hidden bg-gradient-to-br from-slate-900 via-[#0B1220] to-[#1E1B4B] p-5 text-white text-center space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-semibold text-teal-300">
          <Clock className="w-3 h-3" aria-hidden="true" />
          <span>Smooth Transition State</span>
        </div>

        <div className="mx-auto h-14 w-14 rounded-full border-2 border-teal-400/70 bg-white/10 flex items-center justify-center font-display font-extrabold text-2xl">
          3
        </div>

        <div className="space-y-0.5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate-300 font-semibold">
            Starting Up Next
          </p>
          <p className="font-display font-bold text-sm truncate">
            Module 02 · Multi-Head Self-Attention
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 p-2.5 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#0B1220] truncate">AI Notes Ready</span>
        </div>
        <div className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 p-2.5 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#0B1220] truncate">Zero Feed Clutter</span>
        </div>
      </div>
    </div>
  );
}

export function CreatorAndCertVisual() {
  const sampleCreators = FEATURED_CREATORS.slice(0, 3);
  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-4 space-y-3 text-left">
      {/* Real Verified Creators Strip */}
      <div className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 p-3 flex items-center justify-between gap-3">
        <div className="flex items-center -space-x-2">
          {sampleCreators.map((c) => (
            <CreatorAvatar
              key={c.id}
              name={c.name}
              avatarUrl={c.avatarUrl}
              initials={c.initials}
              accentColor={c.accentColor}
              sizeClass="h-8 w-8 ring-2 ring-white"
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#0B1220] truncate">
            Direct YouTube Creator Credit
          </p>
          <p className="text-[10px] text-[#0D9488] font-medium truncate">
            100% embed attribution · Zero mirroring
          </p>
        </div>
      </div>

      {/* Crisp Verifiable SHA-256 Diploma Mini Card */}
      <div className="rounded-xl border border-indigo-200/70 bg-gradient-to-br from-white to-indigo-50/35 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <VeyskillCredentialCrestIcon className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
              Veyskill Verified Credential
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10px] font-bold text-[#0D9488]">
            94% Verified
          </span>
        </div>

        <p className="font-certificate font-bold text-base text-[#0B1220]">
          Deep Learning &amp; Neural Architecture Mastery
        </p>

        <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between text-[10px] font-mono-code text-slate-500">
          <span>VEY-2027-DL01-KARPATHY</span>
          <span>SHA-256 Digest</span>
        </div>
      </div>
    </div>
  );
}

export function TeamAnalyticsVisual() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 space-y-4 text-left">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#4F46E5]">
            Sample Workspace Preview
          </p>
          <p className="font-display font-bold text-sm text-[#0B1220]">
            Team Mastery &amp; Attribution Ledger
          </p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] text-[10px] font-bold">
          Layout Example
        </span>
      </div>

      <div className="space-y-3">
        {[
          { track: "AI Systems & LLM Engineering", pct: "88%", width: "w-[88%]", color: "bg-[#4F46E5]" },
          { track: "Kubernetes & Cloud Architecture", pct: "76%", width: "w-[76%]", color: "bg-[#0D9488]" },
          { track: "CS50 Core Software Engineering", pct: "94%", width: "w-[94%]", color: "bg-[#0B1220]" },
        ].map((item) => (
          <div key={item.track} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0B1220]">{item.track}</span>
              <span className="font-mono-code font-bold text-slate-600">{item.pct}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${item.width} ${item.color}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
