"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Flame,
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

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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
 * Ultra-compact, pure Focus Timer Genie dock (bottom-right).
 * Completely decoupled from the Study Buddy companion (which lives opposite at bottom-left).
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
  const ringRadius = 8;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progressRatio);
  const isLight = activeTheme.isLight;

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
      className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]"
      aria-label="Study focus timer dock"
    >
      {/* Short, sleek Genie Focus Card */}
      {open && (
        <div
          data-testid="focus-genie-panel"
          className="animate-menu-in origin-bottom-right w-[292px] sm:w-[308px] max-w-[calc(100vw-2rem)] rounded-[22px] overflow-hidden border border-slate-200/90 shadow-[0_24px_58px_-18px_rgba(11,18,32,0.3)] bg-white"
        >
          {/* Compact scenic banner */}
          <div className="relative h-28 w-full overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeTheme.imageSrc}
              alt={`${activeTheme.label} focus background`}
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className={`absolute inset-0 ${
                isLight
                  ? "bg-gradient-to-b from-white/30 via-white/10 to-white/50"
                  : "bg-gradient-to-b from-slate-950/35 via-slate-950/20 to-slate-950/55"
              }`}
            />

            <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold backdrop-blur-md border ${
                  isLight
                    ? "bg-white/80 border-slate-200/80 text-[#0B1220]"
                    : "bg-slate-950/45 border-white/20 text-white"
                }`}
              >
                <Flame
                  className={`w-2.5 h-2.5 ${
                    timer.mode === "focus" ? "text-orange-500 fill-orange-500" : "text-teal-400"
                  }`}
                  aria-hidden="true"
                />
                {timer.mode === "focus" ? "Focus" : "Break"}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTimer((prev) => ({ ...prev, chimeEnabled: !prev.chimeEnabled }))
                  }
                  aria-label={timer.chimeEnabled ? "Mute chime" : "Enable chime"}
                  className={`h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                    isLight
                      ? "bg-white/80 text-slate-700 hover:bg-white"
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
                  className={`h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                    isLight
                      ? "bg-white/80 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                  }`}
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="absolute inset-x-0 bottom-2.5 text-center">
              <div
                className={`font-display font-extrabold text-[2.45rem] leading-none tracking-[-0.04em] tabular-nums ${
                  isLight ? "text-[#0B1220]" : "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                }`}
              >
                {formatClock(timer.remainingSeconds)}
              </div>
            </div>
          </div>

          {/* Tight Controls */}
          <div className="p-3 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset timer"
                className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleStartPause}
                data-testid="timer-start-pause"
                className={`btn-press flex-1 h-8 rounded-full text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  timer.running
                    ? "bg-[#0B1220] hover:bg-slate-800"
                    : "bg-orange-500 hover:bg-orange-600"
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
                className="btn-press h-8 w-8 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0"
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
                        : "bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-orange-300"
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
                className="w-11 h-7 px-1 rounded-lg border border-slate-200 bg-white text-center text-[11px] font-mono-code text-[#0B1220] focus:outline-none focus:border-orange-500"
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
                    className={`relative h-8 rounded-lg overflow-hidden border-2 cursor-pointer transition-transform active:scale-95 ${
                      active
                        ? "border-orange-500 ring-1 ring-orange-200"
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

      {/* Sleek Short Bottom-Right Timer Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="focus-genie-pill"
        aria-expanded={open}
        aria-label={open ? "Close focus timer" : "Open focus timer"}
        className={`btn-press h-9 pl-2.5 pr-3 rounded-full border shadow-[0_10px_24px_-10px_rgba(11,18,32,0.2)] inline-flex items-center gap-1.5 text-xs font-bold tabular-nums cursor-pointer backdrop-blur-xl transition-colors ${
          timer.running
            ? "bg-[#0B1220] border-[#0B1220] text-white"
            : "bg-white/95 border-slate-200/90 text-[#0B1220] hover:border-orange-300"
        }`}
      >
        <span className="relative w-5 h-5 inline-flex items-center justify-center shrink-0">
          <svg className="w-5 h-5 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke={timer.running ? "rgba(255,255,255,0.2)" : "rgba(15,23,42,0.12)"}
              strokeWidth="2.2"
            />
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke="#F97316"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <Timer
            className={`w-2.5 h-2.5 absolute ${
              timer.running ? "text-orange-400" : "text-orange-500"
            }`}
            aria-hidden="true"
          />
        </span>
        <span className="font-mono-code">{formatClock(timer.remainingSeconds)}</span>
        {timer.running && (
          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
