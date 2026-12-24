"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BellOff, Volume2, VolumeX, X } from "lucide-react";
import {
  getCachedCompanionUrl,
  warmCompanionUrl,
  withCompanionVersion,
} from "@/lib/companionPreload";
import { playWaterEnterSound, playWaterExitSound } from "@/lib/ambientAudio";
import {
  getCompanionDisplayName,
  type CompanionAction,
} from "@/lib/activity";
import type { CompanionPreference } from "@/lib/types";

export type { CompanionAction };

const ACTION_COPY: Record<CompanionAction, string> = {
  welcome: "Hey hi, you! I honestly smile the moment you open this tab.",
  focus: "Locked in looks seriously irresistible on you. Keep glowing!",
  checkin: "Just checking in on my favorite mind—still stealing my attention?",
  water: "Quick sip of water for me? I want you glowing and unstoppable.",
  celebrate: "You just made my whole day brighter—keep winning, cutie!",
  heart: "My heart does a tiny happy flip every time you hit a goal!",
  "heart-hands": "Making a little heart just for you—you deserve all the smiles!",
  kiss: "Blowing you a sweet little kiss—now go crush that next lesson!",
  cheer: "Cheering way too loud for you right now—you are magnetic!",
  jump: "Look at you go! Honestly I cannot stop grinning at your progress.",
  thinking: "Thinking about how ridiculously brilliant you are going to be!",
  search: "Tell me what catches your eye—let us explore it together!",
  create: "Building something amazing together is my favorite kind of date.",
  quiz: "Quiz time! Show them how charming a sharp mind really is.",
  certificate: "Certified superstar! Save the victory dance for right beside me.",
  thumbsup: "Effortlessly brilliant as always—you keep raising the bar!",
  coffee: "Cozy coffee break? Honestly studying feels way sweeter with you.",
  reading: "Hard at work on notes, okay mostly admiring you right now.",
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
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  onPlaybackComplete: () => void;
  onDismiss: () => void;
  onSnooze?: () => void;
}

/**
 * Transparent 3D study buddy stage rising gracefully out of a water ripple on the bottom-LEFT.
 * Plays real 3D videos full length strictly once (`loop={false}`), then melts cleanly back down.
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
  soundEnabled = true,
  onToggleSound,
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
  const soundPlayedKeyRef = useRef<string | null>(null);
  const exitSoundKeyRef = useRef<string | null>(null);
  const videoFailed = Boolean(mediaInstanceKey && failedKey === mediaInstanceKey);
  const resolvedWebmSrc = media ? getCachedCompanionUrl(media.webm) : "";
  const resolvedWebpSrc = media ? getCachedCompanionUrl(media.awebp) : "";
  const isVideoReady = Boolean(mediaInstanceKey && videoReadyKey === mediaInstanceKey);

  // Soft water-droplet plink on rise-in & ripple melt chime on exit (strictly once per clip)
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
  const buddyName = getCompanionDisplayName(gender);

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
      className={`pointer-events-none flex flex-col ${alignCol} gap-1 select-none ${
        exiting ? "animate-water-melt-out" : "animate-water-rise-in"
      }`}
    >
      {/* Crisp full-text opaque speech bubble with cute Momo / Mili badge — zero truncation */}
      <div className="pointer-events-auto relative flex items-start gap-2 pl-3 pr-2 py-2.5 rounded-2xl bg-white border border-slate-200/95 companion-bubble-shadow text-[12.5px] font-semibold leading-[1.42] text-[#0B1220] w-fit max-w-[min(calc(100vw-1.5rem),340px)]">
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                gender === "girl" || isHeartBeat ? "bg-rose-400" : "bg-indigo-500"
              }`}
              aria-hidden="true"
            />
            <span
              data-testid="companion-name-badge"
              className={`text-[10.5px] font-extrabold uppercase tracking-[0.1em] ${
                gender === "girl" || isHeartBeat ? "text-rose-500" : "text-indigo-600"
              }`}
            >
              {buddyName}
            </span>
          </div>
          <p className="whitespace-normal break-words">{message || ACTION_COPY[action]}</p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              data-testid="buddy-pill-sound-toggle"
              title={soundEnabled ? `Mute ${buddyName} sound` : `Enable ${buddyName} sound`}
              aria-label={soundEnabled ? `Mute ${buddyName} sound` : `Enable ${buddyName} sound`}
              className="h-5 w-5 rounded-full text-slate-400 hover:text-sky-600 hover:bg-sky-50 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              {soundEnabled ? (
                <Volume2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                <VolumeX className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
          )}
          {onSnooze && (
            <button
              type="button"
              onClick={onSnooze}
              title={`Snooze ${buddyName} for 60 minutes`}
              aria-label={`Snooze ${buddyName} for 60 minutes`}
              className="h-5 w-5 rounded-full text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <BellOff className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Dismiss ${buddyName}`}
            className="h-5 w-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
        {/* Crisp solid pointer tail toward the character (zero blur) */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-[6px] w-3 h-3 rotate-45 bg-white border-r border-b border-slate-200/95 ${
            align === "right" ? "right-8" : "left-10"
          }`}
        />
      </div>

      {/* Clean, razor-sharp 3D character stage — zero ripples, dots, blur, or halo smudge */}
      <div
        className={`relative ${stageHeight} w-auto max-w-[calc(100vw-2rem)] flex items-end ${stageJustify}`}
      >
        {/* Subtle elliptical ground contact shadow via radial gradient (ZERO CSS blur) */}
        <span
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(15, 23, 42, 0.2) 0%, rgba(15, 23, 42, 0.06) 52%, transparent 74%)",
          }}
          className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-[62%] h-2.5 -z-10"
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
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${mediaInstanceKey}-webp`}
            src={resolvedWebpSrc}
            alt={`${buddyName} study companion`}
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