"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Play,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import type { Lesson } from "@/lib/types";

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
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

const ytReadyCallbacks: Array<() => void> = [];
let ytScriptRequested = false;

function ensureYouTubeIframeApi(onReady: () => void): void {
  if (typeof window === "undefined") return;
  if (window.YT?.Player) {
    onReady();
    return;
  }
  ytReadyCallbacks.push(onReady);
  if (!ytScriptRequested) {
    ytScriptRequested = true;
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      while (ytReadyCallbacks.length > 0) {
        const cb = ytReadyCallbacks.shift();
        cb?.();
      }
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    document.head.appendChild(tag);
  }
}

interface VeyskillYouTubePlayerProps {
  lesson: Lesson;
  nextLesson: Lesson | null;
  seekRequest: { seconds: number; nonce: number } | null;
  darkSurface?: boolean;
  onLessonFinished: (lessonId: string) => void;
  onAdvanceNext: () => void;
  onOpenQuiz: () => void;
}

type StreamPhase = "connecting" | "buffering" | "ready" | "slow_retry";

export function VeyskillYouTubePlayer({
  lesson,
  nextLesson,
  seekRequest,
  darkSurface = false,
  onLessonFinished,
  onAdvanceNext,
  onOpenQuiz,
}: VeyskillYouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const endedGuardRef = useRef<boolean>(false);

  const [streamPhase, setStreamPhase] = useState<StreamPhase>("connecting");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [mutedNotice, setMutedNotice] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [finishedFinal, setFinishedFinal] = useState(false);

  const onLessonFinishedRef = useRef(onLessonFinished);
  const onAdvanceNextRef = useRef(onAdvanceNext);
  const nextLessonRef = useRef(nextLesson);

  useEffect(() => {
    onLessonFinishedRef.current = onLessonFinished;
    onAdvanceNextRef.current = onAdvanceNext;
    nextLessonRef.current = nextLesson;
  }, [onLessonFinished, onAdvanceNext, nextLesson]);

  const startSec = lesson.startSeconds ?? 0;
  const endSec = lesson.endSeconds;

  useEffect(() => {
    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let autoplayTimer: ReturnType<typeof setTimeout> | null = null;
    let slowWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
    endedGuardRef.current = false;

    const resetOverlayTimer = setTimeout(() => {
      if (!active) return;
      setStreamPhase("connecting");
      setCountdownSeconds(null);
      setFinishedFinal(false);
      setMutedNotice(false);
    }, 0);

    // Detect slow connection / script block so users never see an unexplained dead box
    slowWatchdogTimer = setTimeout(() => {
      if (!active) return;
      setStreamPhase((prev) => (prev === "connecting" ? "slow_retry" : prev));
    }, 9500);

    const triggerEndOverlay = () => {
      if (!active || endedGuardRef.current) return;
      endedGuardRef.current = true;
      try {
        playerRef.current?.pauseVideo();
      } catch {}
      onLessonFinishedRef.current(lesson.id);
      if (nextLessonRef.current) {
        setCountdownSeconds(3);
      } else {
        setFinishedFinal(true);
      }
    };

    ensureYouTubeIframeApi(() => {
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
          playsinline: 1,
          enablejsapi: 1,
          origin: typeof window !== "undefined" ? window.location.origin : "",
        },
        events: {
          onReady: (ev) => {
            if (!active) return;
            if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
            setStreamPhase("buffering");
            try {
              if (startSec > 0) {
                ev.target.seekTo(startSec, true);
              }
              ev.target.playVideo();
            } catch {}

            autoplayTimer = setTimeout(() => {
              if (!active) return;
              try {
                const state = ev.target.getPlayerState();
                if (state === 1) {
                  setStreamPhase("ready");
                } else {
                  ev.target.mute();
                  ev.target.playVideo();
                  setMutedNotice(true);
                  setStreamPhase("ready");
                }
              } catch {
                setStreamPhase("ready");
              }
            }, 900);
          },
          onStateChange: (ev) => {
            if (!active) return;
            if (ev.data === 3) {
              setStreamPhase("buffering");
            } else if (ev.data === 1 || ev.data === 2) {
              setStreamPhase("ready");
            }
            if (ev.data === 1 && pollTimer === null && typeof endSec === "number" && endSec > startSec) {
              pollTimer = setInterval(() => {
                if (!active) return;
                try {
                  const t = ev.target.getCurrentTime();
                  if (t >= endSec - 0.35) {
                    triggerEndOverlay();
                  }
                } catch {}
              }, 250);
            }
            if (ev.data === 0) {
              triggerEndOverlay();
            }
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      active = false;
      clearTimeout(resetOverlayTimer);
      if (slowWatchdogTimer) clearTimeout(slowWatchdogTimer);
      if (autoplayTimer) clearTimeout(autoplayTimer);
      if (pollTimer) clearInterval(pollTimer);
      try {
        playerRef.current?.destroy();
      } catch {}
      playerRef.current = null;
    };
  }, [lesson.id, lesson.youtubeId, startSec, endSec, reloadNonce]);

  useEffect(() => {
    if (!seekRequest || !playerRef.current) return;
    const seekUiTimer = setTimeout(() => setStreamPhase("buffering"), 0);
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

  const handleUnmute = () => {
    try {
      playerRef.current?.unMute();
      playerRef.current?.playVideo();
    } catch {}
    setMutedNotice(false);
  };

  const handleReplayCurrent = () => {
    setCountdownSeconds(null);
    setFinishedFinal(false);
    endedGuardRef.current = false;
    try {
      playerRef.current?.seekTo(startSec, true);
      playerRef.current?.playVideo();
    } catch {}
  };

  const strokeDash = 2 * Math.PI * 26;
  const ringProgress =
    countdownSeconds !== null ? strokeDash * ((3 - countdownSeconds) / 3) : 0;

  return (
    <div className="relative rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/90 shadow-md aspect-video">
      <div ref={containerRef} className="w-full h-full" />

      {/* Low-Internet / Pre-Play & Buffering Loading Overlay */}
      {(streamPhase === "connecting" || streamPhase === "buffering" || streamPhase === "slow_retry") &&
        countdownSeconds === null &&
        !finishedFinal && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center transition-opacity ${
              streamPhase === "buffering"
                ? "bg-white/70 backdrop-blur-md pointer-events-none"
                : "bg-white/90 backdrop-blur-md"
            }`}
          >
            <Image
              src={`https://i.ytimg.com/vi/${lesson.youtubeId}/hqdefault.jpg`}
              alt=""
              fill
              unoptimized
              className="object-cover opacity-15 blur-sm pointer-events-none"
            />
            <div className="relative z-10 flex flex-col items-center gap-3 max-w-sm">
              {streamPhase !== "slow_retry" ? (
                <>
                  <span className="h-12 w-12 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-[#4F46E5] animate-spin" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm text-[#0B1220]">
                      {streamPhase === "buffering"
                        ? "Buffering lecture stream..."
                        : "Loading YouTube lecture..."}
                    </p>
                    <p className="text-xs text-slate-500">
                      Adapting cleanly to your connection speed
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-display font-bold text-sm text-[#0B1220]">
                    Slow connection detected while loading video
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Retry Stream</span>
                    </button>
                    <a
                      href={`https://www.youtube.com/watch?v=${lesson.youtubeId}&t=${startSec}s`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press h-9 px-4 rounded-full bg-white border border-slate-300 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Open on YouTube</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

      {/* Muted Auto-Start Unmute Pill */}
      {streamPhase === "ready" && mutedNotice && countdownSeconds === null && !finishedFinal && (
        <button
          type="button"
          onClick={handleUnmute}
          className="btn-press absolute top-3.5 right-3.5 z-20 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 backdrop-blur-md text-[#0B1220] text-xs font-semibold shadow-lg border border-slate-200 cursor-pointer"
        >
          <Volume2 className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
          <span>Auto-started · Tap for audio</span>
        </button>
      )}

      {/* End-of-Video Screen Blur + 3-Second Countdown Overlay */}
      {countdownSeconds !== null && nextLesson && (
        <div
          role="dialog"
          aria-live="polite"
          aria-label="Up next countdown"
          className={`absolute inset-0 z-30 flex items-center justify-center p-6 backdrop-blur-2xl transition-opacity duration-200 ${
            darkSurface ? "bg-slate-950/80 text-white" : "bg-white/85 text-[#0B1220]"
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
                  className="opacity-15"
                />
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke="#4F46E5"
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
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0D9488]">
                Up Next Automatically
              </p>
              <h3 className="font-display font-bold text-lg sm:text-xl leading-snug line-clamp-2">
                {nextLesson.title}
              </h3>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCountdownSeconds(null);
                  onAdvanceNext();
                }}
                className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                <span>Start Now</span>
              </button>
              <button
                type="button"
                onClick={handleReplayCurrent}
                className="btn-press h-10 px-4 rounded-full bg-white hover:bg-slate-100 border border-slate-300 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel &amp; Replay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Final Lesson Completion Blur Overlay */}
      {finishedFinal && (
        <div
          role="dialog"
          aria-label="Course lessons complete"
          className={`absolute inset-0 z-30 flex items-center justify-center p-6 backdrop-blur-2xl ${
            darkSurface ? "bg-slate-950/85 text-white" : "bg-white/88 text-[#0B1220]"
          }`}
        >
          <div className="max-w-md w-full text-center space-y-4">
            <div className="h-12 w-12 rounded-full bg-teal-50 text-[#0D9488] border border-teal-200 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="font-display font-bold text-xl">All Episodes Complete</h3>
            <p className="text-xs sm:text-sm opacity-80">
              Finish the final graded assessment below to confirm mastery.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setFinishedFinal(false);
                  onOpenQuiz();
                }}
                className="btn-press h-10 px-5 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold cursor-pointer"
              >
                Open Final Quiz
              </button>
              <button
                type="button"
                onClick={handleReplayCurrent}
                className="btn-press h-10 px-4 rounded-full bg-white hover:bg-slate-100 border border-slate-300 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Replay Episode</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
