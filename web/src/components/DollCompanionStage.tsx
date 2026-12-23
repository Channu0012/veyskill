"use client";

import { useEffect, useRef, useState } from "react";
import { BellOff, X } from "lucide-react";
import {
  getCachedCompanionUrl,
  warmCompanionUrl,
  withCompanionVersion,
} from "@/lib/companionPreload";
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
  durationMs: number;
}

/**
 * 100% real 3D AI character videos ONLY (zero synthetic static-image loops!).
 * - Boy: 12 real videos (7 new 1080p + 5 full-length originals)
 * - Girl: 9 real 1080p videos (5 new 1080p + 4 full-length originals)
 * All URLs carry `?v=10` cache-busting so browsers never play stale cached files.
 */
function resolveVideo(gender: "girl" | "boy", action: CompanionAction): ResolvedVideo {
  const fallbackPoster = withCompanionVersion(`/companions/${gender}/poster.webp`);

  let clipName: string;
  let durationMs = 6050;

  if (gender === "girl") {
    switch (action) {
      case "welcome":
      case "checkin":
        clipName = "welcome";
        durationMs = 6050;
        break;
      case "focus":
        clipName = "focus"; // 7.67s typing -> wink thumbs-up -> wave
        durationMs = 7700;
        break;
      case "create":
      case "thinking":
      case "search":
      case "reading":
        clipName = "create"; // 6.02s typing -> hand-on-chin thinking -> smile
        durationMs = 6050;
        break;
      case "water":
        clipName = "water"; // 5.87s walk-in -> water glass -> wink point
        durationMs = 5900;
        break;
      case "celebrate":
      case "jump":
        clipName = "celebrate"; // 7.17s walk-in -> encourages -> blows pink heart
        durationMs = 7200;
        break;
      case "kiss":
      case "heart":
      case "heart-hands":
      case "cheer":
        clipName = "kiss"; // 6.02s pink heart shower + wink
        durationMs = 6050;
        break;
      case "certificate":
        clipName = "certificate"; // 4.00s gold diploma + sparkle swirl
        durationMs = 4050;
        break;
      case "thumbsup":
      case "quiz":
        clipName = "thumbsup"; // 7.67s laptop wink thumbs-up
        durationMs = 7700;
        break;
      case "coffee":
        clipName = "coffee"; // 4.00s cozy coffee sip
        durationMs = 4050;
        break;
    }
  } else {
    switch (action) {
      case "welcome":
        clipName = "welcome"; // 7.80s walk-in -> wave -> fist-pump -> red heart wink
        durationMs = 7850;
        break;
      case "focus":
      case "thumbsup":
        clipName = "focus"; // 7.60s typing -> wink thumbs-up -> wave
        durationMs = 7650;
        break;
      case "checkin":
        clipName = "checkin"; // 6.04s smartwatch check -> wave
        durationMs = 6080;
        break;
      case "water":
        clipName = "water"; // 5.87s walk-in -> glass -> thumbs-up wink
        durationMs = 5900;
        break;
      case "celebrate":
      case "heart":
      case "kiss":
      case "certificate":
        clipName = "celebrate"; // 3.20s fist-pump -> glowing red heart wink
        durationMs = 3250;
        break;
      case "heart-hands":
        clipName = "heart-hands"; // 6.00s sitting heart hands + glowing red heart
        durationMs = 6050;
        break;
      case "cheer":
        clipName = "cheer"; // 6.04s walk-in wave + happy clap
        durationMs = 6080;
        break;
      case "search":
        clipName = "search"; // 4.00s magnifying glass peek left/right
        durationMs = 4050;
        break;
      case "create":
        clipName = "create"; // 4.00s typing + floating pastel cubes
        durationMs = 4050;
        break;
      case "thinking":
        clipName = "thinking"; // 4.00s chin thinking -> glowing lightbulb
        durationMs = 4050;
        break;
      case "quiz":
      case "jump":
        clipName = "quiz"; // 3.50s clean single-card hop cheer
        durationMs = 3550;
        break;
      case "reading":
      case "coffee":
        clipName = "reading"; // 4.00s headphones + notebook nod
        durationMs = 4050;
        break;
    }
  }

  return {
    webm: withCompanionVersion(`/companions/${gender}/${clipName}.webm`),
    awebp: withCompanionVersion(`/companions/${gender}/${clipName}.webp`),
    poster: withCompanionVersion(`/companions/${gender}/${clipName}-poster.webp`),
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
 * Plays real 3D videos FULL LENGTH strictly ONCE (`loop={false}`), then gently fades away.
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

  useEffect(() => {
    if (!media || reducedMotion) return;
    if (preferWebm) void warmCompanionUrl(media.webm);
    else void warmCompanionUrl(media.awebp);
  }, [media, preferWebm, reducedMotion]);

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

  const markReady = () => setVideoReadyKey(mediaInstanceKey);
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

      {/* Sleek, softly grounded transparent 3D video character — plays ONCE cleanly */}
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
              onLoadedData={markReady}
              onCanPlay={markReady}
              onPlaying={markReady}
              onEnded={handleEnded}
              onError={() => setFailedKey(mediaInstanceKey)}
              className={`h-full w-auto max-w-full object-contain object-bottom bg-transparent drop-shadow-[0_10px_18px_rgba(11,18,32,0.08)] transition-opacity duration-100 ${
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
