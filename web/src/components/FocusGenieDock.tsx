"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Droplets,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  getDefaultTimerState,
  getTimerThemeId,
  loadPersistedTimerState,
  recordCompletedFocusMinutes,
  savePersistedTimerState,
  setTimerThemeId,
  TIMER_THEMES,
  triggerCompanionEvent,
  type PersistedTimerState,
  type TimerThemeId,
} from "@/lib/activity";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const PRESETS = [
  { label: "15m", focus: 15, breakM: 3 },
  { label: "25/5", focus: 25, breakM: 5 },
  { label: "50/10", focus: 50, breakM: 10 },
];

const GENIE_BUBBLES = [
  { left: "16%", size: 5, delay: "0s", dur: "3.4s" },
  { left: "32%", size: 3.5, delay: "1.1s", dur: "4.1s" },
  { left: "54%", size: 6, delay: "0.5s", dur: "3.7s" },
  { left: "71%", size: 4, delay: "1.8s", dur: "4.3s" },
  { left: "84%", size: 3, delay: "0.9s", dur: "3.2s" },
];

function splitClock(totalSeconds: number): { mm: string; ss: string } {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return {
    mm: String(mins).padStart(2, "0"),
    ss: String(secs).padStart(2, "0"),
  };
}

function playSoftBellChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.92);
  } catch {
    // Ignore autoplay-blocked audio cleanly
  }
}

/**
 * Animated Genie Water Focus Timer dock (bottom-right).
 * Completely decoupled from the Study Buddy companion on the bottom-left.
 * Features a dual-layer gliding liquid water wave vessel & rising shimmer bubbles
 * inside both the sleek bottom-right pill and the expanded Genie card.
 */
export function FocusGenieDock() {
  const pathname = usePathname() || "/";
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);

  const [timer, setTimer] = useState<PersistedTimerState>(() => getDefaultTimerState());
  const [themeId, setThemeId] = useState<TimerThemeId>("porcelain-studio");

  useEffect(() => {
    const t = setTimeout(() => {
      const loaded = loadPersistedTimerState();
      if (loaded.running && loaded.endAtMs) {
        const left = Math.max(0, Math.ceil((loaded.endAtMs - Date.now()) / 1000));
        if (left === 0) {
          if (loaded.mode === "focus") {
            recordCompletedFocusMinutes(loaded.focusMinutes);
            loaded.sessionsToday += 1;
          }
          loaded.running = false;
          loaded.endAtMs = null;
          loaded.remainingSeconds =
            loaded.mode === "focus" ? loaded.breakMinutes * 60 : loaded.focusMinutes * 60;
          loaded.mode = loaded.mode === "focus" ? "break" : "focus";
          savePersistedTimerState(loaded);
        } else {
          loaded.remainingSeconds = left;
        }
      }
      setTimer(loaded);
      setThemeId(getTimerThemeId());
      setCookieBannerVisible(!getConsentSnapshot().decided);
      setHydrated(true);
    }, 0);

    const unsubConsent = subscribeConsent(() => {
      setCookieBannerVisible(!getConsentSnapshot().decided);
    });
    const onOpenEvent = () => setOpen(true);
    window.addEventListener("veyskill:open-focus-timer", onOpenEvent);

    return () => {
      clearTimeout(t);
      unsubConsent();
      window.removeEventListener("veyskill:open-focus-timer", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedTimerState(timer);
  }, [timer, hydrated]);

  useEffect(() => {
    if (!hydrated || !timer.running || !timer.endAtMs) return;

    const interval = setInterval(() => {
      const left = Math.max(0, Math.ceil((timer.endAtMs! - Date.now()) / 1000));
      if (left <= 0) {
        if (timer.chimeEnabled) playSoftBellChime();
        if (timer.mode === "focus") {
          recordCompletedFocusMinutes(timer.focusMinutes);
          triggerCompanionEvent("celebrate", "Focus block complete!");
          setTimer((prev) => ({
            ...prev,
            mode: "break",
            running: false,
            endAtMs: null,
            remainingSeconds: prev.breakMinutes * 60,
            sessionsToday: prev.sessionsToday + 1,
          }));
        } else {
          triggerCompanionEvent("welcome", "Break done — ready?");
          setTimer((prev) => ({
            ...prev,
            mode: "focus",
            running: false,
            endAtMs: null,
            remainingSeconds: prev.focusMinutes * 60,
          }));
        }
      } else {
        setTimer((prev) =>
          prev.remainingSeconds === left ? prev : { ...prev, remainingSeconds: left }
        );
      }
    }, 500);

    return () => clearInterval(interval);
  }, [hydrated, timer.running, timer.endAtMs, timer.mode, timer.chimeEnabled, timer.focusMinutes]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!hydrated || hiddenByRoute || (cookieBannerVisible && !open)) {
    return null;
  }

  const activeTheme = TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const totalForMode =
    (timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes) * 60;
  const progressRatio =
    totalForMode > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / totalForMode)) : 0;
  const progressPct = Math.round(progressRatio * 100);
  // Keep calm visible genie water floor at idle so the animated waves look alive immediately
  const vesselFillPct = Math.min(96, 32 + progressRatio * 64);
  const pillFillPct = Math.min(100, 38 + progressRatio * 62);

  const ringRadius = 9;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progressRatio);
  const isLight = activeTheme.isLight;
  const isBreak = timer.mode === "break";
  const clock = splitClock(timer.remainingSeconds);

  const waterFrontColor = isBreak ? "rgba(20, 184, 166, 0.56)" : "rgba(14, 165, 233, 0.54)";
  const waterBackColor = isBreak ? "rgba(45, 212, 191, 0.34)" : "rgba(56, 189, 248, 0.34)";
  const waterCrestStroke = isBreak ? "rgba(204, 251, 241, 0.9)" : "rgba(224, 242, 254, 0.92)";
  const waterBodyGrad = isBreak
    ? "bg-linear-to-b from-teal-400/50 via-teal-500/55 to-cyan-700/68"
    : "bg-linear-to-b from-sky-400/48 via-cyan-500/55 to-blue-700/68";

  const handleStartPause = () => {
    if (timer.running) {
      setTimer((prev) => ({ ...prev, running: false, endAtMs: null }));
      return;
    }
    const targetEnd = Date.now() + Math.max(1, timer.remainingSeconds) * 1000;
    setTimer((prev) => ({ ...prev, running: true, endAtMs: targetEnd }));
    triggerCompanionEvent(
      timer.mode === "focus" ? "focus" : "coffee",
      timer.mode === "focus" ? "Focus mode on — you got this!" : "Enjoy a quick break!"
    );
  };

  const handleReset = () => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      endAtMs: null,
      remainingSeconds:
        (prev.mode === "focus" ? prev.focusMinutes : prev.breakMinutes) * 60,
    }));
  };

  const handleSwitchMode = () => {
    setTimer((prev) => {
      const nextMode = prev.mode === "focus" ? "break" : "focus";
      return {
        ...prev,
        mode: nextMode,
        running: false,
        endAtMs: null,
        remainingSeconds: (nextMode === "focus" ? prev.focusMinutes : prev.breakMinutes) * 60,
      };
    });
  };

  const handleSelectPreset = (focus: number, breakM: number) => {
    setTimer((prev) => ({
      ...prev,
      mode: "focus",
      focusMinutes: focus,
      breakMinutes: breakM,
      running: false,
      endAtMs: null,
      remainingSeconds: focus * 60,
    }));
  };

  const handleCustomFocusChange = (raw: string) => {
    const num = Math.max(5, Math.min(120, Math.round(Number(raw) || 25)));
    setTimer((prev) => ({
      ...prev,
      focusMinutes: num,
      remainingSeconds: !prev.running && prev.mode === "focus" ? num * 60 : prev.remainingSeconds,
    }));
  };

  const handleSelectTheme = (id: TimerThemeId) => {
    setThemeId(id);
    setTimerThemeId(id);
  };

  return (
    <div
      data-testid="focus-genie-dock"
      className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]"
      aria-label="Study focus timer dock"
    >
      {/* Sleek Animated Genie Water Card */}
      {open && (
        <div
          data-testid="focus-genie-panel"
          className="animate-timer-panel-in w-74 sm:w-78 max-w-[calc(100vw-2rem)] rounded-[26px] overflow-hidden border border-sky-200/70 shadow-[0_28px_64px_-20px_rgba(14,116,144,0.34),0_6px_18px_-8px_rgba(11,18,32,0.18)] bg-white"
        >
          {/* Magical Scenic Genie Water Vessel */}
          <div className="relative h-33 w-full overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={activeTheme.id}
              src={activeTheme.imageSrc}
              alt={`${activeTheme.label} focus background`}
              className={`w-full h-full object-cover animate-timer-theme-fade ${
                timer.running ? "animate-ken-burns" : ""
              }`}
            />
            <div
              aria-hidden="true"
              className={`absolute inset-0 ${
                isLight
                  ? "bg-linear-to-b from-white/25 via-sky-50/15 to-cyan-950/35"
                  : "bg-linear-to-b from-slate-950/30 via-slate-950/18 to-slate-950/55"
              }`}
            />

            {/* Animated Rising Genie Water Overlay */}
            <div
              aria-hidden="true"
              data-testid="genie-water-vessel"
              style={{ height: `${vesselFillPct}%` }}
              className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-(--ease-out)"
            >
              {/* Back Gliding Wave */}
              <svg
                viewBox="0 0 600 24"
                preserveAspectRatio="none"
                className={`absolute -top-4 left-0 w-[200%] h-5 ${
                  timer.running ? "animate-genie-wave-back-fast" : "animate-genie-wave-back"
                }`}
              >
                <path
                  d="M0,12 C75,0 150,24 225,12 C300,0 375,24 450,12 C525,0 560,18 600,12 L600,24 L0,24 Z"
                  fill={waterBackColor}
                />
              </svg>

              {/* Front Luminous Wave Crest */}
              <svg
                viewBox="0 0 600 24"
                preserveAspectRatio="none"
                className={`absolute -top-3.5 left-0 w-[200%] h-5 ${
                  timer.running ? "animate-genie-wave-front-fast" : "animate-genie-wave-front"
                }`}
              >
                <path
                  d="M0,14 C60,26 120,2 180,14 C240,26 300,2 360,14 C420,26 480,2 540,14 C570,20 588,16 600,14 L600,24 L0,24 Z"
                  fill={waterFrontColor}
                />
                <path
                  d="M0,14 C60,26 120,2 180,14 C240,26 300,2 360,14 C420,26 480,2 540,14 C570,20 588,16 600,14"
                  fill="none"
                  stroke={waterCrestStroke}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>

              {/* Translucent Genie Liquid Body */}
              <div className={`absolute inset-0 top-1 ${waterBodyGrad} backdrop-blur-[1.5px] overflow-hidden`}>
                {/* Soft Glassy Shimmer Reflection */}
                {timer.running && (
                  <div className="absolute inset-y-0 w-24 bg-linear-to-r from-transparent via-white/22 to-transparent animate-timer-shimmer" />
                )}

                {/* Tiny Rising Genie Bubbles */}
                {GENIE_BUBBLES.map((b) => (
                  <span
                    key={b.left}
                    className="absolute bottom-0 rounded-full bg-white/55 border border-white/75 animate-genie-bubble"
                    style={{
                      left: b.left,
                      width: `${b.size}px`,
                      height: `${b.size}px`,
                      animationDelay: b.delay,
                      animationDuration: timer.running ? b.dur : "6.5s",
                      opacity: timer.running ? 0.78 : 0.35,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Ambient Focus Glow */}
            {timer.running && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 bottom-2 h-14 rounded-full blur-2xl animate-timer-clock-glow bg-cyan-300/40"
              />
            )}

            {/* Top Controls Over Vessel */}
            <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between z-10">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                  isLight
                    ? "bg-white/85 border-white/90 text-[#0B1220]"
                    : "bg-slate-950/45 border-white/25 text-white"
                }`}
              >
                <span className="relative flex h-2 w-2 items-center justify-center">
                  {timer.running && (
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full animate-ping opacity-80 ${
                        isBreak ? "bg-teal-300" : "bg-sky-300"
                      }`}
                    />
                  )}
                  <Droplets
                    className={`relative w-2.5 h-2.5 ${
                      isBreak ? "text-teal-500" : "text-sky-500"
                    }`}
                    aria-hidden="true"
                  />
                </span>
                <span>{isBreak ? "Break" : "Focus"}</span>
                {progressPct > 0 && (
                  <span className="opacity-75 font-mono-code">{progressPct}%</span>
                )}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTimer((prev) => ({ ...prev, chimeEnabled: !prev.chimeEnabled }))
                  }
                  aria-label={timer.chimeEnabled ? "Mute chime" : "Enable chime"}
                  className={`btn-press h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                    isLight
                      ? "bg-white/82 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                  }`}
                >
                  {timer.chimeEnabled ? (
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Minimize timer"
                  className={`btn-press h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                    isLight
                      ? "bg-white/82 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                  }`}
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Crisp High-Contrast Clock Digits Floating Above Genie Water */}
            <div className="absolute inset-x-0 bottom-5 text-center z-10 pointer-events-none">
              <div className="font-display font-extrabold text-[2.5rem] leading-none tracking-[-0.04em] tabular-nums inline-flex items-baseline justify-center text-white drop-shadow-[0_2px_12px_rgba(7,35,61,0.62)]">
                <span>{clock.mm}</span>
                <span
                  className={`mx-0.5 transition-opacity duration-300 ${
                    timer.running ? "animate-pulse" : "opacity-85"
                  }`}
                >
                  :
                </span>
                <span>{clock.ss}</span>
              </div>
            </div>
          </div>

          {/* Tight Tactile Controls */}
          <div className="p-3 space-y-2.5 bg-white">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset timer"
                className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-sky-50 hover:border-sky-200 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleStartPause}
                data-testid="timer-start-pause"
                className={`btn-press flex-1 h-8 rounded-full text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                  timer.running
                    ? "bg-[#0B1220] hover:bg-slate-800"
                    : isBreak
                    ? "bg-linear-to-b from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700"
                    : "bg-linear-to-b from-sky-500 to-cyan-600 hover:from-sky-600 hover:to-cyan-700"
                }`}
              >
                {timer.running ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    <span>Start</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSwitchMode}
                aria-label="Switch focus or break"
                className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-sky-50 hover:border-sky-200 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Presets + inline custom minutes */}
            <div className="flex items-center gap-1.5">
              {PRESETS.map((p) => {
                const active =
                  timer.focusMinutes === p.focus && timer.breakMinutes === p.breakM;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handleSelectPreset(p.focus, p.breakM)}
                    className={`btn-press flex-1 h-7 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      active
                        ? "bg-[#0B1220] border-[#0B1220] text-white"
                        : "bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-sky-300"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
              <input
                type="number"
                min={5}
                max={120}
                value={timer.focusMinutes}
                onChange={(e) => handleCustomFocusChange(e.target.value)}
                aria-label="Custom focus minutes"
                title="Custom minutes"
                className="w-11 h-7 px-1 rounded-lg border border-slate-200 bg-white text-center text-[11px] font-mono-code text-[#0B1220] focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* 4 Studio Background Swatches */}
            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              {TIMER_THEMES.map((t) => {
                const active = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTheme(t.id)}
                    data-testid={`timer-theme-${t.id}`}
                    aria-label={`Use ${t.label} background`}
                    title={t.label}
                    className={`relative h-8 rounded-lg overflow-hidden border-2 cursor-pointer transition-transform duration-150 ease-(--ease-out) hover:scale-[1.03] active:scale-95 ${
                      active
                        ? "border-sky-500 ring-2 ring-sky-200"
                        : "border-transparent hover:border-slate-300"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={t.imageSrc}
                      alt={t.label}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sleek Animated Genie Water Timer Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="focus-genie-pill"
        data-timer-running={timer.running ? "true" : "false"}
        aria-expanded={open}
        aria-label={open ? "Close focus timer" : "Open focus timer"}
        className={`btn-press relative overflow-hidden h-10 pl-2.5 pr-3.5 rounded-full border inline-flex items-center gap-1.5 text-xs font-bold tabular-nums cursor-pointer backdrop-blur-xl transition-colors ${
          timer.running
            ? "bg-[#081526] border-sky-400/50 text-white shadow-[0_12px_28px_-10px_rgba(14,165,233,0.55)]"
            : "bg-white/95 border-sky-200/85 text-[#0B1220] shadow-[0_10px_24px_-10px_rgba(14,116,144,0.22)] hover:border-sky-400"
        }`}
      >
        {/* Rising Liquid Genie Water Wave Layer Inside Pill */}
        <span
          aria-hidden="true"
          data-testid="genie-water-pill-fill"
          style={{ height: `${pillFillPct}%` }}
          className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-(--ease-out)"
        >
          <svg
            viewBox="0 0 240 12"
            preserveAspectRatio="none"
            className={`absolute -top-2 left-0 w-[200%] h-2.5 ${
              timer.running ? "animate-genie-pill-wave-fast" : "animate-genie-pill-wave"
            }`}
          >
            <path
              d="M0,6 C30,0 60,12 90,6 C120,0 150,12 180,6 C210,0 225,8 240,6 L240,12 L0,12 Z"
              fill={
                timer.running
                  ? isBreak
                    ? "rgba(45,212,191,0.55)"
                    : "rgba(56,189,248,0.58)"
                  : isBreak
                  ? "rgba(45,212,191,0.24)"
                  : "rgba(56,189,248,0.26)"
              }
            />
          </svg>
          <span
            className={`block w-full h-full ${
              timer.running
                ? isBreak
                  ? "bg-linear-to-b from-teal-400/50 to-cyan-600/65"
                  : "bg-linear-to-b from-sky-400/50 to-blue-600/65"
                : isBreak
                ? "bg-linear-to-b from-teal-300/22 to-teal-400/34"
                : "bg-linear-to-b from-sky-300/22 to-cyan-400/34"
            }`}
          />
        </span>

        {/* Ring + Icon */}
        <span className="relative z-10 w-5.5 h-5.5 inline-flex items-center justify-center shrink-0">
          {timer.running && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 rounded-full border animate-timer-ring-halo ${
                isBreak ? "border-teal-300/80" : "border-sky-300/80"
              }`}
            />
          )}
          <svg className="w-5.5 h-5.5 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke={timer.running ? "rgba(255,255,255,0.24)" : "rgba(14,165,233,0.18)"}
              strokeWidth="2.2"
            />
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke={isBreak ? "#14B8A6" : "#0EA5E9"}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              className="transition-[stroke-dashoffset] duration-700 ease-linear"
            />
          </svg>
          <Timer
            className={`w-2.5 h-2.5 absolute ${
              timer.running
                ? isBreak
                  ? "text-teal-200"
                  : "text-sky-200"
                : isBreak
                ? "text-teal-600"
                : "text-sky-600"
            }`}
            aria-hidden="true"
          />
        </span>

        {/* Crisp Clock Readout */}
        <span className="relative z-10 font-mono-code inline-flex items-baseline">
          <span>{clock.mm}</span>
          <span className={timer.running ? "animate-pulse" : ""}>:</span>
          <span>{clock.ss}</span>
        </span>
        {timer.running && (
          <span
            className={`relative z-10 w-1.5 h-1.5 rounded-full animate-pulse ${
              isBreak ? "bg-teal-300" : "bg-sky-300"
            }`}
            aria-hidden="true"
          />
        )}
      </button>
    </div>
  );
}