"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import {
  getCachedCompanionUrl,
  warmCompanionUrl,
  withCompanionVersion,
} from "@/lib/companionPreload";
import { playWaterEnterSound, playWaterExitSound } from "@/lib/ambientAudio";
import {
  pickFreshCompanionLine,
  pickReactionComeback,
} from "@/lib/companionLines";
import {
  getCompanionDisplayName,
  type CompanionAction,
} from "@/lib/activity";
import type { CompanionPreference, LearnerGender } from "@/lib/types";

export type { CompanionAction };

interface ResolvedVideo {
  webm: string;
  awebp: string;
  poster: string;
  fallbackPoster: string;
  durationMs: number;
}

/**
 * 100% real 3D AI character videos (720px Retina VFX alpha-unmixed VP9).
 * Plays strictly once (`loop={false}`), then melts cleanly back down.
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
        clipName = "create";
        durationMs = 6050;
        break;
      case "search":
        clipName = "search";
        durationMs = 4050;
        break;
      case "reading":
        clipName = "reading";
        durationMs = 4050;
        break;
      case "thinking":
        clipName = "thinking";
        durationMs = 4050;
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
      case "angry":
        clipName = "angry";
        durationMs = 4050;
        break;
      case "missyou":
        clipName = "missyou";
        durationMs = 4050;
        break;
    }
  } else {
    switch (action) {
      case "welcome":
        clipName = "welcome";
        durationMs = 5250;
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
        clipName = "celebrate";
        durationMs = 3250;
        break;
      case "certificate":
        clipName = "certificate";
        durationMs = 4050;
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
      case "angry":
        clipName = "angry";
        durationMs = 4050;
        break;
      case "missyou":
        clipName = "missyou";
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
  userGender?: LearnerGender;
  action: CompanionAction | null;
  reactionKey?: number;
  message?: string;
  visible: boolean;
  exiting?: boolean;
  align?: "left" | "right";
  compact?: boolean;
  soundEnabled?: boolean;
  onPlaybackComplete: () => void;
  onDismiss: () => void;
}

/**
 * Ultra-crisp 720p Retina 3D study buddy stage (bottom-LEFT).
 * Clean flirting bubble: NO mute or snooze clutter inside the bubble (both stay in Settings),
 * short witty text, subtle `♡` tap comeback, and razor-sharp zero-blur playback.
 */
export function DollCompanionStage({
  gender,
  userGender = "neutral",
  action,
  reactionKey = 0,
  message,
  visible,
  exiting = false,
  align = "right",
  compact = false,
  soundEnabled = true,
  onPlaybackComplete,
  onDismiss,
}: DollCompanionStageProps) {
  const [preferWebm, setPreferWebm] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [videoReadyKey, setVideoReadyKey] = useState<string | null>(null);
  const [webpReadyKey, setWebpReadyKey] = useState<string | null>(null);
  const [heartOverride, setHeartOverride] = useState<{ key: string; text: string } | null>(null);
  const [heartPop, setHeartPop] = useState(false);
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
  const defaultLine = useMemo(
    () =>
      action
        ? message || pickFreshCompanionLine(gender, action, undefined, undefined, userGender)
        : "",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gender, userGender, action, message, reactionKey]
  );
  const displayLine =
    heartOverride && heartOverride.key === mediaInstanceKey
      ? heartOverride.text
      : defaultLine;

  const soundPlayedKeyRef = useRef<string | null>(null);
  const exitSoundKeyRef = useRef<string | null>(null);
  const videoFailed = Boolean(mediaInstanceKey && failedKey === mediaInstanceKey);
  const resolvedWebmSrc = media ? getCachedCompanionUrl(media.webm) : "";
  const resolvedWebpSrc = media ? getCachedCompanionUrl(media.awebp) : "";
  const isVideoReady = Boolean(mediaInstanceKey && videoReadyKey === mediaInstanceKey);
  const isWebpReady = Boolean(mediaInstanceKey && webpReadyKey === mediaInstanceKey);

  // Soft sound effect (controlled exclusively from Dashboard -> Settings -> Momo & Mili)
  useEffect(() => {
    if (!visible || !mediaInstanceKey || !soundEnabled || reducedMotion) return;
    if (soundPlayedKeyRef.current !== mediaInstanceKey) {
      soundPlayedKeyRef.current = mediaInstanceKey;
      playWaterEnterSound();
    }
  }, [visible, mediaInstanceKey, soundEnabled, reducedMotion]);

  useEffect(() => {
    if (!exiting || !mediaInstanceKey || !soundEnabled || reducedMotion) return;
    if (exitSoundKeyRef.current !== mediaInstanceKey) {
      exitSoundKeyRef.current = mediaInstanceKey;
      playWaterExitSound();
    }
  }, [exiting, mediaInstanceKey, soundEnabled, reducedMotion]);

  useEffect(() => {
    if (!media || reducedMotion) return;
    if (preferWebm) void warmCompanionUrl(media.webm);
    else void warmCompanionUrl(media.awebp);
  }, [media, preferWebm, reducedMotion]);

  useEffect(() => {
    if (!visible || !media || !mediaInstanceKey) return;
    completeFiredRef.current = null;
    startedAtRef.current = Date.now();

    const isWebpFallbackMode = !reducedMotion && (!preferWebm || videoFailed);
    if (isWebpFallbackMode && !isWebpReady) {
      // Wait for animated .webp onLoad before starting playback timer; safety cap 15s on stall
      const loadTimeout = setTimeout(() => {
        if (completeFiredRef.current === mediaInstanceKey) return;
        completeFiredRef.current = mediaInstanceKey;
        onPlaybackComplete();
      }, Math.max(media.durationMs + 8000, 15000));
      return () => clearTimeout(loadTimeout);
    }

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
  }, [
    visible,
    media,
    mediaInstanceKey,
    reducedMotion,
    preferWebm,
    videoFailed,
    isWebpReady,
    onPlaybackComplete,
  ]);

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

  const handleHeartTap = () => {
    const nextText = pickReactionComeback(
      gender,
      heartOverride?.key === mediaInstanceKey ? heartOverride.text : undefined,
      action ?? undefined,
      userGender
    );
    setHeartOverride({ key: mediaInstanceKey, text: nextText });
    setHeartPop(true);
    setTimeout(() => setHeartPop(false), 320);
  };

  const isHeartBeat =
    action === "kiss" ||
    action === "heart" ||
    action === "heart-hands" ||
    action === "celebrate";
  const isAngryMood = action === "angry";
  const isMissYouMood = action === "missyou";
  const badgeDotClass = isAngryMood
    ? "bg-orange-500"
    : isMissYouMood
    ? "bg-sky-500"
    : gender === "girl" || isHeartBeat
    ? "bg-rose-400"
    : "bg-indigo-500";
  const badgeTextClass = isAngryMood
    ? "text-orange-600"
    : isMissYouMood
    ? "text-sky-600"
    : gender === "girl" || isHeartBeat
    ? "text-rose-500"
    : "text-indigo-600";

  const alignCol = align === "right" ? "items-end" : "items-start";
  const stageJustify = align === "right" ? "justify-end" : "justify-start";
  const stageHeight = compact ? "h-28 sm:h-36" : "h-36 sm:h-48";
  const buddyName = getCompanionDisplayName(gender);
  const reacted = heartOverride?.key === mediaInstanceKey;

  return (
    <div
      key={mediaInstanceKey}
      data-testid="doll-companion-stage"
      data-companion-name={buddyName}
      data-companion-gender={gender}
      data-companion-action={action}
      data-companion-loop="false"
      data-companion-exiting={exiting ? "true" : "false"}
      aria-live="polite"
      className={`pointer-events-none flex flex-col ${alignCol} gap-1.5 select-none ${
        exiting ? "animate-water-melt-out" : "animate-water-rise-in"
      }`}
    >
      {/* Pure, uncluttered flirting bubble — zero Mute/Snooze icons inside */}
      <div className="pointer-events-auto relative flex items-center gap-2 pl-3 pr-1.5 py-2 rounded-2xl bg-white border border-slate-200/95 companion-bubble-shadow text-[12.5px] font-semibold leading-[1.35] text-[#0B1220] w-fit max-w-[min(calc(100vw-1.5rem),288px)]">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${badgeDotClass}`}
              aria-hidden="true"
            />
            <span
              data-testid="companion-name-badge"
              className={`text-[10px] font-extrabold uppercase tracking-[0.12em] ${badgeTextClass}`}
            >
              {buddyName}
            </span>
          </div>
          <p data-testid="companion-bubble-text" className="whitespace-normal break-words">
            {displayLine}
          </p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleHeartTap}
            data-testid="companion-heart-btn"
            aria-label={`Send heart to ${buddyName}`}
            className={`h-6 w-6 rounded-full inline-flex items-center justify-center cursor-pointer transition-transform duration-150 ${
              heartPop ? "scale-125" : "active:scale-90"
            } ${
              reacted
                ? "bg-rose-50 text-rose-500"
                : "text-rose-400 hover:bg-rose-50 hover:text-rose-500"
            }`}
          >
            <Heart
              className="w-3.5 h-3.5"
              fill={reacted ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={onDismiss}
            data-testid="companion-dismiss-btn"
            aria-label={`Dismiss ${buddyName}`}
            className="h-5 w-5 rounded-full text-slate-300 hover:text-slate-600 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        {/* Crisp solid pointer tail toward character (zero blur) */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-[6px] w-3 h-3 rotate-45 bg-white border-r border-b border-slate-200/95 ${
            align === "right" ? "right-8" : "left-10"
          }`}
        />
      </div>

      {/* Razor-sharp 720p Retina 3D character stage — zero filter, blur, or upscaling */}
      <div
        className={`relative ${stageHeight} w-auto max-w-[calc(100vw-2rem)] flex items-end ${stageJustify}`}
      >
        <span
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(15, 23, 42, 0.2) 0%, rgba(15, 23, 42, 0.05) 54%, transparent 74%)",
          }}
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[60%] h-2.5 -z-10"
        />

        <div className="relative h-full w-auto flex items-end transform-gpu">
          {reducedMotion ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.poster}
              alt={`${buddyName} study companion`}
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
                className={`h-full w-auto max-w-full object-contain object-bottom ${
                  isVideoReady
                    ? "opacity-100"
                    : `opacity-0 absolute inset-y-0 ${align === "right" ? "right-0" : "left-0"} pointer-events-none`
                }`}
              />
            </>
          ) : (
            <>
              {!isWebpReady && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={media.poster}
                  alt=""
                  aria-hidden="true"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.src.endsWith(media.fallbackPoster)) {
                      target.src = media.fallbackPoster;
                    }
                  }}
                  className="h-full w-auto max-w-full object-contain object-bottom"
                />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`${mediaInstanceKey}-webp`}
                src={resolvedWebpSrc}
                alt={`${buddyName} study companion`}
                onLoad={() => setWebpReadyKey(mediaInstanceKey)}
                onError={(e) => {
                  const target = e.currentTarget;
                  if (!target.src.endsWith(media.fallbackPoster)) {
                    target.src = media.fallbackPoster;
                  }
                  setWebpReadyKey(mediaInstanceKey);
                }}
                className={`h-full w-auto max-w-full object-contain object-bottom ${
                  isWebpReady
                    ? "opacity-100"
                    : `opacity-0 absolute inset-y-0 ${align === "right" ? "right-0" : "left-0"} pointer-events-none`
                }`}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
