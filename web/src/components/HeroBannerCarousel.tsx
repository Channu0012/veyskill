"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillEngineIcon,
  VeyskillFlowLensIcon,
  VeyskillSplitTimelineIcon,
} from "@/components/VeyskillIcons";

interface BannerSlide {
  id: string;
  eyebrow: string;
  headline: string;
  highlight: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  artSrc: string;
  artAlt: string;
  stageBadge: string;
  stageTitle: string;
  stageCaption: string;
  nextLabel: string;
  nextTitle: string;
  iconKind: "engine" | "split" | "flow" | "trust";
}

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: "platform",
    eyebrow: "Veyskill Open Intelligence",
    headline: "Knowledge Organized.",
    highlight: "Human Focus Restored.",
    description:
      "Veyskill is a precision learning studio that transforms scattered public lectures into serene, structured pathways with contextual AI tutoring and verifiable proof of mastery.",
    primaryCta: { label: "Explore Platform", href: "/explore" },
    secondaryCta: { label: "Create Course", href: "/create" },
    artSrc: "/showcase/banner-os-knowledge.jpg",
    artAlt: "Veyskill stacked luminous frosted glass architectural layers",
    stageBadge: "2027 Studio Architecture",
    stageTitle: "Calm Workspace · Zero Distraction",
    stageCaption: "Built for deep reading, synchronized playback & mastery verification",
    nextLabel: "Core Pillars",
    nextTitle: "Auto-Structured Modules · Context AI · Verified Credentials",
    iconKind: "engine",
  },
  {
    id: "decomposer",
    eyebrow: "Playlist & Chapter Engine",
    headline: "Raw Hours of Video.",
    highlight: "Split Into Timed Mastery.",
    description:
      "Paste any multi-hour lecture or sequential playlist. Veyskill decomposes monolithic recordings into 20-minute interactive chapters complete with synced checkpoints.",
    primaryCta: { label: "Open Course Builder", href: "/create" },
    secondaryCta: { label: "Browse Catalog", href: "/explore" },
    artSrc: "/showcase/banner-splitter-architecture.jpg",
    artAlt: "Crystal prism splitting light beams into sequential structured blocks",
    stageBadge: "1-Paste Decomposer",
    stageTitle: "Instant Playlist & Long-Form Parsing",
    stageCaption: "Automatic module sequencing & timestamp extraction in seconds",
    nextLabel: "Pipeline Mode",
    nextTitle: "Sequential Episodes · Bounded Study Blocks · Quiz Synthesis",
    iconKind: "split",
  },
  {
    id: "autoflow",
    eyebrow: "Unbroken Study Continuity",
    headline: "Zero Feed Clutter.",
    highlight: "Fluid 3-Second Transitions.",
    description:
      "Stay locked in your flow state without recommendation rabbit holes. Lessons launch smoothly and frost into a quiet 3-second countdown before the next chapter begins.",
    primaryCta: { label: "Preview Live Engine", href: "#engine-simulator" },
    secondaryCta: { label: "Explore Tracks", href: "/explore" },
    artSrc: "/showcase/banner-calm-flow.jpg",
    artAlt: "Translucent optical lens diffusing calm indigo and teal rings",
    stageBadge: "Calm Auto-Flow",
    stageTitle: "Optical Blur Handoff Layer",
    stageCaption: "Sub-300ms spring ergonomics & slow-network resilient loading",
    nextLabel: "Adaptive Layer",
    nextTitle: "Context-Aware Tutor · Synchronized Scrubber Citations",
    iconKind: "flow",
  },
  {
    id: "integrity",
    eyebrow: "Creator-First & Verified",
    headline: "Creators Honored 100%.",
    highlight: "Skills Proven Cryptographically.",
    description:
      "Every stream runs directly through official YouTube embeds—never downloaded or mirrored—while learners earn deterministic SHA-256 credentials at 70%+ quiz mastery.",
    primaryCta: { label: "Meet Featured Creators", href: "#creators" },
    secondaryCta: { label: "Creator Rights (2027)", href: "/copyright" },
    artSrc: "/showcase/banner-verified-trust.jpg",
    artAlt: "Faceted crystal crest interlocked with titanium rings",
    stageBadge: "Verified Trust Seal",
    stageTitle: "Direct Channel Credit · SHA-256 Proof",
    stageCaption: "Full creator bios, zero re-hosting, and verifiable digital certificates",
    nextLabel: "Trust Guarantee",
    nextTitle: "Official Embeds · 2027 Privacy & DMCA Safe Harbor",
    iconKind: "trust",
  },
];

function renderStageIcon(kind: BannerSlide["iconKind"]) {
  switch (kind) {
    case "engine":
      return <VeyskillEngineIcon className="w-4 h-4 shrink-0" />;
    case "split":
      return <VeyskillSplitTimelineIcon className="w-4 h-4 shrink-0" />;
    case "flow":
      return <VeyskillFlowLensIcon className="w-4 h-4 shrink-0" />;
    case "trust":
      return <VeyskillCredentialCrestIcon className="w-4 h-4 shrink-0" />;
  }
}

function rubberband(overshoot: number, dimension: number, constant = 0.45): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export function HeroBannerCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    committed: false,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerSec: 0,
  });

  useEffect(() => {
    if (paused || isDragging) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [paused, isDragging]);

  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
  const goNext = () =>
    setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button")) return;
    dragRef.current = {
      active: true,
      committed: false,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityPxPerSec: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    const rawDelta = e.clientX - d.startX;
    if (!d.committed) {
      if (Math.abs(rawDelta) < 10) return;
      d.committed = true;
      setIsDragging(true);
      try {
        viewportRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is rejected
      }
    }

    const now = performance.now();
    const dt = Math.max(8, now - d.lastTime);
    d.velocityPxPerSec = ((e.clientX - d.lastX) / dt) * 1000;
    d.lastX = e.clientX;
    d.lastTime = now;

    const width = viewportRef.current?.clientWidth || 1000;
    const atStartEdge = activeIndex === 0 && rawDelta > 0;
    const atEndEdge = activeIndex === BANNER_SLIDES.length - 1 && rawDelta < 0;
    setDragOffsetPx(atStartEdge || atEndEdge ? rubberband(rawDelta, width) : rawDelta);
  };

  const handlePointerEnd = () => {
    const d = dragRef.current;
    if (!d.active) return;
    const wasCommitted = d.committed;
    d.active = false;
    d.committed = false;

    if (!wasCommitted) return;

    const projected = dragOffsetPx + (d.velocityPxPerSec / 1000) * 180;
    const threshold = 95;

    if (projected < -threshold && activeIndex < BANNER_SLIDES.length - 1) {
      setActiveIndex((prev) => prev + 1);
    } else if (projected > threshold && activeIndex > 0) {
      setActiveIndex((prev) => prev - 1);
    }

    setDragOffsetPx(0);
    setIsDragging(false);
  };

  return (
    <section
      aria-label="Veyskill flagship overview banners"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative overflow-hidden bg-white pt-6 pb-10 sm:pt-10 sm:pb-14 border-b border-slate-100"
    >
      <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="animate-aurora pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-indigo-400/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-aurora pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-teal-400/12 blur-3xl"
        style={{ animationDelay: "-6s" }}
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Gesture-Driven Flagship Veyskill Brand Stage */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="prism-ring-border relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-white/95 via-[#F9FAFB]/95 to-[#F3F6FF]/90 border border-slate-200/80 shadow-[0_24px_72px_-20px_rgba(11,18,32,0.12)] touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          <div
            className={
              isDragging
                ? "flex"
                : "flex transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)]"
            }
            style={{
              transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            }}
          >
            {BANNER_SLIDES.map((slide, idx) => {
              const isCurrent = idx === activeIndex;
              return (
                <div
                  key={slide.id}
                  className="w-full shrink-0 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
                >
                  {/* Left Brand Editorial Block */}
                  <div className="lg:col-span-6 space-y-5">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200/90 text-xs font-semibold text-[#0B1220]">
                      {renderStageIcon(slide.iconKind)}
                      <span>{slide.eyebrow}</span>
                    </div>

                    <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-[#0B1220] leading-[1.06] tracking-[-0.032em]">
                      {slide.headline}{" "}
                      <span className="block animate-gradient-text bg-gradient-to-r from-[#4F46E5] via-[#0EA597] to-[#4F46E5] bg-clip-text text-transparent mt-1.5">
                        {slide.highlight}
                      </span>
                    </h1>

                    <p className="text-sm sm:text-base text-[#526071] max-w-xl leading-relaxed">
                      {slide.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link
                        href={slide.primaryCta.href}
                        className="group btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_-6px_rgba(79,70,229,0.4)]"
                      >
                        <span>{slide.primaryCta.label}</span>
                        <ArrowRight
                          className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>

                      <Link
                        href={slide.secondaryCta.href}
                        className="btn-press h-11 px-5 rounded-full bg-white/90 hover:bg-white border border-slate-200/90 hover:border-slate-300 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-2 shadow-2xs"
                      >
                        <span>{slide.secondaryCta.label}</span>
                      </Link>
                    </div>
                  </div>

                  {/* Right Bespoke Studio Sculpture Stage */}
                  <div className="lg:col-span-6 relative">
                    <SpotlightTiltCard
                      maxTiltDeg={3.5}
                      className="rounded-3xl apple-glass border border-white/90 p-3.5 shadow-[0_24px_54px_-14px_rgba(79,70,229,0.16)]"
                    >
                      <div className="space-y-3">
                        <div className="relative aspect-video rounded-2xl overflow-hidden bg-white border border-slate-100">
                          <Image
                            src={slide.artSrc}
                            alt={slide.artAlt}
                            width={800}
                            height={450}
                            loading="eager"
                            unoptimized
                            draggable={false}
                            className={`w-full h-full object-cover ${
                              isCurrent ? "animate-ken-burns" : ""
                            }`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />

                          {/* Top Apple Glass Telemetry Pill */}
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full apple-glass text-[11px] font-bold text-[#0B1220]">
                              {renderStageIcon(slide.iconKind)}
                              <span>{slide.stageBadge}</span>
                            </span>

                            <span
                              aria-hidden="true"
                              className="h-7 px-2.5 rounded-full apple-glass inline-flex items-center gap-1"
                            >
                              <span className="relative flex h-1.5 w-1.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0D9488] opacity-75" />
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#0D9488]" />
                              </span>
                              <span className="text-[10px] font-mono-code font-bold text-[#0B1220]">
                                2027
                              </span>
                            </span>
                          </div>

                          <div className="absolute bottom-3 left-3.5 right-3.5 text-white flex items-end justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-display font-bold text-sm sm:text-base truncate">
                                {slide.stageTitle}
                              </p>
                              <p className="text-xs text-slate-100/90 truncate">
                                {slide.stageCaption}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Floating Architecture Pill Capsule */}
                        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F9FAFB]/90 border border-slate-200/80 px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <VeyskillAiPrismIcon className="w-5 h-5 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#4F46E5]">
                                {slide.nextLabel}
                              </p>
                              <p className="text-xs font-semibold text-[#0B1220] truncate">
                                {slide.nextTitle}
                              </p>
                            </div>
                          </div>
                          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-bold shrink-0">
                            Veyskill OS
                          </span>
                        </div>
                      </div>
                    </SpotlightTiltCard>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive Slide Selector Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-1">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Banner slides">
            {BANNER_SLIDES.map((s, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveIndex(idx)}
                  className={`relative overflow-hidden btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0B1220] border-[#0B1220] text-white shadow-xs"
                      : "bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-[#0B1220]"
                  }`}
                >
                  <span className="relative z-10">{s.eyebrow}</span>
                  {active && (
                    <span
                      key={`${s.id}-${paused ? "paused" : "play"}`}
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#4F46E5] to-[#0EA597] origin-left"
                      style={{
                        animation: paused ? "none" : "progressFill 6s linear forwards",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <span className="hidden lg:inline text-[11px] font-medium text-slate-400 pr-1">
              Drag or click to explore
            </span>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume banner auto-slide" : "Pause banner auto-slide"}
              className="btn-press h-9 w-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center cursor-pointer"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous showcase slide"
              className="btn-press h-9 w-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next showcase slide"
              className="btn-press h-9 w-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
