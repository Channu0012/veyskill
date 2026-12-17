"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";
import {
  CalmAutoFlowVisual,
  CreatorAndCertVisual,
  SplitterPipelineVisual,
  WorkspaceStudioVisual,
} from "@/components/ShowcaseVisuals";
import {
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
  visualKind: "studio" | "splitter" | "flow" | "trust";
}

const SLIDE_DURATION_MS = 4800;

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: "platform",
    eyebrow: "Veyskill Learning OS",
    headline: "Open Video.",
    highlight: "Structured Like A University.",
    description:
      "Veyskill organizes open public lectures into focused curricula complete with interactive chapter navigation, contextual AI explanations, graded quizzes, and verified credentials.",
    primaryCta: { label: "Explore Catalog", href: "/explore" },
    secondaryCta: { label: "Create Course", href: "/create" },
    visualKind: "studio",
  },
  {
    id: "decomposer",
    eyebrow: "Playlist & Chapter Engine",
    headline: "Any Playlist or Marathon.",
    highlight: "Broken Into Clean Chapters.",
    description:
      "Drop a multi-hour video or technical playlist URL into Veyskill. Long talks automatically divide into balanced 20-minute study parts with instant checkpoint tracking.",
    primaryCta: { label: "Convert Playlist", href: "/create" },
    secondaryCta: { label: "Explore Tracks", href: "/explore" },
    visualKind: "splitter",
  },
  {
    id: "autoflow",
    eyebrow: "Distraction-Controlled Flow",
    headline: "Zero Feed Clutter.",
    highlight: "Calm 3-Second Auto-Advance.",
    description:
      "Stay completely immersed in your study session without algorithmic sidebars. When an episode finishes, Veyskill softly blurs and launches the next lecture cleanly.",
    primaryCta: { label: "Try Interactive Flow", href: "#engine-simulator" },
    secondaryCta: { label: "Browse Catalog", href: "/explore" },
    visualKind: "flow",
  },
  {
    id: "integrity",
    eyebrow: "Creator-First & Verifiable",
    headline: "Creators Credited 100%.",
    highlight: "Mastery Proven On Record.",
    description:
      "Every playback streams strictly from official YouTube embeds—never downloaded or mirrored—while learners earn deterministic SHA-256 credentials at >= 70% quiz proficiency.",
    primaryCta: { label: "Credential Vault", href: "/certificates" },
    secondaryCta: { label: "Creator Rights", href: "/copyright" },
    visualKind: "trust",
  },
];

function renderSlideIcon(kind: BannerSlide["visualKind"]) {
  switch (kind) {
    case "studio":
      return <VeyskillEngineIcon className="w-4 h-4 shrink-0" />;
    case "splitter":
      return <VeyskillSplitTimelineIcon className="w-4 h-4 shrink-0" />;
    case "flow":
      return <VeyskillFlowLensIcon className="w-4 h-4 shrink-0" />;
    case "trust":
      return <VeyskillCredentialCrestIcon className="w-4 h-4 shrink-0" />;
  }
}

function renderSlideVisual(kind: BannerSlide["visualKind"]) {
  switch (kind) {
    case "studio":
      return <WorkspaceStudioVisual />;
    case "splitter":
      return <SplitterPipelineVisual />;
    case "flow":
      return <CalmAutoFlowVisual />;
    case "trust":
      return <CreatorAndCertVisual />;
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

  // Automatically slides every SLIDE_DURATION_MS unless user explicitly pauses or drags
  useEffect(() => {
    if (paused || isDragging) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [paused, isDragging, activeIndex]);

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
        // Ignore if pointer capture is unavailable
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
      aria-label="Veyskill product showcase banners"
      className="relative overflow-hidden bg-white pt-6 pb-9 sm:pt-9 sm:pb-12 border-b border-slate-100"
    >
      <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="animate-aurora pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-indigo-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-aurora pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-teal-400/10 blur-3xl"
        style={{ animationDelay: "-6s" }}
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Draggable Showcase Banner Card */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="prism-ring-border relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-white via-[#F9FAFB] to-[#F3F6FF]/80 border border-slate-200/85 shadow-[0_24px_68px_-22px_rgba(11,18,32,0.11)] touch-pan-y select-none cursor-grab active:cursor-grabbing"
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
            {BANNER_SLIDES.map((slide) => (
              <div
                key={slide.id}
                className="w-full shrink-0 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
              >
                {/* Left Copy */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200/90 text-xs font-semibold text-[#0B1220]">
                    {renderSlideIcon(slide.visualKind)}
                    <span>{slide.eyebrow}</span>
                  </div>

                  <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-[#0B1220] leading-[1.06] tracking-[-0.032em]">
                    {slide.headline}{" "}
                    <span className="block animate-gradient-text bg-gradient-to-r from-[#4F46E5] via-[#0EA597] to-[#4F46E5] bg-clip-text text-transparent mt-1">
                      {slide.highlight}
                    </span>
                  </h1>

                  <p className="text-sm sm:text-base text-[#526071] max-w-xl leading-relaxed">
                    {slide.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href={slide.primaryCta.href}
                      className="group btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-[0_8px_24px_-6px_rgba(79,70,229,0.35)]"
                    >
                      <span>{slide.primaryCta.label}</span>
                      <ArrowRight
                        className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>

                    <Link
                      href={slide.secondaryCta.href}
                      className="btn-press h-11 px-5 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <span>{slide.secondaryCta.label}</span>
                    </Link>
                  </div>
                </div>

                {/* Right Coded Web Product Preview Stage */}
                <div className="lg:col-span-6 relative">
                  <SpotlightTiltCard
                    maxTiltDeg={3}
                    className="rounded-3xl apple-glass border border-white/90 p-2.5 shadow-[0_20px_48px_-14px_rgba(79,70,229,0.14)]"
                  >
                    {renderSlideVisual(slide.visualKind)}
                  </SpotlightTiltCard>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sleek Minimal Expanding Dots & Controls */}
        <div className="flex items-center justify-between gap-4 px-1">
          {/* Slide Dot Indicators */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Banner slide selector">
            {BANNER_SLIDES.map((s, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Show banner ${idx + 1}: ${s.eyebrow}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`relative h-2.5 rounded-full transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] ${
                    active
                      ? "w-10 bg-slate-200 overflow-hidden"
                      : "w-2.5 bg-slate-300 hover:bg-[#4F46E5]/60"
                  }`}
                >
                  {active && (
                    <span
                      key={`${s.id}-${paused ? "paused" : "auto"}`}
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-[#4F46E5] to-[#0EA597] rounded-full origin-left"
                      style={{
                        animation: paused
                          ? "none"
                          : `progressFill ${SLIDE_DURATION_MS}ms linear forwards`,
                      }}
                    />
                  )}
                </button>
              );
            })}
            <span className="ml-2 text-xs font-medium text-slate-500 hidden sm:inline">
              {BANNER_SLIDES[activeIndex].eyebrow}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume automatic slide rotation" : "Pause automatic slide rotation"}
              className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center cursor-pointer"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous showcase slide"
              className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next showcase slide"
              className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
