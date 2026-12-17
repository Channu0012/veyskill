"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";

interface BannerSlide {
  id: string;
  eyebrow: string;
  headline: string;
  highlight: string;
  description: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  mainThumb: string;
  mainTitle: string;
  mainCreator: string;
  secondaryThumb: string;
  secondaryTitle: string;
  metricPill: string;
}

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: "platform",
    eyebrow: "Veyskill Open Intelligence",
    headline: "World-Class Learning.",
    highlight: "Structured From Open Video.",
    description:
      "We organize open university lectures and developer series on YouTube into distraction-controlled curricula with AI tutoring and comprehension verification.",
    primaryCta: { label: "Explore Catalog", href: "/explore" },
    secondaryCta: { label: "Create Course", href: "/create" },
    mainThumb: "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg",
    mainTitle: "Let's Build GPT From Scratch",
    mainCreator: "Andrej Karpathy · Verified Embed",
    secondaryThumb: "https://i.ytimg.com/vi/aircAruvnKk/hqdefault.jpg",
    secondaryTitle: "Neural Networks Visual Intuition · 3Blue1Brown",
    metricPill: "Zero Tuition · Structured Studio",
  },
  {
    id: "playlist-engine",
    eyebrow: "Playlist & Long-Form Splitter",
    headline: "One Playlist or 4-Hour Talk.",
    highlight: "Turned Into Sequential Modules.",
    description:
      "Paste any YouTube playlist URL or multi-hour deep dive. Veyskill extracts chapter checkpoints automatically and wraps them with active quizzes.",
    primaryCta: { label: "Create Course Now", href: "/create" },
    secondaryCta: { label: "Browse Split Tracks", href: "/explore?category=devops-cloud" },
    mainThumb: "https://i.ytimg.com/vi/X48VuDVv0do/hqdefault.jpg",
    mainTitle: "Kubernetes & Docker Cloud Track",
    mainCreator: "TechWorld with Nana · Auto-Segmented",
    secondaryThumb: "https://i.ytimg.com/vi/3c-iBn73dDE/hqdefault.jpg",
    secondaryTitle: "Docker 3-Hour Course → 8 Study Parts",
    metricPill: "Playlist + Long Video Ready",
  },
  {
    id: "autoflow",
    eyebrow: "Unbroken Study Flow",
    headline: "Seamless Auto-Play.",
    highlight: "Calm 3-Second Transitions.",
    description:
      "Stay completely immersed in your material. As each module concludes, the frame softly blurs with a quiet countdown before launching the next lecture.",
    primaryCta: { label: "Open Studio Demo", href: "/learn/deep-learning-llms-zero-to-gpt" },
    secondaryCta: { label: "Explore All Tracks", href: "/explore" },
    mainThumb: "https://i.ytimg.com/vi/8mAITcNt710/hqdefault.jpg",
    mainTitle: "Harvard CS50 University Foundations",
    mainCreator: "David J. Malan · freeCodeCamp Archive",
    secondaryThumb: "https://i.ytimg.com/vi/RBSGKlAvoiM/hqdefault.jpg",
    secondaryTitle: "Google Engineer Data Structures Track",
    metricPill: "Auto-Start · Blur Countdown",
  },
  {
    id: "creators",
    eyebrow: "Built Respecting Creators",
    headline: "Full Creator Credit.",
    highlight: "Official YouTube Broadcasts.",
    description:
      "Every lesson streams strictly from YouTube's official embed with visible creator biographies and direct channel links—never re-hosted, always attributed.",
    primaryCta: { label: "Meet Featured Creators", href: "#creators" },
    secondaryCta: { label: "Explore Catalog", href: "/explore" },
    mainThumb: "https://i.ytimg.com/vi/bMknfKXIFA8/hqdefault.jpg",
    mainTitle: "Modern React & Full-Stack Systems",
    mainCreator: "Bob Ziroll & Per Harald Borgen · freeCodeCamp",
    secondaryThumb: "https://i.ytimg.com/vi/HXV3zeQKqGY/hqdefault.jpg",
    secondaryTitle: "SQL & Relational Database Foundations",
    metricPill: "100% Creator Attributed",
  },
];

// Progressive soft boundary resistance (Apple Design §9)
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
    pointerId: -1,
  });

  useEffect(() => {
    if (paused || isDragging) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, 5500);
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
      pointerId: e.pointerId,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    const rawDelta = e.clientX - d.startX;
    // 10px hysteresis before capturing horizontal swipe cleanly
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
    const clampedOffset =
      atStartEdge || atEndEdge ? rubberband(rawDelta, width) : rawDelta;

    setDragOffsetPx(clampedOffset);
  };

  const handlePointerEnd = () => {
    const d = dragRef.current;
    if (!d.active) return;
    const wasCommitted = d.committed;
    d.active = false;
    d.committed = false;

    if (!wasCommitted) return;

    // Apple momentum projection: current + (v / 1000) * decel / (1 - decel) scaled softly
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
      aria-label="Featured Veyskill showcase banners"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="relative overflow-hidden bg-white pt-6 pb-10 sm:pt-10 sm:pb-14 border-b border-slate-100"
    >
      {/* Ambient White Architectural Grid & Slow Aurora Light Blooms */}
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
        {/* Draggable Luminous Showcase Viewport */}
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
                  {/* Left Editorial Typography Block */}
                  <div className="lg:col-span-6 space-y-5">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200/90 text-xs font-semibold text-slate-700">
                      <span className="relative flex h-2 w-2" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#0EA597] opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0D9488]" />
                      </span>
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

                  {/* Right Cursor-Tracked 3D Tilt Hardware Stage */}
                  <div className="lg:col-span-6 relative">
                    <SpotlightTiltCard
                      maxTiltDeg={3.5}
                      className="rounded-2xl apple-glass border border-white/90 p-3.5 shadow-[0_24px_48px_-14px_rgba(11,18,32,0.16)]"
                    >
                      <div className="space-y-3">
                        <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900">
                          <Image
                            src={slide.mainThumb}
                            alt={slide.mainTitle}
                            width={640}
                            height={360}
                            loading="eager"
                            unoptimized
                            draggable={false}
                            className={`w-full h-full object-cover ${
                              isCurrent ? "animate-ken-burns" : ""
                            }`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />

                          {/* Top Floating Glass Telemetry Row */}
                          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full apple-glass text-[11px] font-bold text-[#0B1220]">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                              <span>{slide.metricPill}</span>
                            </span>

                            {/* Live Audio/Stream Waveform Bars */}
                            <span
                              aria-hidden="true"
                              className="h-7 px-2.5 rounded-full bg-slate-950/55 backdrop-blur-md border border-white/15 inline-flex items-center gap-0.5"
                            >
                              {[0, 140, 280, 90].map((delay, barIdx) => (
                                <span
                                  key={barIdx}
                                  className="w-0.5 h-3 bg-emerald-400 rounded-full origin-bottom"
                                  style={{
                                    animation: `eqPulse 1.1s ease-in-out ${delay}ms infinite`,
                                  }}
                                />
                              ))}
                            </span>
                          </div>

                          <div className="absolute bottom-3 left-3.5 right-3.5 text-white flex items-end justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-display font-bold text-sm sm:text-base truncate">
                                {slide.mainTitle}
                              </p>
                              <p className="text-xs text-slate-200 truncate">{slide.mainCreator}</p>
                            </div>
                            <span className="h-9 w-9 rounded-full bg-white/95 text-[#0B1220] inline-flex items-center justify-center shrink-0 shadow-sm">
                              <Play className="w-4 h-4 fill-[#0B1220] ml-0.5" aria-hidden="true" />
                            </span>
                          </div>
                        </div>

                        {/* Floating Secondary Auto-Queue Capsule */}
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-white/90 border border-slate-200/80 p-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <Image
                              src={slide.secondaryThumb}
                              alt={slide.secondaryTitle}
                              width={96}
                              height={54}
                              loading="eager"
                              unoptimized
                              draggable={false}
                              className="w-16 aspect-video rounded-lg object-cover bg-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-[#4F46E5] flex items-center gap-1">
                                <Layers className="w-3 h-3" aria-hidden="true" />
                                <span>Up Next in Flow</span>
                              </p>
                              <p className="text-xs font-semibold text-[#0B1220] truncate">
                                {slide.secondaryTitle}
                              </p>
                            </div>
                          </div>
                          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-bold shrink-0">
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            AI Synced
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

        {/* Interactive Tab Pills + Timed Auto-Progress Indicator */}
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
                        animation: paused ? "none" : "progressFill 5.5s linear forwards",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <span className="hidden lg:inline text-[11px] font-medium text-slate-400 pr-1">
              Drag or click to switch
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
