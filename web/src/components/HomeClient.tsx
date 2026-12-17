"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Clock,
  Cpu,
  ExternalLink,
  Layers,
  ListVideo,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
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
import { FEATURED_CREATORS } from "@/data/creators";
import { CURATED_COURSES } from "@/data/courses";

const SPLIT_PRESETS = [
  {
    id: "karpathy",
    label: "Karpathy Neural Nets (10 Videos)",
    courseSlug: "deep-learning-llms-zero-to-gpt",
    sourceLabel: "Playlist · PLAqhIrjkxbuWI23v...",
    episodes: [
      { title: "Part 1 · Micrograd Backpropagation", time: "22 min", state: "done" },
      { title: "Part 2 · Makemore Bigram & MLPs", time: "24 min", state: "active" },
      { title: "Part 3 · Building GPT From Scratch", time: "26 min", state: "next" },
    ],
  },
  {
    id: "docker",
    label: "Docker 3-Hr Single Talk → Auto-Split",
    courseSlug: "docker-kubernetes-cloud-devops",
    sourceLabel: "Long Form · 02:46:18 Auto-Segmented",
    episodes: [
      { title: "Segment 1 · Containers vs VMs [00:00]", time: "20 min", state: "done" },
      { title: "Segment 2 · Images & Dockerfile [20:00]", time: "20 min", state: "active" },
      { title: "Segment 3 · Compose & Networking [40:00]", time: "20 min", state: "next" },
    ],
  },
];

const AI_PROMPTS_DEMO = [
  {
    id: "scale",
    chip: "Why scale QKᵀ by √d?",
    answer:
      "As embedding dimension d grows, dot-product variance scales linearly with d—pushing softmax outputs into ultra-flat saturated regions with near-zero gradients. Dividing by √d keeps gradients balanced.",
    citation: "Jump [14:20]",
    href: "/learn/deep-learning-llms-zero-to-gpt",
  },
  {
    id: "backprop",
    chip: "How does Micrograd build a DAG?",
    answer:
      "Each scalar Value wraps data and _prev children pointers. Calling .backward() runs topological sort over the graph and applies chain-rule local derivatives in reverse order.",
    citation: "Jump [08:45]",
    href: "/learn/deep-learning-llms-zero-to-gpt",
  },
];

const SIMULATOR_TABS = [
  { id: "structure", label: "Playlist Splitter", icon: Layers },
  { id: "tutor", label: "AI Context", icon: Sparkles },
  { id: "flow", label: "3s Blur Auto-Flow", icon: Zap },
  { id: "creators", label: "Creator Credit", icon: ShieldCheck },
] as const;

type SimulatorTabId = (typeof SIMULATOR_TABS)[number]["id"];

export function HomeClient() {
  const [activeTab, setActiveTab] = useState<SimulatorTabId>("structure");
  const [splitPresetId, setSplitPresetId] = useState<string>(SPLIT_PRESETS[0].id);
  const [aiPromptId, setAiPromptId] = useState<string>(AI_PROMPTS_DEMO[0].id);

  // Interactive 3-2-1 Blur Countdown Simulator state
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
        {/* 1. GESTURE-DRIVEN LUMINOUS BANNER CAROUSEL */}
        <HeroBannerCarousel />

        {/* 2. TELEMETRY METRICS + CONTINUOUS EDUCATOR MARQUEE */}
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

            {/* Dual-Duplicate Continuous Infinite Ribbon (Pauses Cleanly on Hover) */}
            <div
              aria-label="Featured educators and subjects stream"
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

        {/* 3. ASYMMETRIC APPLE/LINEAR BENTO ARCHITECTURE */}
        <section className="relative bg-white py-16 sm:py-24 border-b border-slate-100 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-2xl space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Engineered For Mastery
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                    Clarity over clutter. Motion with purpose.
                  </h2>
                  <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                    Every micro-interaction inside Veyskill—from 1:1 playlist segmentation to
                    instant credential verification—is crafted for deep focus.
                  </p>
                </div>
                <Link
                  href="/create"
                  className="group btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold shrink-0 shadow-xs"
                >
                  <ListVideo className="w-4 h-4 text-teal-300" aria-hidden="true" />
                  <span>Convert Any Playlist</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Wide Left Bento Card: Playlist & Long-Form Decomposition */}
              <ScrollReveal className="lg:col-span-7" delayMs={0}>
                <SpotlightTiltCard
                  maxTiltDeg={2.8}
                  className="h-full rounded-3xl bg-gradient-to-br from-[#F9FAFB] via-white to-[#F3F6FF] border border-slate-200/90 p-7 sm:p-8 hover:border-[#4F46E5]/40 hover:shadow-[0_24px_54px_-18px_rgba(79,70,229,0.16)]"
                >
                  <div className="flex flex-col justify-between h-full gap-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="h-11 w-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-[#4F46E5] inline-flex items-center justify-center">
                          <Layers className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-mono-code font-semibold text-slate-600">
                          01 · AUTO-DECOMPOSER
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
                        Turn multi-hour chaos into clean 20-minute modules.
                      </h3>
                      <p className="text-sm text-[#526071] leading-relaxed max-w-xl">
                        Paste any public YouTube playlist or 3-hour marathon video. Veyskill maps
                        timestamped boundaries, builds structured episodes, and generates active
                        checkpoints automatically.
                      </p>
                    </div>

                    {/* Visual Animated Timeline Graph */}
                    <div className="rounded-2xl bg-white border border-slate-200/90 p-4 space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between text-[11px] font-mono-code text-slate-500">
                        <span>youtube.com/watch?v=... · 02:46:18</span>
                        <span className="text-[#0D9488] font-bold">Auto-Split Active</span>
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
                      <span className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-100 text-[#0D9488] inline-flex items-center justify-center">
                        <Sparkles className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-mono-code font-semibold text-slate-400">
                        02 · SOCRATIC AI
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#0B1220]">
                      Ambient AI Synced to Video Time
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Simplify equations, unpack code paths, and cite exact timestamps without
                      ever leaving the video player.
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>

                <ScrollReveal delayMs={150}>
                  <SpotlightTiltCard
                    maxTiltDeg={3.5}
                    className="rounded-3xl bg-gradient-to-br from-white to-indigo-50/40 border border-slate-200/90 p-6 space-y-4 hover:border-[#4F46E5]/45 hover:shadow-[0_20px_44px_-16px_rgba(79,70,229,0.16)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-10 w-10 rounded-xl bg-slate-100 border border-slate-200 text-[#0B1220] inline-flex items-center justify-center">
                        <Award className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[10px] font-mono-code font-bold">
                        VEY-2027 · SHA-256
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#0B1220]">
                      Graded Quizzes &amp; Verified Proof
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Clear module mastery assessments (&gt;= 70%) to mint deterministic public
                      credentials verifiable anywhere.
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>
              </div>
            </div>
          </div>
        </section>

        {/* 4. INTERACTIVE LIVE PLATFORM SIMULATOR (TRULY WORKING PLAYGROUND) */}
        <section className="bg-[#F9FAFB] py-16 sm:py-24 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Interactive Engine Preview
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    Test how Veyskill structures playback, AI guidance &amp; transitions.
                  </h2>
                </div>

                <div
                  role="tablist"
                  aria-label="Veyskill workspace capabilities"
                  className="flex flex-wrap gap-2"
                >
                  {SIMULATOR_TABS.map((tab) => {
                    const Icon = tab.icon;
                    const selected = tab.id === activeTab;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveTab(tab.id)}
                        className={`btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer ${
                          selected
                            ? "bg-[#0B1220] border-[#0B1220] text-white shadow-sm"
                            : "bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-[#0B1220]"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={60}>
              <div className="prism-ring-border rounded-[2rem] bg-white border border-slate-200/90 p-6 sm:p-10 shadow-[0_20px_54px_-22px_rgba(11,18,32,0.1)]">
                {/* TAB 1: INTERACTIVE PLAYLIST DECOMPOSER */}
                {activeTab === "structure" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5]">
                        <Cpu className="w-4 h-4" aria-hidden="true" />
                        Click a YouTube source to watch segmentation:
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
                        href={`/learn/${currentSplit.courseSlug}`}
                        className="group btn-press inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#4F46E5] hover:underline"
                      >
                        <span>Open Real Course In Studio</span>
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

                {/* TAB 2: INTERACTIVE AI CONTEXT DEMO */}
                {activeTab === "tutor" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5]">
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Try clicking a student prompt:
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
                        Every answer stays grounded in the exact lecture transcript &amp; module
                        syllabus, producing direct clickable timestamp citations.
                      </p>
                    </div>

                    <div className="lg:col-span-7 rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-4">
                      <div className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-3">
                        <span className="font-semibold text-[#0B1220]">
                          Student: &quot;{currentAiDemo.chip}&quot;
                        </span>
                        <span className="text-[#0D9488] font-mono-code font-bold">
                          Synced Response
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
                          href={currentAiDemo.href}
                          className="btn-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-mono-code font-bold hover:bg-indigo-100"
                        >
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{currentAiDemo.citation}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: LIVE 3-2-1 BLUR COUNTDOWN INTERACTIVE STAGE */}
                {activeTab === "flow" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488]">
                        <Zap className="w-4 h-4" aria-hidden="true" />
                        Interactive Blur Auto-Advance Playground
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Watch how Veyskill transitions effortlessly between lectures.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Zero distracting YouTube end-screen recommendations. When an episode ends,
                        Veyskill softly frosts the stage and counts down 3 seconds before playing
                        the next module.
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
                      <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-lg">
                        <Image
                          src={
                            flowPhase === "switched"
                              ? "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg"
                              : "https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg"
                          }
                          alt="Interactive Veyskill studio transition preview"
                          width={640}
                          height={360}
                          unoptimized
                          className={`w-full h-full object-cover transition-all duration-500 ${
                            flowPhase === "blur-countdown" ? "blur-md scale-105 brightness-75" : ""
                          }`}
                        />

                        {flowPhase === "blur-countdown" && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 backdrop-blur-md text-white p-6 text-center space-y-3 animate-fade-up">
                            <div className="relative h-16 w-16 rounded-full border-2 border-white/25 bg-white/10 flex items-center justify-center font-display font-extrabold text-2xl">
                              {countdownVal}
                            </div>
                            <p className="text-xs uppercase tracking-[0.2em] text-teal-300 font-bold">
                              Starting Up Next Episode
                            </p>
                            <p className="font-display font-bold text-base sm:text-lg">
                              Let&apos;s Build GPT From Scratch — Andrej Karpathy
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
                              ✓ Auto-Advanced Seamlessly to Episode 2
                            </span>
                            <Link
                              href="/learn/deep-learning-llms-zero-to-gpt"
                              className="font-bold text-[#4F46E5] hover:underline"
                            >
                              Open Full Studio →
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
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488]">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        Zero Re-Hosting · Full Monetization Preserved
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Every stream routes strictly through official YouTube embeds.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Original YouTubers keep 100% of views, ad revenue, and ownership while
                        gaining full bio attribution cards and direct channel links inside Veyskill.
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

        {/* 5. CURATED TRACKS WITH STAGGERED SCROLL REVEAL & TACTILE HOVER */}
        <section className="bg-white py-16 sm:py-20 border-b border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <ScrollReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                    Ready To Study Tracks
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    Curated Deep-Dive Tracks &amp; Interactive Studios
                  </h2>
                </div>
                <Link
                  href="/explore"
                  className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#4F46E5] hover:underline"
                >
                  <span>Explore all {CURATED_COURSES.length} tracks</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {CURATED_COURSES.slice(0, 4).map((course, idx) => (
                <ScrollReveal key={course.slug} delayMs={idx * 75}>
                  <SpotlightTiltCard
                    maxTiltDeg={3}
                    className="group h-full rounded-2xl bg-white border border-slate-200/90 overflow-hidden hover:border-[#4F46E5]/50 hover:shadow-[0_20px_44px_-14px_rgba(79,70,229,0.16)]"
                  >
                    <Link href={`/learn/${course.slug}`} className="flex flex-col h-full">
                      <div className="relative aspect-video bg-slate-100 overflow-hidden">
                        <Image
                          src={course.thumbnailUrl}
                          alt={course.title}
                          width={480}
                          height={270}
                          loading="eager"
                          unoptimized
                          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.05]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                        <span className="absolute bottom-2.5 left-2.5 px-2.5 py-0.5 rounded-full apple-glass text-[11px] font-bold text-[#0B1220]">
                          {course.durationHours}h · {course.level}
                        </span>
                      </div>
                      <div className="p-4 space-y-1.5 flex-1 flex flex-col">
                        <p className="text-[11px] font-bold text-[#4F46E5] truncate">
                          {course.categoryLabel}
                        </p>
                        <h3 className="font-display font-bold text-sm text-[#0B1220] line-clamp-2 group-hover:text-[#4F46E5] transition-colors">
                          {course.title}
                        </h3>
                        <p className="mt-auto pt-2 text-xs text-[#526071] truncate">
                          By {course.instructor}
                        </p>
                      </div>
                    </Link>
                  </SpotlightTiltCard>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        {/* 6. ORIGINAL YOUTUBE EDUCATORS SPOTLIGHT */}
        <section id="creators" className="bg-[#F9FAFB] py-16 sm:py-20 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                  Creator-First &amp; Copyright Secured
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                  Original YouTube Educators — Full Bio &amp; Direct Attribution
                </h2>
                <p className="text-sm text-[#526071]">
                  Veyskill never downloads or mirrors creator videos. Every playback routes straight
                  from official YouTube embeds so creators receive 100% credit, channel traffic, and
                  ownership protection.
                </p>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURED_CREATORS.map((creator, idx) => (
                <ScrollReveal key={creator.id} delayMs={idx * 65}>
                  <SpotlightTiltCard
                    maxTiltDeg={3}
                    className="h-full rounded-2xl bg-white border border-slate-200/90 p-5 hover:border-[#0D9488]/45 hover:shadow-[0_18px_40px_-14px_rgba(13,148,136,0.14)]"
                  >
                    <div className="h-full space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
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
                        </div>

                        <p className="text-xs font-semibold text-[#4F46E5]">{creator.specialty}</p>
                        <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                          {creator.bio}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                        <Link
                          href={`/explore?q=${encodeURIComponent(creator.name.split(" ")[0])}`}
                          className="font-semibold text-[#0B1220] hover:text-[#4F46E5]"
                        >
                          View Courses →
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

        {/* 7. CLOSING PHILOSOPHY STRIP */}
        <section className="relative overflow-hidden bg-white py-16 sm:py-24">
          <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
          <ScrollReveal>
            <div className="relative max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-6">
              <VeyskillLogo size="lg" className="justify-center" />
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                Built for curiosity. Secured for creators. Designed for mastery.
              </h2>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                Open <strong className="text-[#0B1220]">Explore</strong> to start any curated
                curriculum or launch <strong className="text-[#4F46E5]">Create Course</strong> above
                to structure a YouTube playlist in seconds.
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
                  <ListVideo className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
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
