"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { ArrowRight, Crown, Flame, Pause, Play, Plus, Sparkles, Trophy } from "lucide-react";
import { ScrollReveal } from "@/components/MotionPrimitives";
import { subscribeLeaderboardLive } from "@/lib/cloudClient";
import type { PublicRankedLearner } from "@/lib/rankingShared";

interface RankingsPayload {
  ok?: boolean;
  leaderboard?: PublicRankedLearner[];
  totalLearners?: number;
}

const SLOT_COUNT = 10;
const FRONT_ANGLE = Math.PI / 2; // sin(θ) = +1 → closest to viewer
const STEP_ANGLE = (Math.PI * 2) / SLOT_COUNT;
const AUTO_SPEED_RAD_PER_SEC = 0.24; // lively, silky ~26s non-stop lap
const VELOCITY_DECAY_PER_FRAME = 0.95;

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return "bg-amber-400 text-[#0B1220] shadow-[0_4px_14px_-4px_rgba(245,158,11,0.85)]";
  }
  if (rank === 2) {
    return "bg-slate-200 text-[#0B1220] border border-slate-300/90";
  }
  if (rank === 3) {
    return "bg-orange-200 text-orange-950 border border-orange-300/90";
  }
  return "bg-[#0B1220] text-white";
}

function getRingClass(rank: number): string {
  if (rank === 1) return "vey-rank-beam-gold p-[3px]";
  if (rank === 2) return "bg-gradient-to-br from-slate-300 via-white to-slate-400 p-[2.5px]";
  if (rank === 3) return "bg-gradient-to-br from-orange-300 via-amber-100 to-orange-400 p-[2.5px]";
  return "bg-gradient-to-br from-indigo-200/90 via-white to-teal-200/90 p-[2px]";
}

function shortName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ");
  const first = clean.split(" ")[0] || clean;
  return first.length > 10 ? `${first.slice(0, 9)}…` : first;
}

function RankAvatar({
  learner,
  broken,
  onError,
}: {
  learner: PublicRankedLearner;
  broken: boolean;
  onError: () => void;
}) {
  if (learner.photoUrl && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={learner.photoUrl}
        alt=""
        draggable={false}
        className="w-full h-full rounded-full object-cover select-none"
        referrerPolicy="no-referrer"
        onError={onError}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="w-full h-full rounded-full bg-gradient-to-br from-indigo-50 via-white to-teal-50 text-[#0B1220] font-display font-extrabold text-sm sm:text-base inline-flex items-center justify-center select-none"
    >
      {learner.publicName.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TopRankingsPodium() {
  const [rows, setRows] = useState<PublicRankedLearner[]>([]);
  const [totalLearners, setTotalLearners] = useState(0);
  const [loading, setLoading] = useState(true);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, true>>({});
  const [peekRank, setPeekRank] = useState<number | null>(null);
  const [isOrbitPaused, setIsOrbitPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [arenaSize, setArenaSize] = useState({ width: 960, isMobile: false });

  const sectionRef = useRef<HTMLElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sparkARef = useRef<SVGCircleElement | null>(null);
  const sparkBRef = useRef<SVGCircleElement | null>(null);
  const peekTimerRef = useRef<number | null>(null);

  // Physics refs (zero React setState inside rAF → rock-solid 60fps nonstop spin)
  const angleRef = useRef<number>(FRONT_ANGLE);
  const velocityRef = useRef<number>(0);
  const isVisibleRef = useRef<boolean>(true);
  const isOrbitPausedRef = useRef<boolean>(false);
  const isHoveringArenaRef = useRef<boolean>(false);
  const isFocusedWithinArenaRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragLastXRef = useRef<number>(0);
  const dragLastTimeRef = useRef<number>(0);
  const dragMovedRef = useRef<boolean>(false);
  const dragCapturedRef = useRef<boolean>(false);

  // Fetch real live top 10 standings & react to live rank updates
  useEffect(() => {
    let active = true;
    fetch("/api/rankings?limit=10", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RankingsPayload | null) => {
        if (!active || !data?.ok) return;
        const list = Array.isArray(data.leaderboard) ? data.leaderboard.slice(0, SLOT_COUNT) : [];
        setRows(list);
        setTotalLearners(Number(data.totalLearners) || list.length);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = subscribeLeaderboardLive((payload) => {
      if (!active) return;
      const list = payload.leaderboard.slice(0, SLOT_COUNT);
      setRows(list);
      setTotalLearners(payload.totalLearners || list.length);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Respect OS reduced-motion preference
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  // Responsive ellipse geometry via ResizeObserver
  useEffect(() => {
    const el = arenaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const w = el.clientWidth || 960;
      setArenaSize({ width: w, isMobile: w < 640 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 0% CPU when scrolled out of view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries.some((e) => e.isIntersecting);
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Cleanup tap-peek timer on unmount
  useEffect(() => {
    return () => {
      if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    };
  }, []);

  const slots = useMemo(() => {
    const byRank = new Map<number, PublicRankedLearner>();
    for (const r of rows) {
      if (r.rank >= 1 && r.rank <= SLOT_COUNT) byRank.set(r.rank, r);
    }
    return Array.from({ length: SLOT_COUNT }, (_, i) => ({
      index: i,
      rank: i + 1,
      learner: byRank.get(i + 1) ?? null,
    }));
  }, [rows]);

  // Ultra-compact sculpted 3D ring dimensions with crisp clearance around central glass core
  const isMobile = arenaSize.isMobile;
  const rx = isMobile
    ? Math.max(126, Math.min(168, arenaSize.width * 0.41))
    : Math.max(260, Math.min(440, arenaSize.width * 0.42));
  const ry = isMobile ? Math.max(66, rx * 0.46) : Math.max(96, rx * 0.248);
  const arenaHeight = isMobile ? 276 : 338;
  const cx = arenaSize.width / 2;
  const cy = isMobile ? 138 : 168;

  // Direct GPU transform projection — back arc passes BEHIND core (z 5–16), front arc sweeps IN FRONT (z 22–44)
  const layoutNodes = useCallback(
    (thetaBase: number) => {
      for (let i = 0; i < SLOT_COUNT; i++) {
        const el = nodeRefs.current[i];
        if (!el) continue;
        const theta = thetaBase + i * STEP_ANGLE;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const depth = (sinT + 1) * 0.5; // 0 = farthest back, 1 = dead front

        const x = cosT * rx;
        // Subtle 3D tilted bowl arc
        const y = sinT * ry - (1 - depth) * (isMobile ? 8 : 12);
        const scale = (isMobile ? 0.54 : 0.62) + Math.pow(depth, 1.08) * (isMobile ? 0.48 : 0.5);
        const opacity = 0.56 + Math.pow(depth, 1.25) * 0.44;
        const zIndex = depth < 0.5 ? Math.round(5 + depth * 22) : Math.round(22 + (depth - 0.5) * 44);

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(zIndex);
      }

      // Lock both luminous sparks strictly onto the primary tilted orbital track (opposite phases)
      if (sparkARef.current) {
        const a = -thetaBase * 1.45;
        sparkARef.current.setAttribute("cx", (cx + Math.cos(a) * rx).toFixed(1));
        sparkARef.current.setAttribute("cy", (cy + Math.sin(a) * ry).toFixed(1));
      }
      if (sparkBRef.current) {
        const b = thetaBase * 1.15 + Math.PI;
        sparkBRef.current.setAttribute("cx", (cx + Math.cos(b) * (rx + (isMobile ? 16 : 26))).toFixed(1));
        sparkBRef.current.setAttribute("cy", (cy + Math.sin(b) * (ry + (isMobile ? 8 : 12))).toFixed(1));
      }
    },
    [cx, cy, isMobile, rx, ry]
  );

  // Collect DOM node handles once when loaded or resized
  useEffect(() => {
    const container = arenaRef.current;
    if (container) {
      const handles: (HTMLDivElement | null)[] = new Array(SLOT_COUNT).fill(null);
      container.querySelectorAll<HTMLDivElement>("[data-orbit-node]").forEach((el) => {
        const idx = Number(el.dataset.orbitNode);
        if (Number.isInteger(idx) && idx >= 0 && idx < SLOT_COUNT) {
          handles[idx] = el;
        }
      });
      nodeRefs.current = handles;
    }
    layoutNodes(angleRef.current);
  }, [layoutNodes, loading]);

  // Sync explicit orbit pause ref without restarting rAF
  useEffect(() => {
    isOrbitPausedRef.current = isOrbitPaused;
  }, [isOrbitPaused]);

  // Continuous non-stop 60fps orbital loop (smoothly blends drag momentum into auto-orbit; pauses on user toggle, hover, or focus-within)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const hidden = typeof document !== "undefined" && document.hidden;
      const autoPaused =
        isOrbitPausedRef.current ||
        isHoveringArenaRef.current ||
        isFocusedWithinArenaRef.current;
      if (!hidden && isVisibleRef.current) {
        if (isDraggingRef.current) {
          layoutNodes(angleRef.current);
        } else if (Math.abs(velocityRef.current) > 0.008) {
          angleRef.current += velocityRef.current * dt;
          velocityRef.current *= Math.pow(VELOCITY_DECAY_PER_FRAME, dt * 60);
          layoutNodes(angleRef.current);
        } else if (!reducedMotion && !autoPaused) {
          angleRef.current += AUTO_SPEED_RAD_PER_SEC * dt;
          layoutNodes(angleRef.current);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [layoutNodes, reducedMotion]);

  // 1:1 Pointer Drag + Flick Momentum (Apple Design §§2, 5, 6, 10)
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    isDraggingRef.current = false;
    dragCapturedRef.current = false;
    dragMovedRef.current = false;
    dragPointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    dragLastXRef.current = e.clientX;
    dragLastTimeRef.current = performance.now();
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    const now = performance.now();
    const totalDx = e.clientX - dragStartXRef.current;

    if (!dragMovedRef.current) {
      if (Math.abs(totalDx) < 8) return;
      dragMovedRef.current = true;
      isDraggingRef.current = true;
      if (!dragCapturedRef.current) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragCapturedRef.current = true;
        } catch {}
      }
    }

    const dx = e.clientX - dragLastXRef.current;
    const dtSec = Math.max(0.008, (now - dragLastTimeRef.current) / 1000);
    const dTheta = -dx * (isMobile ? 0.009 : 0.0056);

    angleRef.current += dTheta;
    velocityRef.current = velocityRef.current * 0.35 + (dTheta / dtSec) * 0.65;

    dragLastXRef.current = e.clientX;
    dragLastTimeRef.current = now;
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    if (dragCapturedRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
    const wasDragging = dragMovedRef.current;
    isDraggingRef.current = false;
    dragCapturedRef.current = false;
    dragPointerIdRef.current = null;

    if (wasDragging) {
      velocityRef.current = Math.max(-5.2, Math.min(5.2, velocityRef.current));
      requestAnimationFrame(() => {
        dragMovedRef.current = false;
      });
    }
  };

  const triggerPeek = useCallback((rank: number, autoClear: boolean) => {
    setPeekRank(rank);
    if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    if (autoClear) {
      peekTimerRef.current = window.setTimeout(() => {
        setPeekRank(null);
      }, 3200);
    }
  }, []);

  const handleNodeHover = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      const rank = Number(e.currentTarget.dataset.rankNum);
      if (Number.isInteger(rank)) triggerPeek(rank, false);
    },
    [triggerPeek]
  );

  const handleNodeLeave = useCallback(() => {
    if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    setPeekRank(null);
  }, []);

  const handleNodeClick = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (dragMovedRef.current) return;
      const rank = Number(e.currentTarget.dataset.rankNum);
      if (Number.isInteger(rank)) {
        triggerPeek(rank, true);
        // Subtle celebratory velocity nudge so the ring feels physically alive on tap
        if (!reducedMotion && Math.abs(velocityRef.current) < 0.6) {
          velocityRef.current = 0.72;
        }
      }
    },
    [reducedMotion, triggerPeek]
  );

  const markBrokenPhoto = useCallback((uid: string) => {
    setBrokenPhotos((prev) => (prev[uid] ? prev : { ...prev, [uid]: true }));
  }, []);

  const peekLearner =
    peekRank !== null ? slots[peekRank - 1]?.learner ?? null : null;
  const openCount = Math.max(0, SLOT_COUNT - rows.length);

  return (
    <section
      ref={sectionRef}
      id="rankings"
      data-testid="home-top3-podium"
      className="vey-section-band relative overflow-hidden py-12 sm:py-16"
    >
      {/* Delicate 3D porcelain gallery backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto h-[260px] max-w-4xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(79,70,229,0.075),rgba(13,148,136,0.045)_42%,transparent_72%)]"
      />

      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 space-y-4 sm:space-y-5">
        {/* Sleek Short Header */}
        <ScrollReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Live Leaderboard Orbit</span>
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220] tracking-tight">
                Top 10 learners, spinning live.
              </h2>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setIsOrbitPaused((prev) => !prev)}
                aria-pressed={isOrbitPaused}
                data-testid="podium-orbit-toggle"
                className="btn-press h-9 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isOrbitPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Play</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
                <span className="sr-only"> leaderboard orbit rotation</span>
              </button>

              <Link
                href="/dashboard?tab=rankings"
                className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>View Standings</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </ScrollReveal>

        {/* Compact Non-Stop 3D Gyroscope Orbital Stage */}
        <div
          ref={arenaRef}
          tabIndex={0}
          onMouseEnter={() => {
            isHoveringArenaRef.current = true;
          }}
          onMouseLeave={() => {
            isHoveringArenaRef.current = false;
          }}
          onFocus={() => {
            isFocusedWithinArenaRef.current = true;
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              isFocusedWithinArenaRef.current = false;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              velocityRef.current = 0;
              angleRef.current -= STEP_ANGLE;
              layoutNodes(angleRef.current);
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              velocityRef.current = 0;
              angleRef.current += STEP_ANGLE;
              layoutNodes(angleRef.current);
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          role="region"
          aria-label="Top 10 learners rotating leaderboard ring. Use Left and Right arrow keys to rotate."
          style={{ height: arenaHeight }}
          className="relative w-full mx-auto select-none touch-pan-y cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-3xl"
        >
          {/* Sculpted 3D Multi-Ring Gyroscope Rails */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
            viewBox={`0 0 ${arenaSize.width} ${arenaHeight}`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="veyGyroPrimary" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.24" />
                <stop offset="28%" stopColor="#4F46E5" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.82" />
                <stop offset="72%" stopColor="#0D9488" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#0D9488" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id="veyGyroBevel" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0B1220" stopOpacity="0.04" />
                <stop offset="50%" stopColor="#0B1220" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#0B1220" stopOpacity="0.04" />
              </linearGradient>
              <radialGradient id="veyGyroShadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#0B1220" stopOpacity="0.09" />
                <stop offset="55%" stopColor="#4F46E5" stopOpacity="0.04" />
                <stop offset="100%" stopColor="#0B1220" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Porcelain studio contact shadow beneath the floating 3D ring */}
            <ellipse
              cx={cx}
              cy={cy + (isMobile ? 44 : 58)}
              rx={rx * 0.96}
              ry={ry * 0.62}
              fill="url(#veyGyroShadow)"
            />

            {/* Counter-tilted secondary gyroscope orbital arc (creates instant 3D depth) */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx * 0.88}
              ry={ry * 0.92}
              fill="none"
              stroke="rgba(79,70,229,0.16)"
              strokeWidth="1"
              strokeDasharray="3 8"
              transform={`rotate(-7 ${cx} ${cy})`}
              className="vey-rank-track-dash-rev"
            />
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx * 0.8}
              ry={ry * 0.78}
              fill="none"
              stroke="rgba(13,148,136,0.16)"
              strokeWidth="1"
              strokeDasharray="2 7"
              transform={`rotate(6 ${cx} ${cy})`}
              className="vey-rank-track-dash"
            />

            {/* Lower machined 3D shadow bevel rail */}
            <ellipse
              cx={cx}
              cy={cy + 6}
              rx={rx}
              ry={ry}
              fill="none"
              stroke="url(#veyGyroBevel)"
              strokeWidth={isMobile ? "5" : "7"}
            />

            {/* Primary luminous tilted 3D rail */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill="none"
              stroke="url(#veyGyroPrimary)"
              strokeWidth={isMobile ? "2.1" : "2.8"}
            />

            {/* Outer crisp radar graduation ring */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx + (isMobile ? 16 : 26)}
              ry={ry + (isMobile ? 8 : 12)}
              fill="none"
              stroke="rgba(148,163,184,0.34)"
              strokeWidth="1"
              strokeDasharray="2 10"
              className="vey-rank-track-dash"
            />

            {/* Counter-orbiting luminous light sparks locked precisely on rails */}
            <circle ref={sparkARef} cx={cx + rx} cy={cy} r={isMobile ? 3 : 4} fill="#F59E0B" />
            <circle
              ref={sparkBRef}
              cx={cx - (rx + (isMobile ? 16 : 26))}
              cy={cy}
              r={isMobile ? 2.5 : 3.2}
              fill="#0D9488"
              opacity="0.9"
            />
          </svg>

          {/* Subtle Central 3D Frosted Core Medallion (back nodes pass BEHIND it, front nodes sweep IN FRONT) */}
          <div
            data-testid="orbit-center-core"
            style={{ top: cy }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-[18]"
          >
            <div className="relative p-[1.5px] rounded-full vey-rank-beam-accent shadow-[0_20px_44px_-20px_rgba(79,70,229,0.28)]">
              <div className="w-[78px] h-[78px] sm:w-[110px] sm:h-[110px] rounded-full bg-white/92 backdrop-blur-xl flex flex-col items-center justify-center text-center px-2 border border-white/85">
                {peekLearner ? (
                  <div className="space-y-0.5 transition-opacity duration-200">
                    <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] font-mono-code text-[8px] sm:text-[9px] font-extrabold leading-none">
                      #{peekRank}
                    </span>
                    <p className="font-display font-bold text-[10px] sm:text-xs text-[#0B1220] leading-tight line-clamp-1 max-w-[66px] sm:max-w-[90px]">
                      {shortName(peekLearner.publicName)}
                    </p>
                    <p className="font-mono-code text-[9px] sm:text-[10px] font-extrabold text-[#0B1220] tabular-nums inline-flex items-center justify-center gap-1 leading-none">
                      <span className="inline-flex items-center gap-0.5">
                        <Sparkles className="w-2.5 h-2.5 text-amber-500" aria-hidden="true" />
                        {peekLearner.totalXp.toLocaleString()}
                      </span>
                      {peekLearner.currentStreakDays > 0 && (
                        <span className="hidden sm:inline-flex items-center gap-0.5 text-orange-600 font-bold">
                          <Flame className="w-2.5 h-2.5 fill-orange-500 text-orange-500" aria-hidden="true" />
                          {peekLearner.currentStreakDays}d
                        </span>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-0.5 sm:space-y-1">
                    <span className="inline-flex items-center gap-1 text-[8px] sm:text-[9px] font-extrabold uppercase tracking-[0.18em] text-[#0D9488] leading-none">
                      <span className="vey-rank-live-dot h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
                      Live
                    </span>
                    <p className="font-display font-extrabold text-sm sm:text-lg text-[#0B1220] tracking-tight leading-none">
                      Top 10
                    </p>
                    <p className="font-mono-code text-[8px] sm:text-[10px] font-semibold text-slate-500 tabular-nums leading-none">
                      {loading ? "Syncing…" : `${rows.length}/10 filled`}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 10 Non-Stop Orbiting 3D Rank Medallions */}
          {!loading &&
            slots.map((slot) => {
              const learner = slot.learner;
              const isCrown = slot.rank === 1;
              const isActivePeek = peekRank === slot.rank;

              return (
                <div
                  key={slot.rank}
                  data-orbit-node={slot.index}
                  style={{
                    left: `${cx}px`,
                    top: `${cy}px`,
                    willChange: "transform, opacity",
                  }}
                  className="absolute origin-center"
                >
                  {learner ? (
                    <button
                      type="button"
                      data-rank-num={slot.rank}
                      data-testid={slot.rank <= 3 ? `podium-slot-${slot.rank}` : `orbit-node-${slot.rank}`}
                      onMouseEnter={handleNodeHover}
                      onMouseLeave={handleNodeLeave}
                      onClick={handleNodeClick}
                      className="group relative flex flex-col items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-2xl cursor-pointer"
                    >
                      {/* Delicate floating gold crown on #1 wherever it orbits */}
                      {isCrown && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 inline-flex items-center justify-center h-5 w-5 sm:h-6 sm:w-6 rounded-full bg-amber-400 text-[#0B1220] shadow-[0_6px_16px_-4px_rgba(245,158,11,0.85)] ring-2 ring-white"
                        >
                          <Crown className="w-3 h-3 fill-amber-900/20" />
                        </span>
                      )}

                      <div
                        className={`relative h-[42px] w-[42px] sm:h-[58px] sm:w-[58px] rounded-full shadow-[0_14px_30px_-12px_rgba(11,18,32,0.28)] transition-transform duration-150 ease-out group-active:scale-95 ${getRingClass(
                          slot.rank
                        )} ${isActivePeek ? "scale-105" : ""}`}
                      >
                        <div className="w-full h-full rounded-full bg-white p-[2px] overflow-hidden">
                          <RankAvatar
                            learner={learner}
                            broken={Boolean(brokenPhotos[learner.uid])}
                            onError={() => markBrokenPhoto(learner.uid)}
                          />
                        </div>

                        <span
                          className={`absolute -bottom-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full text-[9px] sm:text-[10px] font-extrabold font-mono-code tabular-nums inline-flex items-center justify-center ring-2 ring-white ${getRankBadgeClass(
                            slot.rank
                          )}`}
                        >
                          {slot.rank}
                        </span>
                      </div>

                      <span className="px-2 py-0.5 rounded-full bg-white/95 border border-slate-200/85 text-[9px] sm:text-[10px] font-semibold text-[#0B1220] whitespace-nowrap shadow-[0_6px_14px_-8px_rgba(11,18,32,0.22)]">
                        {shortName(learner.publicName)}
                        <span className="hidden sm:inline text-slate-500 font-mono-code tabular-nums">
                          {" "}
                          · {learner.totalXp.toLocaleString()}
                        </span>
                      </span>
                      <span className="sr-only">
                        {" "}
                        XP, Rank {slot.rank} ({learner.publicName})
                      </span>
                    </button>
                  ) : (
                    <Link
                      href="/explore"
                      data-testid={`orbit-node-${slot.rank}`}
                      className="group relative flex flex-col items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-2xl"
                    >
                      <div className="relative h-[40px] w-[40px] sm:h-[50px] sm:w-[50px] rounded-full border border-dashed border-slate-300 bg-white/85 group-hover:border-[#4F46E5] shadow-xs inline-flex items-center justify-center text-slate-400 group-hover:text-[#4F46E5] transition-colors">
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[9px] font-mono-code font-bold inline-flex items-center justify-center">
                          {slot.rank}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-white/85 border border-dashed border-slate-200 text-[9px] font-medium text-slate-600 whitespace-nowrap">
                        Open
                      </span>
                      <span className="sr-only">
                        {" "}
                        spot at rank {slot.rank}. Start learning to claim it.
                      </span>
                    </Link>
                  )}
                </div>
              );
            })}
        </div>

        {/* Ultra-minimal footer caption */}
        <p className="text-center text-[11px] sm:text-xs text-slate-500 tabular-nums">
          {!loading && totalLearners > 0
            ? `${totalLearners} verified named learner${totalLearners === 1 ? "" : "s"}${
                openCount > 0 ? ` · ${openCount} open spot${openCount === 1 ? "" : "s"}` : ""
              } · Drag to spin`
            : "Real XP from lessons, passed quizzes & daily streaks · Drag to spin"}
        </p>
      </div>
    </section>
  );
}
