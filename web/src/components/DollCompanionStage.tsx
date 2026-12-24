"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  water: "Hydration check: drink water",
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
 * 100% real 3D AI character videos ONLY (zero synthetic static-image loops).
 * - Boy: 12 real videos (7 new 1080p + 5 full-length originals)
 * - Girl: 9 real 1080p videos (5 new 1080p + 4 full-length originals)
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
        clipName = "focus";
        durationMs = 7700;
        break;
      case "create":
      case "thinking":
      case "search":
      case "reading":
        clipName = "create";
        durationMs = 6050;
        break;
      case "water":
        clipName = "water";
        durationMs = 5900;
        break;
      case "celebrate":
      case "jump":
        clipName = "celebrate";
        durationMs = 7200;
        break;
      case "kiss":
      case "heart":
      case "heart-hands":
      case "cheer":
        clipName = "kiss";
        durationMs = 6050;
        break;
      case "certificate":
        clipName = "certificate";
        durationMs = 4050;
        break;
      case "thumbsup":
      case "quiz":
        clipName = "thumbsup";
        durationMs = 7700;
        break;
      case "coffee":
        clipName = "coffee";
        durationMs = 4050;
        break;
    }
  } else {
    switch (action) {
      case "welcome":
        clipName = "welcome";
        durationMs = 7850;
        break;
      case "focus":
      case "thumbsup":
        clipName = "focus";
        durationMs = 7650;
        break;
      case "checkin":
        clipName = "checkin";
        durationMs = 6080;
        break;
      case "water":
        clipName = "water";
        durationMs = 5900;
        break;
      case "celebrate":
      case "heart":
      case "kiss":
      case "certificate":
        clipName = "celebrate";
        durationMs = 3250;
        break;
      case "heart-hands":
        clipName = "heart-hands";
        durationMs = 6050;
        break;
      case "cheer":
        clipName = "cheer";
        durationMs = 6080;
        break;
      case "search":
        clipName = "search";
        durationMs = 4050;
        break;
      case "create":
        clipName = "create";
        durationMs = 4050;
        break;
      case "thinking":
        clipName = "thinking";
        durationMs = 4050;
        break;
      case "quiz":
      case "jump":
        clipName = "quiz";
        durationMs = 3550;
        break;
      case "reading":
      case "coffee":
        clipName = "reading";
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
  align?: "left" | "right";
  compact?: boolean;
  onPlaybackComplete: () => void;
  onDismiss: () => void;
  onSnooze?: () => void;
}

/**
 * Transparent 3D study buddy stage perched cleanly on top of the Focus Timer.
 * Plays real 3D videos full length strictly once (`loop={false}`), then gently fades away.
 */
export function DollCompanionStage({
  gender,
  action,
  reactionKey = 0,
  message,
  visible,
  exiting = false,
  align = "right",
  compact = false,
  onPlaybackComplete,
  onDismiss,
  onSnooze,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [videoReadyKey, setVideoReadyKey] = useState<string | null>(null);
  const completeFiredRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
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

  const media = useMemo(
    () => (action ? resolveVideo(gender, action) : null),
    [gender, action]
  );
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
    startedAtRef.current = Date.now();

    const useTimerFinish = reducedMotion || !preferWebm || videoFailed;
    const waitMs = useTimerFinish
      ? media.durationMs + 250
      : Math.max(media.durationMs + 3200, 10500);

    const guard = setTimeout(() => {
      if (completeFiredRef.current === mediaInstanceKey) return;
      completeFiredRef.current = mediaInstanceKey;
      onPlaybackComplete();
    }, waitMs);

    return () => clearTimeout(guard);
  }, [visible, media, mediaInstanceKey, reducedMotion, preferWebm, videoFailed, onPlaybackComplete]);

  // Play cleanly & recover smoothly if the browser tab is backgrounded mid-clip
  useEffect(() => {
    if (!visible || !media || !preferWebm || videoFailed || reducedMotion) return;
    const el = videoRef.current;
    if (!el) return;

    const tryPlay = () => {
      try {
        const p = el.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {
        // Ignore autoplay interruptions
      }
    };

    try {
      el.currentTime = 0;
    } catch {
      // Ready state may not allow seeking yet
    }
    tryPlay();

    const onVisChange = () => {
      if (document.visibilityState !== "visible") return;
      if (completeFiredRef.current === mediaInstanceKey) return;
      const elapsed = Date.now() - startedAtRef.current;
      if (el.ended || elapsed > media.durationMs + 1600) {
        completeFiredRef.current = mediaInstanceKey;
        onPlaybackComplete();
        return;
      }
      if (el.paused) tryPlay();
    };

    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, [visible, media, mediaInstanceKey, preferWebm, videoFailed, reducedMotion, onPlaybackComplete]);

  if (!visible || !action || !media) return null;

  const markReady = () => setVideoReadyKey(mediaInstanceKey);
  const handleEnded = () => {
    if (completeFiredRef.current === mediaInstanceKey) return;
    completeFiredRef.current = mediaInstanceKey;
    onPlaybackComplete();
  };

  const isHeartBeat =
    action === "kiss" ||
    action === "heart" ||
    action === "heart-hands" ||
    action === "celebrate";

  const alignCol = align === "right" ? "items-end" : "items-start";
  const stageJustify = align === "right" ? "justify-end" : "justify-start";
  const stageHeight = compact ? "h-26 sm:h-33" : "h-34 sm:h-45";

  return (
    <div
      key={mediaInstanceKey}
      data-testid="doll-companion-stage"
      data-companion-gender={gender}
      data-companion-action={action}
      data-companion-loop="false"
      data-companion-exiting={exiting ? "true" : "false"}
      aria-live="polite"
      className={`pointer-events-none flex flex-col ${alignCol} gap-1 select-none transition-[opacity,transform] duration-300 ease-(--ease-out) ${
        exiting ? "opacity-0 translate-y-2 scale-[0.96]" : "animate-companion-pop opacity-100"
      }`}
    >
      {/* Crisp opaque whisper pill — zero bleed, zero overflow */}
      <div className="pointer-events-auto flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-slate-200/90 companion-bubble-shadow text-xs font-semibold text-[#0B1220] max-w-60 sm:max-w-72 overflow-hidden">
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
            isHeartBeat ? "bg-rose-400" : "bg-orange-500"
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

      {/* Spatial 3D stage with soft grounded contact shadow & feathered ambient halo */}
      <div
        className={`relative ${stageHeight} w-auto max-w-[calc(100vw-2rem)] flex items-end ${stageJustify}`}
      >
        {/* Subtle ambient 3D light cushion separating character smoothly from busy page text */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[82%] rounded-full bg-radial from-white/75 via-white/35 to-transparent blur-md -z-10"
        />
        {/* Grounded elliptical 3D contact shadow disc beneath sneakers / laptop */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[62%] h-3 rounded-full bg-radial from-slate-900/22 via-slate-900/10 to-transparent blur-[3px] -z-10"
        />

        <div className="relative h-full w-auto flex items-end companion-shadow">
        {reducedMotion ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={media.poster}
            alt={`${gender === "girl" ? "Girl" : "Boy"} study buddy`}
            className="h-full w-auto max-w-full object-contain object-bottom"
          />
        ) : preferWebm && !videoFailed ? (
          <>
            {!isVideoReady && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={media.poster}
                alt=""
                aria-hidden="true"
                className="h-full w-auto max-w-full object-contain object-bottom"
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
              disablePictureInPicture
              preload="auto"
              onLoadedData={markReady}
              onCanPlay={markReady}
              onPlaying={markReady}
              onTimeUpdate={markReady}
              onEnded={handleEnded}
              onStalled={() => {
                const el = videoRef.current;
                if (el && el.paused && !el.ended) {
                  el.play().catch(() => {});
                }
              }}
              onError={() => setFailedKey(mediaInstanceKey)}
              className={`h-full w-auto max-w-full object-contain object-bottom transition-opacity duration-150 ${
                isVideoReady ? "opacity-100" : "opacity-0 absolute inset-y-0 right-0 pointer-events-none"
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
            className="h-full w-auto max-w-full object-contain object-bottom"
          />
        )}
        </div>
      </div>
    </div>
  );
}