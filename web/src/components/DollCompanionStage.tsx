"use client";

import { useEffect, useRef, useState } from "react";
import { BellOff, X } from "lucide-react";
import { getCachedCompanionUrl, warmCompanionUrl } from "@/lib/companionPreload";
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
  "heart-hands": "Sending a warm smile your way!",
  kiss: "Blowing a tiny spark — keep shining!",
  cheer: "Woohoo! So proud of you!",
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
  /** Exact full clip duration (ms) for Safari animated-webp fallback & safety guard */
  durationMs: number;
}

/**
 * Every action plays a real VP9-alpha .webm video FULL LENGTH EXACTLY ONCE (no loop, no cut-off).
 * - 9 full-length (~6.0s) real 3D character videos from `doll video/`
 * - 17 smooth 3.0s alpha 3D motion clips with live particles/props
 */
function resolveVideo(gender: "girl" | "boy", action: CompanionAction): ResolvedVideo {
  const fallbackPoster = `/companions/${gender}/poster.webp`;

  let clipName: string;
  let durationMs = 3100;

  if (gender === "girl") {
    switch (action) {
      case "welcome":
        clipName = "welcome";
        durationMs = 6050;
        break;
      case "focus":
        clipName = "focus"; // NEW 1080p 7.6s typing -> wink thumbs-up -> wave -> typing!
        durationMs = 7650;
        break;
      case "create":
        clipName = "create"; // FULL 6.02s Girl typing -> chin thinking -> smile!
        durationMs = 6050;
        break;
      case "water":
        clipName = "water"; // FULL 5.87s walk-in -> glass -> cute wink point!
        durationMs = 5900;
        break;
      case "celebrate":
        clipName = "celebrate"; // NEW 1080p 7.15s walk-in -> points -> blows pink heart!
        durationMs = 7200;
        break;
      case "checkin":
        clipName = "open-arms";
        break;
      case "heart":
        clipName = "heart-wink";
        break;
      case "heart-hands":
        clipName = "heart-wink";
        break;
      case "kiss":
        clipName = "kiss"; // FULL 6.02s pink heart shower + wink!
        durationMs = 6050;
        break;
      case "cheer":
        clipName = "open-arms";
        break;
      case "jump":
        clipName = "heart-jump";
        break;
      case "thinking":
      case "search":
        clipName = "thinking";
        break;
      case "quiz":
        clipName = "quiz";
        break;
      case "certificate":
        clipName = "certificate"; // NEW 1080p 4.0s gold diploma + sparkle burst!
        durationMs = 4050;
        break;
      case "thumbsup":
        clipName = "thumbsup"; // NEW 1080p 7.6s winking thumbs-up + golden ticks!
        durationMs = 7650;
        break;
      case "coffee":
        clipName = "coffee"; // NEW 1080p 4.0s cropped pillarbox-free cozy coffee sip!
        durationMs = 4050;
        break;
      case "reading":
        clipName = "reading";
        break;
    }
  } else {
    switch (action) {
      case "welcome":
        clipName = "welcome"; // NEW 1080p 7.75s walk-in -> wave -> fist-pump -> red heart wink!
        durationMs = 7800;
        break;
      case "focus":
        clipName = "focus"; // NEW 1080p 7.6s typing -> wink thumbs-up -> wave!
        durationMs = 7650;
        break;
      case "checkin":
        clipName = "checkin"; // FULL 6.04s smartwatch -> oh! -> wave!
        durationMs = 6080;
        break;
      case "water":
        clipName = "water"; // FULL 5.87s walk-in -> water glass -> thumbs-up wink!
        durationMs = 5900;
        break;
      case "heart":
        clipName = "celebrate"; // NEW 1080p 3.1s fist-pump -> glowing red heart wink!
        durationMs = 3150;
        break;
      case "heart-hands":
        clipName = "heart-hands"; // FULL 6.0s sitting heart hands + glowing red heart!
        durationMs = 6050;
        break;
      case "kiss":
        clipName = "flying-kiss"; // 3.0s coral hearts kiss!
        break;
      case "cheer":
        clipName = "cheer"; // FULL 6.04s walk-in wave + happy clap!
        durationMs = 6080;
        break;
      case "celebrate":
      case "certificate":
        clipName = "flying-kiss";
        break;
      case "search":
        clipName = "search"; // NEW 1080p 4.0s magnifying glass peek left/right!
        durationMs = 4050;
        break;
      case "create":
        clipName = "create"; // NEW 1080p 4.0s typing + floating pastel cubes!
        durationMs = 4050;
        break;
      case "thinking":
        clipName = "thinking"; // NEW 1080p 4.0s chin thinking -> glowing amber bulb!
        durationMs = 4050;
        break;
      case "quiz":
      case "jump":
        clipName = "quiz"; // NEW 1080p 3.45s clean single-card hop cheer!
        durationMs = 3500;
        break;
      case "thumbsup":
        clipName = "thumbsup";
        break;
      case "coffee":
        clipName = "coffee";
        break;
      case "reading":
        clipName = "reading"; // NEW 1080p 4.0s headphones + notebook nod!
        durationMs = 4050;
        break;
    }
  }

  return {
    webm: `/companions/${gender}/${clipName}.webm`,
    awebp: `/companions/${gender}/${clipName}.webp`,
    poster: `/companions/${gender}/${clipName}-poster.webp`,
    fallbackPoster,
    durationMs,
  };
}

interface DollCompanionStageProps {
  gender: Exclude<CompanionPreference, "hidden">;
  action: CompanionAction | null;
  reactionKey?: number;
  message?: string;
  visible: boolean;
  exiting?: boolean;
  onPlaybackComplete: () => void;
  onDismiss: () => void;
  onSnooze?: () => void;
}

/**
 * Sleek, compact, zero-box transparent 3D study buddy stage (bottom-left).
 * Plays the FULL clip strictly ONCE (`loop={false}`), then gently fades away on `onEnded`
 * until the next user click or scheduled reminder.
 */
export function DollCompanionStage({
  gender,
  action,
  reactionKey = 0,
  message,
  visible,
  exiting = false,
  onPlaybackComplete,
  onDismiss,
  onSnooze,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [videoReadyKey, setVideoReadyKey] = useState<string | null>(null);
  const completeFiredRef = useRef<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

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

  const media = action ? resolveVideo(gender, action) : null;
  const mediaInstanceKey = action ? `${gender}-${action}-${reactionKey}` : "";
  const videoFailed = Boolean(mediaInstanceKey && failedKey === mediaInstanceKey);
  const resolvedWebmSrc = media ? getCachedCompanionUrl(media.webm) : "";
  const resolvedWebpSrc = media ? getCachedCompanionUrl(media.awebp) : "";
  const isVideoReady = Boolean(mediaInstanceKey && videoReadyKey === mediaInstanceKey);

  // Warm any uncached clip on demand into RAM so replays start in 0ms
  useEffect(() => {
    if (!media || reducedMotion) return;
    if (preferWebm) void warmCompanionUrl(media.webm);
    else void warmCompanionUrl(media.awebp);
  }, [media, preferWebm, reducedMotion]);

  // Fallback timer ONLY for Safari animated-webp / reduced-motion / stalled stream
  useEffect(() => {
    if (!visible || !media || !mediaInstanceKey) return;
    completeFiredRef.current = null;

    const useTimerFinish = reducedMotion || !preferWebm || videoFailed;
    const waitMs = useTimerFinish ? media.durationMs + 250 : Math.max(media.durationMs + 4500, 12000);

    const guard = setTimeout(() => {
      if (completeFiredRef.current === mediaInstanceKey) return;
      completeFiredRef.current = mediaInstanceKey;
      onPlaybackComplete();
    }, waitMs);

    return () => clearTimeout(guard);
  }, [visible, media, mediaInstanceKey, reducedMotion, preferWebm, videoFailed, onPlaybackComplete]);

  // Ensure a fresh replay starts cleanly from 0.0s every time reactionKey bumps
  useEffect(() => {
    if (!visible || !preferWebm || videoFailed || reducedMotion) return;
    const el = videoRef.current;
    if (!el) return;
    try {
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {
      // Ignore autoplay interruptions
    }
  }, [visible, mediaInstanceKey, preferWebm, videoFailed, reducedMotion]);

  if (!visible || !action || !media) return null;

  const handleEnded = () => {
    if (completeFiredRef.current === mediaInstanceKey) return;
    completeFiredRef.current = mediaInstanceKey;
    onPlaybackComplete();
  };

  return (
    <div
      key={mediaInstanceKey}
      data-testid="doll-companion-stage"
      data-companion-gender={gender}
      data-companion-action={action}
      data-companion-loop="false"
      data-companion-exiting={exiting ? "true" : "false"}
      aria-live="polite"
      className={`pointer-events-none flex flex-col items-start gap-1 select-none transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${
        exiting ? "opacity-0 translate-y-2 scale-[0.96]" : "animate-companion-pop opacity-100"
      }`}
    >
      {/* Crisp minimal whisper bubble */}
      <div className="pointer-events-auto flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white/98 border border-slate-200/95 shadow-[0_10px_26px_-10px_rgba(11,18,32,0.16)] text-[11.5px] font-semibold text-[#0B1220] max-w-[244px] overflow-hidden">
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            action === "kiss" || action === "heart" || action === "heart-hands" || action === "celebrate"
              ? "bg-rose-400"
              : "bg-orange-500"
          }`}
          aria-hidden="true"
        />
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

      {/* Sleek, smaller, softly grounded transparent 3D character — plays ONCE cleanly */}
      <div className="relative h-[136px] sm:h-[184px] w-[148px] sm:w-[198px] flex items-end justify-start">
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={media.poster}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            className="h-full w-auto max-w-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(11,18,32,0.08)]"
          />
        ) : preferWebm && !videoFailed ? (
          <>
            {!isVideoReady && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={media.poster}
                alt=""
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-full w-auto max-w-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(11,18,32,0.08)]"
              />
            )}
            <video
              ref={videoRef}
              key={`${mediaInstanceKey}-vid`}
              src={resolvedWebmSrc}
              autoPlay
              muted
              loop={false}
              playsInline
              preload="auto"
              onCanPlay={() => setVideoReadyKey(mediaInstanceKey)}
              onEnded={handleEnded}
              onError={() => setFailedKey(mediaInstanceKey)}
              className={`h-full w-auto max-w-full object-contain object-bottom bg-transparent drop-shadow-[0_10px_18px_rgba(11,18,32,0.08)] transition-opacity duration-150 ${
                isVideoReady ? "opacity-100" : "opacity-0"
              }`}
            />
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${mediaInstanceKey}-webp`}
            src={resolvedWebpSrc}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            onError={(e) => {
              const target = e.currentTarget;
              if (!target.src.endsWith(media.fallbackPoster)) {
                target.src = media.fallbackPoster;
              }
            }}
            className="h-full w-auto max-w-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(11,18,32,0.08)]"
          />
        )}
      </div>
    </div>
  );
}
