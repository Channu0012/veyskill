"use client";

import { useEffect, useState } from "react";
import { BellOff, X } from "lucide-react";
import type { CompanionAction } from "@/lib/activity";
import type { CompanionPreference } from "@/lib/types";

export type { CompanionAction };

const ACTION_COPY: Record<CompanionAction, string> = {
  welcome: "Hey hi! Ready to learn?",
  focus: "Locked in — nice focus!",
  checkin: "Hey hi! Still going strong?",
  water: "5-min check: drink water",
  celebrate: "Sending you good vibes!",
  heart: "Love that energy!",
  jump: "You're crushing it!",
  thinking: "Thinking it through with you",
  search: "Let's find the best course!",
  create: "Building your structured course",
  quiz: "Quiz time — you got this!",
  certificate: "Credential earned! So proud!",
  thumbsup: "Awesome progress today!",
  coffee: "Cozy study session mode",
  reading: "Deep notes & reading mode",
};

interface ResolvedVideo {
  webm: string;
  awebp: string;
  poster: string;
  fallbackPoster: string;
}

/**
 * Every single action for BOTH Boy and Girl maps to a real VP9-alpha .webm
 * (with Safari/iOS animated transparent .webp fallback & crisp poster):
 * - 9 full-frame AI-animated video clips (from `doll video/`)
 * - 17 smooth 16fps 3D motion loops with squash/stretch & live animated FX
 */
function resolveVideo(gender: "girl" | "boy", action: CompanionAction): ResolvedVideo {
  const fallbackPoster = `/companions/${gender}/poster.webp`;

  let clipName: string;
  if (gender === "girl") {
    switch (action) {
      case "welcome":
        clipName = "welcome"; // full-frame video
        break;
      case "focus":
      case "create":
        clipName = "focus"; // full-frame laptop video
        break;
      case "water":
        clipName = "water"; // full-frame water reminder video
        break;
      case "celebrate":
        clipName = "celebrate"; // full-frame flying kiss + hearts video
        break;
      case "checkin":
        clipName = "open-arms"; // 3D motion video + sparkles
        break;
      case "heart":
        clipName = "heart-wink"; // 3D motion video + rising pink hearts
        break;
      case "jump":
        clipName = "heart-jump"; // 3D motion hop video + bursting hearts
        break;
      case "thinking":
      case "search":
        clipName = "thinking"; // 3D motion tilt video + thought orbs
        break;
      case "quiz":
        clipName = "quiz"; // 3D motion double-hop video + confetti stars
        break;
      case "certificate":
        clipName = "certificate"; // 3D motion pride sway + twinkling gold stars
        break;
      case "thumbsup":
        clipName = "thumbsup"; // 3D motion cheer video + golden sparks
        break;
      case "coffee":
        clipName = "coffee"; // 3D motion cozy breathing + rising steam wisps
        break;
      case "reading":
        clipName = "reading"; // 3D motion headphone bob + floating sparkles
        break;
    }
  } else {
    switch (action) {
      case "welcome":
        clipName = "welcome"; // full-frame waving video
        break;
      case "focus":
        clipName = "focus"; // full-frame laptop video
        break;
      case "checkin":
        clipName = "checkin"; // full-frame smartwatch check-in video
        break;
      case "water":
        clipName = "water"; // full-frame water glass + wink video
        break;
      case "heart":
        clipName = "celebrate"; // full-frame heart gesture video
        break;
      case "celebrate":
      case "certificate":
        clipName = "flying-kiss"; // 3D motion flying kiss + rising coral hearts
        break;
      case "search":
        clipName = "search"; // 3D motion detective pan + teal sparkles
        break;
      case "create":
        clipName = "create"; // 3D motion laptop bounce + orbiting 3D cubes
        break;
      case "thinking":
        clipName = "thinking"; // 3D motion tilt + glowing amber lightbulb halo
        break;
      case "quiz":
      case "jump":
        clipName = "quiz"; // 3D motion double-hop + confetti sparkles
        break;
      case "thumbsup":
        clipName = "thumbsup"; // 3D motion nod + golden spark ticks
        break;
      case "coffee":
        clipName = "coffee"; // 3D motion cozy breathing + rising coffee steam
        break;
      case "reading":
        clipName = "reading"; // 3D motion headphone bob + floating sparkles
        break;
    }
  }

  return {
    webm: `/companions/${gender}/${clipName}.webm`,
    awebp: `/companions/${gender}/${clipName}.webp`,
    poster: `/companions/${gender}/${clipName}-poster.webp`,
    fallbackPoster,
  };
}

interface DollCompanionStageProps {
  gender: Exclude<CompanionPreference, "hidden">;
  action: CompanionAction | null;
  reactionKey?: number;
  message?: string;
  visible: boolean;
  onDismiss: () => void;
  onSnooze?: () => void;
}

/**
 * High-DPI transparent-background animated 3D study buddy stage (bottom-left).
 * Plays VP9 alpha .webm motion videos (animated .webp fallback for Safari/iOS).
 */
export function DollCompanionStage({
  gender,
  action,
  reactionKey = 0,
  message,
  visible,
  onDismiss,
  onSnooze,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);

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

  const media = resolveVideo(gender, action);
  const mediaInstanceKey = `${gender}-${action}-${reactionKey}`;
  const videoFailed = failedKey === mediaInstanceKey;

  return (
    <div
      key={mediaInstanceKey}
      data-testid="doll-companion-stage"
      data-companion-gender={gender}
      data-companion-action={action}
      aria-live="polite"
      className="pointer-events-none flex flex-col items-start gap-1.5 animate-companion-pop select-none"
    >
      {/* Crisp minimal whisper bubble */}
      <div className="pointer-events-auto flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full bg-white border border-slate-200/95 shadow-[0_12px_30px_-10px_rgba(11,18,32,0.18)] text-[12px] font-semibold text-[#0B1220] max-w-[258px] overflow-hidden">
        <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate">{message || ACTION_COPY[action]}</span>
        {onSnooze && (
          <button
            type="button"
            onClick={onSnooze}
            title="Snooze automatic check-ins for 30 minutes"
            aria-label="Snooze study buddy for 30 minutes"
            className="ml-0.5 h-5 w-5 rounded-full text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <BellOff className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss study buddy"
          className="h-5 w-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      {/* Zero-box ultra-crisp floating 3D motion video character */}
      <div className="relative h-[160px] sm:h-[238px] w-[170px] sm:w-[248px] flex items-end justify-start">
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={media.poster}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            className="h-full w-auto max-w-full object-contain object-bottom"
          />
        ) : preferWebm && !videoFailed ? (
          <video
            key={`${mediaInstanceKey}-vid`}
            autoPlay
            muted
            loop
            playsInline
            poster={media.poster}
            onError={() => setFailedKey(mediaInstanceKey)}
            className="h-full w-auto max-w-full object-contain object-bottom bg-transparent"
          >
            <source src={media.webm} type='video/webm; codecs="vp9"' />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${mediaInstanceKey}-webp`}
            src={media.awebp}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.endsWith(media.fallbackPoster)) {
                target.src = media.fallbackPoster;
              }
            }}
            className="h-full w-auto max-w-full object-contain object-bottom"
          />
        )}
      </div>
    </div>
  );
}
