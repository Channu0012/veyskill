"use client";

import { useEffect } from "react";
import {
  CloudRain,
  Droplets,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import {
  TIMER_THEMES,
  type AmbientSoundId,
  type TimerThemeId,
} from "@/lib/activity";

const SOUND_OPTIONS: { id: AmbientSoundId; label: string; icon: typeof VolumeX }[] = [
  { id: "silent", label: "Silent", icon: VolumeX },
  { id: "rain", label: "Rain", icon: CloudRain },
  { id: "ocean", label: "Ocean", icon: Waves },
  { id: "brown", label: "Library", icon: Volume2 },
];

const ZEN_BUBBLES = [
  { left: "12%", size: 8, delay: "0s", dur: "4.2s" },
  { left: "26%", size: 5, delay: "1.3s", dur: "5.1s" },
  { left: "44%", size: 10, delay: "0.6s", dur: "4.7s" },
  { left: "63%", size: 6, delay: "1.9s", dur: "5.4s" },
  { left: "78%", size: 7, delay: "0.9s", dur: "4.4s" },
  { left: "89%", size: 5, delay: "2.1s", dur: "4.9s" },
];

interface ZenFocusRoomModalProps {
  open: boolean;
  mm: string;
  ss: string;
  progressRatio: number;
  running: boolean;
  isBreak: boolean;
  sessionsToday: number;
  themeId: TimerThemeId;
  watermarkEnabled: boolean;
  soundId: AmbientSoundId;
  volume: number;
  onClose: () => void;
  onStartPause: () => void;
  onReset: () => void;
  onSwitchMode: () => void;
  onSelectTheme: (id: TimerThemeId) => void;
  onToggleWatermark: () => void;
  onSelectSound: (id: AmbientSoundId) => void;
  onVolumeChange: (val: number) => void;
}

/**
 * Full-screen glassmorphic Zen Focus Room.
 * Combines 4K studio wallpapers, rising animated genie water, synthesized Web Audio
 * soundscapes (Rain / Ocean / Library), session dots, and Space/W/Esc shortcuts.
 */
export function ZenFocusRoomModal({
  open,
  mm,
  ss,
  progressRatio,
  running,
  isBreak,
  sessionsToday,
  themeId,
  watermarkEnabled,
  soundId,
  volume,
  onClose,
  onStartPause,
  onReset,
  onSwitchMode,
  onSelectTheme,
  onToggleWatermark,
  onSelectSound,
  onVolumeChange,
}: ZenFocusRoomModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === " ") {
        e.preventDefault();
        onStartPause();
      } else if (e.key.toLowerCase() === "w") {
        onToggleWatermark();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, onStartPause, onToggleWatermark]);

  if (!open) return null;

  const activeTheme = TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const vesselFillPct = Math.min(94, 24 + progressRatio * 70);
  const progressPct = Math.round(progressRatio * 100);
  const waterBodyGrad = isBreak
    ? "bg-linear-to-b from-teal-400/42 via-teal-500/48 to-emerald-800/62"
    : "bg-linear-to-b from-sky-400/38 via-cyan-500/48 to-indigo-900/62";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zen Focus Room"
      data-testid="zen-focus-room"
      className="no-print fixed inset-0 z-50 overflow-hidden bg-[#081526] text-white animate-cookie-dock-in"
    >
      {/* 4K Studio Background Wallpaper */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={activeTheme.id}
        src={activeTheme.imageSrc}
        alt={`${activeTheme.label} zen background`}
        className={`absolute inset-0 w-full h-full object-cover animate-timer-theme-fade ${
          running ? "animate-ken-burns" : ""
        }`}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-0 ${
          activeTheme.isLight
            ? "bg-linear-to-b from-slate-900/35 via-slate-900/30 to-slate-950/65"
            : "bg-linear-to-b from-slate-950/45 via-slate-950/32 to-slate-950/72"
        }`}
      />

      {/* Rising Full-Viewport Genie Water Layer */}
      <div
        aria-hidden="true"
        style={{ height: `${vesselFillPct}%` }}
        className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-(--ease-out)"
      >
        <svg
          viewBox="0 0 1200 40"
          preserveAspectRatio="none"
          className="absolute -top-8 left-0 w-[200%] h-10 animate-genie-wave-back-fast"
          style={{ animationPlayState: running ? "running" : "paused" }}
        >
          <path
            d="M0,20 C150,0 300,40 450,20 C600,0 750,40 900,20 C1050,0 1125,30 1200,20 L1200,40 L0,40 Z"
            fill={isBreak ? "rgba(45,212,191,0.34)" : "rgba(56,189,248,0.34)"}
          />
        </svg>

        <svg
          viewBox="0 0 1200 40"
          preserveAspectRatio="none"
          className="absolute -top-6 left-0 w-[200%] h-9 animate-genie-wave-front-fast"
          style={{ animationPlayState: running ? "running" : "paused" }}
        >
          <path
            d="M0,20 C120,40 240,0 360,20 C480,40 600,0 720,20 C840,40 960,0 1080,20 C1140,30 1170,24 1200,20 L1200,40 L0,40 Z"
            fill={isBreak ? "rgba(20,184,166,0.44)" : "rgba(14,165,233,0.44)"}
          />
          <path
            d="M0,20 C120,40 240,0 360,20 C480,40 600,0 720,20 C840,40 960,0 1080,20 C1140,30 1170,24 1200,20"
            fill="none"
            stroke="rgba(224,242,254,0.85)"
            strokeWidth="2"
          />
        </svg>

        <div className={`absolute inset-0 top-2 ${waterBodyGrad} backdrop-blur-[2px] overflow-hidden`}>
          {ZEN_BUBBLES.map((b) => (
            <span
              key={b.left}
              className="absolute bottom-0 rounded-full bg-white/45 border border-white/65 animate-genie-bubble"
              style={{
                left: b.left,
                width: `${b.size}px`,
                height: `${b.size}px`,
                animationDelay: b.delay,
                animationDuration: running ? b.dur : "7.5s",
                opacity: running ? 0.65 : 0.25,
              }}
            />
          ))}
        </div>
      </div>

      {/* Foreground Glass Controls */}
      <div className="absolute inset-0 z-10 h-full flex flex-col justify-between p-5 sm:p-8 max-w-6xl mx-auto">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/14 border border-white/25 backdrop-blur-md text-xs font-bold">
              <Droplets className={`w-3.5 h-3.5 ${isBreak ? "text-teal-300" : "text-sky-300"}`} />
              <span>{isBreak ? "Break Session" : "Zen Focus Room"}</span>
              {progressPct > 0 && (
                <span className="font-mono-code opacity-80">· {progressPct}%</span>
              )}
            </span>

            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/25 border border-white/15 backdrop-blur-md text-xs font-medium text-white/90"
              title="Completed focus sessions today"
            >
              <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
              <span className="tabular-nums">{sessionsToday} today</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleWatermark}
              data-testid="zen-watermark-toggle"
              className={`btn-press h-9 px-3.5 rounded-full border backdrop-blur-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                watermarkEnabled
                  ? "bg-sky-400/30 border-sky-300/60 text-white"
                  : "bg-white/12 border-white/20 text-white/75 hover:bg-white/20"
              }`}
            >
              <Waves className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                Page watermark: {watermarkEnabled ? "On" : "Off"}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit Zen Focus Room"
              data-testid="zen-close-btn"
              className="btn-press h-9 w-9 rounded-full bg-white/14 hover:bg-white/24 border border-white/25 backdrop-blur-md inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Center Monumental Clickable Clock */}
        <div className="flex flex-col items-center justify-center gap-7 text-center">
          <button
            type="button"
            onClick={onStartPause}
            aria-label={running ? "Pause focus timer" : "Start focus timer"}
            className="jelly-btn px-8 py-4 rounded-[36px] bg-white/10 hover:bg-white/16 border border-white/25 backdrop-blur-md shadow-[inset_0_2px_3px_rgba(255,255,255,0.45),0_28px_72px_-20px_rgba(0,0,0,0.45)] cursor-pointer"
          >
            <div className="font-display font-extrabold text-[clamp(4.5rem,16vw,10.5rem)] leading-none tracking-[-0.045em] tabular-nums inline-flex items-baseline drop-shadow-[0_6px_28px_rgba(7,35,61,0.55)]">
              <span className="inline-block min-w-[2ch] text-right">{mm}</span>
              <span className={`font-semibold mx-1 ${running ? "animate-clock-colon" : "opacity-75"}`}>:</span>
              <span className="inline-block min-w-[2ch] text-left">{ss}</span>
            </div>
          </button>

          {/* Main Transport Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset timer"
              className="jelly-btn h-12 w-12 rounded-full bg-white/14 hover:bg-white/24 border border-white/25 backdrop-blur-md inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onStartPause}
              data-testid="zen-start-pause"
              className={`jelly-btn h-12 px-8 rounded-full text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg ${
                running
                  ? "bg-white text-[#0B1220]"
                  : isBreak
                  ? "bg-linear-to-b from-teal-400 to-teal-600 text-white"
                  : "bg-linear-to-b from-sky-400 to-cyan-600 text-white"
              }`}
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Start Focus</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSwitchMode}
              aria-label="Switch focus or break"
              className="jelly-btn h-12 w-12 rounded-full bg-white/14 hover:bg-white/24 border border-white/25 backdrop-blur-md inline-flex items-center justify-center cursor-pointer"
            >
              <SkipForward className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom Dock: Ambient Soundscapes + Theme Swatches */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-black/30 border border-white/18 backdrop-blur-xl p-3.5 sm:px-5">
          {/* Web Audio Ambient Soundscape Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SOUND_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = soundId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`zen-sound-${opt.id}`}
                  onClick={() => onSelectSound(opt.id)}
                  className={`btn-press h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    active
                      ? "bg-white text-[#0B1220] border-white"
                      : "bg-white/10 text-white/85 border-white/15 hover:bg-white/20"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
            {soundId !== "silent" && (
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Ambient sound volume"
                className="w-20 accent-sky-300 ml-1 cursor-pointer"
              />
            )}
          </div>

          {/* 4 Studio Wallpaper Swatches + Shortcuts Hint */}
          <div className="flex items-center justify-between md:justify-end gap-3">
            <div className="flex items-center gap-1.5">
              {TIMER_THEMES.map((t) => {
                const active = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    aria-label={`Use ${t.label} scene`}
                    title={t.label}
                    className={`jelly-btn h-7 w-11 rounded-lg overflow-hidden border-2 cursor-pointer ${
                      active ? "border-sky-300 ring-2 ring-sky-300/40" : "border-white/30"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.imageSrc} alt={t.label} className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>
            <span className="hidden lg:inline text-[11px] font-mono-code text-white/60">
              Space · W · Esc
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
