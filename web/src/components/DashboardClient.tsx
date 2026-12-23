"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Flame,
  Play,
  Timer,
  Trophy,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ActivityHeatmap } from "@/components/ActivityHeatmap";
import { useVeyskillAuth } from "@/lib/authContext";
import {
  computeLocalStreakStats,
  getLocalActivityCountsByDay,
  getLocalDateKey,
  getLocalFocusMinutesByDay,
  mergeActivityLedgers,
  triggerCompanionEvent,
} from "@/lib/activity";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
  getEarnedCertificates,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";

function openGenieTimer() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("veyskill:open-focus-timer"));
    triggerCompanionEvent("focus", "Timer ready — let's lock in!");
  }
}

export function DashboardClient() {
  const rev = useStorageRevision();
  const { user, streakState, standings } = useVeyskillAuth();

  const snapshot = useMemo(() => {
    // Depend on storage revision so timer/lesson completions reflect instantly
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

    // Build last 7 days orange pace bars
    const todayKey = getLocalDateKey();
    const todayUtc = new Date(`${todayKey}T00:00:00Z`);
    const weekdayFmt = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      timeZone: "UTC",
    });
    const last7: { ymd: string; label: string; count: number; focusMins: number; isToday: boolean }[] = [];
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
      todayFocus: focusByDay[todayKey] ?? 0,
      last7,
      maxWeekCount,
      inProgress,
      certs,
    };
  }, [rev, streakState]);

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar />

      <main className="flex-1">
        {/* Top Hero Strip */}
        <section className="vey-hero-canvas relative overflow-hidden border-b border-slate-200/60 py-8 sm:py-11">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 border border-orange-200/80 text-[11px] font-bold uppercase tracking-[0.14em] text-orange-700">
                <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500" aria-hidden="true" />
                <span>Personal Learning Dashboard</span>
              </div>
              <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-[#0B1220]">
                {user?.displayName
                  ? `${user.displayName.split(" ")[0]}'s Momentum`
                  : "Your Study Momentum"}
              </h1>
              <p className="text-sm text-[#526071] max-w-xl">
                Every completed lesson, passed module check, and finished focus timer session
                lights up your calendar in real time — deeper orange means stronger daily effort.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openGenieTimer}
                className="btn-press h-10 px-4 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Timer className="w-4 h-4" aria-hidden="true" />
                <span>Start Focus Timer</span>
              </button>
              <Link
                href="/account"
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center"
              >
                Account Settings
              </Link>
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          {/* 4-Card KPI Strip */}
          <section
            aria-label="Study metrics summary"
            className="grid grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="vey-card rounded-3xl p-5 space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" aria-hidden="true" />
                Current Streak
              </span>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                {snapshot.currentStreak}
                <span className="text-sm font-semibold text-slate-400 ml-1">days</span>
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
                Today: <strong className="text-orange-600">{snapshot.todayCount}</strong> actions
              </p>
            </div>

            <div className="vey-card rounded-3xl p-5 space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                Focus Time
              </span>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                {snapshot.weeklyFocus}
                <span className="text-sm font-semibold text-slate-400 ml-1">min</span>
              </p>
              <p className="text-[11.5px] text-slate-500 tabular-nums">
                Past 7d · All-time {snapshot.totalFocusAllTime}m
              </p>
            </div>

            <div className="vey-card rounded-3xl p-5 space-y-1.5">
              <span className="text-xs font-semibold text-slate-500 inline-flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                Live Rank
              </span>
              <p className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tabular-nums">
                {user && standings?.myRank ? `#${standings.myRank}` : "—"}
              </p>
              <p className="text-[11.5px] text-slate-500 tabular-nums">
                {user && standings?.totalLearners
                  ? `Of ${standings.totalLearners} real learners`
                  : "Sign in for global sync"}
              </p>
            </div>
          </section>

          {/* 53-WEEK ORANGE GITHUB-STYLE HEATMAP */}
          <section className="vey-elevated-frame rounded-3xl bg-white border p-5 sm:p-7">
            <ActivityHeatmap
              countsByDay={snapshot.countsByDay}
              focusMinutesByDay={snapshot.focusByDay}
              weeksCount={53}
              title="365-Day Orange Consistency Tracker"
            />
          </section>

          {/* Lower 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Weekly Orange Pace */}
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
                  This Week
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
                      <div className="w-full max-w-[30px] flex-1 rounded-xl bg-slate-100 flex items-end overflow-hidden p-0.5">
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

              <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/75 p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#0B1220]">
                    Earned Certificates
                  </p>
                  <p className="text-[11.5px] text-slate-500">
                    {snapshot.certs.length === 0
                      ? "Finish a course & pass checks (70%+) to unlock"
                      : `${snapshot.certs.length} QR-verified credential${
                          snapshot.certs.length === 1 ? "" : "s"
                        }`}
                  </p>
                </div>
                <Link
                  href="/certificates"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline shrink-0"
                >
                  <Award className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vault</span>
                </Link>
              </div>
            </section>

            {/* Continue Learning */}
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
                    Start any course or run a 25-minute focus block with the bottom-right timer to
                    light up your first orange square.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Link
                      href="/explore"
                      className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center"
                    >
                      Browse Courses
                    </Link>
                    <button
                      type="button"
                      onClick={openGenieTimer}
                      className="btn-press h-9 px-4 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open Focus Timer</span>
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
                    Sign in to back up your orange streak calendar &amp; focus minutes across devices.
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
        </div>
      </main>

      <Footer />
    </div>
  );
}
