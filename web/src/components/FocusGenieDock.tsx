"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { usePathname } from "next/navigation";
import {
  GripVertical,
  LocateFixed,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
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
const TIMER_POS_KEY = "veyskill_timer_pos_v1";
const MARGIN = 14;
const PILL_W_EST = 132;
const PILL_H_EST = 46;

const PRESETS = [
  { label: "15m", focus: 15, breakM: 3 },
  { label: "25m", focus: 25, breakM: 5 },
  { label: "50m", focus: 50, breakM: 10 },
];

const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const major = i % 5 === 0;
  const rInner = major ? 76 : 79.5;
  const rOuter = 83.5;
  return {
    i,
    major,
    x1: Number((88 + Math.cos(angle) * rInner).toFixed(2)),
    y1: Number((88 + Math.sin(angle) * rInner).toFixed(2)),
    x2: Number((88 + Math.cos(angle) * rOuter).toFixed(2)),
    y2: Number((88 + Math.sin(angle) * rOuter).toFixed(2)),
  };
});

interface DockPosition {
  x: number;
  y: number;
}

function clampPosition(x: number, y: number, w = PILL_W_EST, h = PILL_H_EST): DockPosition {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(MARGIN, window.innerWidth - w - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - h - MARGIN);
  return {
    x: Math.round(Math.max(MARGIN, Math.min(maxX, x))),
    y: Math.round(Math.max(MARGIN, Math.min(maxY, y))),
  };
}

function loadSavedPosition(): DockPosition | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TIMER_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DockPosition>;
    if (typeof parsed.x === "number" && typeof parsed.y === "number") {
      return clampPosition(parsed.x, parsed.y);
    }
  } catch {
    // Ignore malformed position
  }
  return null;
}

function savePosition(pos: DockPosition | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!pos) window.localStorage.removeItem(TIMER_POS_KEY);
    else window.localStorage.setItem(TIMER_POS_KEY, JSON.stringify(pos));
  } catch {
    // Ignore quota errors
  }
}

function splitClock(totalSeconds: number): { mm: string; ss: string } {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return {
    mm: String(Math.floor(safe / 60)).padStart(2, "0"),
    ss: String(safe % 60).padStart(2, "0"),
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
    // Ignore autoplay blocks
  }
}

/**
 * Draggable 3D Spatial Timepiece.
 * - Drag & drop anywhere on screen (persisted in localStorage, viewport-clamped).
 * - Full 3D tilt bezel, counter-rotating gyroscope rings, liquid progress arc & sheen.
 * - Click unfolds a crisp 3D perspective control deck anchored to the orb's quadrant.
 * - No intrusive background watermark clock behind pages.
 */
export function FocusGenieDock() {
  const pathname = usePathname() || "/";
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [zenOpen, setZenOpen] = useState(false);
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);
  const [position, setPosition] = useState<DockPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [quadrant, setQuadrant] = useState<{ openUp: boolean; alignRight: boolean }>({
    openUp: true,
    alignRight: true,
  });

  const [clockPopKey, setClockPopKey] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);
  const [orbPulseKey, setOrbPulseKey] = useState(0);
  const [customOpen, setCustomOpen] = useState(false);
  const pillWrapRef = useRef<HTMLDivElement | null>(null);
  const pillBtnRef = useRef<HTMLButtonElement | null>(null);
  const deckTiltRef = useRef<HTMLDivElement | null>(null);
  const deckGlareRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Drag physics refs (1:1 tracking, zero layout thrash)
  const dragPointerIdRef = useRef<number | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dragStartClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragMovedRef = useRef(false);
  const dragCapturedRef = useRef(false);
  const livePosRef = useRef<DockPosition | null>(null);

  const [timer, setTimer] = useState<PersistedTimerState>(() => getDefaultTimerState());
  const [themeId, setThemeId] = useState<TimerThemeId>("porcelain-studio");
  const [ambient, setAmbient] = useState<TimerAmbientSettings>({
    watermarkEnabled: false,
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
      setAmbient({ ...getTimerAmbientSettings(), watermarkEnabled: false });
      const savedPos = loadSavedPosition();
      setPosition(savedPos);
      livePosRef.current = savedPos;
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
    };
    const onResize = () => {
      setPosition((prev) => {
        if (!prev) return prev;
        const rect = pillWrapRef.current?.getBoundingClientRect();
        const clamped = clampPosition(
          prev.x,
          prev.y,
          rect?.width || PILL_W_EST,
          rect?.height || PILL_H_EST
        );
        livePosRef.current = clamped;
        return clamped;
      });
    };

    window.addEventListener("veyskill:open-focus-timer", onOpenEvent);
    window.addEventListener("resize", onResize);

    return () => {
      clearTimeout(t);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      unsubConsent();
      window.removeEventListener("veyskill:open-focus-timer", onOpenEvent);
      window.removeEventListener("resize", onResize);
      ambientAudio.stop();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    savePersistedTimerState(timer);
  }, [timer, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    saveTimerAmbientSettings({ ...ambient, watermarkEnabled: false });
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
  if (!hydrated || hiddenByRoute || (cookieBannerVisible && !open && !zenOpen)) {
    return null;
  }

  const activeTheme = TIMER_THEMES.find((t) => t.id === themeId) ?? TIMER_THEMES[0];
  const totalForMode = (timer.mode === "focus" ? timer.focusMinutes : timer.breakMinutes) * 60;
  const progressRatio =
    totalForMode > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / totalForMode)) : 0;
  const progressPct = Math.round(progressRatio * 100);
  const isBreak = timer.mode === "break";
  const clock = splitClock(timer.remainingSeconds);

  // Small pill ring metrics
  const miniR = 9;
  const miniCirc = 2 * Math.PI * miniR;
  const miniOffset = miniCirc * (1 - progressRatio);

  const isCustomPreset = !PRESETS.some(
    (p) => p.focus === timer.focusMinutes && p.breakM === timer.breakMinutes
  );

  // Large 3D chronometer dial metrics (176×176 precision SVG)
  const dialR = 68;
  const dialCirc = 2 * Math.PI * dialR;
  const visualArcRatio = Math.max(progressRatio, timer.running ? 0.035 : 0.06);
  const dialOffset = dialCirc * (1 - visualArcRatio);
  const dotAngle = visualArcRatio * Math.PI * 2 - Math.PI / 2;
  const dotX = 88 + Math.cos(dotAngle) * dialR;
  const dotY = 88 + Math.sin(dotAngle) * dialR;

  const updateQuadrantFromRect = (rect: DOMRect) => {
    setQuadrant({
      openUp: rect.top + rect.height / 2 > window.innerHeight * 0.48,
      alignRight: rect.left + rect.width / 2 > window.innerWidth * 0.5,
    });
  };

  // Pointer 3D Drag (window-level listeners guarantee zero dropped fast drags!) & Hover Tilt
  const handlePillPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect = pillWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragPointerIdRef.current = e.pointerId;
    dragStartClientRef.current = { x: e.clientX, y: e.clientY };
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    dragMovedRef.current = false;
    dragCapturedRef.current = false;

    const onWindowMove = (ev: PointerEvent) => {
      if (dragPointerIdRef.current !== ev.pointerId) return;
      const dist = Math.hypot(
        ev.clientX - dragStartClientRef.current.x,
        ev.clientY - dragStartClientRef.current.y
      );
      if (!dragMovedRef.current) {
        if (dist < 7) return;
        dragMovedRef.current = true;
        setIsDragging(true);
      }

      const wrap = pillWrapRef.current;
      const btn = pillBtnRef.current;
      const wRect = wrap?.getBoundingClientRect();
      const clamped = clampPosition(
        ev.clientX - dragOffsetRef.current.dx,
        ev.clientY - dragOffsetRef.current.dy,
        wRect?.width || PILL_W_EST,
        wRect?.height || PILL_H_EST
      );
      livePosRef.current = clamped;
      if (wrap) {
        wrap.style.left = `${clamped.x}px`;
        wrap.style.top = `${clamped.y}px`;
        wrap.style.right = "auto";
        wrap.style.bottom = "auto";
      }
      if (btn) {
        const vx = Math.max(-9, Math.min(9, (ev.clientX - dragStartClientRef.current.x) * 0.035));
        btn.style.transform = `perspective(520px) scale(1.06) translateZ(18px) rotateZ(${vx.toFixed(1)}deg)`;
      }
    };

    const onWindowUp = (ev: PointerEvent) => {
      if (dragPointerIdRef.current !== ev.pointerId) return;
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("pointerup", onWindowUp);
      window.removeEventListener("pointercancel", onWindowUp);

      const wasDragged = dragMovedRef.current;
      dragPointerIdRef.current = null;
      dragCapturedRef.current = false;
      setIsDragging(false);
      if (pillBtnRef.current) pillBtnRef.current.style.transform = "";

      if (wasDragged && livePosRef.current) {
        setPosition(livePosRef.current);
        savePosition(livePosRef.current);
        const wRect = pillWrapRef.current?.getBoundingClientRect();
        if (wRect) updateQuadrantFromRect(wRect);
        window.setTimeout(() => {
          dragMovedRef.current = false;
        }, 60);
      }
    };

    window.addEventListener("pointermove", onWindowMove);
    window.addEventListener("pointerup", onWindowUp);
    window.addEventListener("pointercancel", onWindowUp);
  };

  const handlePillPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    // Subtle idle 3D tilt following cursor (drag moves are handled smoothly on window)
    if (dragPointerIdRef.current !== null || e.pointerType !== "mouse" || !pillBtnRef.current) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = pillBtnRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pillBtnRef.current.style.transform = `perspective(440px) rotateX(${(-ny * 20).toFixed(1)}deg) rotateY(${(nx * 22).toFixed(1)}deg) translateZ(8px)`;
  };

  const handlePillPointerUp = () => {
    // Handled on window listener so fast drags never drop events
  };

  const handlePillPointerLeave = () => {
    if (!isDragging && pillBtnRef.current) {
      pillBtnRef.current.style.transform = "";
    }
  };

  // True 3D multi-layer parallax tilt + moving glass glare across the open chronometer
  const handleDeckPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !deckTiltRef.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = deckTiltRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const rx = (-ny * 13).toFixed(2);
    const ry = (nx * 15).toFixed(2);
    deckTiltRef.current.style.transform = `perspective(1050px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(8px)`;
    if (deckGlareRef.current) {
      const gx = (nx + 0.5) * 100;
      const gy = (ny + 0.5) * 100;
      deckGlareRef.current.style.background = `radial-gradient(circle 190px at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255,255,255,0.42), rgba(79,70,229,0.06) 45%, transparent 72%)`;
      deckGlareRef.current.style.opacity = "1";
    }
  };

  const handleDeckPointerLeave = () => {
    if (deckTiltRef.current) {
      deckTiltRef.current.style.transform = "perspective(1050px) rotateX(0deg) rotateY(0deg) translateZ(0px)";
    }
    if (deckGlareRef.current) {
      deckGlareRef.current.style.opacity = "0";
    }
  };

  const triggerTogglePanel = () => {
    if (dragMovedRef.current) return;
    setOrbPulseKey((k) => k + 1);
    const rect = pillWrapRef.current?.getBoundingClientRect();
    if (rect) updateQuadrantFromRect(rect);

    if (open && !closing) {
      setClosing(true);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setOpen(false);
        setClosing(false);
      }, 190);
      return;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setClosing(false);
    setOpen(true);
    setRippleKey((k) => k + 1);
  };

  const handleClosePanel = () => {
    setClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 190);
  };

  const handleResetPosition = () => {
    livePosRef.current = null;
    setPosition(null);
    savePosition(null);
    setQuadrant({ openUp: true, alignRight: true });
    if (pillWrapRef.current) {
      pillWrapRef.current.style.left = "";
      pillWrapRef.current.style.top = "";
      pillWrapRef.current.style.right = "";
      pillWrapRef.current.style.bottom = "";
    }
  };

  const handleStartPause = () => {
    setClockPopKey((k) => k + 1);
    setRippleKey((k) => k + 1);
    if (timer.running) {
      setTimer((prev) => ({ ...prev, running: false, endAtMs: null }));
      return;
    }
    const targetEnd = Date.now() + Math.max(1, timer.remainingSeconds) * 1000;
    setTimer((prev) => ({ ...prev, running: true, endAtMs: targetEnd }));
    if (timer.mode === "focus") {
      triggerCompanionEvent("focus", "Focus mode on. Lock in.", {
        onceKey: "focus-start",
      });
    }
  };

  const handleReset = () => {
    setClockPopKey((k) => k + 1);
    setTimer((prev) => ({
      ...prev,
      running: false,
      endAtMs: null,
      remainingSeconds: (prev.mode === "focus" ? prev.focusMinutes : prev.breakMinutes) * 60,
    }));
  };

  const handleSwitchMode = () => {
    setClockPopKey((k) => k + 1);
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
    setCustomOpen(false);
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

  const handleSelectSound = (soundId: AmbientSoundId) => {
    setAmbient((prev) => ({ ...prev, soundId }));
  };

  const handleVolumeChange = (volume: number) => {
    setAmbient((prev) => ({ ...prev, volume }));
    ambientAudio.setVolume(volume);
  };

  const rimClass = timer.running
    ? isBreak
      ? "vey-timer-rim-break"
      : "vey-timer-rim-live"
    : "vey-timer-rim-idle";

  const panelPositionClass = `${quadrant.openUp ? "bottom-full mb-3" : "top-full mt-3"} ${
    quadrant.alignRight ? "right-0" : "left-0"
  }`;
  const panelOrigin = `${quadrant.openUp ? "bottom" : "top"} ${
    quadrant.alignRight ? "right" : "left"
  }`;

  return (
    <>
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
        soundId={ambient.soundId}
        volume={ambient.volume}
        onClose={() => setZenOpen(false)}
        onStartPause={handleStartPause}
        onReset={handleReset}
        onSwitchMode={handleSwitchMode}
        onSelectTheme={handleSelectTheme}
        onSelectSound={handleSelectSound}
        onVolumeChange={handleVolumeChange}
      />

      {/* Draggable Anywhere-On-Screen 3D Timepiece Anchor */}
      <div
        ref={pillWrapRef}
        data-testid="focus-genie-dock"
        data-timer-custom-pos={position ? "true" : "false"}
        style={
          position
            ? { left: `${position.x}px`, top: `${position.y}px` }
            : { right: "20px", bottom: "20px" }
        }
        className="no-print fixed z-40"
        aria-label="Draggable 3D study focus timer"
      >
        {/* Unified Porcelain 3D Chronometer Bloom Deck with True Multi-Layer Parallax */}
        {open && (
          <div
            data-testid="focus-genie-panel"
            style={{ transformOrigin: panelOrigin }}
            onPointerMove={handleDeckPointerMove}
            onPointerLeave={handleDeckPointerLeave}
            className={`absolute ${panelPositionClass} ${
              closing ? "vey-timer-3d-close" : "vey-timer-3d-open"
            } w-[278px] sm:w-[290px] max-w-[calc(100vw-24px)] [perspective:1100px]`}
          >
            <div
              ref={deckTiltRef}
              className={`relative p-[1.5px] rounded-[30px] ${rimClass} vey-timer-deck-shadow transition-transform duration-200 ease-out [transform-style:preserve-3d]`}
            >
              <div className="relative rounded-[28.5px] bg-white/95 backdrop-blur-2xl overflow-hidden p-3.5 space-y-3.5 [transform-style:preserve-3d]">
                {/* Dynamic Cursor-Following 3D Glass Glare */}
                <div
                  ref={deckGlareRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 opacity-0 transition-opacity duration-200"
                />

                {/* Soft Ambient Corner Tint Matching Veyskill Brand */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 inset-x-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.09),rgba(13,148,136,0.05)_52%,transparent_75%)]"
                />

                {/* Single Specular Sheen Sweep on Bloom Open */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-16 w-24 bg-gradient-to-r from-transparent via-white/75 to-transparent z-30 vey-timer-sheen"
                />

              {/* Minimal Top Bar: Interactive Focus/Break Pill + Clean Icons */}
              <div className="relative z-20 flex items-center justify-between gap-2 vey-timer-stagger-1">
                <button
                  type="button"
                  onClick={handleSwitchMode}
                  title="Switch between Focus and Break"
                  className={`btn-press h-7 px-2.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    isBreak
                      ? "bg-teal-50 border-teal-200/80 text-teal-800"
                      : "bg-indigo-50/80 border-indigo-200/80 text-[#4F46E5]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      timer.running
                        ? isBreak
                          ? "bg-[#0D9488] animate-pulse"
                          : "bg-[#4F46E5] animate-pulse"
                        : isBreak
                        ? "bg-teal-400"
                        : "bg-indigo-400"
                    }`}
                  />
                  <span>{isBreak ? "Break" : "Focus"}</span>
                  {progressPct > 0 && (
                    <span className="font-mono-code opacity-75">{progressPct}%</span>
                  )}
                </button>

                <div className="flex items-center gap-1">
                  {position && (
                    <button
                      type="button"
                      onClick={handleResetPosition}
                      data-testid="timer-reset-pos-btn"
                      title="Snap back to bottom-right"
                      aria-label="Reset timer position"
                      className="btn-press h-7 w-7 rounded-full bg-slate-100/80 hover:bg-slate-200/80 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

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
                    className="btn-press h-7 w-7 rounded-full bg-slate-100/80 hover:bg-slate-200/80 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setTimer((prev) => ({ ...prev, chimeEnabled: !prev.chimeEnabled }))
                    }
                    aria-label={timer.chimeEnabled ? "Mute chime" : "Enable chime"}
                    className="btn-press h-7 w-7 rounded-full bg-slate-100/80 hover:bg-slate-200/80 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    {timer.chimeEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleClosePanel}
                    aria-label="Minimize timer"
                    className="btn-press h-7 w-7 rounded-full bg-slate-100/80 hover:bg-slate-200/80 text-slate-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Hero Centerpiece: 3-Axis Tourbillon Astrolabe + Raised Floating 3D Dial */}
              <div className="relative z-10 flex items-center justify-center py-2 [perspective:780px] [transform-style:preserve-3d] vey-timer-stagger-2">
                <div className="vey-timer-zero-g relative flex items-center justify-center [transform-style:preserve-3d]">
                  {/* Orbit Axis A (Indigo + glowing bead) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-[208px] h-[208px] rounded-full border border-indigo-500/38 vey-timer-gyro-a"
                    style={{
                      animationDuration: timer.running ? "6.5s" : "11s",
                      transform: "translateZ(20px)",
                    }}
                  >
                    <span className="absolute -top-1 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-[#4F46E5] shadow-[0_0_10px_rgba(79,70,229,0.85)]" />
                  </div>

                  {/* Orbit Axis B (Teal dashed + glowing bead) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-[198px] h-[198px] rounded-full border border-dashed border-teal-500/42 vey-timer-gyro-b"
                    style={{ animationDuration: timer.running ? "8.5s" : "14s" }}
                  >
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-[#0D9488] shadow-[0_0_8px_rgba(13,148,136,0.85)]" />
                  </div>

                  {/* Orbit Axis C (Gold accent micro-ring completing the 3D astrolabe sphere) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-[216px] h-[216px] rounded-full border border-amber-400/28 vey-timer-gyro-c"
                    style={{ animationDuration: timer.running ? "11s" : "18s" }}
                  >
                    <span className="absolute top-1/2 -right-1 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
                  </div>

                  {/* Clickable 176×176 Sculptural Watch Dial (multi-depth translateZ layers) */}
                  <button
                    type="button"
                    onClick={handleStartPause}
                    data-testid="jelly-clock-face"
                    aria-label={timer.running ? "Pause focus timer" : "Start focus timer"}
                    className="group relative h-[176px] w-[176px] rounded-full flex items-center justify-center cursor-pointer transition-transform duration-150 ease-out active:scale-95 [transform-style:preserve-3d]"
                  >
                  {rippleKey > 0 && (
                    <span
                      key={`dial-rip-${rippleKey}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-1 rounded-full border-2 border-indigo-400/65 vey-timer-shockwave"
                    />
                  )}

                  {/* Circular Recessed Glass Scene Window (user's chosen 4K wallpaper inside the dial!) */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-[18px] rounded-full overflow-hidden ring-[3px] ring-white/95 shadow-[0_18px_36px_-10px_rgba(11,18,32,0.34),inset_0_2px_10px_rgba(11,18,32,0.28)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      key={activeTheme.id}
                      src={activeTheme.imageSrc}
                      alt=""
                      className={`w-full h-full object-cover scale-105 animate-timer-theme-fade ${
                        timer.running ? "animate-ken-burns" : ""
                      }`}
                    />
                    <span
                      className={`absolute inset-0 ${
                        isBreak
                          ? "bg-gradient-to-b from-teal-950/24 via-slate-950/38 to-teal-950/72"
                          : "bg-gradient-to-b from-indigo-950/22 via-slate-950/36 to-slate-950/74"
                      }`}
                    />
                    {/* Glossy curved glass upper dome highlight + subtle bottom rim refraction */}
                    <span className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/38 via-white/8 to-transparent" />
                    <span className="absolute inset-x-4 bottom-0 h-6 bg-gradient-to-t from-sky-200/22 to-transparent rounded-full" />
                  </span>

                  {/* Watchmaker 60-tick Bezel + Luminous Gradient Progress Arc (elevated in 3D) */}
                  <svg
                    viewBox="0 0 176 176"
                    className="relative z-10 w-full h-full"
                    style={{ transform: "translateZ(18px)" }}
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="veyTimerArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={isBreak ? "#0D9488" : "#4F46E5"} />
                        <stop offset="55%" stopColor={isBreak ? "#14B8A6" : "#0EA5E9"} />
                        <stop offset="100%" stopColor={isBreak ? "#2DD4BF" : "#0D9488"} />
                      </linearGradient>
                    </defs>

                    {DIAL_TICKS.map((tk) => (
                      <line
                        key={tk.i}
                        x1={tk.x1}
                        y1={tk.y1}
                        x2={tk.x2}
                        y2={tk.y2}
                        stroke={tk.major ? "rgba(11,18,32,0.42)" : "rgba(148,163,184,0.45)"}
                        strokeWidth={tk.major ? "1.6" : "1"}
                        strokeLinecap="round"
                      />
                    ))}

                    <circle
                      cx="88"
                      cy="88"
                      r={dialR}
                      fill="none"
                      stroke="rgba(226,232,240,0.85)"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="88"
                      cy="88"
                      r={dialR}
                      fill="none"
                      stroke="url(#veyTimerArcGrad)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={dialCirc}
                      strokeDashoffset={dialOffset}
                      transform="rotate(-90 88 88)"
                      className="transition-[stroke-dashoffset] duration-700 ease-linear"
                    />
                    <circle
                      cx={dotX}
                      cy={dotY}
                      r={timer.running ? "4.6" : "3.6"}
                      fill="#ffffff"
                      stroke={isBreak ? "#0D9488" : "#4F46E5"}
                      strokeWidth="2"
                    />
                  </svg>

                  {/* Crisp Floating 3D Numerals (levitating above the glass dome with per-second 3D flip!) */}
                  <div
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center"
                    style={{ transform: "translateZ(38px)" }}
                  >
                    <span
                      key={`clk-pop-${clockPopKey}`}
                      className={`font-display font-extrabold text-[2.2rem] leading-none tracking-[-0.045em] tabular-nums text-white drop-shadow-[0_6px_18px_rgba(7,35,61,0.82)] inline-flex items-baseline ${
                        clockPopKey > 0 ? "animate-jelly-clock-pop" : ""
                      }`}
                    >
                      <span className="inline-block min-w-[2ch] text-right">{clock.mm}</span>
                      <span
                        className={`mx-0.5 ${timer.running ? "animate-clock-colon" : "opacity-80"}`}
                      >
                        :
                      </span>
                      <span
                        key={timer.running ? `sec-${clock.ss}` : "sec-idle"}
                        className={`inline-block min-w-[2ch] text-left ${
                          timer.running ? "vey-timer-sec-flip" : ""
                        }`}
                      >
                        {clock.ss}
                      </span>
                    </span>
                    <span className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-white/85 group-hover:text-white transition-colors">
                      {timer.running ? "Tap to pause" : "Tap to start"}
                    </span>
                  </div>
                </button>
                </div>
              </div>

              {/* Clean Tactile Transport Buttons */}
              <div className="relative z-10 flex items-center gap-2 vey-timer-stagger-3">
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset timer"
                  className="btn-press h-10 w-10 rounded-full border border-slate-200/90 bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0 shadow-[inset_0_1px_0_#ffffff]"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleStartPause}
                  data-testid="timer-start-pause"
                  className={`btn-press flex-1 h-10 rounded-full text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-10px_rgba(11,18,32,0.45)] transition-colors ${
                    timer.running
                      ? isBreak
                        ? "bg-[#0D9488] hover:bg-teal-700"
                        : "bg-[#4F46E5] hover:bg-indigo-700"
                      : "bg-[#0B1220] hover:bg-[#4F46E5]"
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
                      <span>Start Focus</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSwitchMode}
                  aria-label="Switch focus or break"
                  className="btn-press h-10 w-10 rounded-full border border-slate-200/90 bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0 shadow-[inset_0_1px_0_#ffffff]"
                >
                  <SkipForward className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Swiss-Clean Bottom Bar: Non-Redundant Presets + 4 Balanced Scene Orbs */}
              <div className="relative z-10 flex items-center justify-between gap-2 pt-1 border-t border-slate-100 vey-timer-stagger-4">
                <div className="inline-flex items-center p-0.5 rounded-full bg-slate-100/90 border border-slate-200/75">
                  {PRESETS.map((p) => {
                    const active =
                      !customOpen &&
                      timer.focusMinutes === p.focus &&
                      timer.breakMinutes === p.breakM;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handleSelectPreset(p.focus, p.breakM)}
                        className={`btn-press h-6 px-2.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          active
                            ? "bg-white text-[#0B1220] shadow-xs"
                            : "text-slate-500 hover:text-[#0B1220]"
                        }`}
                      >
                        {p.focus}
                      </button>
                    );
                  })}
                  {customOpen || isCustomPreset ? (
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={timer.focusMinutes}
                      onChange={(e) => handleCustomFocusChange(e.target.value)}
                      onBlur={() => {
                        if (!isCustomPreset) setCustomOpen(false);
                      }}
                      autoFocus={customOpen}
                      aria-label="Custom focus minutes"
                      title="Custom minutes (5–120)"
                      className="w-10 h-6 px-1 rounded-full bg-white text-center text-[10px] font-mono-code font-bold text-[#4F46E5] shadow-xs focus:outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCustomOpen(true)}
                      aria-label="Set custom focus minutes"
                      title="Custom minutes"
                      className="btn-press h-6 px-2 rounded-full text-[10px] font-bold text-slate-500 hover:text-[#0B1220] cursor-pointer"
                    >
                      +
                    </button>
                  )}
                </div>

                {/* 4 Balanced Circular Wallpaper Beads */}
                <div className="flex items-center gap-1.5 pr-0.5">
                  {TIMER_THEMES.map((t) => {
                    const active = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTheme(t.id)}
                        data-testid={`timer-theme-${t.id}`}
                        aria-label={`Use ${t.label} scene`}
                        title={t.label}
                        className={`btn-press h-5 w-5 rounded-full overflow-hidden border cursor-pointer transition-transform ${
                          active
                            ? "border-[#4F46E5] ring-2 ring-indigo-200/90 scale-110"
                            : "border-white shadow-xs opacity-75 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.imageSrc} alt={t.label} className="w-full h-full object-cover" />
                      </button>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          </div>
        )}

        {/* Click Shockwave Halo + Draggable 3D Machined Glass Timepiece Orb / Pill */}
        {orbPulseKey > 0 && (
          <span
            key={`orb-wave-${orbPulseKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#4F46E5]/55 vey-timer-shockwave"
          />
        )}
        <button
          ref={pillBtnRef}
          type="button"
          onClick={triggerTogglePanel}
          onPointerDown={handlePillPointerDown}
          onPointerMove={handlePillPointerMove}
          onPointerUp={handlePillPointerUp}
          onPointerCancel={handlePillPointerUp}
          onPointerLeave={handlePillPointerLeave}
          data-testid="focus-genie-pill"
          data-timer-running={timer.running ? "true" : "false"}
          aria-expanded={open && !closing}
          aria-label={open ? "Close focus timer" : "Open or drag 3D focus timer"}
          title="Click to open · Drag anywhere on screen"
          className={`group relative p-[2px] rounded-full touch-none select-none will-change-transform transition-[transform,box-shadow] duration-150 ease-out ${
            isDragging ? "cursor-grabbing vey-timer-orb-lifted" : "cursor-grab"
          } ${rimClass} ${
            timer.running ? "vey-timer-orb-shadow-dark" : "vey-timer-orb-shadow"
          }`}
        >
          <span
            className={`relative h-10 pl-1.5 pr-3 rounded-full inline-flex items-center gap-1.5 overflow-hidden backdrop-blur-2xl ${
              timer.running ? "bg-[#081526]/95 text-white" : "bg-white/95 text-[#0B1220]"
            }`}
          >
            {/* 3D Specular Dome Highlight */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-1 top-0.5 h-3.5 rounded-full bg-gradient-to-b ${
                timer.running ? "from-white/30 to-transparent" : "from-white/85 to-transparent"
              }`}
            />

            {/* Subtle Drag Affordance */}
            <GripVertical
              aria-hidden="true"
              className={`relative z-10 w-3 h-3 -mr-0.5 opacity-40 group-hover:opacity-80 transition-opacity ${
                timer.running ? "text-white" : "text-slate-500"
              }`}
            />

            {/* Miniature 3D Progress Ring + Timer Icon */}
            <span className="relative z-10 w-6 h-6 inline-flex items-center justify-center shrink-0">
              <svg className="w-6 h-6 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
                <circle
                  cx="12"
                  cy="12"
                  r={miniR}
                  fill="none"
                  stroke={timer.running ? "rgba(255,255,255,0.2)" : "rgba(79,70,229,0.16)"}
                  strokeWidth="2.4"
                />
                <circle
                  cx="12"
                  cy="12"
                  r={miniR}
                  fill="none"
                  stroke={isBreak ? "#14B8A6" : timer.running ? "#38BDF8" : "#4F46E5"}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeDasharray={miniCirc}
                  strokeDashoffset={miniOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <Timer
                className={`w-2.5 h-2.5 absolute ${
                  timer.running
                    ? isBreak
                      ? "text-teal-300"
                      : "text-sky-300"
                    : isBreak
                    ? "text-teal-600"
                    : "text-[#4F46E5]"
                }`}
                aria-hidden="true"
              />
            </span>

            {/* Crisp Stable Clock Digits */}
            <span className="relative z-10 font-mono-code text-xs font-extrabold tracking-tight inline-flex items-baseline tabular-nums">
              <span className="inline-block min-w-[2ch] text-right">{clock.mm}</span>
              <span className={timer.running ? "animate-clock-colon" : "opacity-75"}>:</span>
              <span className="inline-block min-w-[2ch] text-left">{clock.ss}</span>
            </span>

            {timer.running && (
              <span
                aria-hidden="true"
                className={`relative z-10 h-1.5 w-1.5 rounded-full animate-pulse ${
                  isBreak ? "bg-teal-300" : "bg-sky-300"
                }`}
              />
            )}
          </span>
        </button>
      </div>
    </>
  );
}
