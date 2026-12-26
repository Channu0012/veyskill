"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { HeroBannerCarousel } from "@/components/HeroBannerCarousel";
import { TopRankingsPodium } from "@/components/TopRankingsPodium";
import { ScrollReveal, SpotlightTiltCard } from "@/components/MotionPrimitives";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillEngineIcon,
  VeyskillEnterpriseIcon,
  VeyskillFlowLensIcon,
  VeyskillPlayOrbIcon,
  VeyskillQuizNodeIcon,
  VeyskillSplitTimelineIcon,
} from "@/components/VeyskillIcons";
import { collectAllCourseCreators } from "@/data/creators";
import { CURATED_COURSES } from "@/data/courses";
import { getAllAvailableCourses } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course } from "@/lib/types";

const TRUST_PILLARS = [
  {
    title: "Official YouTube Embeds",
    subtitle: "Every view & credit stays with the original educator",
    kind: "play" as const,
  },
  {
    title: "Verified Education Only",
    subtitle: "Auto-filters songs, movies, and podcasts out of courses",
    kind: "shield" as const,
  },
  {
    title: "Graded Module Checks",
    subtitle: "70%+ assessment score required before certificates unlock",
    kind: "quiz" as const,
  },
  {
    title: "QR-Verified Credentials",
    subtitle: "Instant employer verification via short scan link",
    kind: "cred" as const,
  },
];

function renderTrustIcon(kind: (typeof TRUST_PILLARS)[number]["kind"]) {
  switch (kind) {
    case "play":
      return <VeyskillPlayOrbIcon className="w-5 h-5" />;
    case "shield":
      return <ShieldCheck className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />;
    case "quiz":
      return <VeyskillQuizNodeIcon className="w-5 h-5" />;
    case "cred":
      return <VeyskillCredentialCrestIcon className="w-5 h-5" />;
  }
}

const SPLIT_PRESETS = [
  {
    id: "playlist",
    label: "Multi-Video Lecture Playlist",
    sourceLabel: "Playlist · Structured Auto-Sequencing",
    episodes: [
      { title: "Module 1 · Core Foundations & Primitives", time: "22 min", state: "done" },
      { title: "Module 2 · Derivation & Implementation", time: "24 min", state: "active" },
      { title: "Module 3 · End-to-End Architecture", time: "26 min", state: "next" },
    ],
  },
  {
    id: "longform",
    label: "Long-Form Talk → Timed Parts",
    sourceLabel: "Long Lecture · Auto-Segmented",
    episodes: [
      { title: "Segment 1 · Core Boundaries [00:00]", time: "20 min", state: "done" },
      { title: "Segment 2 · Deep Walkthrough [20:00]", time: "20 min", state: "active" },
      { title: "Segment 3 · Applied Practice [40:00]", time: "20 min", state: "next" },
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
  },
  {
    id: "backprop",
    chip: "How does backpropagation propagate error?",
    answer:
      "Each node tracks its local value and upstream links. Walking the computation graph in reverse applies the chain rule locally to update every weight.",
    citation: "Jump [08:45]",
  },
];

const SIMULATOR_TABS = [
  { id: "structure", label: "Playlist Splitter", kind: "split" },
  { id: "tutor", label: "AI Context", kind: "ai" },
  { id: "flow", label: "Auto-Advance", kind: "flow" },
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

interface HomeClientProps {
  initialCloudCourses?: Course[];
}

export function HomeClient({ initialCloudCourses = [] }: HomeClientProps) {
  const rev = useStorageRevision();
  const [activeTab, setActiveTab] = useState<SimulatorTabId>("structure");
  const [splitPresetId, setSplitPresetId] = useState<string>(SPLIT_PRESETS[0].id);
  const [aiPromptId, setAiPromptId] = useState<string>(AI_PROMPTS_DEMO[0].id);
  const [flowPhase, setFlowPhase] = useState<"playing" | "blur-countdown" | "switched">(
    "playing"
  );
  const [countdownVal, setCountdownVal] = useState<number>(3);

  const allCreators = useMemo(() => {
    const localAndCurated = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
    const bySlug = new Map<string, Course>();
    for (const c of [...initialCloudCourses, ...localAndCurated]) {
      if (c?.slug && !bySlug.has(c.slug)) bySlug.set(c.slug, c);
    }
    return collectAllCourseCreators(Array.from(bySlug.values()));
  }, [rev, initialCloudCourses]);

  // Ensure smooth infinite marquee even when list is modest
  const marqueeCreators = useMemo(() => {
    if (allCreators.length === 0) return [];
    const base =
      allCreators.length >= 8 ? allCreators : [...allCreators, ...allCreators];
    return [...base, ...base];
  }, [allCreators]);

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
        {/* 1. FLAGSHIP KEYNOTE BANNERS */}
        <HeroBannerCarousel />

        {/* 2. TRUST STANDARDS STRIP + ALL-EDUCATOR PROFILE MARQUEE (Photo + Name only) */}
        <section className="relative bg-white py-10 sm:py-12 border-b border-slate-200/55">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-9">
            <ScrollReveal>
              <div className="vey-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-3xl p-5 sm:p-6">
                {TRUST_PILLARS.map((pillar, idx) => (
                  <div
                    key={pillar.title}
                    className={`flex items-start gap-3 px-2 py-1 ${
                      idx > 0 ? "lg:border-l lg:border-slate-200/80 lg:pl-5" : ""
                    }`}
                  >
                    <span className="h-9 w-9 rounded-xl bg-white border border-slate-200/90 inline-flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                      {renderTrustIcon(pillar.kind)}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-display font-bold text-sm text-[#0B1220]">
                        {pillar.title}
                      </p>
                      <p className="text-xs text-[#526071] leading-snug">
                        {pillar.subtitle}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollReveal>

            {marqueeCreators.length > 0 && (
              <div className="space-y-3">
                <p className="text-center text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600">
                  Educators Across Courses Added on Veyskill
                </p>
                <div
                  aria-label="YouTube educators across Veyskill courses"
                  className="marquee-wrapper relative overflow-hidden py-1"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-linear-to-r from-white to-transparent z-10"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-linear-to-l from-white to-transparent z-10"
                  />
                  <div className="marquee-track flex items-center gap-3">
                    {marqueeCreators.map((creator, idx) => (
                      <Link
                        key={`${creator.name}-${idx}`}
                        href={`/explore?q=${encodeURIComponent(creator.name)}`}
                        className="btn-press inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-[#F9FAFB] hover:bg-indigo-50/70 border border-slate-200/90 hover:border-indigo-200 shrink-0 transition-colors"
                      >
                        <CreatorAvatar
                          name={creator.name}
                          avatarUrl={creator.avatarUrl}
                          sizeClass="h-7 w-7 text-[10px]"
                        />
                        <span className="text-xs font-semibold text-[#0B1220] whitespace-nowrap">
                          {creator.name}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {/* Crisp Quick-Action Command Strip */}
            <ScrollReveal delayMs={40}>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/explore"
                  className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_-10px_rgba(11,18,32,0.35)]"
                >
                  <span>Explore Courses</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/create"
                  className="btn-press h-11 px-5 rounded-full bg-white hover:bg-indigo-50/70 border border-slate-200/90 hover:border-indigo-200 text-[#0B1220] hover:text-[#4F46E5] text-sm font-semibold inline-flex items-center gap-2"
                >
                  <VeyskillEngineIcon className="w-4 h-4" />
                  <span>Build From YouTube</span>
                </Link>
                <Link
                  href="/dashboard"
                  className="btn-press h-11 px-5 rounded-full bg-orange-50 hover:bg-orange-100/80 border border-orange-200/80 text-orange-700 text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Flame className="w-4 h-4 fill-orange-500 text-orange-500" aria-hidden="true" />
                  <span>Activity Dashboard</span>
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 3. ASYMMETRIC BENTO: ABOUT VEYSKILL */}
        <section className="relative bg-white py-16 sm:py-24 border-b border-slate-100 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-2xl space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Built For Deep Focus
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                    Structured courses out of public YouTube lectures.
                  </h2>
                  <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                    Instead of jumping from tab to tab and losing where you paused, Veyskill puts
                    lessons, timestamped notes, AI Q&amp;A, and quizzes in one calm workspace.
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
              <ScrollReveal className="lg:col-span-7" delayMs={0}>
                <SpotlightTiltCard
                  maxTiltDeg={2.8}
                  className="h-full rounded-3xl bg-linear-to-br from-[#F9FAFB] via-white to-[#F3F6FF] border border-slate-200/90 p-7 sm:p-8 hover:border-[#4F46E5]/40 hover:shadow-[0_24px_54px_-18px_rgba(79,70,229,0.16)]"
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
                        Break long talks into clean sequential study chapters.
                      </h3>
                      <p className="text-sm text-[#526071] leading-relaxed max-w-xl">
                        Paste a playlist, a single marathon lecture, or a batch of educational
                        videos from multiple YouTubers into one structured track.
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
                      Ask questions tied to the exact minute you are watching
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Stuck on a formula or line of code? Ask the built-in tutor and jump straight
                      back to the relevant lecture timestamp.
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>

                <ScrollReveal delayMs={150}>
                  <SpotlightTiltCard
                    maxTiltDeg={3.5}
                    className="rounded-3xl bg-linear-to-br from-white to-indigo-50/40 border border-slate-200/90 p-6 space-y-4 hover:border-[#4F46E5]/45 hover:shadow-[0_20px_44px_-16px_rgba(79,70,229,0.16)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-11 w-11 rounded-2xl bg-[#F9FAFB] border border-slate-200/80 inline-flex items-center justify-center">
                        <VeyskillCredentialCrestIcon className="w-6 h-6" />
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[10px] font-mono-code font-bold">
                        QR VERIFIED
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-[#0B1220]">
                      Quizzes, Real Rankings &amp; Verified Certificates
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      Score 70% or higher on module assessments, keep your daily study streak
                      alive, track your real student rank, and earn a QR-verified credential.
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
          className="vey-section-band py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                    Try It Live
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    See how playlists, AI Q&amp;A, and smooth lesson transitions work.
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
              <div className="vey-elevated-frame rounded-[1.75rem] bg-white border p-6 sm:p-10">
                {/* TAB 1: PLAYLIST DECOMPOSER */}
                {activeTab === "structure" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-5">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#4F46E5]">
                        <VeyskillEngineIcon className="w-4 h-4" />
                        Select an input format below:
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
                        <span>Try With Any Educational Link in Create Course</span>
                        <ArrowRight
                          className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    <div className="lg:col-span-7 rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-3">
                      <div className="flex items-center justify-between text-xs border-b border-slate-200/70 pb-3">
                        <span className="font-bold text-[#0B1220]">{currentSplit.sourceLabel}</span>
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] font-bold">
                          Structured
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {currentSplit.episodes.map((ep) => (
                          <div
                            key={ep.title}
                            className="rounded-xl bg-white border border-slate-200/80 px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${
                                  ep.state === "done"
                                    ? "bg-[#0D9488]"
                                    : ep.state === "active"
                                    ? "bg-[#4F46E5]"
                                    : "bg-slate-300"
                                }`}
                              />
                              <span className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                                {ep.title}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono-code text-slate-500 shrink-0">
                              {ep.time}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: AI CONTEXT */}
                {activeTab === "tutor" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#4F46E5]">
                        <VeyskillAiPrismIcon className="w-4 h-4" />
                        Tap a sample question:
                      </span>
                      <div className="flex flex-col gap-2.5">
                        {AI_PROMPTS_DEMO.map((demo) => (
                          <button
                            key={demo.id}
                            type="button"
                            onClick={() => setAiPromptId(demo.id)}
                            className={`btn-press text-left px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold cursor-pointer ${
                              aiPromptId === demo.id
                                ? "bg-indigo-50/70 border-[#4F46E5] text-[#0B1220]"
                                : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            {demo.chip}
                          </button>
                        ))}
                      </div>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Responses anchor tightly to lecture timestamps, giving direct jump links
                        instead of off-topic guesses.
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

                {/* TAB 3: AUTO-ADVANCE */}
                {activeTab === "flow" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0D9488]">
                        <VeyskillFlowLensIcon className="w-4 h-4" />
                        Interactive Transition Playground
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Smooth countdown transitions keep your focus steady.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        When one video finishes, the studio gently blurs, counts down 3 seconds,
                        and moves straight into the next lesson without noisy recommendations.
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
                      <div className="relative aspect-video rounded-2xl overflow-hidden bg-linear-to-br from-[#0B1220] via-[#131C31] to-[#1E1B4B] border border-slate-200 shadow-lg text-white">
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
                                ? "Applied Concepts & Worked Examples"
                                : "Foundations & Core Intuition"}
                            </p>
                          </div>

                          <div className="space-y-2">
                            <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                              <div
                                className={`h-full rounded-full bg-linear-to-r from-[#4F46E5] to-[#0EA597] transition-all duration-500 ${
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
                              Browse Courses →
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: UNIVERSAL CREATOR CREDIT (Zero favoritism toward specific channels) */}
                {activeTab === "creators" && (
                  <div className="animate-fade-up grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-5 space-y-4">
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[#0D9488]">
                        <VeyskillCredentialCrestIcon className="w-4 h-4" />
                        Open To Every YouTube Educator
                      </span>
                      <h3 className="font-display font-bold text-2xl text-[#0B1220]">
                        Every lesson streams natively from official YouTube embeds.
                      </h3>
                      <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                        Whether a course comes from one educator or a multi-channel study batch,
                        every creator receives full credit, real views, and direct channel links.
                      </p>
                      <Link
                        href="/creators"
                        className="btn-press inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#4F46E5] hover:underline"
                      >
                        <span>Visit Creator Portal &amp; Rights →</span>
                      </Link>
                    </div>

                    <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-5 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center">
                          <VeyskillPlayOrbIcon className="w-5 h-5" />
                        </div>
                        <p className="font-display font-bold text-sm text-[#0B1220]">
                          Zero Re-Hosting or Mirroring
                        </p>
                        <p className="text-xs text-[#526071] leading-relaxed">
                          Playback stays inside official YouTube embeds so watch time, ads, and
                          subscriptions go directly to the educator.
                        </p>
                      </div>
                      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-5 space-y-2.5">
                        <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center">
                          <Users className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                        </div>
                        <p className="font-display font-bold text-sm text-[#0B1220]">
                          Equal Credit for Every Channel
                        </p>
                        <p className="text-xs text-[#526071] leading-relaxed">
                          Single courses and multi-creator batches display every contributor&apos;s
                          profile picture and name clearly.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 5. UNIVERSAL YOUTUBE EDUCATOR PLEDGE (Zero favoritism toward few channels) */}
        <section id="creators" className="bg-white py-16 sm:py-20 border-b border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <ScrollReveal>
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="max-w-3xl space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0D9488]">
                    For Every Educator on YouTube
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                    Built to honor independent YouTube teachers everywhere.
                  </h2>
                  <p className="text-sm text-[#526071]">
                    Veyskill isn&apos;t locked to a handful of exclusive partners. Any verified
                    educational playlist or lecture on YouTube can become a structured course with
                    full creator credit.
                  </p>
                </div>
                <Link
                  href="/creators"
                  className="text-xs sm:text-sm font-semibold text-[#4F46E5] hover:underline shrink-0"
                >
                  Open Creator Portal →
                </Link>
              </div>
            </ScrollReveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  title: "Official Embed Playback",
                  body: "Every lesson streams straight from YouTube's official embed player so original channels retain 100% of views, reach, and ownership.",
                  icon: <VeyskillPlayOrbIcon className="w-5 h-5" />,
                },
                {
                  title: "Fair Multi-Creator Credit",
                  body: "Whether a track uses one playlist or ten different YouTube teachers, every creator appears with their real profile photo and channel link.",
                  icon: <CheckCircle2 className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />,
                },
                {
                  title: "Creator Pool & Channel Control",
                  body: "20% of paid team net revenue goes back to assigned YouTube educators, and any channel owner can request attribution updates or removal.",
                  icon: <ShieldCheck className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />,
                },
              ].map((item, idx) => (
                <ScrollReveal key={item.title} delayMs={idx * 65}>
                  <SpotlightTiltCard
                    maxTiltDeg={3}
                    className="h-full rounded-2xl bg-[#F9FAFB]/70 border border-slate-200/90 p-6 hover:bg-white hover:border-[#0D9488]/40 space-y-3"
                  >
                    <span className="h-10 w-10 rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center">
                      {item.icon}
                    </span>
                    <h3 className="font-display font-bold text-base text-[#0B1220]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                      {item.body}
                    </p>
                  </SpotlightTiltCard>
                </ScrollReveal>
              ))}
            </div>

            <ScrollReveal delayMs={80}>
              <div className="vey-card rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-linear-to-r from-[#FFF7ED]/70 via-white to-[#F5F7FF]">
                <div className="space-y-1">
                  <p className="font-display font-bold text-base sm:text-lg text-[#0B1220]">
                    Teaching on YouTube? Give your playlist a calmer classroom link.
                  </p>
                  <p className="text-xs sm:text-sm text-[#526071]">
                    Generate a ready-to-paste description snippet that keeps every view and credit
                    on your official channel.
                  </p>
                </div>
                <Link
                  href="/creators#share-kit"
                  className="btn-press shrink-0 h-10 px-5 rounded-full bg-[#0B1220] hover:bg-orange-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <span>Open Creator Share Kit</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* 5.5 LIVE TOP 3 LEARNERS PODIUM */}
        <TopRankingsPodium />

        {/* 6. CLOSING STRIP */}
        <section className="vey-hero-canvas relative overflow-hidden py-20 sm:py-28 border-t border-slate-200/55">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <ScrollReveal>
            <div className="relative max-w-3xl mx-auto px-4 sm:px-6 text-center space-y-6">
              <VeyskillLogo size="lg" className="justify-center" />
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                Learn deeply. Respect creators. Show real proof.
              </h2>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                Pick a topic in <strong className="text-[#0B1220]">Explore</strong> or open{" "}
                <strong className="text-[#4F46E5]">Create Course</strong> to turn educational
                YouTube playlists and talks into structured courses.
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
