"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface SpotlightTiltCardProps {
  children: ReactNode;
  className?: string;
  maxTiltDeg?: number;
  glowColor?: string;
}

/**
 * Tactile cursor-tracked 3D spring card with radial specular glow.
 * Updates DOM transforms directly inside rAF to stay 60fps without React re-renders.
 */
export function SpotlightTiltCard({
  children,
  className = "",
  maxTiltDeg = 4,
  glowColor = "rgba(79, 70, 229, 0.11)",
}: SpotlightTiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({
    targetRx: 0,
    targetRy: 0,
    currentRx: 0,
    currentRy: 0,
    rafId: 0,
    active: false,
  });

  useEffect(() => {
    const state = stateRef.current;
    return () => {
      if (state.rafId) cancelAnimationFrame(state.rafId);
    };
  }, []);

  const stepAnimation = () => {
    const card = cardRef.current;
    const st = stateRef.current;
    if (!card) return;

    // Critically damped spring lerp (~damping 1.0 settle)
    st.currentRx += (st.targetRx - st.currentRx) * 0.18;
    st.currentRy += (st.targetRy - st.currentRy) * 0.18;

    const closeEnough =
      Math.abs(st.targetRx - st.currentRx) < 0.02 &&
      Math.abs(st.targetRy - st.currentRy) < 0.02;

    if (closeEnough && !st.active && Math.abs(st.currentRx) < 0.05 && Math.abs(st.currentRy) < 0.05) {
      card.style.transform = "";
      st.rafId = 0;
      return;
    }

    card.style.transform = `perspective(1000px) rotateX(${st.currentRx.toFixed(
      2
    )}deg) rotateY(${st.currentRy.toFixed(2)}deg) translate3d(0, ${
      st.active ? "-3px" : "0px"
    }, 0)`;

    st.rafId = requestAnimationFrame(stepAnimation);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const card = cardRef.current;
    if (!card) return;

    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    if (glowRef.current) {
      glowRef.current.style.opacity = "1";
      glowRef.current.style.background = `radial-gradient(380px circle at ${(px * 100).toFixed(
        1
      )}% ${(py * 100).toFixed(1)}%, ${glowColor}, rgba(14, 165, 151, 0.05) 45%, transparent 72%)`;
    }

    const st = stateRef.current;
    st.active = true;
    st.targetRy = (px - 0.5) * maxTiltDeg * 2;
    st.targetRx = (0.5 - py) * maxTiltDeg * 2;

    if (!st.rafId) {
      st.rafId = requestAnimationFrame(stepAnimation);
    }
  };

  const handlePointerLeave = () => {
    const st = stateRef.current;
    st.active = false;
    st.targetRx = 0;
    st.targetRy = 0;
    if (glowRef.current) {
      glowRef.current.style.opacity = "0";
    }
    if (!st.rafId) {
      st.rafId = requestAnimationFrame(stepAnimation);
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative transition-shadow duration-300 ${className}`}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 z-0"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Scroll-choreographed blur-to-sharp entrance powered by IntersectionObserver.
 */
export function ScrollReveal({ children, className = "", delayMs = 0 }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const id = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(id);
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      const id = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visible ? `${delayMs}ms` : "0ms" }}
      className={`reveal-base ${visible ? "reveal-visible" : "reveal-hidden"} ${className}`}
    >
      {children}
    </div>
  );
}

interface AnimatedMetricCounterProps {
  target: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
}

/**
 * Smooth IntersectionObserver tabular-nums metric counter.
 */
export function AnimatedMetricCounter({
  target,
  suffix = "",
  prefix = "",
  decimals = 0,
}: AnimatedMetricCounterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const [displayValue, setDisplayValue] = useState(target);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const el = spanRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let rafId = 0;

    const runCount = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const durationMs = 900;
      const startTime = performance.now();

      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        // Strong cubic ease-out
        const eased = 1 - Math.pow(1 - progress, 3);
        const val = target * eased;
        setDisplayValue(val);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplayValue(target);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          runCount();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target]);

  return (
    <span ref={spanRef} className="tabular-nums">
      {prefix}
      {decimals > 0 ? displayValue.toFixed(decimals) : Math.round(displayValue)}
      {suffix}
    </span>
  );
}
