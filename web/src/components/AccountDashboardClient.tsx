"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ActivityHeatmap } from "@/components/ActivityHeatmap";
import {
  BUDDY_VIBE_OPTIONS,
  clearCompanionSnooze,
  getCompanionAutoEnabled,
  getCompanionSnoozeUntilMs,
  getLocalActivityCountsByDay,
  getLocalFocusMinutesByDay,
  getUserGenderProfile,
  getUserStudyPreferences,
  mergeActivityLedgers,
  resolveSameGenderCompanion,
  setCompanionAutoEnabled,
  setUserGenderProfile,
  setUserStudyPreferences,
  STUDY_GOAL_OPTIONS,
  triggerCompanionEvent,
  type BuddyVibeId,
  type CompanionAction,
  type StudyGoalId,
  type UserGenderProfile,
} from "@/lib/activity";
import { useVeyskillAuth } from "@/lib/authContext";
import { subscribeLeaderboardLive } from "@/lib/cloudClient";
import {
  computeCourseCompletion,
  deleteCustomCourse,
  getAllAvailableCourses,
  getAllProgressMap,
  getCustomCourses,
  getEarnedCertificates,
  setLearnerName,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { StudentRankingEntry, VeyskillUser } from "@/lib/types";

interface RankedRow extends StudentRankingEntry {
  rank: number;
  publicName: string;
}

function buildLastSevenDays(activeDays: string[] = []): { ymd: string; label: string; active: boolean }[] {
  const activeSet = new Set(activeDays);
  const days: { ymd: string; label: string; active: boolean }[] = [];
  const weekdayFmt = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    const ymd = dt.toISOString().slice(0, 10);
    days.push({
      ymd,
      label: weekdayFmt.format(dt),
      active: activeSet.has(ymd),
    });
  }
  return days;
}

function rankLiveEntries(entries: StudentRankingEntry[]): RankedRow[] {
  return [...entries]
    .sort((a, b) => {
      if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
      if (b.currentStreakDays !== a.currentStreakDays) {
        return b.currentStreakDays - a.currentStreakDays;
      }
      return b.completedLessons - a.completedLessons;
    })
    .map((entry, idx) => ({
      ...entry,
      publicName: entry.anonymousRank
        ? `Learner #${entry.uid.slice(-4).toUpperCase()}`
        : entry.displayName,
      rank: idx + 1,
    }));
}

export function AccountDashboardClient() {
  const rev = useStorageRevision();
  const {
    user,
    authLoading,
    cloudSyncing,
    streakState,
    standings,
    anonymousRank,
    applyAuthenticatedUser,
    toggleAnonymousRank,
    signOut,
  } = useVeyskillAuth();

  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [nameEdit, setNameEdit] = useState<string>("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [leaderboard, setLeaderboard] = useState<RankedRow[]>([]);
  const [totalLearners, setTotalLearners] = useState<number>(0);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [previewGenderTab, setPreviewGenderTab] = useState<"boy" | "girl">("boy");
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
      inviteCode?: string;
    }[]
  >([]);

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
            inviteCode?: string;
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

  const visibleMyTeams = user ? myTeams : [];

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
        setDeleteError(
          body?.error || "Could not remove this course from Veyskill right now."
        );
        return;
      }
      deleteCustomCourse(slugToDelete);
      setConfirmDeleteSlug(null);
    } catch {
      setDeleteError("Network error while removing this course. Please try again.");
    } finally {
      setDeletingSlug(null);
    }
  };
  const [weekDays, setWeekDays] = useState<
    { ymd: string; label: string; active: boolean }[]
  >(() =>
    Array.from({ length: 7 }, (_, i) => ({
      ymd: `slot-${i}`,
      label: "·",
      active: false,
    }))
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setWeekDays(buildLastSevenDays(streakState?.activeDays ?? []));
    }, 0);
    return () => clearTimeout(t);
  }, [streakState?.activeDays]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/auth/session?details=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasPassword?: boolean; user?: VeyskillUser | null } | null) => {
        if (active && data?.user) {
          setHasPassword(Boolean(data.hasPassword));
          setNameEdit((prev) => prev || data.user?.displayName || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    fetch("/api/rankings?limit=25", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            leaderboard?: RankedRow[];
            totalLearners?: number;
          } | null
        ) => {
          if (active && data?.ok) {
            setLeaderboard(data.leaderboard ?? []);
            setTotalLearners(data.totalLearners ?? 0);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBoard(false);
      });

    const unsubscribeRtdb = subscribeLeaderboardLive((liveEntries) => {
      if (!active) return;
      const ranked = rankLiveEntries(liveEntries);
      setLeaderboard(ranked.slice(0, 25));
      setTotalLearners(ranked.length);
    });

    return () => {
      active = false;
      unsubscribeRtdb();
    };
  }, [user, standings?.myRank, standings?.myEntry?.totalXp]);

  const dashboardData = useMemo(() => {
    if (rev < 0) {
      return {
        inProgress: [],
        customCourses: [],
        certificates: [],
      };
    }

    const allCourses = getAllAvailableCourses();
    const progressMap = getAllProgressMap();
    const customCourses = getCustomCourses();
    const certificates = getEarnedCertificates();

    const inProgress = Object.entries(progressMap)
      .map(([slug, prog]) => {
        const course = allCourses.find((c) => c.slug === slug);
        if (!course) return null;
        const completion = computeCourseCompletion(course, prog);
        if (
          completion.completedLessons === 0 &&
          Object.keys(prog.quizScores).length === 0
        ) {
          return null;
        }
        return { course, progress: prog, completion };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort(
        (a, b) =>
          new Date(b.progress.updatedAt).getTime() -
          new Date(a.progress.updatedAt).getTime()
      );

    return { inProgress, customCourses, certificates };
  }, [rev]);

  const myLiveRow = useMemo(() => {
    if (!user) return null;
    return leaderboard.find((r) => r.uid === user.uid) ?? standings?.myEntry ?? null;
  }, [user, leaderboard, standings?.myEntry]);

  const myComputedRank =
    (myLiveRow && "rank" in myLiveRow && typeof myLiveRow.rank === "number"
      ? myLiveRow.rank
      : standings?.myRank) ?? null;
  const effectiveTotalLearners = Math.max(totalLearners, standings?.totalLearners ?? 0);

  const activityLedger = useMemo(() => {
    const _rev = rev;
    return mergeActivityLedgers(
      streakState,
      _rev >= 0 ? getLocalActivityCountsByDay() : {},
      _rev >= 0 ? getLocalFocusMinutesByDay() : {}
    );
  }, [rev, streakState]);

  const studyBuddyState = useMemo(() => {
    if (rev < 0) {
      return {
        gender: "unspecified" as UserGenderProfile,
        autoEnabled: true,
        snoozed: false,
        goal: "ai-ml" as StudyGoalId,
        vibe: "playful" as BuddyVibeId,
        dailyMinutes: 30 as 15 | 30 | 60,
      };
    }
    const prefs = getUserStudyPreferences();
    return {
      gender: (getUserGenderProfile() ?? "unspecified") as UserGenderProfile,
      autoEnabled: getCompanionAutoEnabled(),
      snoozed: getCompanionSnoozeUntilMs() > 0,
      goal: (prefs?.goal ?? "ai-ml") as StudyGoalId,
      vibe: (prefs?.vibe ?? "playful") as BuddyVibeId,
      dailyMinutes: (prefs?.dailyMinutes ?? 30) as 15 | 30 | 60,
    };
  }, [rev]);

  const handleSaveSecurity = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || savingSecurity) return;
    setSavingSecurity(true);
    setSecurityFeedback(null);

    try {
      const cleanName = nameEdit.trim() || user.displayName;
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: cleanName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: VeyskillUser;
        hasPassword?: boolean;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setSecurityFeedback({
          ok: false,
          text: data.error || "Could not update your account settings.",
        });
        return;
      }

      setLearnerName(data.user.displayName);
      setHasPassword(Boolean(data.hasPassword));
      setCurrentPassword("");
      setNewPassword("");
      await applyAuthenticatedUser(data.user);
      setSecurityFeedback({
        ok: true,
        text: "Profile and sign-in details saved.",
      });
    } catch {
      setSecurityFeedback({
        ok: false,
        text: "Network issue while saving account settings.",
      });
    } finally {
      setSavingSecurity(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />
      <div aria-hidden="true" className="vey-dot-field pointer-events-none fixed inset-x-0 top-16 h-64 opacity-70 z-0" />

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
        {/* Identity Header Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          {authLoading ? (
            <p className="text-sm text-slate-500">Loading your account...</p>
          ) : user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-full bg-indigo-50 text-[#4F46E5] flex items-center justify-center text-lg font-extrabold overflow-hidden ring-2 ring-indigo-100 shrink-0">
                  {user.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.photoUrl}
                      alt={user.displayName || "Learner"}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    (user.displayName || user.email || "L").slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-[#4F46E5]">
                      <ShieldCheck className="w-3 h-3" />
                      {user.provider === "google-oauth" ? "Google Account" : "Email Account"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-bold text-[#0D9488]">
                      <Cloud className="w-3 h-3" />
                      {cloudSyncing ? "Syncing..." : "Synced in real time"}
                    </span>
                  </div>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] truncate">
                    {user.displayName || "Complete your profile"}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 truncate">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/create"
                  className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create Course</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                  <UserCheck className="w-3.5 h-3.5" />
                  Guest Mode
                </span>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                  Sign in to track your rank, daily streak, and certificates
                </h1>
                <p className="text-sm text-slate-600 max-w-2xl">
                  Everything you finish on this device moves into your account automatically when
                  you sign in with Google or email.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Link
                  href="/login?next=/account"
                  className="btn-press h-11 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup?next=/account"
                  className="btn-press h-11 px-5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center"
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Real-Time Rank & Streak Strip (Zero Mock Data) */}
        <section
          aria-label="Live student rank and study streak"
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#4F46E5]" />
                Live Global Rank
              </span>
              {myComputedRank &&
                effectiveTotalLearners >= 3 &&
                Math.ceil((myComputedRank / effectiveTotalLearners) * 100) <= 50 && (
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-bold">
                    Top {Math.max(1, Math.ceil((myComputedRank / effectiveTotalLearners) * 100))}%
                  </span>
                )}
            </div>
            <p className="font-display font-extrabold text-3xl text-[#0B1220] tabular-nums">
              {user && myComputedRank
                ? `#${myComputedRank}`
                : user
                ? "Unranked"
                : "Sign in"}
            </p>
            <p className="text-xs text-slate-500">
              {user && myComputedRank
                ? `Out of ${effectiveTotalLearners} real ${
                    effectiveTotalLearners === 1 ? "learner" : "learners"
                  }${standings?.xpToNextRank ? ` · ${standings.xpToNextRank} XP to move up` : ""}`
                : user
                ? "Complete a lesson or quiz to claim your spot on the live standings."
                : `${effectiveTotalLearners} real ${
                    effectiveTotalLearners === 1 ? "student" : "students"
                  } currently ranked`}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-500" />
                Daily Study Streak
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                Best: {streakState?.longestDays ?? 0}d
              </span>
            </div>
            <p className="font-display font-extrabold text-3xl text-[#0B1220] tabular-nums">
              {user ? `${streakState?.currentDays ?? 0} days` : "0 days"}
            </p>
            <div className="flex items-center justify-between gap-1 pt-0.5">
              {weekDays.map((day) => (
                <div key={day.ymd} className="flex flex-col items-center gap-1">
                  <span
                    title={day.ymd}
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      day.active
                        ? "bg-amber-500 text-white"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Earned Mastery XP</span>
              <span className="px-2 py-0.5 rounded-full bg-teal-50 text-[#0D9488] text-[11px] font-bold">
                Verified Work
              </span>
            </div>
            <p className="font-display font-extrabold text-3xl text-[#0B1220] tabular-nums">
              {user ? `${(myLiveRow?.totalXp ?? 0).toLocaleString()} XP` : "—"}
            </p>
            <p className="text-xs text-slate-500">
              {user
                ? `${myLiveRow?.completedLessons ?? 0} lessons · ${
                    myLiveRow?.passedQuizzes ?? 0
                  } quizzes passed · ${myLiveRow?.certificatesCount ?? 0} certs`
                : "Lessons (+25 XP), Quizzes (+50 XP), Defenses (+75 XP), Streak (+30 XP/day)"}
            </p>
          </div>
        </section>

        {/* Compact Orange Activity Heatmap Preview linking to full /dashboard */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-end">
            <Link
              href="/dashboard"
              className="text-xs font-bold text-orange-600 hover:underline"
            >
              Open Full Activity Dashboard →
            </Link>
          </div>
          <ActivityHeatmap
            countsByDay={activityLedger.countsByDay}
            focusMinutesByDay={activityLedger.focusByDay}
            weeksCount={28}
            compact
            title="Recent Orange Consistency"
          />
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: LEARNING PROGRESS, COURSES, CREDENTIALS */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#4F46E5]" />
                  In-Progress Courses ({dashboardData.inProgress.length})
                </h2>
                <Link
                  href="/explore"
                  className="text-xs font-semibold text-[#4F46E5] hover:underline"
                >
                  Browse Courses →
                </Link>
              </div>

              {dashboardData.inProgress.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F9FAFB] p-6 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Start any course to track lessons, notes, and quiz mastery here.
                  </p>
                  <Link
                    href="/explore"
                    className="inline-flex h-9 px-4 rounded-full bg-[#0B1220] text-white text-xs font-semibold items-center"
                  >
                    Explore Courses
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {dashboardData.inProgress.map(({ course, completion }) => (
                    <div
                      key={course.slug}
                      className="rounded-2xl border border-slate-200 bg-[#F9FAFB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[#4F46E5]">
                          {course.instructor}
                        </p>
                        <h3 className="font-bold text-sm text-[#0B1220] truncate">
                          {course.title}
                        </h3>
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span>
                            {completion.completedLessons}/{completion.totalLessons} lessons
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-[#0D9488]">
                            {completion.percentComplete}% complete
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#4F46E5] rounded-full transition-all"
                            style={{ width: `${completion.percentComplete}%` }}
                          />
                        </div>
                      </div>

                      <Link
                        href={`/learn/${course.slug}`}
                        className="btn-press shrink-0 h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Resume</span>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Your Created Courses (safe removal) */}
            {dashboardData.customCourses.length > 0 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg text-[#0B1220]">
                    Your Created Courses ({dashboardData.customCourses.length})
                  </h2>
                  <Link
                    href="/create"
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Create New →
                  </Link>
                </div>
                {deleteError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                  >
                    {deleteError}
                  </p>
                )}
                <div className="divide-y divide-slate-100">
                  {dashboardData.customCourses.map((c) => {
                    const confirming = confirmDeleteSlug === c.slug;
                    return (
                      <div
                        key={c.slug}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/learn/${c.slug}`}
                            className="text-sm font-bold text-[#0B1220] hover:text-[#4F46E5] truncate block"
                          >
                            {c.title}
                          </Link>
                          <p className="text-xs text-slate-500 truncate">
                            {c.instructor} · {c.durationHours}h
                          </p>
                        </div>
                        {confirming ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSlug(null)}
                              className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={deletingSlug === c.slug}
                              onClick={() => void handleDeleteCustom(c.slug)}
                              className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                            >
                              {deletingSlug === c.slug ? "Removing..." : "Delete"}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlug(c.slug)}
                            aria-label={`Delete ${c.title}`}
                            className="h-8 px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Your Team Pathways */}
            {visibleMyTeams.length > 0 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#4F46E5]" />
                    Your Team Pathways ({visibleMyTeams.length})
                  </h2>
                  <Link
                    href="/business#workspace-builder"
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Open Teams →
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {visibleMyTeams.map((t) => (
                    <Link
                      key={t.teamId}
                      href={
                        t.inviteCode
                          ? `/team/${t.teamId}?invite=${encodeURIComponent(t.inviteCode)}`
                          : `/team/${t.teamId}`
                      }
                      className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 rounded-xl px-2 -mx-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0B1220] truncate">
                          {t.teamName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {t.memberCount}/{t.seatLimit} seats · {t.courseCount} courses ·{" "}
                          {t.role === "owner" ? "Owner" : "Member"}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#4F46E5] shrink-0">
                        View →
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Real-Time Student Standings Table */}
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#0D9488]" />
                    Real-Time Student Rankings
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live XP standings from verified learner progress — zero bot or placeholder entries.
                  </p>
                </div>

                {user && (
                  <button
                    type="button"
                    onClick={() => void toggleAnonymousRank(!anonymousRank)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-[#F9FAFB] hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    {anonymousRank ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                        <span>Shown as Learner #{user.uid.slice(-4).toUpperCase()}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#4F46E5]" />
                        <span>Public Name Visible</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {loadingBoard ? (
                <div className="space-y-2.5 py-2" aria-label="Loading live rankings">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="h-12 rounded-xl bg-slate-100/80 animate-pulse"
                    />
                  ))}
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F9FAFB] p-6 text-center text-xs text-slate-500">
                  No learners have recorded XP yet. Finish a lesson to appear first on the live standings.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {leaderboard.map((row) => {
                    const isMe = Boolean(user && row.uid === user.uid);
                    return (
                      <div
                        key={row.uid}
                        className={`py-2.5 px-3 rounded-xl flex items-center justify-between gap-3 ${
                          isMe ? "bg-indigo-50/70" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-7 text-xs font-mono-code font-bold tabular-nums ${
                              row.rank <= 3 ? "text-[#4F46E5]" : "text-slate-400"
                            }`}
                          >
                            #{row.rank}
                          </span>
                          <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                            {row.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={row.photoUrl}
                                alt={row.publicName}
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              row.publicName.slice(0, 1).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#0B1220] truncate">
                              {row.publicName}
                              {isMe && (
                                <span className="ml-1.5 text-[10px] font-bold text-[#4F46E5]">
                                  (You)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {row.completedLessons} lessons · {row.passedQuizzes} quizzes
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {row.currentStreakDays > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 tabular-nums">
                              <Flame className="w-3 h-3 fill-amber-500 text-amber-500" />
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

            {/* Created Courses & Earned Credentials */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#0B1220] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#0D9488]" />
                    My Created Courses
                  </h3>
                  <span className="text-xs font-bold text-slate-500">
                    {dashboardData.customCourses.length}
                  </span>
                </div>
                {dashboardData.customCourses.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Turn playlists, long lectures, or mixed videos into a course from Create.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {dashboardData.customCourses.slice(0, 5).map((c) => (
                      <li key={c.slug}>
                        <Link
                          href={`/learn/${c.slug}`}
                          className="font-semibold text-[#4F46E5] hover:underline block truncate"
                        >
                          {c.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#0B1220] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#4F46E5]" />
                    Credentials
                  </h3>
                  <Link
                    href="/certificates"
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Open Vault →
                  </Link>
                </div>
                {dashboardData.certificates.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Complete a course and pass quizzes to unlock your shareable credential.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {dashboardData.certificates.slice(0, 5).map((cert) => (
                      <li key={cert.certId}>
                        <Link
                          href={cert.verifyPath}
                          className="font-semibold text-[#0D9488] hover:underline block truncate"
                        >
                          {cert.courseTitle} ({cert.averageScore}%)
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT: ACCOUNT SECURITY & QUICK LINKS */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#4F46E5]" />
                <h2 className="font-display font-bold text-lg text-[#0B1220]">
                  Profile &amp; Security
                </h2>
              </div>

              {user ? (
                <form onSubmit={handleSaveSecurity} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="acc-display-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Name on Profile &amp; Certificates
                    </label>
                    <input
                      id="acc-display-name"
                      type="text"
                      required
                      minLength={2}
                      value={nameEdit || user.displayName}
                      onChange={(e) => setNameEdit(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  {hasPassword && (
                    <div>
                      <label
                        htmlFor="acc-current-pw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Current Password (Only to change password)
                      </label>
                      <input
                        id="acc-current-pw"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Leave blank to keep current password"
                        className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="acc-new-pw"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {hasPassword
                        ? "New Password (Optional, 8+ chars)"
                        : "Add Backup Email Password (Optional, 8+ chars)"}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="acc-new-pw"
                        type="password"
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Sign in with email or Google"
                        className="w-full h-10 pl-9 pr-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  </div>

                  {securityFeedback && (
                    <p
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        securityFeedback.ok ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {securityFeedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      <span>{securityFeedback.text}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingSecurity}
                    className="btn-press w-full h-10 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingSecurity ? "Saving..." : "Save Changes"}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with Google or create an email account to save your display name,
                  password, and learning streak across devices.
                </p>
              )}
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  Study Buddy &amp; Rhythm
                </h3>
                <p className="text-xs text-slate-500">
                  Boy profile pairs with the Boy buddy; Girl profile pairs with the Girl buddy.
                  Each video plays once from start to finish and never loops.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                {(
                  [
                    { id: "boy" as const, label: "Boy" },
                    { id: "girl" as const, label: "Girl" },
                    { id: "unspecified" as const, label: "Off" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`account-gender-${opt.id}`}
                    onClick={() => {
                      setUserGenderProfile(opt.id);
                      if (opt.id !== "unspecified") {
                        setPreviewGenderTab(opt.id);
                        triggerCompanionEvent("welcome", "Hey hi! I'm your study buddy", {
                          force: true,
                        });
                      }
                    }}
                    className={`btn-press h-9 rounded-xl border cursor-pointer transition-colors ${
                      studyBuddyState.gender === opt.id
                        ? "bg-[#0B1220] border-[#0B1220] text-white"
                        : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Study Goal & Buddy Vibe Requirements */}
              <div className="pt-2.5 border-t border-slate-100 space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Goal:</span>
                  {STUDY_GOAL_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() =>
                        setUserStudyPreferences({
                          goal: g.id,
                          vibe: studyBuddyState.vibe,
                          dailyMinutes: studyBuddyState.dailyMinutes,
                        })
                      }
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                        studyBuddyState.goal === g.id
                          ? "bg-[#0B1220] border-[#0B1220] text-white"
                          : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Vibe:</span>
                  {BUDDY_VIBE_OPTIONS.map((vb) => (
                    <button
                      key={vb.id}
                      type="button"
                      onClick={() => {
                        clearCompanionSnooze();
                        setCompanionAutoEnabled(vb.id !== "minimal");
                        setUserStudyPreferences({
                          goal: studyBuddyState.goal,
                          vibe: vb.id,
                          dailyMinutes: studyBuddyState.dailyMinutes,
                        });
                      }}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
                        studyBuddyState.vibe === vb.id
                          ? "bg-orange-500 border-orange-500 text-white"
                          : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                      }`}
                    >
                      {vb.label}
                    </button>
                  ))}
                </div>

                {resolveSameGenderCompanion(studyBuddyState.gender) !== "hidden" && (
                  <button
                    type="button"
                    onClick={() => {
                      clearCompanionSnooze();
                      setCompanionAutoEnabled(!studyBuddyState.autoEnabled);
                    }}
                    className="font-semibold text-slate-700 hover:text-orange-600 cursor-pointer"
                  >
                    Auto greetings (2m hi · 3.5m smile · 5m water):{" "}
                    <strong
                      className={
                        studyBuddyState.autoEnabled && !studyBuddyState.snoozed
                          ? "text-orange-600"
                          : "text-slate-400"
                      }
                    >
                      {studyBuddyState.snoozed
                        ? "Snoozed (tap to resume)"
                        : studyBuddyState.autoEnabled
                        ? "On"
                        : "Paused"}
                    </strong>
                  </button>
                )}
              </div>

              {/* Full Boy & Girl Video Preview Studio (Test all 30 clips in 1 click!) */}
              <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Preview Videos
                  </span>
                  <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
                    {(["boy", "girl"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        data-testid={`studio-tab-${g}`}
                        onClick={() => setPreviewGenderTab(g)}
                        className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                          previewGenderTab === g
                            ? "bg-white text-[#0B1220] shadow-xs"
                            : "text-slate-500 hover:text-[#0B1220]"
                        }`}
                      >
                        {g === "boy" ? "Boy" : "Girl"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "welcome", label: "Wave" },
                      { id: "focus", label: "Laptop" },
                      { id: "celebrate", label: "Cheer / Kiss" },
                      { id: "kiss", label: "Flying Kiss" },
                      { id: "heart-hands", label: "Heart Hands" },
                      { id: "heart", label: "Heart" },
                      { id: "cheer", label: "Clap" },
                      { id: "thinking", label: "Thinking" },
                      { id: "search", label: "Search" },
                      { id: "create", label: "Create" },
                      { id: "quiz", label: "Quiz" },
                      { id: "certificate", label: "Certificate" },
                      { id: "water", label: "Water" },
                      { id: "thumbsup", label: "Thumbs up" },
                      { id: "coffee", label: "Coffee" },
                      { id: "reading", label: "Notes" },
                    ] as { id: CompanionAction; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`preview-action-${item.id}`}
                      onClick={() =>
                        triggerCompanionEvent(item.id, undefined, {
                          force: true,
                          genderOverride: previewGenderTab,
                        })
                      }
                      className="btn-press px-2.5 py-1 rounded-full bg-[#F8FAFD] hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-[11px] font-semibold text-slate-700 hover:text-orange-700 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#0B1220]">Quick Shortcuts</h3>
              <div className="grid grid-cols-1 gap-2 text-xs font-semibold">
                <Link
                  href="/certificates"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] hover:bg-indigo-50 border border-slate-200 flex items-center justify-between text-[#0B1220]"
                >
                  <span>Credential Vault</span>
                  <span className="text-[#4F46E5]">Open →</span>
                </Link>
                <Link
                  href="/business"
                  className="px-3.5 py-2.5 rounded-xl bg-[#F9FAFB] hover:bg-indigo-50 border border-slate-200 flex items-center justify-between text-[#0B1220]"
                >
                  <span>Teams &amp; Cohort Workspaces</span>
                  <span className="text-[#0D9488]">Open →</span>
                </Link>
              </div>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
