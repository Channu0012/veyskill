"use client";

import { useEffect, useRef, useState } from "react";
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

export const TIMER_LAYOUT_EVENT = "veyskill:timer-layout";

export interface TimerLayoutDetail {
  visible: boolean;
  open: boolean;
  topOffsetPx: number;
}

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const PRESETS = [
  { label: "15m", focus: 15, breakM: 3 },
  { label: "25/5", focus: 25, breakM: 5 },
  { label: "50/10", focus: 50, breakM: 10 },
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
 * Animated Focus Timer Genie dock (bottom-right).
 * Broadcasts its live top edge via `veyskill:timer-layout` so the 3D study buddy
 * perches smoothly right on top of the pill OR the expanded Genie card.
 */
export function FocusGenieDock() {
  const pathname = usePathname() || "/";
  const dockRef = useRef<HTMLDivElement | null>(null);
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
  const dockVisible = hydrated && !hiddenByRoute && (!cookieBannerVisible || open);

  // Broadcast exact live geometry so the buddy sits cleanly above the pill or open panel
  useEffect(() => {
    if (typeof window === "undefined") return;
    const emit = () => {
      if (!dockVisible || !dockRef.current) {
        window.dispatchEvent(
          new CustomEvent<TimerLayoutDetail>(TIMER_LAYOUT_EVENT, {
            detail: { visible: false, open: false, topOffsetPx: 16 },
          })
        );
        return;
      }
      const rect = dockRef.current.getBoundingClientRect();
      const topOffsetPx = Math.max(52, Math.round(window.innerHeight - rect.top));
      window.dispatchEvent(
        new CustomEvent<TimerLayoutDetail>(TIMER_LAYOUT_EVENT, {
          detail: { visible: true, open, topOffsetPx },
        })
      );
    };

    emit();
    const raf = requestAnimationFrame(emit);
    const el = dockRef.current;
    const ro =
      typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(emit) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener("resize", emit);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", emit);
    };
  }, [dockVisible, open, themeId]);

  if (!dockVisible) {
    return null;
  }

  const activeTheme = TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const totalForMode =
    (timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes) * 60;
  const progressRatio =
    totalForMode > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / totalForMode)) : 0;
  const ringRadius = 9;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progressRatio);
  const isLight = activeTheme.isLight;
  const isBreak = timer.mode === "break";
  const accentHex = isBreak ? "#0D9488" : "#F97316";
  const clock = splitClock(timer.remainingSeconds);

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
      ref={dockRef}
      data-testid="focus-genie-dock"
      className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]"
      aria-label="Study focus timer dock"
    >
      {/* Sleek Animated Genie Focus Card */}
      {open && (
        <div
          data-testid="focus-genie-panel"
          className="animate-timer-panel-in w-73 sm:w-77 max-w-[calc(100vw-2rem)] rounded-3xl overflow-hidden border border-slate-200/90 shadow-[0_26px_60px_-18px_rgba(11,18,32,0.34)] bg-white"
        >
          {/* Compact scenic banner with live radial glow & smooth theme crossfade */}
          <div className="relative h-28 w-full overflow-hidden">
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
                  ? "bg-linear-to-b from-white/30 via-white/10 to-white/55"
                  : "bg-linear-to-b from-slate-950/35 via-slate-950/20 to-slate-950/60"
              }`}
            />

            {/* Soft breathing ambient focus glow behind live digits */}
            {timer.running && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 bottom-1 h-14 rounded-full blur-2xl animate-timer-clock-glow"
                style={{
                  background: isBreak
                    ? "rgba(20, 184, 166, 0.38)"
                    : "rgba(249, 115, 22, 0.38)",
                }}
              />
            )}

            <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold backdrop-blur-md border transition-colors ${
                  isLight
                    ? "bg-white/85 border-slate-200/80 text-[#0B1220]"
                    : "bg-slate-950/45 border-white/20 text-white"
                }`}
              >
                <span className="relative flex h-2 w-2 items-center justify-center">
                  {timer.running && (
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full animate-ping opacity-75 ${
                        isBreak ? "bg-teal-400" : "bg-orange-400"
                      }`}
                    />
                  )}
                  <Flame
                    className={`relative w-2.5 h-2.5 ${
                      isBreak ? "text-teal-400" : "text-orange-500 fill-orange-500"
                    }`}
                    aria-hidden="true"
                  />
                </span>
                {isBreak ? "Break" : "Focus"}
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
                  className={`btn-press h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                    isLight
                      ? "bg-white/80 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                  }`}
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="absolute inset-x-0 bottom-3 text-center">
              <div
                className={`font-display font-extrabold text-[2.45rem] leading-none tracking-[-0.04em] tabular-nums inline-flex items-baseline justify-center ${
                  isLight ? "text-[#0B1220]" : "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                }`}
              >
                <span>{clock.mm}</span>
                <span
                  className={`mx-0.5 transition-opacity duration-300 ${
                    timer.running ? "animate-pulse" : "opacity-80"
                  }`}
                >
                  :
                </span>
                <span>{clock.ss}</span>
              </div>
            </div>

            {/* Live animated progress ribbon across banner bottom edge */}
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/15 overflow-hidden">
              <div
                className="relative h-full w-full origin-left transition-transform duration-700 ease-linear overflow-hidden"
                style={{
                  transform: `scaleX(${Math.max(timer.running ? 0.03 : 0, progressRatio)})`,
                  backgroundColor: accentHex,
                }}
              >
                {timer.running && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-16 bg-linear-to-r from-transparent via-white/70 to-transparent animate-timer-shimmer"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Tight Tactile Controls */}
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
                className={`btn-press flex-1 h-8 rounded-full text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm ${
                  timer.running
                    ? "bg-[#0B1220] hover:bg-slate-800"
                    : isBreak
                    ? "bg-linear-to-b from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700"
                    : "bg-linear-to-b from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700"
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
                    className={`relative h-8 rounded-lg overflow-hidden border-2 cursor-pointer transition-transform duration-150 ease-(--ease-out) hover:scale-[1.03] active:scale-95 ${
                      active
                        ? "border-orange-500 ring-2 ring-orange-200"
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

      {/* Sleek Animated Bottom-Right Timer Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="focus-genie-pill"
        data-timer-running={timer.running ? "true" : "false"}
        aria-expanded={open}
        aria-label={open ? "Close focus timer" : "Open focus timer"}
        className={`btn-press relative overflow-hidden h-9 pl-2.5 pr-3 rounded-full border inline-flex items-center gap-1.5 text-xs font-bold tabular-nums cursor-pointer backdrop-blur-xl transition-colors ${
          timer.running
            ? "bg-[#0B1220] border-[#0B1220] text-white animate-timer-pill-aura"
            : "bg-white/95 border-slate-200/90 text-[#0B1220] shadow-[0_10px_24px_-10px_rgba(11,18,32,0.2)] hover:border-orange-300"
        }`}
      >
        <span className="relative w-5.5 h-5.5 inline-flex items-center justify-center shrink-0">
          {timer.running && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-orange-400/70 animate-timer-ring-halo"
            />
          )}
          <svg className="w-5.5 h-5.5 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke={timer.running ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.12)"}
              strokeWidth="2.2"
            />
            <circle
              cx="12"
              cy="12"
              r={ringRadius}
              fill="none"
              stroke={accentHex}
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
                  ? "text-teal-300"
                  : "text-orange-400"
                : "text-orange-500"
            }`}
            aria-hidden="true"
          />
        </span>
        <span className="font-mono-code inline-flex items-baseline">
          <span>{clock.mm}</span>
          <span className={timer.running ? "animate-pulse" : ""}>:</span>
          <span>{clock.ss}</span>
        </span>
        {timer.running && (
          <span
            className={`w-1.5 h-1.5 rounded-full animate-pulse ${
              isBreak ? "bg-teal-400" : "bg-orange-500"
            }`}
            aria-hidden="true"
          />
        )}

        {/* Slim live animated bottom progress edge inside pill */}
        {timer.running && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-white/15 overflow-hidden"
          >
            <span
              className="relative block h-full w-full origin-left transition-transform duration-700 ease-linear overflow-hidden"
              style={{
                transform: `scaleX(${Math.max(0.05, progressRatio)})`,
                backgroundColor: accentHex,
              }}
            >
              <span className="absolute inset-y-0 w-10 bg-linear-to-r from-transparent via-white/80 to-transparent animate-timer-shimmer" />
            </span>
          </span>
        )}
      </button>
    </div>
  );
}