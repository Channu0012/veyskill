"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Flame,
  Layers,
  LayoutGrid,
  Play,
  Settings,
  Timer,
  Trophy,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ActivityHeatmap } from "@/components/ActivityHeatmap";
import { DashboardSettingsPanel } from "@/components/DashboardSettingsPanel";
import { CreatedCourseSmallCard } from "@/components/CreatedCourseSmallCard";
import { EditCourseModal } from "@/components/EditCourseModal";
import { useVeyskillAuth } from "@/lib/authContext";
import { getCertificateDisplayTitle, getCertificateShortCode } from "@/lib/certificateFormat";
import {
  fetchRankingsCoalesced,
  subscribeCatalogLive,
  subscribeLeaderboardLive,
  subscribeLocalLiveEvents,
} from "@/lib/cloudClient";
import type { PublicRankedLearner } from "@/lib/rankingShared";
import {
  computeLocalStreakStats,
  getLocalActivityCountsByDay,
  getLocalDateKey,
  getLocalFocusMinutesByDay,
  mergeActivityLedgers,
} from "@/lib/activity";
import {
  computeCourseCompletion,
  deleteCustomCourse,
  getAllAvailableCourses,
  getAllProgressMap,
  getCustomCourses,
  getEarnedCertificates,
  mergeCloudCreatedCourses,
  updateCustomCourse,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course } from "@/lib/types";

type DashboardTab = "overview" | "rankings" | "settings";
type RankedRow = PublicRankedLearner;

function openGenieTimer() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("veyskill:open-focus-timer"));
  }
}

export function DashboardClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rev = useStorageRevision();
  const {
    user,
    streakState,
    standings,
    activeAffiliations,
    syncError,
    refreshAccountSync,
  } = useVeyskillAuth();

  const rawTab = searchParams.get("tab");
  const activeTab: DashboardTab =
    rawTab === "settings" ? "settings" : rawTab === "rankings" ? "rankings" : "overview";

  const [leaderboard, setLeaderboard] = useState<RankedRow[]>([]);
  const [totalLearners, setTotalLearners] = useState<number>(0);
  const [serverMyRank, setServerMyRank] = useState<number | null>(null);
  const [serverMyEntry, setServerMyEntry] = useState<RankedRow | null>(null);
  const [serverXpToNext, setServerXpToNext] = useState<number | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [brokenRankPhotos, setBrokenRankPhotos] = useState<Record<string, true>>({});
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [myTeams, setMyTeams] = useState<
    {
      teamId: string;
      teamName: string;
      role: "owner" | "member";
      seatLimit: number;
      memberCount: number;
      courseCount: number;
    }[]
  >([]);

  const switchTab = (next: DashboardTab) => {
    const url = next === "overview" ? "/dashboard" : `/dashboard?tab=${next}`;
    router.replace(url, { scroll: false });
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/teams")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (data: {
          ok?: boolean;
          teams?: {
            teamId: string;
            teamName: string;
            role: "owner" | "member";
            seatLimit: number;
            memberCount: number;
            courseCount: number;
          }[];
        } | null) => {
          if (active && Array.isArray(data?.teams)) {
            setMyTeams(data.teams);
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    fetchRankingsCoalesced()
      .then((data) => {
        if (active && data) {
          setLeaderboard(data.leaderboard.slice(0, 10));
          setTotalLearners(data.totalLearners);
          setServerMyRank(data.myRank);
          setServerMyEntry(data.myEntry);
          setServerXpToNext(data.xpToNextRank);
          setLastSyncedAt(data.updatedAt);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBoard(false);
      });

    const unsubscribe = subscribeLeaderboardLive((payload) => {
      if (!active) return;
      setLeaderboard(payload.leaderboard.slice(0, 10));
      setTotalLearners(payload.totalLearners);
      setServerMyRank(payload.myRank);
      setServerMyEntry(payload.myEntry);
      setServerXpToNext(payload.xpToNextRank);
      setLastSyncedAt(payload.updatedAt);
    });

    const unsubLocal = subscribeLocalLiveEvents((ev) => {
      if (!active) return;
      if (ev.kind === "progress" || ev.kind === "focus") {
        void refreshAccountSync();
      }
    });

    return () => {
      active = false;
      unsubscribe();
      unsubLocal();
    };
  }, [user, standings?.myRank, standings?.myEntry?.totalXp, refreshAccountSync]);

  // Live real-time sync for created courses (Firestore + RTDB catalog_live)
  useEffect(() => {
    let active = true;
    const pullMine = () => {
      fetch("/api/courses?mine=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { ok?: boolean; courses?: Course[] } | null) => {
          if (active && data?.ok && Array.isArray(data.courses)) {
            mergeCloudCreatedCourses(data.courses);
          }
        })
        .catch(() => {});
    };
    pullMine();
    const unsub = subscribeCatalogLive((ev) => {
      if (!active) return;
      if (ev.action === "deleted") {
        deleteCustomCourse(ev.slug);
      } else {
        pullMine();
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [user]);

  const handleDeleteCustom = async (slugToDelete: string) => {
    if (deletingSlug) return;
    setDeletingSlug(slugToDelete);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(slugToDelete)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 404) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setDeleteError(body?.error || "Could not remove this course right now.");
        return;
      }
      deleteCustomCourse(slugToDelete);
    } catch {
      setDeleteError("Network error while removing this course. Please try again.");
    } finally {
      setDeletingSlug(null);
    }
  };

  const snapshot = useMemo(() => {
    const _rev = rev;
    const localActivity = _rev >= 0 ? getLocalActivityCountsByDay() : {};
    const localFocus = _rev >= 0 ? getLocalFocusMinutesByDay() : {};
    const { countsByDay, focusByDay } = mergeActivityLedgers(
      streakState,
      localActivity,
      localFocus
    );
    const localStats = computeLocalStreakStats(countsByDay);
    const currentStreak = Math.max(streakState?.currentDays ?? 0, localStats.currentDays);
    const longestStreak = Math.max(streakState?.longestDays ?? 0, localStats.longestDays);

    const todayKey = getLocalDateKey();
    const todayUtc = new Date(`${todayKey}T00:00:00Z`);
    const weekdayFmt = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "UTC",
    });
    const last7: {
      ymd: string;
      label: string;
      count: number;
      focusMins: number;
      isToday: boolean;
    }[] = [];
    let weeklyFocus = 0;
    let weeklyActions = 0;
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(todayUtc);
      d.setUTCDate(d.getUTCDate() - i);
      const ymd = d.toISOString().slice(0, 10);
      const count = countsByDay[ymd] ?? 0;
      const focusMins = focusByDay[ymd] ?? 0;
      weeklyActions += count;
      weeklyFocus += focusMins;
      last7.push({
        ymd,
        label: weekdayFmt.format(d),
        count,
        focusMins,
        isToday: ymd === todayKey,
      });
    }
    const maxWeekCount = Math.max(1, ...last7.map((d) => d.count));

    const allCourses = _rev >= 0 ? getAllAvailableCourses() : [];
    const customCourses = _rev >= 0 ? getCustomCourses() : [];
    const progressMap = _rev >= 0 ? getAllProgressMap() : {};
    const certs = _rev >= 0 ? getEarnedCertificates() : [];

    const inProgress = Object.entries(progressMap)
      .map(([slug, prog]) => {
        const course = allCourses.find((c) => c.slug === slug);
        if (!course) return null;
        const completion = computeCourseCompletion(course, prog);
        if (completion.completedLessons === 0 && Object.keys(prog.quizScores).length === 0) {
          return null;
        }
        return { course, progress: prog, completion };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort(
        (a, b) =>
          new Date(b.progress.updatedAt).getTime() - new Date(a.progress.updatedAt).getTime()
      );

    const totalFocusAllTime = Object.values(focusByDay).reduce((a, b) => a + b, 0);

    return {
      countsByDay,
      focusByDay,
      currentStreak,
      longestStreak,
      totalActiveDays: localStats.totalActiveDays,
      weeklyFocus,
      weeklyActions,
      totalFocusAllTime,
      todayCount: countsByDay[todayKey] ?? 0,
      last7,
      maxWeekCount,
      inProgress,
      customCourses,
      certs,
    };
  }, [rev, streakState]);

  const myLiveRow = useMemo(() => {
    if (!user) return null;
    return (
      serverMyEntry ??
      leaderboard.find((r) => r.isCurrentUser || r.uid === user.uid) ??
      standings?.myEntry ??
      null
    );
  }, [user, serverMyEntry, leaderboard, standings?.myEntry]);

  const myRank =
    serverMyRank ??
    (myLiveRow && "rank" in myLiveRow && typeof myLiveRow.rank === "number"
      ? myLiveRow.rank
      : standings?.myRank) ??
    null;
  const effectiveTotalLearners = Math.max(totalLearners, standings?.totalLearners ?? 0);
  const effectiveXpToNext = serverXpToNext ?? standings?.xpToNextRank ?? null;

  const visibleTeams = user ? myTeams : [];

  const tabs: { id: DashboardTab; label: string; icon: typeof LayoutGrid }[] = [
    { id: "overview", label: "Overview", icon: LayoutGrid },
    { id: "rankings", label: "Rankings & Courses", icon: Trophy },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />

      <main className="flex-1">
        {/* Clean Productive Header & Tab Bar */}
        <section className="vey-hero-canvas relative overflow-hidden border-b border-slate-200/70">
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-5 sm:pt-11 sm:pb-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {user ? (
                  <span className="h-12 w-12 rounded-2xl bg-indigo-50 text-[#4F46E5] font-display font-extrabold text-lg inline-flex items-center justify-center overflow-hidden ring-1 ring-slate-200/90 shrink-0 shadow-xs">
                    {user.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.photoUrl}
                        alt={user.displayName}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      (user.displayName || user.email || "L").slice(0, 1).toUpperCase()
                    )}
                  </span>
                ) : (
                  <span className="h-12 w-12 rounded-2xl bg-orange-50 border border-orange-200/80 text-orange-600 inline-flex items-center justify-center shrink-0">
                    <Flame className="w-6 h-6 fill-orange-500 text-orange-500" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 space-y-0.5">
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B1220] truncate">
                    {user?.displayName
                      ? `${user.displayName.split(" ")[0]}'s Dashboard`
                      : "Your Dashboard"}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#526071] truncate inline-flex items-center gap-2">
                    <span
                      data-testid="dashboard-live-indicator"
                      title={lastSyncedAt ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : "Live sync active"}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 shrink-0"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                      <span>Live</span>
                    </span>
                    <span className="truncate">
                      {user
                        ? `${snapshot.currentStreak}-day streak · ${snapshot.certs.length} earned certificate${snapshot.certs.length === 1 ? "" : "s"}`
                        : "Track daily study momentum, focus minutes, rankings, and settings"}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openGenieTimer}
                  className="btn-press h-9.5 px-4 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Focus Timer</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchTab("settings")}
                  className="btn-press h-9.5 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Settings</span>
                </button>
              </div>
            </div>

            {/* Unified Segmented Navigation */}
            {syncError && (
              <div
                role="status"
                data-testid="dashboard-sync-warning"
                className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-amber-900"
              >
                <span>{syncError}</span>
                <button
                  type="button"
                  onClick={() => void refreshAccountSync()}
                  className="font-bold text-amber-900 underline cursor-pointer shrink-0"
                >
                  Retry sync
                </button>
              </div>
            )}
            <div
              role="tablist"
              aria-label="Dashboard sections"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100/90 border border-slate-200/70 max-w-full overflow-x-auto no-scrollbar"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`dashboard-tab-${tab.id}`}
                    onClick={() => switchTab(tab.id)}
                    className={`btn-press px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? "bg-white text-[#0B1220] shadow-xs ring-1 ring-slate-200/70"
                        : "text-slate-600 hover:text-[#0B1220]"
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${
                        active ? "text-[#4F46E5]" : "text-slate-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          {/* === OVERVIEW TAB === */}
          {activeTab === "overview" && (
            <>
              <section
                aria-label="Study metrics summary"
                className="grid grid-cols-2 lg:grid-cols-4 gap-4"
              >
                <div className="vey-card rounded-3xl p-5 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <Flame
                      className="w-3.5 h-3.5 text-orange-500 fill-orange-500"
                      aria-hidden="true"
                    />
                    Current Streak
                  </span>
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                    {snapshot.currentStreak}
                    <span className="text-sm font-semibold text-slate-400 ml-1">d</span>
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    Best run: <strong className="text-[#0B1220]">{snapshot.longestStreak}d</strong>
                  </p>
                </div>

                <div className="vey-card rounded-3xl p-5 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
                    Active Days
                  </span>
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                    {snapshot.totalActiveDays}
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    Today: <strong className="text-orange-600">{snapshot.todayCount}</strong>{" "}
                    actions
                  </p>
                </div>

                <div className="vey-card rounded-3xl p-5 space-y-1.5">
                  <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                    Focus Time
                  </span>
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                    {snapshot.weeklyFocus}
                    <span className="text-sm font-semibold text-slate-400 ml-1">m</span>
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    7d · Total {snapshot.totalFocusAllTime}m
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => switchTab("rankings")}
                  className="vey-card text-left rounded-3xl p-5 space-y-1.5 cursor-pointer"
                >
                  <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                    Live Rank
                  </span>
                  <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                    {user && myRank ? `#${myRank}` : "—"}
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    {user && effectiveXpToNext && myRank && myRank > 1
                      ? `${effectiveXpToNext} XP to #${myRank - 1}`
                      : user && effectiveTotalLearners
                      ? `Of ${effectiveTotalLearners} learners`
                      : "Open leaderboard →"}
                  </p>
                </button>
              </section>

              <section className="vey-elevated-frame rounded-3xl bg-white border p-5 sm:p-7">
                <ActivityHeatmap
                  countsByDay={snapshot.countsByDay}
                  focusMinutesByDay={snapshot.focusByDay}
                  weeksCount={53}
                  title="365-Day Orange Consistency Tracker"
                />
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <section className="lg:col-span-5 vey-card rounded-3xl p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1220]">
                        7-Day Focus Pace
                      </h2>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {snapshot.weeklyActions} actions · {snapshot.weeklyFocus} min focused
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-[11px] font-bold">
                      This week
                    </span>
                  </div>

                  <div className="grid grid-cols-7 gap-2 items-end h-36 pt-2">
                    {snapshot.last7.map((day) => {
                      const pct =
                        day.count > 0
                          ? Math.max(18, Math.round((day.count / snapshot.maxWeekCount) * 100))
                          : 8;
                      return (
                        <div
                          key={day.ymd}
                          className="flex flex-col items-center justify-end gap-1.5 h-full"
                        >
                          <span className="text-[10px] font-mono-code font-bold text-slate-500 tabular-nums">
                            {day.count > 0 ? day.count : ""}
                          </span>
                          <div className="w-full max-w-7.5 flex-1 rounded-xl bg-slate-100 flex items-end overflow-hidden p-0.5">
                            <div
                              title={`${day.ymd}: ${day.count} actions, ${day.focusMins} min`}
                              style={{ height: `${pct}%` }}
                              className={`w-full rounded-lg transition-[height] duration-300 ${
                                day.count === 0
                                  ? "bg-slate-200/70"
                                  : day.count >= 6
                                  ? "bg-[#C2410C]"
                                  : day.count >= 4
                                  ? "bg-[#F97316]"
                                  : day.count >= 2
                                  ? "bg-[#FDBA74]"
                                  : "bg-[#FFEDD5]"
                              }`}
                            />
                          </div>
                          <span
                            className={`text-[10.5px] font-semibold ${
                              day.isToday ? "text-orange-600" : "text-slate-500"
                            }`}
                          >
                            {day.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-2xl bg-linear-to-br from-amber-50/75 via-white to-indigo-50/55 border border-amber-200/75 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-8 w-8 rounded-xl bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
                          <Award className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0B1220]">Verified Certificates</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {snapshot.certs.length === 0
                              ? "Finish modules & pass checks (70%+) to unlock"
                              : `${snapshot.certs.length} QR-verified diploma${snapshot.certs.length === 1 ? "" : "s"} ready`}
                          </p>
                        </div>
                      </div>
                      <Link
                        href="/certificates"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline shrink-0"
                      >
                        <span>Vault →</span>
                      </Link>
                    </div>

                    {snapshot.certs.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {snapshot.certs.slice(0, 2).map((cert) => (
                          <Link
                            key={cert.certId}
                            href={`/c/${getCertificateShortCode(cert)}`}
                            className="flex items-center justify-between gap-2 rounded-xl bg-white border border-amber-200/70 hover:border-[#4F46E5]/50 px-3 py-2 text-xs font-semibold text-[#0B1220] transition-colors"
                          >
                            <span className="truncate">{getCertificateDisplayTitle(cert)}</span>
                            <span className="text-[11px] font-bold text-[#0D9488] shrink-0">
                              Open QR →
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                <section className="lg:col-span-7 vey-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1220] inline-flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                      <span>Continue Learning ({snapshot.inProgress.length})</span>
                    </h2>
                    <Link
                      href="/explore"
                      className="text-xs font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Explore</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {snapshot.inProgress.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F9FAFB] p-8 text-center space-y-3">
                      <p className="text-sm text-slate-600 max-w-sm mx-auto">
                        Start a course or complete a focus session with the bottom-right timer to
                        light up your first orange square.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2.5">
                        <Link
                          href="/explore"
                          className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center"
                        >
                          Browse courses
                        </Link>
                        <button
                          type="button"
                          onClick={openGenieTimer}
                          className="btn-press h-9 px-4 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Start timer</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {snapshot.inProgress.slice(0, 5).map(({ course, completion }) => (
                        <div
                          key={course.slug}
                          className="rounded-2xl border border-slate-200/85 bg-[#F8FAFD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <p className="text-[11px] font-semibold text-orange-600 truncate">
                              {course.instructor}
                            </p>
                            <h3 className="font-bold text-sm text-[#0B1220] truncate">
                              {course.title}
                            </h3>
                            <div className="flex items-center gap-2.5 text-xs text-slate-500 tabular-nums">
                              <span>
                                {completion.completedLessons}/{completion.totalLessons} lessons
                              </span>
                              <span>·</span>
                              <span className="font-semibold text-[#0D9488]">
                                {completion.percentComplete}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-orange-500 transition-[width] duration-300"
                                style={{ width: `${completion.percentComplete}%` }}
                              />
                            </div>
                          </div>
                          <Link
                            href={`/learn/${course.slug}`}
                            className="btn-press shrink-0 h-9 px-4 rounded-full bg-[#0B1220] hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>Resume</span>
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}

                  {!user && (
                    <div className="rounded-2xl bg-indigo-50/60 border border-indigo-200/70 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700">
                        Sign in to sync your streak calendar &amp; focus minutes across devices.
                      </span>
                      <Link
                        href="/login?next=/dashboard"
                        className="font-bold text-[#4F46E5] hover:underline shrink-0"
                      >
                        Sign in →
                      </Link>
                    </div>
                  )}
                </section>
              </div>

              <section
                data-testid="dashboard-institution-cohort"
                className="vey-card rounded-3xl p-6 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-base text-[#0B1220] inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                    <span>
                      Institution Cohort ({activeAffiliations.filter((a) => a.kind === "institution").length})
                    </span>
                  </h2>
                  <Link
                    href="/institutions/onboarding"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    <span>Launch College / Coaching Cohort</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {activeAffiliations.filter((a) => a.kind === "institution").length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Enroll via a college, university, or coaching join link to see assigned tracks and automatic completion sync here.
                  </p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeAffiliations
                      .filter((a) => a.kind === "institution")
                      .map((aff) => (
                        <div
                          key={aff.id}
                          className="rounded-2xl border border-slate-200 bg-[#F8FAFD] p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={aff.dashboardHref}
                              className="text-xs font-bold text-[#0B1220] hover:text-[#4F46E5] truncate"
                            >
                              {aff.name}
                            </Link>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold uppercase text-slate-600 shrink-0">
                              {aff.type}
                            </span>
                          </div>
                          {aff.parentUniversityName && (
                            <p className="text-[11px] text-slate-500 truncate">
                              Under {aff.parentUniversityName}
                            </p>
                          )}
                          {aff.courses.slice(0, 3).map((c) => (
                            <Link
                              key={c.slug}
                              href={`/learn/${c.slug}`}
                              className="block space-y-1 group"
                            >
                              <div className="flex justify-between text-[11px] text-slate-600">
                                <span className="truncate group-hover:text-[#4F46E5]">
                                  {c.title}
                                </span>
                                <span className="font-mono-code font-bold shrink-0 ml-2">
                                  {c.percentComplete}%
                                </span>
                              </div>
                              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                  className="h-full bg-[#4F46E5] rounded-full"
                                  style={{ width: `${c.percentComplete}%` }}
                                />
                              </div>
                            </Link>
                          ))}
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* === RANKINGS & COURSES TAB === */}
          {activeTab === "rankings" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <section className="lg:col-span-7 vey-card rounded-3xl overflow-hidden">
                <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1220] inline-flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                      <span>Top 10 Live Rankings</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Unique named learners ranked by real XP, streaks &amp; quizzes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab("settings")}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer shrink-0"
                  >
                    Privacy settings
                  </button>
                </div>

                {loadingBoard ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Loading rankings...
                  </div>
                ) : leaderboard.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No rankings recorded yet. Complete lessons while signed in to appear here.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {leaderboard.slice(0, 10).map((row) => {
                      const isMe = Boolean(row.isCurrentUser || (user && row.uid === user.uid));
                      return (
                        <div
                          key={row.uid}
                          className={`px-5 py-3 flex items-center justify-between gap-3 ${
                            isMe
                              ? "bg-indigo-50/55"
                              : row.rank === 1
                              ? "bg-amber-50/40"
                              : "hover:bg-slate-50/70"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`h-7 w-7 rounded-full inline-flex items-center justify-center font-mono-code font-bold text-[11px] shrink-0 ${
                                row.rank === 1
                                  ? "bg-amber-400 text-[#0B1220]"
                                  : row.rank === 2
                                  ? "bg-slate-200 text-slate-700"
                                  : row.rank === 3
                                  ? "bg-orange-200 text-orange-900"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              #{row.rank}
                            </span>
                            <span className="h-8 w-8 rounded-full bg-slate-100 text-[#0B1220] text-xs font-bold inline-flex items-center justify-center overflow-hidden shrink-0">
                              {row.photoUrl && !row.anonymousRank && !brokenRankPhotos[row.uid] ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={row.photoUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenRankPhotos((prev) =>
                                      prev[row.uid] ? prev : { ...prev, [row.uid]: true }
                                    )
                                  }
                                />
                              ) : (
                                row.publicName.slice(0, 1).toUpperCase()
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                                {row.publicName}
                                {isMe && (
                                  <span className="ml-1.5 text-[10px] font-bold text-[#4F46E5]">
                                    (You)
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                {row.completedLessons} lessons · {row.passedQuizzes} quizzes
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {row.currentStreakDays > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-orange-600 tabular-nums">
                                <Flame className="w-3 h-3 fill-orange-500 text-orange-500" />
                                {row.currentStreakDays}d
                              </span>
                            )}
                            <span className="font-mono-code font-bold text-xs text-[#0B1220] tabular-nums">
                              {row.totalXp.toLocaleString()} XP
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="lg:col-span-5 space-y-5">
                <section className="vey-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#0B1220] inline-flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                      <span>My Created Courses ({snapshot.customCourses.length})</span>
                    </h2>
                    <Link
                      href="/create"
                      className="text-xs font-semibold text-[#4F46E5] hover:underline"
                    >
                      + Create
                    </Link>
                  </div>

                  {deleteError && (
                    <p className="text-xs font-semibold text-rose-600">{deleteError}</p>
                  )}

                  {snapshot.customCourses.length === 0 ? (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Turn YouTube playlists, long lectures, or multi-creator batches into
                      structured courses from Create Course.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {snapshot.customCourses.map((c) => (
                        <CreatedCourseSmallCard
                          key={c.slug}
                          course={c}
                          deleting={deletingSlug === c.slug}
                          onEdit={(courseToEdit) => setEditingCourse(courseToEdit)}
                          onDelete={(slug) => void handleDeleteCustom(slug)}
                        />
                      ))}
                    </div>
                  )}
                </section>

                <section className="vey-card rounded-3xl p-6 space-y-3">
                  <h2 className="font-display font-bold text-base text-[#0B1220] inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                    <span>Team Cohorts ({visibleTeams.length})</span>
                  </h2>
                  {visibleTeams.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Organize assigned learning paths with deadlines and readiness tracking.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {visibleTeams.map((t) => (
                        <Link
                          key={t.teamId}
                          href={`/team/${t.teamId}`}
                          className="rounded-xl border border-slate-200 bg-[#F8FAFD] hover:border-indigo-200 px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#0B1220]"
                        >
                          <span className="truncate">{t.teamName}</span>
                          <span className="text-slate-400 shrink-0">
                            {t.memberCount}/{t.seatLimit}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                  <Link
                    href="/business"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline pt-1"
                  >
                    <span>Open Veyskill for Teams</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </section>
              </div>
            </div>
          )}

          {/* === SETTINGS TAB === */}
          {activeTab === "settings" && <DashboardSettingsPanel />}
        </div>
      </main>

      <Footer />

      {editingCourse && (
        <EditCourseModal
          course={editingCourse}
          onClose={() => setEditingCourse(null)}
          onSaved={(updated) => {
            updateCustomCourse(updated.slug, updated);
            setEditingCourse(null);
          }}
        />
      )}
    </div>
  );
}