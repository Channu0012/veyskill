"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { usePathname } from "next/navigation";
import {
  Droplets,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import { WatermarkTimerLayer } from "@/components/WatermarkTimerLayer";
import { ZenFocusRoomModal } from "@/components/ZenFocusRoomModal";
import { ambientAudio } from "@/lib/ambientAudio";
import {
  getDefaultTimerState,
  getTimerAmbientSettings,
  getTimerThemeId,
  loadPersistedTimerState,
  recordCompletedFocusMinutes,
  savePersistedTimerState,
  saveTimerAmbientSettings,
  setTimerThemeId,
  TIMER_THEMES,
  triggerCompanionEvent,
  type AmbientSoundId,
  type PersistedTimerState,
  type TimerAmbientSettings,
  type TimerThemeId,
} from "@/lib/activity";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const WATERMARK_HIDDEN_PREFIXES = ["/login", "/signup", "/c/", "/verify/", "/learn/"];
const PRESETS = [
  { label: "15m", focus: 15, breakM: 3 },
  { label: "25/5", focus: 25, breakM: 5 },
  { label: "50/10", focus: 50, breakM: 10 },
];

const GENIE_BUBBLES = [
  { left: "14%", size: 5.5, delay: "0s", dur: "3.2s" },
  { left: "31%", size: 4, delay: "1.1s", dur: "4.0s" },
  { left: "52%", size: 6.5, delay: "0.4s", dur: "3.6s" },
  { left: "70%", size: 4, delay: "1.7s", dur: "4.2s" },
  { left: "86%", size: 3.5, delay: "0.8s", dur: "3.1s" },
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
 * 3D Liquid-Glass Genie Water Focus Timer System (bottom-right).
 * Powers 3 synchronized surfaces from one timer:
 * 1) Pointer-tilting 3D jelly droplet pill + compact card
 * 2) Giant translucent SVG liquid-water Background Watermark Clock
 * 3) Full-screen Zen Focus Room with built-in Web Audio soundscapes
 */
export function FocusGenieDock() {
  const pathname = usePathname() || "/";
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [zenOpen, setZenOpen] = useState(false);
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);

  // Tactile 3D jelly pulse & tilt state
  const [pillSquishKey, setPillSquishKey] = useState(0);
  const [clockPopKey, setClockPopKey] = useState(0);
  const [sloshKey, setSloshKey] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [timer, setTimer] = useState<PersistedTimerState>(() => getDefaultTimerState());
  const [themeId, setThemeId] = useState<TimerThemeId>("porcelain-studio");
  const [ambient, setAmbient] = useState<TimerAmbientSettings>({
    watermarkEnabled: true,
    soundId: "silent",
    volume: 0.35,
  });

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
      setAmbient(getTimerAmbientSettings());
      setCookieBannerVisible(!getConsentSnapshot().decided);
      setHydrated(true);
    }, 0);

    const unsubConsent = subscribeConsent(() => {
      setCookieBannerVisible(!getConsentSnapshot().decided);
    });
    const onOpenEvent = () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setClosing(false);
      setOpen(true);
      setPillSquishKey((k) => k + 1);
      setSloshKey((k) => k + 1);
    };
    window.addEventListener("veyskill:open-focus-timer", onOpenEvent);

    return () => {
      clearTimeout(t);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      unsubConsent();
      window.removeEventListener("veyskill:open-focus-timer", onOpenEvent);
      ambientAudio.stop();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedTimerState(timer);
  }, [timer, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveTimerAmbientSettings(ambient);
    if ((timer.running || zenOpen) && ambient.soundId !== "silent") {
      ambientAudio.start(ambient.soundId, ambient.volume);
    } else if (ambient.soundId === "silent" || (!timer.running && !zenOpen)) {
      ambientAudio.stop();
    }
  }, [hydrated, ambient, timer.running, zenOpen]);

  // Boundary-aligned wall-clock tick scheduler (zero skipped seconds, zero drift)
  useEffect(() => {
    if (!hydrated || !timer.running || !timer.endAtMs) return;
    let tickTimeout: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const nowMs = Date.now();
      const remainMs = timer.endAtMs! - nowMs;
      const left = Math.max(0, Math.ceil(remainMs / 1000));
      if (left <= 0) {
        if (timer.chimeEnabled) playSoftBellChime();
        setSloshKey((k) => k + 1);
        setClockPopKey((k) => k + 1);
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
          setTimer((prev) => ({
            ...prev,
            mode: "focus",
            running: false,
            endAtMs: null,
            remainingSeconds: prev.focusMinutes * 60,
          }));
        }
        return;
      }

      setTimer((prev) =>
        prev.remainingSeconds === left ? prev : { ...prev, remainingSeconds: left }
      );
      // Schedule next wake precisely right after the next whole-second boundary
      const msToNextSecond = remainMs % 1000 || 1000;
      tickTimeout = setTimeout(tick, Math.max(120, msToNextSecond + 16));
    };

    tick();
    return () => {
      cancelled = true;
      if (tickTimeout) clearTimeout(tickTimeout);
    };
  }, [hydrated, timer.running, timer.endAtMs, timer.mode, timer.chimeEnabled, timer.focusMinutes]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const hideWatermarkByRoute = WATERMARK_HIDDEN_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  if (!hydrated || hiddenByRoute || (cookieBannerVisible && !open && !zenOpen)) {
    return null;
  }

  const activeTheme = TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const totalForMode =
    (timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes) * 60;
  const progressRatio =
    totalForMode > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / totalForMode)) : 0;
  const progressPct = Math.round(progressRatio * 100);
  const vesselFillPct = Math.min(96, 36 + progressRatio * 60);
  const pillFillPct = Math.min(100, 42 + progressRatio * 58);

  const ringRadius = 8.5;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - progressRatio);
  const isLight = activeTheme.isLight;
  const isBreak = timer.mode === "break";
  const clock = splitClock(timer.remainingSeconds);

  const waterFrontColor = isBreak ? "rgba(20, 184, 166, 0.58)" : "rgba(14, 165, 233, 0.56)";
  const waterBackColor = isBreak ? "rgba(45, 212, 191, 0.36)" : "rgba(56, 189, 248, 0.36)";
  const waterCrestStroke = isBreak ? "rgba(204, 251, 241, 0.94)" : "rgba(224, 242, 254, 0.95)";
  const waterBodyGrad = isBreak
    ? "bg-linear-to-b from-teal-400/52 via-teal-500/58 to-cyan-700/72"
    : "bg-linear-to-b from-sky-400/50 via-cyan-500/58 to-blue-700/72";

  const showWatermark =
    ambient.watermarkEnabled && timer.running && !zenOpen && !hideWatermarkByRoute;

  // Smooth GPU-only 3D perspective pointer tilt on the droplet pill
  const handlePillPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "mouse" || !pillRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = pillRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const rx = (-ny * 16).toFixed(2);
    const ry = (nx * 18).toFixed(2);
    pillRef.current.style.transform = `perspective(420px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(4px)`;
  };

  const handlePillPointerLeave = () => {
    if (pillRef.current) {
      pillRef.current.style.transform = "";
    }
  };

  const triggerTogglePanel = () => {
    setPillSquishKey((k) => k + 1);
    setRippleKey((k) => k + 1);
    if (open && !closing) {
      setClosing(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 210);
      return;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setClosing(false);
    setOpen(true);
    setSloshKey((k) => k + 1);
  };

  const handleClosePanel = () => {
    setPillSquishKey((k) => k + 1);
    setClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 210);
  };

  const handleStartPause = () => {
    setClockPopKey((k) => k + 1);
    setSloshKey((k) => k + 1);
    setRippleKey((k) => k + 1);
    if (timer.running) {
      setTimer((prev) => ({ ...prev, running: false, endAtMs: null }));
      return;
    }
    const targetEnd = Date.now() + Math.max(1, timer.remainingSeconds) * 1000;
    setTimer((prev) => ({ ...prev, running: true, endAtMs: targetEnd }));
    // Milestone buddy fires STRICTLY ONCE per browser session on first focus start
    if (timer.mode === "focus") {
      triggerCompanionEvent("focus", "Focus mode on — you got this!", {
        onceKey: "focus-start",
      });
    }
  };

  const handleReset = () => {
    setClockPopKey((k) => k + 1);
    setSloshKey((k) => k + 1);
    setTimer((prev) => ({
      ...prev,
      running: false,
      endAtMs: null,
      remainingSeconds:
        (prev.mode === "focus" ? prev.focusMinutes : prev.breakMinutes) * 60,
    }));
  };

  const handleSwitchMode = () => {
    setClockPopKey((k) => k + 1);
    setSloshKey((k) => k + 1);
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
    setClockPopKey((k) => k + 1);
    setSloshKey((k) => k + 1);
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
    setSloshKey((k) => k + 1);
  };

  const handleToggleWatermark = () => {
    setAmbient((prev) => ({ ...prev, watermarkEnabled: !prev.watermarkEnabled }));
  };

  const handleSelectSound = (soundId: AmbientSoundId) => {
    setAmbient((prev) => ({ ...prev, soundId }));
  };

  const handleVolumeChange = (volume: number) => {
    setAmbient((prev) => ({ ...prev, volume }));
    ambientAudio.setVolume(volume);
  };

  return (
    <>
      {/* Giant Translucent Liquid-Water Background Watermark Clock */}
      <WatermarkTimerLayer
        visible={showWatermark}
        mm={clock.mm}
        ss={clock.ss}
        progressRatio={progressRatio}
        isBreak={isBreak}
        running={timer.running}
      />

      {/* Full-Screen Immersive Zen Focus Room */}
      <ZenFocusRoomModal
        open={zenOpen}
        mm={clock.mm}
        ss={clock.ss}
        progressRatio={progressRatio}
        running={timer.running}
        isBreak={isBreak}
        sessionsToday={timer.sessionsToday}
        themeId={themeId}
        watermarkEnabled={ambient.watermarkEnabled}
        soundId={ambient.soundId}
        volume={ambient.volume}
        onClose={() => setZenOpen(false)}
        onStartPause={handleStartPause}
        onReset={handleReset}
        onSwitchMode={handleSwitchMode}
        onSelectTheme={handleSelectTheme}
        onToggleWatermark={handleToggleWatermark}
        onSelectSound={handleSelectSound}
        onVolumeChange={handleVolumeChange}
      />

      <div
        data-testid="focus-genie-dock"
        className="no-print fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]"
        aria-label="Study focus timer dock"
      >
        {/* Compact 3D Jelly Liquid-Glass Genie Water Card */}
        {open && (
          <div
            data-testid="focus-genie-panel"
            className={`${
              closing ? "animate-jelly-card-out" : "animate-jelly-card-in"
            } w-66 sm:w-70 max-w-[calc(100vw-2rem)] rounded-[28px] overflow-hidden border border-white/90 jelly-glass-card bg-white/95 backdrop-blur-xl`}
          >
            {/* 3D Domed Genie Water Vessel */}
            <div className="relative h-32 w-full overflow-hidden rounded-b-3xl">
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
                    ? "bg-linear-to-b from-white/25 via-sky-50/15 to-cyan-950/38"
                    : "bg-linear-to-b from-slate-950/28 via-slate-950/16 to-slate-950/55"
                }`}
              />

              {/* Sloshing 3D Liquid Genie Water Layer */}
              <div
                key={`slosh-${sloshKey}`}
                aria-hidden="true"
                data-testid="genie-water-vessel"
                style={{ height: `${vesselFillPct}%` }}
                className={`pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-(--ease-out) ${
                  sloshKey > 0 ? "animate-jelly-slosh" : ""
                }`}
              >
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
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>

                <div className={`absolute inset-0 top-1 ${waterBodyGrad} backdrop-blur-[1.5px] overflow-hidden`}>
                  {timer.running && (
                    <div className="absolute inset-y-0 w-24 bg-linear-to-r from-transparent via-white/28 to-transparent animate-timer-shimmer" />
                  )}
                  {GENIE_BUBBLES.map((b) => (
                    <span
                      key={b.left}
                      className="absolute bottom-0 rounded-full bg-white/60 border border-white/80 animate-genie-bubble"
                      style={{
                        left: b.left,
                        width: `${b.size}px`,
                        height: `${b.size}px`,
                        animationDelay: b.delay,
                        animationDuration: timer.running ? b.dur : "6.2s",
                        opacity: timer.running ? 0.82 : 0.38,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* 3D Glass Dome Specular Highlight Sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-white/38 via-white/10 to-transparent"
              />

              {/* Top Controls Over Vessel: Mode Badge + Watermark + Zen Room + Mute + Close */}
              <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between z-10">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                    isLight
                      ? "bg-white/85 border-white/95 text-[#0B1220]"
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
                    onClick={handleToggleWatermark}
                    data-testid="timer-watermark-toggle"
                    title={
                      ambient.watermarkEnabled
                        ? "Background watermark: On"
                        : "Background watermark: Off"
                    }
                    aria-label="Toggle page watermark clock"
                    className={`jelly-btn h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                      ambient.watermarkEnabled
                        ? "bg-sky-500 text-white"
                        : isLight
                        ? "bg-white/85 text-slate-700 hover:bg-white"
                        : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                    }`}
                  >
                    <Waves className="w-3 h-3" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setClosing(false);
                      setZenOpen(true);
                    }}
                    data-testid="timer-open-zen-btn"
                    title="Open Zen Focus Room"
                    aria-label="Open full-screen Zen Focus Room"
                    className={`jelly-btn h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                      isLight
                        ? "bg-white/85 text-slate-700 hover:bg-white"
                        : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setTimer((prev) => ({ ...prev, chimeEnabled: !prev.chimeEnabled }))
                    }
                    aria-label={timer.chimeEnabled ? "Mute chime" : "Enable chime"}
                    className={`jelly-btn h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                      isLight
                        ? "bg-white/85 text-slate-700 hover:bg-white"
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
                    onClick={handleClosePanel}
                    aria-label="Minimize timer"
                    className={`jelly-btn h-6 w-6 rounded-full backdrop-blur-md inline-flex items-center justify-center cursor-pointer ${
                      isLight
                        ? "bg-white/85 text-slate-700 hover:bg-white"
                        : "bg-slate-950/45 text-white hover:bg-slate-900/75"
                    }`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Interactive Clickable 3D Jelly Clock Face */}
              <div className="absolute inset-x-0 bottom-3.5 flex justify-center z-10">
                <button
                  type="button"
                  onClick={handleStartPause}
                  data-testid="jelly-clock-face"
                  aria-label={timer.running ? "Pause focus timer" : "Start focus timer"}
                  title={timer.running ? "Click clock to pause" : "Click clock to start"}
                  className="jelly-btn relative px-4 py-1.5 rounded-2xl bg-white/16 hover:bg-white/24 backdrop-blur-sm border border-white/35 shadow-[inset_0_1px_2px_rgba(255,255,255,0.6),0_8px_18px_-8px_rgba(7,35,61,0.45)] cursor-pointer"
                >
                  {rippleKey > 0 && (
                    <span
                      key={`clk-rip-${rippleKey}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-white/75 animate-jelly-ripple"
                    />
                  )}
                  <span
                    key={`clk-pop-${clockPopKey}`}
                    className={`font-display font-extrabold text-[2.25rem] leading-none tracking-[-0.04em] tabular-nums inline-flex items-baseline justify-center text-white drop-shadow-[0_2px_10px_rgba(7,35,61,0.62)] ${
                      clockPopKey > 0 ? "animate-jelly-clock-pop" : ""
                    }`}
                  >
                    <span className="inline-block min-w-[2ch] text-right">{clock.mm}</span>
                    <span className={`mx-0.5 ${timer.running ? "animate-clock-colon" : "opacity-80"}`}>
                      :
                    </span>
                    <span className="inline-block min-w-[2ch] text-left">{clock.ss}</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Compact 3D Jelly Controls */}
            <div className="p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset timer"
                  className="jelly-btn h-8 w-8 rounded-full border border-slate-200/90 bg-slate-50 hover:bg-sky-50 hover:border-sky-200 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleStartPause}
                  data-testid="timer-start-pause"
                  className={`jelly-btn flex-1 h-8 rounded-full text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.38),0_8px_16px_-8px_rgba(14,165,233,0.58)] ${
                    timer.running
                      ? "bg-linear-to-b from-slate-800 to-[#0B1220]"
                      : isBreak
                      ? "bg-linear-to-b from-teal-400 to-teal-600"
                      : "bg-linear-to-b from-sky-400 to-cyan-600"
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
                  className="jelly-btn h-8 w-8 rounded-full border border-slate-200/90 bg-slate-50 hover:bg-sky-50 hover:border-sky-200 text-slate-600 inline-flex items-center justify-center cursor-pointer shrink-0 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9)]"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Presets + inline custom minutes */}
              <div className="flex items-center gap-1">
                {PRESETS.map((p) => {
                  const active =
                    timer.focusMinutes === p.focus && timer.breakMinutes === p.breakM;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleSelectPreset(p.focus, p.breakM)}
                      className={`jelly-btn flex-1 h-7 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                        active
                          ? "bg-[#0B1220] border-[#0B1220] text-white shadow-sm"
                          : "bg-slate-50 border-slate-200/80 text-slate-600 hover:border-sky-300"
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
                  className="w-10 h-7 px-1 rounded-xl border border-slate-200/90 bg-white text-center text-[11px] font-mono-code text-[#0B1220] focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 4 Studio Background Swatches */}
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
                      title={t.label}
                      className={`jelly-btn relative h-7 rounded-xl overflow-hidden border-2 cursor-pointer ${
                        active
                          ? "border-sky-500 ring-2 ring-sky-200"
                          : "border-white/80 hover:border-slate-300 shadow-xs"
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

        {/* Glossy Pointer-Tilting 3D Jelly Water Clock Pill */}
        <button
          ref={pillRef}
          key={`pill-${pillSquishKey}`}
          type="button"
          onClick={triggerTogglePanel}
          onPointerMove={handlePillPointerMove}
          onPointerLeave={handlePillPointerLeave}
          data-testid="focus-genie-pill"
          data-timer-running={timer.running ? "true" : "false"}
          aria-expanded={open && !closing}
          aria-label={open ? "Close focus timer" : "Open focus timer"}
          className={`relative overflow-hidden h-9.5 pl-2 pr-3 rounded-full border inline-flex items-center gap-1.5 text-xs font-bold tabular-nums cursor-pointer backdrop-blur-xl transition-[transform,colors] duration-150 ease-(--ease-out) will-change-transform ${
            pillSquishKey > 0 ? "animate-jelly-squish" : timer.running ? "animate-jelly-float" : ""
          } ${
            timer.running
              ? "bg-[#081526] border-sky-300/55 text-white jelly-glass-pill-dark"
              : "bg-white/90 border-white text-[#0B1220] jelly-glass-pill hover:border-sky-300/90"
          }`}
        >
          {/* 3D Top Gloss Dome Highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1 top-0.5 h-3.5 rounded-full bg-linear-to-b from-white/55 to-transparent z-10"
          />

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
                      ? "rgba(45,212,191,0.6)"
                      : "rgba(56,189,248,0.62)"
                    : isBreak
                    ? "rgba(45,212,191,0.28)"
                    : "rgba(56,189,248,0.3)"
                }
              />
            </svg>
            <span
              className={`block w-full h-full ${
                timer.running
                  ? isBreak
                    ? "bg-linear-to-b from-teal-400/54 to-cyan-600/70"
                    : "bg-linear-to-b from-sky-400/54 to-blue-600/70"
                  : isBreak
                  ? "bg-linear-to-b from-teal-300/24 to-teal-400/38"
                  : "bg-linear-to-b from-sky-300/24 to-cyan-400/38"
              }`}
            />
          </span>

          {/* 3D Animated Clock Icon Ring */}
          <span className="relative z-20 w-5.5 h-5.5 inline-flex items-center justify-center shrink-0">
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
                stroke={timer.running ? "rgba(255,255,255,0.26)" : "rgba(14,165,233,0.2)"}
                strokeWidth="2.3"
              />
              <circle
                cx="12"
                cy="12"
                r={ringRadius}
                fill="none"
                stroke={isBreak ? "#14B8A6" : "#0EA5E9"}
                strokeWidth="2.3"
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

          {/* Crisp Stable Clock Readout (zero blink or width jitter) */}
          <span className="relative z-20 font-mono-code inline-flex items-baseline tabular-nums">
            <span className="inline-block min-w-[2ch] text-right">{clock.mm}</span>
            <span className={timer.running ? "animate-clock-colon" : "opacity-75"}>:</span>
            <span className="inline-block min-w-[2ch] text-left">{clock.ss}</span>
          </span>
          {timer.running && (
            <span
              className={`relative z-20 w-1.5 h-1.5 rounded-full animate-pulse ${
                isBreak ? "bg-teal-300" : "bg-sky-300"
              }`}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    </>
  );
}
