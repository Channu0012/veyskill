"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

interface BannerSlide {
  id: string;
  eyebrow: string;
  headline: string;
  ctaLabel: string;
  href: string;
  imageSrc: string;
  alt: string;
}

const SLIDE_DURATION_MS = 4800;

const BANNER_SLIDES: BannerSlide[] = [
  {
    id: "learn",
    eyebrow: "Structured Mastery",
    headline: "Don't Just Watch. Actually Learn.",
    ctaLabel: "Explore Courses",
    href: "/explore",
    imageSrc: "/banners/banner-02.webp",
    alt: "Don't Just Watch. Actually Learn. Turn YouTube videos into structured learning experiences.",
  },
  {
    id: "playlist",
    eyebrow: "Playlist Builder",
    headline: "One Playlist. A Complete Learning Journey.",
    ctaLabel: "Create Your Learning Path",
    href: "/create",
    imageSrc: "/banners/banner-06.webp",
    alt: "One Playlist. A Complete Learning Journey. Transform YouTube playlists into structured courses.",
  },
  {
    id: "ai-tutor",
    eyebrow: "Ambient AI Tutor",
    headline: "Learning Gets Smarter With AI.",
    ctaLabel: "Meet Your AI Tutor",
    href: "/learn/deep-learning-llms-zero-to-gpt",
    imageSrc: "/banners/banner-03.webp",
    alt: "Learning Gets Smarter With AI. Ask questions and get personalized explanations while you learn.",
  },
  {
    id: "classroom",
    eyebrow: "Curated Tracks",
    headline: "The World Is Your Classroom.",
    ctaLabel: "Start Learning",
    href: "/explore",
    imageSrc: "/banners/banner-07.webp",
    alt: "The World Is Your Classroom. Learn from the world's best educators at your own pace.",
  },
  {
    id: "educators",
    eyebrow: "Creator Attribution",
    headline: "Great Knowledge. One Learning Space.",
    ctaLabel: "Explore Learning",
    href: "/creators",
    imageSrc: "/banners/banner-05.webp",
    alt: "Great Knowledge. One Learning Space. Discover educational content from leading creators.",
  },
];

function rubberband(overshoot: number, dimension: number, constant = 0.45): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export function HeroBannerCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hoveringFrame, setHoveringFrame] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef(false);
  const dragRef = useRef({
    active: false,
    committed: false,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerSec: 0,
  });

  const effectivePaused = paused || hoveringFrame || isDragging;

  useEffect(() => {
    if (effectivePaused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [effectivePaused, activeIndex]);

  const goPrev = () =>
    setActiveIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
  const goNext = () =>
    setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    suppressClickRef.current = false;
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
      suppressClickRef.current = true;
      setIsDragging(true);
      try {
        viewportRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore when pointer capture is unavailable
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
    const threshold = 90;

    if (projected < -threshold && activeIndex < BANNER_SLIDES.length - 1) {
      setActiveIndex((prev) => prev + 1);
    } else if (projected > threshold && activeIndex > 0) {
      setActiveIndex((prev) => prev - 1);
    }

    setDragOffsetPx(0);
    setIsDragging(false);
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
  };

  const currentSlide = BANNER_SLIDES[activeIndex];

  return (
    <section
      aria-label="Veyskill featured banners"
      className="vey-hero-canvas relative overflow-hidden pt-4 pb-8 sm:pt-6 sm:pb-10 border-b border-slate-200/60"
    >
      <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2 lg:gap-6 min-w-0">
          <h1 className="font-display font-extrabold text-[1.45rem] sm:text-3xl lg:text-[2.15rem] leading-[1.12] tracking-[-0.03em] text-[#0B1220] min-w-0">
            Turn YouTube lectures into{" "}
            <span className="bg-linear-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
              structured courses.
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-[#526071] max-w-md leading-snug shrink-0">
            Official YouTube embeds with AI Q&amp;A, graded module checks, and QR-verified certificates.
          </p>
        </div>
        {/* Crisp Gallery-Elevated Banner Frame */}
        <div
          ref={viewportRef}
          onMouseEnter={() => setHoveringFrame(true)}
          onMouseLeave={() => setHoveringFrame(false)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") goPrev();
            if (e.key === "ArrowRight") goNext();
          }}
          tabIndex={0}
          className="vey-elevated-frame group relative overflow-hidden rounded-2xl sm:rounded-[1.75rem] bg-white border focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          <div
            className={
              isDragging
                ? "flex"
                : "flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            }
            style={{
              transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            }}
          >
            {BANNER_SLIDES.map((slide, idx) => (
              <Link
                key={slide.id}
                href={slide.href}
                draggable={false}
                onClick={(e) => {
                  if (suppressClickRef.current) e.preventDefault();
                }}
                aria-label={`${slide.headline} — ${slide.ctaLabel}`}
                className="relative w-full shrink-0 aspect-[12/5] block bg-white cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={slide.imageSrc}
                  alt={slide.alt}
                  width={2880}
                  height={1200}
                  loading={idx === 0 ? "eager" : "lazy"}
                  fetchPriority={idx === 0 ? "high" : "low"}
                  decoding="async"
                  draggable={false}
                  className="w-full h-full object-cover block select-none transition-transform duration-500 group-hover:scale-[1.006]"
                />
              </Link>
            ))}
          </div>

          {/* Subtle Hover Edge Chevrons on Desktop */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous featured banner"
            className="hidden md:inline-flex opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute left-3.5 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full apple-glass border border-slate-200/90 text-[#0B1220] hover:bg-white shadow-md items-center justify-center cursor-pointer z-10"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next featured banner"
            className="hidden md:inline-flex opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute right-3.5 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full apple-glass border border-slate-200/90 text-[#0B1220] hover:bg-white shadow-md items-center justify-center cursor-pointer z-10"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive Caption + Progress Dots + Controls Dock */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div
              className="flex items-center gap-2"
              role="tablist"
              aria-label="Banner slide selector"
            >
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
                    className="group/dot h-8 px-1 inline-flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#067647] rounded-full"
                  >
                    <span
                      className={`relative block h-2.5 rounded-full transition-all duration-300 ${
                        active
                          ? "w-10 bg-slate-200 overflow-hidden"
                          : "w-2.5 bg-slate-300 group-hover/dot:bg-[#067647]/60"
                      }`}
                    >
                      {active && (
                        <span
                          key={`${s.id}-${effectivePaused ? "paused" : "auto"}`}
                          aria-hidden="true"
                          className="absolute inset-0 bg-linear-to-r from-[#067647] via-[#0D9488] to-[#4F46E5] rounded-full origin-left"
                          style={{
                            animation: effectivePaused
                              ? "none"
                              : `progressFill ${SLIDE_DURATION_MS}ms linear forwards`,
                          }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <Link
              href={currentSlide.href}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#067647] transition-colors ml-1"
            >
              <span className="font-mono-code text-[11px] text-slate-400">
                0{activeIndex + 1}/0{BANNER_SLIDES.length}
              </span>
              <span>·</span>
              <span>{currentSlide.eyebrow}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#067647]" />
            </Link>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href={currentSlide.href}
              className="sm:hidden inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#067647] text-white text-xs font-semibold"
            >
              <span>{currentSlide.ctaLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={
                paused ? "Resume automatic slide rotation" : "Pause automatic slide rotation"
              }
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
