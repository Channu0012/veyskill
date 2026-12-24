import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  computeDateKey,
  computeUserXpFromProgress,
  evaluateStreakTransition,
  readLocalRankings,
  writeLocalRanking,
} from "@/lib/ranking";
import {
  getCloudRanking,
  getCloudUserState,
  listCloudCourses,
  listCloudRankings,
  saveCloudRanking,
  saveCloudUserState,
  type CloudUserState,
} from "@/lib/serverFirestoreRest";
import { sortAndComputeStandings } from "@/lib/ranking";
import type { Course, CourseProgress, StudentRankingEntry } from "@/lib/types";

export async function GET(request: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in to sync learning progress across devices." },
      { status: 401 }
    );
  }

  const [state, ranking] = await Promise.all([
    getCloudUserState(user.uid),
    getCloudRanking(user.uid),
  ]);

  const hostname = request.nextUrl.hostname;
  const allRankings = await listCloudRankings();
  const merged = allRankings.length > 0 ? allRankings : readLocalRankings(hostname);
  const standings = sortAndComputeStandings(merged, user.uid);

  return NextResponse.json({
    ok: true,
    progressMap: state?.progressMap ?? {},
    customCourses: Array.isArray(state?.customCourses) ? state.customCourses : [],
    streakState: state?.streakState ?? null,
    anonymousRank: Boolean(state?.anonymousRank ?? ranking?.anonymousRank),
    standings: {
      myRank: standings.myRank,
      totalLearners: standings.totalLearners,
      percentile: standings.percentile,
      xpToNextRank: standings.xpToNextRank,
      myEntry: standings.myEntry,
    },
  });
}

export async function POST(request: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in to sync learning progress across devices." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
      certificatesCount?: number;
      tzOffsetMinutes?: number;
      anonymousRank?: boolean;
      focusMinutesByDay?: Record<string, number>;
      activityCountsByDay?: Record<string, number>;
    };

    const hostname = request.nextUrl.hostname;
    const prevState = await getCloudUserState(user.uid);
    const prevRank = await getCloudRanking(user.uid);

    const nextProgressMap: Record<string, CourseProgress> =
      body.progressMap && typeof body.progressMap === "object" ? body.progressMap : {};
    const incomingCourses = Array.isArray(body.customCourses)
      ? body.customCourses.slice(0, 40)
      : [];
    // Never resurrect soft-deleted or blocked courses from stale tabs
    let activeSlugs: Set<string> | null = null;
    if (incomingCourses.length > 0) {
      const cloudActive = await listCloudCourses();
      if (cloudActive.length > 0) {
        activeSlugs = new Set(cloudActive.map((c) => c.slug));
      }
    }
    const nextCourses = incomingCourses.filter((c) => {
      if (!c?.slug || c.status === "deleted" || c.eduGate?.verdict === "blocked") {
        return false;
      }
      if (activeSlugs && c.isCustomImported && c.ownerUid && !activeSlugs.has(c.slug)) {
        return false;
      }
      return true;
    });

    const prevCertCount = prevRank?.certificatesCount ?? 0;
    const incomingCertCount =
      typeof body.certificatesCount === "number"
        ? Math.max(prevCertCount, Math.round(body.certificatesCount))
        : prevCertCount;

    const prevXpSnapshot = computeUserXpFromProgress(
      prevState?.progressMap ?? {},
      prevCertCount,
      prevState?.streakState?.currentDays ?? 0
    );
    const rawNewSnapshot = computeUserXpFromProgress(
      nextProgressMap,
      incomingCertCount,
      0
    );

    const lessonDelta = Math.max(0, rawNewSnapshot.completedLessons - prevXpSnapshot.completedLessons);
    const quizDelta = Math.max(0, rawNewSnapshot.passedQuizzes - prevXpSnapshot.passedQuizzes);
    const defenseDelta = Math.max(0, rawNewSnapshot.defensesPassed - prevXpSnapshot.defensesPassed);
    const certDelta = Math.max(0, incomingCertCount - prevCertCount);

    const todayKey = computeDateKey(body.tzOffsetMinutes);
    const prevFocusToday = prevState?.streakState?.focusMinutesByDay?.[todayKey] ?? 0;
    const incomingFocusToday =
      typeof body.focusMinutesByDay?.[todayKey] === "number"
        ? body.focusMinutesByDay[todayKey]
        : 0;
    const focusTriggered = incomingFocusToday > prevFocusToday;

    const activityDelta =
      lessonDelta + quizDelta + defenseDelta * 2 + certDelta * 3 + (focusTriggered ? 1 : 0);

    const hasNewActivity = activityDelta > 0;

    const nextStreak = evaluateStreakTransition(
      prevState?.streakState,
      hasNewActivity,
      todayKey,
      {
        activityDelta,
        focusMinutesByDay: body.focusMinutesByDay,
        incomingActivityCountsByDay: body.activityCountsByDay,
      }
    );

    const finalXpSnapshot = computeUserXpFromProgress(
      nextProgressMap,
      incomingCertCount,
      nextStreak.currentDays
    );

    const anonymousRank =
      typeof body.anonymousRank === "boolean"
        ? body.anonymousRank
        : Boolean(prevState?.anonymousRank ?? prevRank?.anonymousRank);

    const nowIso = new Date().toISOString();

    const payload: CloudUserState = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      progressMap: nextProgressMap,
      customCourses: nextCourses,
      streakState: nextStreak,
      xpTotal: finalXpSnapshot.totalXp,
      anonymousRank,
      updatedAt: nowIso,
    };

    const rankingEntry: StudentRankingEntry = {
      uid: user.uid,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      anonymousRank,
      totalXp: finalXpSnapshot.totalXp,
      completedLessons: finalXpSnapshot.completedLessons,
      passedQuizzes: finalXpSnapshot.passedQuizzes,
      defensesPassed: finalXpSnapshot.defensesPassed,
      certificatesCount: finalXpSnapshot.certificatesCount,
      currentStreakDays: nextStreak.currentDays,
      longestStreakDays: nextStreak.longestDays,
      lastActiveDate: nextStreak.lastActiveDate,
      updatedAt: nowIso,
    };

    const [persistedUser, persistedRank] = await Promise.all([
      saveCloudUserState(payload),
      saveCloudRanking(rankingEntry),
    ]);

    if (!persistedRank) {
      writeLocalRanking(rankingEntry, hostname);
    }

    const cloudRankings = await listCloudRankings();
    const pool = cloudRankings.length > 0 ? cloudRankings : readLocalRankings(hostname);
    if (!pool.some((r) => r.uid === rankingEntry.uid)) {
      pool.push(rankingEntry);
    }
    const standings = sortAndComputeStandings(pool, user.uid);

    return NextResponse.json({
      ok: true,
      persisted: persistedUser && persistedRank,
      streakState: nextStreak,
      anonymousRank,
      ranking: standings.myEntry ?? rankingEntry,
      standings: {
        myRank: standings.myRank,
        totalLearners: standings.totalLearners,
        percentile: standings.percentile,
        xpToNextRank: standings.xpToNextRank,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to serialize user sync state." },
      { status: 400 }
    );
  }
}
