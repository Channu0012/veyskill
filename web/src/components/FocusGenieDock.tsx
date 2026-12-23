"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Droplets,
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
  DollCompanionStage,
  type CompanionAction,
} from "@/components/DollCompanionStage";
import {
  getCompanionPreference,
  getDefaultTimerState,
  getTimerThemeId,
  loadPersistedTimerState,
  recordCompletedFocusMinutes,
  savePersistedTimerState,
  setCompanionPreference,
  setTimerThemeId,
  TIMER_THEMES,
  type PersistedTimerState,
  type TimerThemeId,
} from "@/lib/activity";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import type { CompanionPreference } from "@/lib/types";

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

export function FocusGenieDock() {
  const pathname = usePathname() || "/";
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);

  const [timer, setTimer] = useState<PersistedTimerState>(() => getDefaultTimerState());
  const [themeId, setThemeId] = useState<TimerThemeId>("porcelain-studio");
  const [companionPref, setCompanionPrefState] = useState<CompanionPreference | null>(null);

  const [companionAction, setCompanionAction] = useState<CompanionAction | null>(null);
  const [companionVisible, setCompanionVisible] = useState(false);
  const hideCompanionRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerCompanion = useCallback(
    (action: CompanionAction, durationMs = 6500, overridePref?: CompanionPreference | null) => {
      const pref = overridePref !== undefined ? overridePref : companionPref;
      if (!pref || pref === "hidden") return;
      if (hideCompanionRef.current) clearTimeout(hideCompanionRef.current);
      setCompanionAction(action);
      setCompanionVisible(true);
      hideCompanionRef.current = setTimeout(() => {
        setCompanionVisible(false);
      }, durationMs);
    },
    [companionPref]
  );

  // Hydrate persisted state safely on client
  useEffect(() => {
    const t = setTimeout(() => {
      const loaded = loadPersistedTimerState();
      // Catch up countdown if timer was running during navigation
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
      setCompanionPrefState(getCompanionPreference());
      setCookieBannerVisible(!getConsentSnapshot().decided);
      setHydrated(true);
    }, 0);

    const unsubConsent = subscribeConsent(() => {
      setCookieBannerVisible(!getConsentSnapshot().decided);
    });

    const onOpenEvent = () => {
      setOpen(true);
      const currentPref = getCompanionPreference();
      if (currentPref && currentPref !== "hidden") {
        setCompanionAction("welcome");
        setCompanionVisible(true);
        if (hideCompanionRef.current) clearTimeout(hideCompanionRef.current);
        hideCompanionRef.current = setTimeout(() => setCompanionVisible(false), 6200);
      }
    };
    window.addEventListener("veyskill:open-focus-timer", onOpenEvent);

    return () => {
      clearTimeout(t);
      unsubConsent();
      window.removeEventListener("veyskill:open-focus-timer", onOpenEvent);
      if (hideCompanionRef.current) clearTimeout(hideCompanionRef.current);
    };
  }, []);

  // Persist timer mutations
  useEffect(() => {
    if (!hydrated) return;
    savePersistedTimerState(timer);
  }, [timer, hydrated]);

  // Tick loop synced to real wall-clock endAtMs (never drifts across tabs/routes!)
  useEffect(() => {
    if (!hydrated || !timer.running || !timer.endAtMs) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const left = Math.max(0, Math.ceil((timer.endAtMs! - now) / 1000));

      // Trigger hydration reminder when scheduled
      if (
        timer.mode === "focus" &&
        timer.hydrationMinutes > 0 &&
        timer.nextHydrationAtMs &&
        now >= timer.nextHydrationAtMs
      ) {
        triggerCompanion("water", 7000);
        setTimer((prev) => ({
          ...prev,
          nextHydrationAtMs: now + prev.hydrationMinutes * 60_000,
        }));
      }

      if (left <= 0) {
        if (timer.chimeEnabled) playSoftBellChime();
        if (timer.mode === "focus") {
          recordCompletedFocusMinutes(timer.focusMinutes);
          triggerCompanion("celebrate", 7500);
          setTimer((prev) => ({
            ...prev,
            mode: "break",
            running: false,
            endAtMs: null,
            remainingSeconds: prev.breakMinutes * 60,
            nextHydrationAtMs: null,
            sessionsToday: prev.sessionsToday + 1,
          }));
        } else {
          triggerCompanion("welcome", 6200);
          setTimer((prev) => ({
            ...prev,
            mode: "focus",
            running: false,
            endAtMs: null,
            remainingSeconds: prev.focusMinutes * 60,
            nextHydrationAtMs: null,
          }));
        }
      } else {
        setTimer((prev) =>
          prev.remainingSeconds === left ? prev : { ...prev, remainingSeconds: left }
        );
      }
    }, 500);

    return () => clearInterval(interval);
  }, [hydrated, timer.running, timer.endAtMs, timer.mode, timer.hydrationMinutes, timer.nextHydrationAtMs, timer.chimeEnabled, timer.focusMinutes, triggerCompanion]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!hydrated || hiddenByRoute || (cookieBannerVisible && !open)) {
    return null;
  }

  const activeTheme =
    TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const totalForMode =
    (timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes) * 60;
  const progressRatio =
    totalForMode > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / totalForMode)) : 0;
  const ringRadius = 9;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progressRatio);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && companionPref && companionPref !== "hidden") {
        triggerCompanion(timer.running ? "focus" : "welcome", 6200);
      }
      return next;
    });
  };

  const handleStartPause = () => {
    if (timer.running) {
      setTimer((prev) => ({
        ...prev,
        running: false,
        endAtMs: null,
        nextHydrationAtMs: null,
      }));
      return;
    }
    const now = Date.now();
    const targetEnd = now + Math.max(1, timer.remainingSeconds) * 1000;
    setTimer((prev) => ({
      ...prev,
      running: true,
      endAtMs: targetEnd,
      nextHydrationAtMs:
        prev.mode === "focus" && prev.hydrationMinutes > 0
          ? now + prev.hydrationMinutes * 60_000
          : null,
    }));
    triggerCompanion(timer.mode === "focus" ? "focus" : "checkin", 6400);
  };

  const handleReset = () => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      endAtMs: null,
      nextHydrationAtMs: null,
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
        nextHydrationAtMs: null,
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
      nextHydrationAtMs: null,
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

  const handleSelectCompanion = (pref: CompanionPreference) => {
    setCompanionPrefState(pref);
    setCompanionPreference(pref);
    if (pref === "hidden") {
      setCompanionVisible(false);
    } else {
      triggerCompanion(timer.running ? "focus" : "welcome", 6200, pref);
    }
  };

  const handleSelectTheme = (id: TimerThemeId) => {
    setThemeId(id);
    setTimerThemeId(id);
  };

  const isLight = activeTheme.isLight;

  return (
    <div
      className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2.5 max-w-[calc(100vw-2rem)]"
      aria-label="Study focus timer dock"
    >
      {/* Floating transparent animated doll companion right ABOVE the Genie card / pill */}
      {companionPref && companionPref !== "hidden" && (
        <DollCompanionStage
          gender={companionPref}
          action={companionAction}
          visible={companionVisible}
          compact={open}
          onDismiss={() => setCompanionVisible(false)}
        />
      )}

      {/* Genie Expandable Focus Timer Panel */}
      {open && (
        <div
          data-testid="focus-genie-panel"
          className="animate-menu-in origin-bottom-right w-[320px] sm:w-[348px] max-w-[calc(100vw-2rem)] rounded-3xl overflow-hidden border border-slate-200/90 shadow-[0_28px_70px_-18px_rgba(11,18,32,0.34)] bg-white"
        >
          {/* Scenic Theme Hero Stage */}
          <div className="relative h-44 w-full overflow-hidden">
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
                  ? "bg-gradient-to-b from-white/35 via-white/15 to-white/55"
                  : "bg-gradient-to-b from-slate-950/35 via-slate-950/20 to-slate-950/60"
              }`}
            />

            {/* Top controls inside scenic header */}
            <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                  isLight
                    ? "bg-white/80 border-slate-200/80 text-[#0B1220]"
                    : "bg-slate-950/45 border-white/20 text-white"
                }`}
              >
                <Flame
                  className={`w-3 h-3 ${
                    timer.mode === "focus"
                      ? "text-orange-500 fill-orange-500"
                      : "text-teal-400"
                  }`}
                  aria-hidden="true"
                />
                {timer.mode === "focus" ? "Focus Block" : "Short Break"}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setTimer((prev) => ({ ...prev, chimeEnabled: !prev.chimeEnabled }))
                  }
                  aria-label={timer.chimeEnabled ? "Mute completion chime" : "Enable completion chime"}
                  className={`h-7 w-7 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                    isLight
                      ? "bg-white/75 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/70"
                  }`}
                >
                  {timer.chimeEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Minimize focus timer"
                  className={`h-7 w-7 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer transition-colors ${
                    isLight
                      ? "bg-white/75 text-slate-700 hover:bg-white"
                      : "bg-slate-950/45 text-white hover:bg-slate-900/70"
                  }`}
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Big crisp clock digits */}
            <div className="absolute inset-x-0 bottom-4 flex flex-col items-center justify-center text-center">
              <div
                className={`font-display font-extrabold text-[3.4rem] leading-none tracking-[-0.04em] tabular-nums ${
                  isLight ? "text-[#0B1220]" : "text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.45)]"
                }`}
              >
                {formatClock(timer.remainingSeconds)}
              </div>
              <p
                className={`mt-1 text-[11px] font-semibold tabular-nums ${
                  isLight ? "text-slate-600" : "text-white/80"
                }`}
              >
                {timer.sessionsToday} completed today · {activeTheme.label}
              </p>
            </div>
          </div>

          {/* Controls Body */}
          <div className="p-4 space-y-4">
            {/* Primary playback controls */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleReset}
                aria-label="Reset timer"
                className="btn-press h-10 w-10 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleStartPause}
                data-testid="timer-start-pause"
                className={`btn-press flex-1 h-10 rounded-full text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm ${
                  timer.running
                    ? "bg-[#0B1220] hover:bg-slate-800"
                    : "bg-orange-500 hover:bg-orange-600"
                }`}
              >
                {timer.running ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>{timer.mode === "focus" ? "Start Focus" : "Start Break"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSwitchMode}
                aria-label="Switch focus or break"
                title="Switch Focus / Break"
                className="btn-press h-10 w-10 rounded-full border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center cursor-pointer"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Presets + custom focus minutes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Timing Setup
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <span>Custom</span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={timer.focusMinutes}
                    onChange={(e) => handleCustomFocusChange(e.target.value)}
                    aria-label="Custom focus minutes"
                    className="w-12 h-6 px-1.5 rounded-lg border border-slate-200 text-center text-xs font-mono-code text-[#0B1220] focus:outline-none focus:border-orange-500"
                  />
                  <span>m</span>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PRESETS.map((p) => {
                  const active =
                    timer.focusMinutes === p.focus && timer.breakMinutes === p.breakM;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleSelectPreset(p.focus, p.breakM)}
                      className={`btn-press h-8 rounded-xl border text-xs font-semibold cursor-pointer ${
                        active
                          ? "bg-[#0B1220] border-[#0B1220] text-white"
                          : "bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-orange-300"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Selectable Studio Backgrounds */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Studio Background (4)
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {TIMER_THEMES.map((t) => {
                  const active = t.id === themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTheme(t.id)}
                      data-testid={`timer-theme-${t.id}`}
                      aria-label={`Use ${t.label} background`}
                      className={`group relative h-11 rounded-xl overflow-hidden border-2 cursor-pointer transition-transform active:scale-95 ${
                        active ? "border-orange-500 ring-2 ring-orange-200" : "border-transparent hover:border-slate-300"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={t.imageSrc}
                        alt={t.label}
                        className="w-full h-full object-cover"
                      />
                      <span className="sr-only">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Companion Preference (Boy / Girl / Off) + Hydration Reminder */}
            <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Study Companion
                </span>
                <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: "girl" as const, label: "Girl" },
                      { id: "boy" as const, label: "Boy" },
                      { id: "hidden" as const, label: "Off" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCompanion(opt.id)}
                      data-testid={`companion-opt-${opt.id}`}
                      className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                        companionPref === opt.id
                          ? "bg-white text-[#0B1220] shadow-2xs"
                          : "text-slate-500 hover:text-[#0B1220]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <button
                  type="button"
                  onClick={() =>
                    setTimer((prev) => ({
                      ...prev,
                      hydrationMinutes: prev.hydrationMinutes > 0 ? 0 : 30,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                    timer.hydrationMinutes > 0 ? "text-[#0D9488]" : "text-slate-400"
                  }`}
                >
                  <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {timer.hydrationMinutes > 0
                      ? `Water reminder · ${timer.hydrationMinutes}m`
                      : "Water reminder off"}
                  </span>
                </button>

                {companionPref && companionPref !== "hidden" && (
                  <button
                    type="button"
                    onClick={() => triggerCompanion("water", 6500)}
                    className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                  >
                    Say hi
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sleek Bottom-Right Floating Timer Pill */}
      <button
        type="button"
        onClick={handleToggleOpen}
        data-testid="focus-genie-pill"
        aria-expanded={open}
        aria-label={open ? "Close focus timer" : "Open focus timer"}
        className={`btn-press group h-11 pl-3 pr-4 rounded-full border shadow-[0_12px_30px_-10px_rgba(11,18,32,0.22)] inline-flex items-center gap-2 text-xs sm:text-[13px] font-bold tabular-nums cursor-pointer backdrop-blur-xl transition-colors ${
          timer.running
            ? "bg-[#0B1220] border-[#0B1220] text-white"
            : "bg-white/95 border-slate-200/90 text-[#0B1220] hover:border-orange-300"
        }`}
      >
        <span className="relative w-6 h-6 inline-flex items-center justify-center shrink-0">
          <svg className="w-6 h-6 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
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
            className={`w-3 h-3 absolute ${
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
