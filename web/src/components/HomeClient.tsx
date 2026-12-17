"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, ExternalLink, Pause, Play, RotateCcw } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { HeroBannerCarousel } from "@/components/HeroBannerCarousel";
import {
  AnimatedMetricCounter,
  ScrollReveal,
  SpotlightTiltCard,
} from "@/components/MotionPrimitives";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillEngineIcon,
  VeyskillEnterpriseIcon,
  VeyskillFlowLensIcon,
  VeyskillSplitTimelineIcon,
} from "@/components/VeyskillIcons";
import { FEATURED_CREATORS } from "@/data/creators";
import { CURATED_COURSES } from "@/data/courses";

const SPLIT_PRESETS = [
  {
    id: "karpathy",
    label: "10-Video Lecture Playlist",
    courseSlug: "deep-learning-llms-zero-to-gpt",
    sourceLabel: "Playlist · Structured Auto-Sequencing",
    episodes: [
      { title: "Module 1 · Core Foundations & Primitives", time: "22 min", state: "done" },
      { title: "Module 2 · Derivation & Implementation", time: "24 min", state: "active" },
      { title: "Module 3 · End-to-End Architecture", time: "26 min", state: "next" },
    ],
  },
  {
    id: "docker",
    label: "3-Hour Single Talk → Timed Parts",
    courseSlug: "docker-kubernetes-cloud-devops",
    sourceLabel: "Long Form · 02:46:18 Auto-Segmented",
    episodes: [
      { title: "Segment 1 · Core Boundaries [00:00]", time: "20 min", state: "done" },
      { title: "Segment 2 · Deep Walkthrough [20:00]", time: "20 min", state: "active" },
      { title: "Segment 3 · Applied Mastery [40:00]", time: "20 min", state: "next" },
    ],
  },
];

const AI_PROMPTS_DEMO = [
  {
    id: "scale",
    chip: "Why scale QKᵀ by √d?",
    answer:
      "As embedding dimension d grows, dot-product variance increases linearly—pushing softmax outputs into saturated flat regions. Scaling by √d stabilizes gradient flow.",
    citation: "Jump [14:20]",
    href: "/learn/deep-learning-llms-zero-to-gpt",
  },
  {
    id: "backprop",
    chip: "How does Micrograd build a DAG?",
    answer:
      "Each scalar node tracks data and upstream _prev links. Calling .backward() runs topological sorting across the graph and propagates local chain-rule gradients.",
    citation: "Jump [08:45]",
    href: "/learn/deep-learning-llms-zero-to-gpt",
  },
];

const SIMULATOR_TABS = [
  { id: "structure", label: "Playlist Splitter", kind: "split" },
  { id: "tutor", label: "AI Context", kind: "ai" },
  { id: "flow", label: "3s Blur Auto-Flow", kind: "flow" },
  { id: "creators", label: "Creator Credit", kind: "trust" },
] as const;

type SimulatorTabId = (typeof SIMULATOR_TABS)[number]["id"];

function renderTabIcon(kind: (typeof SIMULATOR_TABS)[number]["kind"]) {
  switch (kind) {
    case "split":
      return <VeyskillSplitTimelineIcon className="w-4 h-4" />;
    case "ai":
      return <VeyskillAiPrismIcon className="w-4 h-4" />;
    case "flow":
      return <VeyskillFlowLensIcon className="w-4 h-4" />;
    case "trust":
      return <VeyskillCredentialCrestIcon className="w-4 h-4" />;
  }
}

export function HomeClient() {
  const [activeTab, setActiveTab] = useState<SimulatorTabId>("structure");
  const [splitPresetId, setSplitPresetId] = useState<string>(SPLIT_PRESETS[0].id);
  const [aiPromptId, setAiPromptId] = useState<string>(AI_PROMPTS_DEMO[0].id);

  const [flowPhase, setFlowPhase] = useState<"playing" | "blur-countdown" | "switched">(
    "playing"
  );
  const [countdownVal, setCountdownVal] = useState<number>(3);

  useEffect(() => {
    if (flowPhase !== "blur-countdown") return;
    const t = setTimeout(() => {
      if (countdownVal > 1) {
        setCountdownVal((c) => c - 1);
      } else {
        setFlowPhase("switched");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [flowPhase, countdownVal]);

  const startBlurFlowDemo = () => {
    setCountdownVal(3);
    setFlowPhase("blur-countdown");
  };

  const currentSplit =
    SPLIT_PRESETS.find((p) => p.id === splitPresetId) ?? SPLIT_PRESETS[0];
  const currentAiDemo =
    AI_PROMPTS_DEMO.find((p) => p.id === aiPromptId) ?? AI_PROMPTS_DEMO[0];

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="flex-1">
        {/* 1. ABOUT VEYSKILL FLAGSHIP KEYNOTE BANNERS */}
        <HeroBannerCarousel />

        {/* 2. TELEMETRY STRIP + CONTINUOUS EDUCATOR RIBBON */}
        <section className="bg-white py-10 border-b border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <ScrollReveal>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-3xl bg-[#F9FAFB] border border-slate-200/80 p-5 sm:p-6">
                <div className="space-y-1 px-2">
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                    <AnimatedMetricCounter target={CURATED_COURSES.length} suffix="+" />
                  </p>
                  <p className="text-xs font-medium text-[#526071]">
                    Structured Mastery Curricula
                  </p>
                </div>
                <div className="space-y-1 px-2 border-l border-slate-200/80">
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#4F46E5]">
                    <AnimatedMetricCounter target={100} suffix="%" />
                  </p>
                  <p className="text-xs font-medium text-[#526071]">
                    Official Creator Attribution
                  </p>
                </div>
                <div className="space-y-1 px-2 lg:border-l border-slate-200/80">
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0D9488]">
                    <AnimatedMetricCounter target={3} decimals={1} suffix="s" />
                  </p>
                  <p className="text-xs font-medium text-[#526071]">
                    Calm Blur Auto-Flow Handoff
                  </p>
                </div>
                <div className="space-y-1 px-2 border-l border-slate-200/80">
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                    <AnimatedMetricCounter target={256} suffix="-bit" />
                  </p>
                  <p className="text-xs font-medium text-[#526071]">
                    SHA Credential Verification
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <div
              aria-label="Attributed educator stream"
              className="marquee-wrapper relative overflow-hidden py-1"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-white to-transparent z-10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-white to-transparent z-10"
              />
              <div className="marquee-track flex items-center gap-3">
                {[...FEATURED_CREATORS, ...FEATURED_CREATORS].map((creator, idx) => (
                  <Link
                    key={`${creator.id}-${idx}`}
                    href={`/explore?q=${encodeURIComponent(creator.name.split(" ")[0])}`}
                    className="btn-press inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#F9FAFB] hover:bg-indigo-50/70 border border-slate-200/90 hover:border-indigo-200 shrink-0 transition-colors"
                  >
                    <CreatorAvatar
                      name={creator.name}
                      avatarUrl={creator.avatarUrl}
                      initials={creator.initials}
                      accentColor={creator.accentColor}
                      sizeClass="h-6 w-6 text-[9px]"
                    />
                    <span className="text-xs font-semibold text-[#0B1220] whitespace-nowrap">
                      {creator.name}
                    </span>
                    <span className="text-[11px] font-medium text-[#0D9488] whitespace-nowrap">
                      · {creator.specialty.split(",")[0]}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. ASYMMETRIC APPLE / LINEAR BENTO: ABOUT VEYSKILL */}
        <section className="relative bg-white py-16 sm:py-24 border-b border-slate-100 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-2xl space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Inside Veyskill Architecture
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                    Clarity over clutter. Precision at every layer.
                  </h2>
                  <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                    Every detail inside Veyskill—from segmented playlists to verified credentials
                    and team scale—is engineered for focused human learning.
                  </p>
                </div>
                <Link
                  href="/business"
                  className="group btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F9FAFB] hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-[#0B1220] hover:text-[#4F46E5] text-sm font-semibold shrink-0"
                >
                  <VeyskillEnterpriseIcon className="w-4 h-4" />
                  <span>Veyskill for Teams</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Wide Left Bento Card: Automated Playlist & Long-Form Decomposition */}
              <ScrollReveal className="lg:col-span-7" delayMs={0}>
                <SpotlightTiltCard
                  maxTiltDeg={2.8}
                  className="h-full rounded-3xl bg-gradient-to-br from-[#F9FAFB] via-white to-[#F3F6FF] border border-slate-200/90 p-7 sm:p-8 hover:border-[#4F46E5]/40 hover:shadow-[0_24px_54px_-18px_rgba(79,70,229,0.16)]"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="h-12 w-12 rounded-2xl bg-white border border-slate-200/90 shadow-2xs inline-flex items-center justify-center">
                          <VeyskillSplitTimelineIcon className="w-6 h-6" />
                        </span>
                        <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-mono-code font-semibold text-slate-600">
                          01 · CURRICULUM ENGINE
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
                        Turn multi-hour footage into balanced 20-minute study chapters.
                      </h3>
                      <p className="text-sm text-[#526071] leading-relaxed max-w-xl">
                        Whether starting from a structured playlist or an unmarked deep dive,
                        Veyskill slices long streams cleanly into sequential study episodes with
                        checkpoints.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200/90 p-4 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-mono-code text-slate-500">
                        <span>Chapter Sequence Pipeline · 02:46:18</span>
                        <span className="text-[#0D9488] font-bold">Auto-Segmented</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: "Pt 1 · 00:00", width: "w-full", color: "bg-[#0D9488]" },
                          { label: "Pt 2 · 20:00", width: "w-3/4", color: "bg-[#4F46E5]" },
                          { label: "Pt 3 · 40:00", width: "w-1/3", color: "bg-slate-300" },
                        ].map((seg) => (
                          <div
                            key={seg.label}
                            className="rounded-xl bg-[#F9FAFB] border border-slate-200/80 p-2.5 space-y-1.5"
                          >
                            <span className="block text-[11px] font-mono-code font-semibold text-[#0B1220]">
                              {seg.label}
                            </span>
                            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div className={`h-full rounded-full ${seg.width} ${seg.color}`} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </SpotlightTiltCard>
              </ScrollReveal>

              {/* Stacked Right Bento Cards */}
              <div className="lg:col-span-5 grid grid-cols-1 gap-5">
                <ScrollReveal delayMs={80}>
                  <SpotlightTiltCard
                    maxTiltDeg={3.5}
                    glowColor="rgba(13, 148, 136, 0.12)"
                    className="rounded-3xl bg-white border border-slate-200/90 p-6 space-y-4 hover:border-[#0D9488]/45 hover:shadow-[0_20px_44px_-16px_rgba(13,148,136,0.16)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-11 w-11 rounded-2xl bg-[#F9FAFB] border border-slate-200/80 inline-flex items-center justify-center">
                        <VeyskillAiPrismIcon className="w-6 h-6" />
                      </span>
                      <span className="text-[11px] font-mono-code font-semibold text-slate-400">
                        02 · SOCRATIC COMPANION
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#0B1220]">
                      Ambient AI Synced to Lesson Timestamps
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Simplify complex explanations, inspect edge cases, and jump straight back to
                      key lecture timestamps beside the active player.
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>

                <ScrollReveal delayMs={150}>
                  <SpotlightTiltCard
                    maxTiltDeg={3.5}
                    className="rounded-3xl bg-gradient-to-br from-white to-indigo-50/40 border border-slate-200/90 p-6 space-y-4 hover:border-[#4F46E5]/45 hover:shadow-[0_20px_44px_-16px_rgba(79,70,229,0.16)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-11 w-11 rounded-2xl bg-[#F9FAFB] border border-slate-200/80 inline-flex items-center justify-center">
                        <VeyskillCredentialCrestIcon className="w-6 h-6" />
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[10px] font-mono-code font-bold">
                        VEY-2027 · SHA-256
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#0B1220]">
                      Graded Mastery &amp; Public Verification
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Pass every module assessment at &gt;= 70% to generate a cryptographic
                      certificate verifiable anywhere by teams and institutions.
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </section>

        {/* 4. INTERACTIVE ENGINE PLAYGROUND */}
        <section
          id="engine-simulator"
          className="bg-[#F9FAFB] py-16 sm:py-24 border-b border-slate-200/70"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Interactive Platform Demo
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    Experience how Veyskill orchestrates flow, clarity &amp; attribution.
                  </h2>
                </div>

                <div
                  role="tablist"
                  aria-label="Veyskill workspace capabilities"
                  className="flex flex-wrap gap-2"
                >
                  {SIMULATOR_TABS.map((tab) => {
                    const selected = tab.id === activeTab;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`btn-press inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer ${
                          selected
                            ? "bg-[#0B1220] border-[#0B1220] text-white shadow-sm"
                            : "bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-[#0B1220]"
                        }`}
                      >
                        {renderTabIcon(tab.kind)}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={60}>
              <div className="prism-ring-border rounded-[2rem] bg-white border border-slate-200/90 p-6 sm:p-10 shadow-[0_20px_54px_-22px_rgba(11,18,32,0.1)]">
                {/* TAB 1: PLAYLIST DECOMPOSER */}
                {activeTab === "structure" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-5">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#4F46E5]">
                        <VeyskillEngineIcon className="w-4 h-4" />
                        Select an input architecture below:
                      </span>
                      <div className="flex flex-col gap-2.5">
                        {SPLIT_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setSplitPresetId(preset.id)}
                            className={`btn-press text-left px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold cursor-pointer ${
                              splitPresetId === preset.id
                                ? "bg-indigo-50/70 border-[#4F46E5] text-[#0B1220]"
                                : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <Link
                        href="/create"
                        className="group btn-press inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#4F46E5] hover:underline"
                      >
                        <span>Try With Any Public Link in Create Course</span>
                        <ArrowRight
                          className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    <div className="lg:col-span-7 rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200/70 pb-3">
                        <span className="font-mono-code font-medium">
                          {currentSplit.sourceLabel}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] font-bold text-[11px]">
                          Structured Flow
                        </span>
                      </div>
                      {currentSplit.episodes.map((ep, idx) => (
                        <div
                          key={ep.title}
                          style={{ animationDelay: `${idx * 70}ms` }}
                          className={`animate-fade-up rounded-xl p-4 border flex items-center justify-between gap-3 ${
                            ep.state === "active"
                              ? "bg-white border-[#4F46E5]/50 shadow-xs"
                              : ep.state === "done"
                              ? "bg-teal-50/50 border-teal-200"
                              : "bg-white/70 border-slate-200/80"
                          }`}
                        >
                          <span className="text-xs sm:text-sm font-semibold text-[#0B1220]">
                            {ep.title}
                          </span>
                          <span className="text-[11px] font-mono-code font-bold text-slate-500 shrink-0">
                            {ep.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TAB 2: CONTEXT AI DEMO */}
                {activeTab === "tutor" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#4F46E5]">
                        <VeyskillAiPrismIcon className="w-4 h-4" />
                        Test contextual prompt grounding:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {AI_PROMPTS_DEMO.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setAiPromptId(p.id)}
                            className={`btn-press px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer ${
                              aiPromptId === p.id
                                ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                                : "bg-[#F9FAFB] border-slate-200 text-slate-700 hover:border-indigo-300"
                            }`}
                          >
                            {p.chip}
                          </button>
                        ))}
                      </div>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Responses anchor tightly to syllabus timestamps, producing direct
                        verification jumps instead of off-topic guesses.
                      </p>
                    </div>

                    <div className="lg:col-span-7 rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-4">
                      <div className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-3">
                        <span className="font-semibold text-[#0B1220]">
                          Prompt: &quot;{currentAiDemo.chip}&quot;
                        </span>
                        <span className="text-[#0D9488] font-mono-code font-bold">
                          Synced Context
                        </span>
                      </div>
                      <div
                        key={currentAiDemo.id}
                        className="animate-fade-up rounded-xl bg-white border border-indigo-200/70 p-4 space-y-3"
                      >
                        <p className="text-xs sm:text-sm text-[#0B1220] leading-relaxed">
                          {currentAiDemo.answer}
                        </p>
                        <Link
                          href="/explore"
                          className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-mono-code font-bold hover:bg-indigo-100"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{currentAiDemo.citation}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: LIVE 3-2-1 BLUR AUTO-FLOW STAGE (BRANDED SCULPTURE VISUALS) */}
                {activeTab === "flow" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0D9488]">
                        <VeyskillFlowLensIcon className="w-4 h-4" />
                        Interactive Blur Transition Playground
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Calm blur handoff replaces chaotic end-screens.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        As a lesson wraps up, Veyskill frosts the studio stage, counts calmly down
                        3 seconds, and transitions straight into the next sequential episode.
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={startBlurFlowDemo}
                          className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                          <span>Simulate Lesson Finish</span>
                        </button>
                        {flowPhase !== "playing" && (
                          <button
                            type="button"
                            onClick={() => setFlowPhase("playing")}
                            className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-7">
                      <div className="relative aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B1220] via-[#131C31] to-[#1E1B4B] border border-slate-200 shadow-lg text-white">
                        {/* Realistic Coded Player Stage */}
                        <div
                          className={`h-full w-full p-5 sm:p-7 flex flex-col justify-between transition-all duration-500 ${
                            flowPhase === "blur-countdown" ? "blur-md scale-105 brightness-75" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="px-2.5 py-1 rounded-full bg-white/10 text-teal-300 font-semibold">
                              {flowPhase === "switched" ? "Episode 02 Active" : "Episode 01 Playing"}
                            </span>
                            <span className="font-mono-code text-slate-300">
                              {flowPhase === "switched" ? "00:04 / 24:00" : "21:58 / 22:00"}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                              {flowPhase === "switched"
                                ? "Auto-Started Sequentially"
                                : "Focused Study Studio"}
                            </p>
                            <p className="font-display font-bold text-lg sm:text-2xl leading-snug">
                              {flowPhase === "switched"
                                ? "Multi-Head Self-Attention Mechanics"
                                : "Foundations & Core Intuition"}
                            </p>
                          </div>

                          <div className="space-y-2">
                            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                              <div
                                className={`h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#0EA597] transition-all duration-500 ${
                                  flowPhase === "switched" ? "w-1/6" : "w-full"
                                }`}
                              />
                            </div>
                          </div>
                        </div>

                        {flowPhase === "blur-countdown" && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 backdrop-blur-md text-white p-6 text-center space-y-3 animate-fade-up">
                            <div className="relative h-16 w-16 rounded-full border-2 border-white/30 bg-white/10 flex items-center justify-center font-display font-extrabold text-2xl">
                              {countdownVal}
                            </div>
                            <p className="text-xs uppercase tracking-[0.2em] text-teal-300 font-bold">
                              Starting Up Next Episode
                            </p>
                            <p className="font-display font-bold text-base sm:text-lg">
                              Module 02 · Sequential Focus Layer
                            </p>
                            <button
                              type="button"
                              onClick={() => setFlowPhase("playing")}
                              className="btn-press px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                              Cancel Transition
                            </button>
                          </div>
                        )}

                        {flowPhase === "switched" && (
                          <div className="absolute bottom-3 left-3 right-3 rounded-xl apple-glass px-4 py-2.5 flex items-center justify-between text-xs text-[#0B1220] animate-fade-up">
                            <span className="font-bold text-[#0D9488]">
                              ✓ Auto-Advanced Seamlessly to Next Chapter
                            </span>
                            <Link
                              href="/explore"
                              className="font-bold text-[#4F46E5] hover:underline"
                            >
                              Browse Studio Tracks →
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: CREATOR PROTECTION LIVE TOPOLOGY */}
                {activeTab === "creators" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0D9488]">
                        <VeyskillCredentialCrestIcon className="w-4 h-4" />
                        Zero Re-Hosting · Official Broadcast Attribution
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Every lesson streams natively from official creator embeds.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Original creators preserve 100% of views, channel reach, and ownership
                        while gaining structured attribution cards beside their lectures.
                      </p>
                      <Link
                        href="/copyright"
                        className="btn-press inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#4F46E5] hover:underline"
                      >
                        <span>Inspect Creator Rights &amp; DMCA Policy →</span>
                      </Link>
                    </div>

                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {FEATURED_CREATORS.slice(0, 2).map((c) => (
                        <div
                          key={c.id}
                          className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-4 space-y-3"
                        >
                          <div className="flex items-center gap-3">
                            <CreatorAvatar
                              name={c.name}
                              avatarUrl={c.avatarUrl}
                              initials={c.initials}
                              accentColor={c.accentColor}
                              sizeClass="h-10 w-10"
                            />
                            <div className="min-w-0">
                              <p className="font-display font-bold text-sm text-[#0B1220] truncate">
                                {c.name}
                              </p>
                              <p className="text-[11px] font-semibold text-[#0D9488] truncate">
                                Official Embed Attribution
                              </p>
                            </div>
                          </div>
                          <p className="text-xs text-[#526071] line-clamp-2">{c.bio}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 5. ORIGINAL YOUTUBE EDUCATORS & CREATOR PLEDGE */}
        <section id="creators" className="bg-white py-16 sm:py-20 border-b border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="max-w-3xl space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                    Creator-First &amp; Copyright Secured
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    Educators Credited &amp; Honored Across Veyskill
                  </h2>
                  <p className="text-sm text-[#526071]">
                    Veyskill never downloads or mirrors creator videos. Every playback routes
                    directly from official YouTube embeds so creators receive full credit, channel
                    traffic, and ownership protection.
                  </p>
                </div>
                <Link
                  href="/copyright"
                  className="text-xs sm:text-sm font-semibold text-[#4F46E5] hover:underline shrink-0"
                >
                  2027 Creator Rights Policy →
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURED_CREATORS.map((creator, idx) => (
                <ScrollReveal key={creator.id} delayMs={idx * 65}>
                  <SpotlightTiltCard
                    maxTiltDeg={3}
                    className="h-full rounded-2xl bg-[#F9FAFB]/70 border border-slate-200/90 p-5 hover:bg-white hover:border-[#0D9488]/45 hover:shadow-[0_18px_40px_-14px_rgba(13,148,136,0.14)]"
                  >
                    <div className="h-full space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <CreatorAvatar
                            avatarUrl={creator.avatarUrl}
                            name={creator.name}
                            initials={creator.initials}
                            accentColor={creator.accentColor}
                            sizeClass="h-11 w-11"
                          />
                          <div className="min-w-0">
                            <h3 className="font-display font-bold text-base text-[#0B1220] truncate">
                              {creator.name}
                            </h3>
                            <p className="text-xs font-medium text-[#0D9488] truncate">
                              {creator.handleLabel}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs font-semibold text-[#4F46E5]">{creator.specialty}</p>
                        <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                          {creator.bio}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
                        <Link
                          href={`/explore?q=${encodeURIComponent(creator.name.split(" ")[0])}`}
                          className="font-semibold text-[#0B1220] hover:text-[#4F46E5]"
                        >
                          Browse in Catalog →
                        </Link>
                        <a
                          href={creator.channelUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-[#0B1220]"
                        >
                          YouTube Channel <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </SpotlightTiltCard>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* 6. CLOSING PHILOSOPHY STRIP */}
        <section className="relative overflow-hidden bg-[#F9FAFB] py-16 sm:py-24">
          <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
          <ScrollReveal>
            <div className="relative max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-6">
              <VeyskillLogo size="lg" className="justify-center" />
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                Built for curiosity. Secured for creators. Designed for mastery.
              </h2>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                Explore curated curricula inside <strong className="text-[#0B1220]">Explore</strong>{" "}
                or open <strong className="text-[#4F46E5]">Create Course</strong> above to structure
                any YouTube playlist in seconds.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href="/explore"
                  className="btn-press h-11 px-7 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                >
                  <span>Explore Catalog</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/create"
                  className="btn-press h-11 px-6 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-2"
                >
                  <VeyskillEngineIcon className="w-4 h-4" />
                  <span>Convert Playlist</span>
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </section>
      </main>

      <Footer />
    </div>
  );
}
