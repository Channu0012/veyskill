"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { CompanionPreference } from "@/lib/types";

export type CompanionAction = "welcome" | "focus" | "checkin" | "water" | "celebrate";

const ACTION_COPY: Record<CompanionAction, string> = {
  welcome: "Ready to focus?",
  focus: "Deep focus on!",
  checkin: "Nice rhythm!",
  water: "Time for a sip of water",
  celebrate: "Session complete!",
};

function resolveAsset(gender: "girl" | "boy", action: CompanionAction) {
  // Girl uses welcome/focus/water/celebrate (checkin maps gracefully to welcome)
  const resolvedAction =
    gender === "girl" && action === "checkin" ? "welcome" : action;
  return {
    webm: `/companions/${gender}/${resolvedAction}.webm`,
    awebp: `/companions/${gender}/${resolvedAction}.webp`,
    poster: `/companions/${gender}/${resolvedAction}-poster.webp`,
    fallbackPoster: `/companions/${gender}/poster.webp`,
  };
}

interface DollCompanionStageProps {
  gender: Exclude<CompanionPreference, "hidden">;
  action: CompanionAction | null;
  visible: boolean;
  compact?: boolean;
  onDismiss: () => void;
}

/**
 * Floating transparent-background animated doll companion anchored cleanly
 * above the bottom-right Focus Genie Timer pill (or perched right on the Genie card rim).
 * Uses VP9 alpha WebM in Chromium/Firefox and animated transparent WebP fallback on Safari/iOS.
 */
export function DollCompanionStage({
  gender,
  action,
  visible,
  compact = false,
  onDismiss,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setReducedMotion(rm);
      const ua = navigator.userAgent || "";
      const isSafariOnly =
        /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
      setPreferWebm(!isSafariOnly);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  if (!visible || !action) return null;

  const assets = resolveAsset(gender, action);

  return (
    <div
      data-testid="doll-companion-stage"
      aria-live="polite"
      className={`pointer-events-none flex flex-col items-end gap-1 animate-fade-up select-none z-20 ${
        compact ? "-mb-3 pr-2" : "-mb-1 pr-1"
      }`}
    >
      {/* Cute compact whisper pill */}
      <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_10px_28px_-10px_rgba(11,18,32,0.2)] text-[11.5px] font-semibold text-[#0B1220]">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500" aria-hidden="true" />
        <span>{ACTION_COPY[action]}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss study companion"
          className="ml-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      {/* Zero-background floating animated character perched neatly on the edge */}
      <div
        className={`relative flex items-end justify-center drop-shadow-[0_12px_20px_rgba(11,18,32,0.16)] transition-[height,width] duration-200 ${
          compact ? "h-[126px] sm:h-[138px] w-[144px]" : "h-[156px] sm:h-[176px] w-[176px]"
        }`}
      >
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={assets.fallbackPoster}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study companion`}
            className="h-full w-auto object-contain"
          />
        ) : preferWebm && !videoFailed ? (
          <video
            key={`${gender}-${action}`}
            autoPlay
            muted
            loop
            playsInline
            poster={assets.poster}
            onError={() => setVideoFailed(true)}
            className="h-full w-auto object-contain bg-transparent"
          >
            <source src={assets.webm} type='video/webm; codecs="vp9"' />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${gender}-${action}-webp`}
            src={assets.awebp}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study companion`}
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.endsWith(assets.fallbackPoster)) {
                target.src = assets.fallbackPoster;
              }
            }}
            className="h-full w-auto object-contain"
          />
        )}
      </div>
    </div>
  );
}
