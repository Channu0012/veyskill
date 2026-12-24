"use client";

import { useId } from "react";

interface WatermarkTimerLayerProps {
  visible: boolean;
  mm: string;
  ss: string;
  progressRatio: number;
  isBreak: boolean;
  running: boolean;
}

/**
 * Monumental ambient watermark clock rendered softly behind the page.
 * Real dual-layer undulating water rises smoothly inside the giant SVG typography
 * itself (`<clipPath>`), giving every focus block an unforgettable visual presence
 * while remaining 100% click-through (`pointer-events-none`) and zero-clutter.
 */
export function WatermarkTimerLayer({
  visible,
  mm,
  ss,
  progressRatio,
  isBreak,
  running,
}: WatermarkTimerLayerProps) {
  const uid = useId().replace(/:/g, "");
  if (!visible) return null;

  const waterY = Math.round(218 - Math.max(0.14, progressRatio) * 182);
  const clipId = `vey-wm-clip-${uid}`;
  const gradId = `vey-wm-grad-${uid}`;

  return (
    <div
      aria-hidden="true"
      data-testid="watermark-timer-layer"
      className="no-print pointer-events-none select-none fixed inset-0 z-25 flex flex-col items-center justify-center overflow-hidden mix-blend-multiply"
    >
      {/* Subtle breathing ambient ring behind giant typography */}
      <div
        className={`w-[70vw] max-w-215 aspect-square rounded-full blur-3xl opacity-[0.16] ${
          running ? "animate-timer-clock-glow" : ""
        }`}
        style={{
          background: isBreak
            ? "radial-gradient(circle, rgba(20,184,166,0.28) 0%, transparent 64%)"
            : "radial-gradient(circle, rgba(14,165,233,0.28) 0%, transparent 64%)",
        }}
      />

      {/* Giant SVG Liquid-Water Clipped Numerals (pure typography, zero clutter) */}
      <div className="absolute inset-x-0 flex items-center justify-center px-4">
        <svg
          viewBox="0 0 920 260"
          className="w-[88vw] max-w-245 h-auto opacity-[0.115] sm:opacity-[0.105]"
          role="presentation"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isBreak ? "#14B8A6" : "#0EA5E9"} />
              <stop offset="100%" stopColor={isBreak ? "#0F766E" : "#1D4ED8"} />
            </linearGradient>

            <clipPath id={clipId}>
              <text
                x="460"
                y="206"
                textAnchor="middle"
                fontFamily="var(--font-display), Plus Jakarta Sans Variable, system-ui, sans-serif"
                fontWeight="800"
                fontSize="248"
                letterSpacing="-12"
              >
                {mm}:{ss}
              </text>
            </clipPath>
          </defs>

          {/* Subtle outline ghost of giant clock */}
          <text
            x="460"
            y="206"
            textAnchor="middle"
            fontFamily="var(--font-display), Plus Jakarta Sans Variable, system-ui, sans-serif"
            fontWeight="800"
            fontSize="248"
            letterSpacing="-12"
            fill={isBreak ? "rgba(13,148,136,0.16)" : "rgba(11,18,32,0.14)"}
            stroke={isBreak ? "rgba(13,148,136,0.65)" : "rgba(14,165,233,0.58)"}
            strokeWidth="2.5"
          >
            {mm}:{ss}
          </text>

          {/* Rising Dual-Layer Animated Liquid Water INSIDE the giant digits (exact 460px period) */}
          <g clipPath={`url(#${clipId})`}>
            {/* Back translucent wave — smoothly pauses instead of snapping */}
            <g transform={`translate(0, ${waterY - 8})`}>
              <path
                d="M-920,16 C-690,-10 -690,42 -460,16 C-230,-10 -230,42 0,16 C230,-10 230,42 460,16 C690,-10 690,42 920,16 C1150,-10 1150,42 1380,16 C1610,-10 1610,42 1840,16 L1840,340 L-920,340 Z"
                fill={isBreak ? "rgba(45,212,191,0.62)" : "rgba(56,189,248,0.62)"}
                className="animate-watermark-wave-back"
                style={{ animationPlayState: running ? "running" : "paused" }}
              />
            </g>

            {/* Front luminous wave — smoothly pauses instead of snapping */}
            <g transform={`translate(0, ${waterY})`}>
              <path
                d="M-920,14 C-690,44 -690,-16 -460,14 C-230,44 -230,-16 0,14 C230,44 230,-16 460,14 C690,44 690,-16 920,14 C1150,44 1150,-16 1380,14 C1610,44 1610,-16 1840,14 L1840,340 L-920,340 Z"
                fill={`url(#${gradId})`}
                className="animate-watermark-wave-front"
                style={{ animationPlayState: running ? "running" : "paused" }}
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
