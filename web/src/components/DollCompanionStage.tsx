"use client";

import { useEffect, useState } from "react";
import { BellOff, X } from "lucide-react";
import type { CompanionPreference } from "@/lib/types";

export type CompanionAction = "welcome" | "focus" | "checkin" | "water" | "celebrate";

const ACTION_COPY: Record<CompanionAction, string> = {
  welcome: "Hey hi! Ready to learn?",
  focus: "Great focus rhythm!",
  checkin: "Hey hi! Still going strong?",
  water: "Quick reminder: drink water",
  celebrate: "Awesome job! Keep it up",
};

function resolveAsset(gender: "girl" | "boy", action: CompanionAction) {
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
  message?: string;
  visible: boolean;
  onDismiss: () => void;
  onSnooze?: () => void;
}

/**
 * High-DPI transparent-background animated study buddy stage.
 * Glides softly into the bottom-left corner (opposite the Focus Timer),
 * never blocks center video controls, and never uses muddy box backdrops.
 */
export function DollCompanionStage({
  gender,
  action,
  message,
  visible,
  onDismiss,
  onSnooze,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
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
      className="pointer-events-none flex flex-col items-start gap-1.5 animate-fade-up select-none"
    >
      {/* Crisp minimal whisper bubble */}
      <div className="pointer-events-auto inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_12px_30px_-10px_rgba(11,18,32,0.18)] text-[12px] font-semibold text-[#0B1220]">
        <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" aria-hidden="true" />
        <span>{message || ACTION_COPY[action]}</span>
        {onSnooze && (
          <button
            type="button"
            onClick={onSnooze}
            title="Snooze check-ins for 30 minutes"
            aria-label="Snooze study buddy for 30 minutes"
            className="ml-1 h-5 w-5 rounded-full text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <BellOff className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss study buddy"
          className="h-5 w-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      {/* Ultra-crisp zero-background floating character (no box, no mud shadow) */}
      <div className="relative h-[196px] sm:h-[236px] w-[200px] sm:w-[240px] flex items-end justify-start">
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={assets.fallbackPoster}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            className="h-full w-auto max-w-full object-contain object-bottom"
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
            className="h-full w-auto max-w-full object-contain object-bottom bg-transparent"
          >
            <source src={assets.webm} type='video/webm; codecs="vp9"' />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${gender}-${action}-webp`}
            src={assets.awebp}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.endsWith(assets.fallbackPoster)) {
                target.src = assets.fallbackPoster;
              }
            }}
            className="h-full w-auto max-w-full object-contain object-bottom"
          />
        )}
      </div>
    </div>
  );
}
