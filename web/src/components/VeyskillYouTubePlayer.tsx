"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  Loader2,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import type { Lesson } from "@/lib/types";

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  setVolume?: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      host?: string;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: (event: { target: YTPlayerInstance; data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const ytReadyCallbacks: Array<{ onReady: () => void; onError?: () => void }> = [];
let ytScriptRequested = false;

function ensureYouTubeIframeApi(onReady: () => void, onError?: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (window.YT?.Player) {
    onReady();
    return () => {};
  }
  const entry = { onReady, onError };
  ytReadyCallbacks.push(entry);
  if (!ytScriptRequested) {
    ytScriptRequested = true;
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      while (ytReadyCallbacks.length > 0) {
        const cb = ytReadyCallbacks.shift();
        cb?.onReady();
      }
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    tag.onerror = () => {
      ytScriptRequested = false;
      tag.remove();
      while (ytReadyCallbacks.length > 0) {
        const cb = ytReadyCallbacks.shift();
        cb?.onError?.();
      }
    };
    document.head.appendChild(tag);
  }
  return () => {
    const idx = ytReadyCallbacks.indexOf(entry);
    if (idx !== -1) ytReadyCallbacks.splice(idx, 1);
  };
}

export interface PlayerNextStep {
  kind: "lesson" | "assessment" | "certificate";
  title: string;
  subtitle?: string;
}

interface VeyskillYouTubePlayerProps {
  lesson: Lesson;
  nextStep: PlayerNextStep | null;
  seekRequest: { seconds: number; nonce: number } | null;
  playbackTimeRef?: React.MutableRefObject<number>;
  darkSurface?: boolean;
  onLessonFinished: (lessonId: string) => void;
  onAdvanceNext: () => void;
}

type StreamPhase = "connecting" | "buffering" | "ready" | "slow_retry" | "embed_error";

function getYoutubeErrorDetails(code: number | null): {
  title: string;
  description: string;
} {
  if (code === 101 || code === 150) {
    return {
      title: "Creator disabled embedded playback for this video",
      description:
        "This YouTube video cannot play inside third-party embeds. Watch it directly on YouTube, then return here to mark your lesson complete.",
    };
  }
  if (code === 100) {
    return {
      title: "This YouTube video is unavailable",
      description:
        "The video may have been removed or set to private by the creator. Check the original link on YouTube.",
    };
  }
  return {
    title: "Video stream could not be loaded",
    description:
      "Retry loading the player or open the lesson directly on YouTube.",
  };
}

export function VeyskillYouTubePlayer({
  lesson,
  nextStep,
  seekRequest,
  playbackTimeRef,
  darkSurface = false,
  onLessonFinished,
  onAdvanceNext,
}: VeyskillYouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const endedGuardRef = useRef<boolean>(false);
  const hasPlayedRef = useRef<boolean>(false);

  const [streamPhase, setStreamPhase] = useState<StreamPhase>("connecting");
  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [pausedOverlay, setPausedOverlay] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [finishedFinal, setFinishedFinal] = useState(false);

  const onLessonFinishedRef = useRef(onLessonFinished);
  const onAdvanceNextRef = useRef(onAdvanceNext);
  const nextStepRef = useRef(nextStep);

  useEffect(() => {
    onLessonFinishedRef.current = onLessonFinished;
    onAdvanceNextRef.current = onAdvanceNext;
    nextStepRef.current = nextStep;
  }, [onLessonFinished, onAdvanceNext, nextStep]);

  const startSec = lesson.startSeconds ?? 0;
  const endSec = lesson.endSeconds;

  useEffect(() => {
    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let autoplayTimer: ReturnType<typeof setTimeout> | null = null;
    let slowWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
    endedGuardRef.current = false;
    hasPlayedRef.current = false;

    const resetOverlayTimer = setTimeout(() => {
      if (!active) return;
      setStreamPhase("connecting");
      setEmbedErrorCode(null);
      setCountdownSeconds(null);
      setFinishedFinal(false);
      setPausedOverlay(false);
    }, 0);

    slowWatchdogTimer = setTimeout(() => {
      if (!active) return;
      setStreamPhase((prev) => (prev === "connecting" ? "slow_retry" : prev));
    }, 9500);

    const triggerEndOverlay = () => {
      if (!active || endedGuardRef.current) return;
      endedGuardRef.current = true;
      setPausedOverlay(false);
      try {
        playerRef.current?.pauseVideo();
      } catch {}
      onLessonFinishedRef.current(lesson.id);
      if (nextStepRef.current) {
        setCountdownSeconds(3);
      } else {
        setFinishedFinal(true);
      }
    };

    const startProgressMonitor = (target: YTPlayerInstance) => {
      if (pollTimer !== null) return;
      pollTimer = setInterval(() => {
        if (!active || endedGuardRef.current) return;
        try {
          const current = target.getCurrentTime();
          if (playbackTimeRef) {
            playbackTimeRef.current = Number.isFinite(current) ? current : 0;
          }
          if (typeof endSec === "number" && endSec > startSec) {
            // Stop cleanly before chapter cut so YouTube never shows unrelated cards
            if (current >= endSec - 0.5) {
              triggerEndOverlay();
            }
          } else {
            // Stop cleanly 1.2s before native YouTube end so end-screen recommendations never flash
            const total = target.getDuration();
            if (total > 20 && current >= total - 1.2) {
              triggerEndOverlay();
            }
          }
        } catch {}
      }, 250);
    };

    const cancelApiWait = ensureYouTubeIframeApi(
      () => {
        if (!active || !containerRef.current || !window.YT?.Player) return;

        containerRef.current.innerHTML = "";
        const mountNode = document.createElement("div");
        mountNode.style.width = "100%";
        mountNode.style.height = "100%";
        containerRef.current.appendChild(mountNode);

        const player = new window.YT.Player(mountNode, {
          host: "https://www.youtube-nocookie.com",
          videoId: lesson.youtubeId,
          playerVars: {
            autoplay: 1,
            start: startSec,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            cc_load_policy: 0,
            playsinline: 1,
            controls: 1,
            enablejsapi: 1,
            origin: typeof window !== "undefined" ? window.location.origin : "",
          },
          events: {
            onReady: (ev) => {
              if (!active) return;
              if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
              setStreamPhase("buffering");
              try {
                if (startSec > 0) ev.target.seekTo(startSec, true);
                ev.target.unMute();
                ev.target.setVolume?.(100);
                ev.target.playVideo();
              } catch {}

              autoplayTimer = setTimeout(() => {
                if (!active) return;
                try {
                  const state = ev.target.getPlayerState();
                  if (state === 1) {
                    hasPlayedRef.current = true;
                  }
                  setStreamPhase((prev) => (prev === "embed_error" ? prev : "ready"));
                  startProgressMonitor(ev.target);
                } catch {
                  setStreamPhase((prev) => (prev === "embed_error" ? prev : "ready"));
                }
              }, 900);
            },
            onStateChange: (ev) => {
              if (!active) return;
              if (ev.data === 3) {
                setStreamPhase("buffering");
                setPausedOverlay(false);
              } else if (ev.data === 1) {
                hasPlayedRef.current = true;
                setStreamPhase("ready");
                setPausedOverlay(false);
                startProgressMonitor(ev.target);
              } else if (ev.data === 2) {
                setStreamPhase("ready");
                // Show calm Veyskill Resume HUD so YouTube's paused "More videos" shelf doesn't dominate
                if (hasPlayedRef.current && !endedGuardRef.current) {
                  setPausedOverlay(true);
                }
              } else if (ev.data === 0) {
                triggerEndOverlay();
              }
            },
            onError: (ev) => {
              if (!active) return;
              if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
              if (autoplayTimer) clearTimeout(autoplayTimer);
              if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
              }
              setPausedOverlay(false);
              setEmbedErrorCode(typeof ev?.data === "number" ? ev.data : null);
              setStreamPhase("embed_error");
            },
          },
        });

        playerRef.current = player;
      },
      () => {
        if (!active) return;
        if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
        setStreamPhase("slow_retry");
      }
    );

    return () => {
      active = false;
      cancelApiWait();
      clearTimeout(resetOverlayTimer);
      if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
      if (autoplayTimer) clearTimeout(autoplayTimer);
      if (pollTimer) clearInterval(pollTimer);
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
    };
  }, [lesson.id, lesson.youtubeId, startSec, endSec, reloadNonce, playbackTimeRef]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current) return;
    const seekUiTimer = setTimeout(() => {
      setStreamPhase("buffering");
      setPausedOverlay(false);
      setCountdownSeconds(null);
      setFinishedFinal(false);
    }, 0);
    try {
      endedGuardRef.current = false;
      playerRef.current.seekTo(seekRequest.seconds, true);
      playerRef.current.playVideo();
    } catch {}
    return () => clearTimeout(seekUiTimer);
  }, [seekRequest]);

  useEffect(() => {
    if (countdownSeconds === null) return;
    if (countdownSeconds <= 0) {
      const doneTick = setTimeout(() => {
        setCountdownSeconds(null);
        onAdvanceNextRef.current();
      }, 120);
      return () => clearTimeout(doneTick);
    }

    const tick = setTimeout(() => {
      setCountdownSeconds((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => clearTimeout(tick);
  }, [countdownSeconds]);

  const handleResume = () => {
    setPausedOverlay(false);
    try {
      playerRef.current?.unMute();
      playerRef.current?.playVideo();
    } catch {}
  };

  const handleReplayCurrent = () => {
    setCountdownSeconds(null);
    setFinishedFinal(false);
    setPausedOverlay(false);
    endedGuardRef.current = false;
    try {
      playerRef.current?.seekTo(startSec, true);
      playerRef.current?.playVideo();
    } catch {}
  };

  const strokeDash = 2 * Math.PI * 26;
  const ringProgress =
    countdownSeconds !== null ? strokeDash * ((3 - countdownSeconds) / 3) : 0;
  const youtubeWatchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(lesson.youtubeId)}${
    startSec > 0 ? `&t=${Math.floor(startSec)}s` : ""
  }`;
  const embedErrorCopy = getYoutubeErrorDetails(embedErrorCode);

  return (
    <div className="relative rounded-[20px] overflow-hidden bg-[#070B14] shadow-[0_28px_72px_-30px_rgba(11,18,32,0.52)] ring-1 ring-slate-900/15 aspect-video">
      <div ref={containerRef} className="w-full h-full" />

      {/* Connecting / Buffering / Slow Connection / Embed Error Overlay */}
      {(streamPhase === "connecting" ||
        streamPhase === "buffering" ||
        streamPhase === "slow_retry" ||
        streamPhase === "embed_error") &&
        countdownSeconds === null &&
        !finishedFinal && (
          <div
            role={streamPhase === "embed_error" ? "alert" : "status"}
            aria-live="polite"
            data-testid={streamPhase === "embed_error" ? "youtube-embed-error" : undefined}
            className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center transition-opacity duration-200 ${
              streamPhase === "buffering"
                ? "bg-[#0B1220]/50 backdrop-blur-sm pointer-events-none"
                : "bg-[#0B1220]/90 backdrop-blur-md"
            }`}
          >
            <Image
              src={`https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg`}
              alt=""
              fill
              unoptimized
              className="object-cover opacity-20 blur-sm pointer-events-none"
            />
            <div className="relative z-10 flex flex-col items-center gap-3 max-w-md text-white">
              {streamPhase === "embed_error" ? (
                <>
                  <span className="h-11 w-11 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                    <AlertCircle className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm sm:text-base">
                      {embedErrorCopy.title}
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {embedErrorCopy.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <a
                      href={youtubeWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-4 rounded-full bg-white hover:bg-slate-100 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Watch on YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry Stream</span>
                    </button>
                  </div>
                </>
              ) : streamPhase !== "slow_retry" ? (
                <>
                  <span className="h-12 w-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center backdrop-blur-md">
                    <Loader2 className="w-5 h-5 text-white animate-spin" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="font-display font-semibold text-sm">
                      {streamPhase === "buffering" ? "Buffering lesson..." : "Preparing your lesson..."}
                    </p>
                    <p className="text-xs text-slate-300">
                      Streaming via official YouTube embed
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display font-bold text-sm">
                    Slow connection detected while loading video
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="h-9 px-4 rounded-full bg-white hover:bg-slate-100 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.97]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry Stream</span>
                    </button>
                    <a
                      href={youtubeWatchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Watch on YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

      {/* Calm Dismissible Pause Overlay (masks YouTube's paused "More videos" shelf cleanly) */}
      {pausedOverlay &&
        streamPhase === "ready" &&
        countdownSeconds === null &&
        !finishedFinal && (
          <div
            role="dialog"
            aria-label="Lesson paused"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-[#0B1220]/72 backdrop-blur-md text-white transition-opacity duration-200"
          >
            <button
              type="button"
              onClick={() => setPausedOverlay(false)}
              aria-label="Dismiss pause overlay to access player controls"
              className="absolute top-3.5 right-3.5 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4 text-white" />
            </button>
            <div className="max-w-md space-y-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-teal-300">
                Paused
              </p>
              <h3 className="font-display font-bold text-lg sm:text-xl leading-snug line-clamp-2">
                {lesson.title}
              </h3>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleResume}
                  className="h-11 px-6 rounded-full bg-white hover:bg-indigo-50 text-[#0B1220] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer transition-[transform,background-color] duration-150 active:scale-[0.97]"
                >
                  <Play className="w-4 h-4 fill-[#0B1220]" aria-hidden="true" />
                  <span>Resume Lesson</span>
                </button>
                <button
                  type="button"
                  onClick={handleReplayCurrent}
                  className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restart</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* End-of-Video Blur + 3s Auto-Advance Overlay (Next Lesson / Module Assessment / Certificate) */}
      {countdownSeconds !== null && nextStep && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Up next countdown"
          className={`absolute inset-0 z-30 flex items-center justify-center p-6 backdrop-blur-2xl transition-opacity duration-200 ${
            darkSurface ? "bg-[#0B1220]/90 text-white" : "bg-[#0B1220]/84 text-white"
          }`}
        >
          <div className="max-w-md w-full text-center space-y-5">
            <div className="relative h-16 w-16 mx-auto flex items-center justify-center">
              <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  className="opacity-20"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke={nextStep.kind === "assessment" ? "#14B8A6" : "#6366F1"}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={strokeDash}
                  strokeDashoffset={ringProgress}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <span className="absolute font-display font-extrabold text-xl tabular-nums">
                {Math.max(1, countdownSeconds)}
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-teal-300 inline-flex items-center gap-1.5">
                {nextStep.kind === "assessment" && <ClipboardCheck className="w-3.5 h-3.5" />}
                {nextStep.kind === "certificate" && <GraduationCap className="w-3.5 h-3.5" />}
                <span>
                  {nextStep.kind === "assessment"
                    ? "Module Complete · Next Step"
                    : nextStep.kind === "certificate"
                    ? "Course Complete"
                    : "Up Next Automatically"}
                </span>
              </p>
              <h3 className="font-display font-bold text-lg sm:text-xl leading-snug line-clamp-2">
                {nextStep.title}
              </h3>
              {nextStep.subtitle && (
                <p className="text-xs text-slate-300">{nextStep.subtitle}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCountdownSeconds(null);
                  onAdvanceNext();
                }}
                className="h-10 px-5 rounded-full bg-white hover:bg-indigo-50 text-[#0B1220] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.97]"
              >
                <Play className="w-3.5 h-3.5 fill-[#0B1220]" aria-hidden="true" />
                <span>
                  {nextStep.kind === "assessment"
                    ? "Start Assessment"
                    : nextStep.kind === "certificate"
                    ? "View Certificate"
                    : "Start Now"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleReplayCurrent}
                className="h-10 px-4 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Replay Lesson</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Final Completion Overlay */}
      {finishedFinal && (
        <div
          role="dialog"
          aria-label="Lesson complete"
          className="absolute inset-0 z-30 flex items-center justify-center p-6 backdrop-blur-2xl bg-[#0B1220]/88 text-white"
        >
          <div className="max-w-md w-full text-center space-y-4">
            <div className="h-12 w-12 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/40 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="font-display font-bold text-xl">Lesson Complete</h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Complete the module assessment in the syllabus sidebar to unlock your next step.
            </p>
            <button
              type="button"
              onClick={handleReplayCurrent}
              className="h-10 px-5 rounded-full bg-white hover:bg-indigo-50 text-[#0B1220] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Replay Lesson</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
