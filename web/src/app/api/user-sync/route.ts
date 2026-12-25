import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import { kvGetJson, kvSetJson } from "@/lib/capacityControl";
import {
  computeDateKey,
  computeUserXpFromProgress,
  evaluateStreakTransition,
  readLocalRankings,
  writeLocalRanking,
} from "@/lib/ranking";
import {
  mergeCourseProgressMonotonic,
  progressRepo,
} from "@/lib/repositories/progressRepo";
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

  const [state, ranking, canonicalProgress] = await Promise.all([
    getCloudUserState(user.uid),
    getCloudRanking(user.uid),
    progressRepo.getAllCourseProgress(user.uid),
  ]);

  const hostname = request.nextUrl.hostname;
  let merged = await kvGetJson<StudentRankingEntry[]>("rankings:snapshot");
  if (!merged) {
    const allRankings = await listCloudRankings();
    merged = allRankings.length > 0 ? allRankings : readLocalRankings(hostname);
    if (allRankings.length > 0) {
      await kvSetJson("rankings:snapshot", allRankings, 30);
    }
  }
  const standings = sortAndComputeStandings(merged, user.uid);

  return NextResponse.json({
    ok: true,
    progressMap: canonicalProgress,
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
    const [prevState, prevRank, prevCanonical] = await Promise.all([
      getCloudUserState(user.uid),
      getCloudRanking(user.uid),
      progressRepo.getAllCourseProgress(user.uid),
    ]);

    const incomingProgressMap: Record<string, CourseProgress> =
      body.progressMap && typeof body.progressMap === "object" ? body.progressMap : {};
    // Monotonic merge into canonical course_progress subcollection (prevents split-brain overwrites)
    const nextProgressMap: Record<string, CourseProgress> = { ...prevCanonical };
    const changedSlugs: string[] = [];
    for (const [slug, incoming] of Object.entries(incomingProgressMap)) {
      if (!slug || !incoming || typeof incoming !== "object") continue;
      const merged = mergeCourseProgressMonotonic(prevCanonical[slug], incoming);
      const prevLen = prevCanonical[slug]?.completedLessonIds?.length ?? 0;
      if (!prevCanonical[slug] || merged.completedLessonIds.length > prevLen || (merged.updatedAt || "") > (prevCanonical[slug]?.updatedAt || "")) {
        changedSlugs.push(slug);
      }
      nextProgressMap[slug] = merged;
    }
    if (changedSlugs.length > 0) {
      await Promise.all(
        changedSlugs.slice(0, 20).map((slug) =>
          progressRepo.upsertCourseProgress(user.uid, slug, nextProgressMap[slug])
        )
      );
    }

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
      prevCanonical,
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

    let cachedRankings = await kvGetJson<StudentRankingEntry[]>("rankings:snapshot");
    if (!cachedRankings) {
      const cloudRankings = await listCloudRankings();
      cachedRankings = cloudRankings.length > 0 ? cloudRankings : readLocalRankings(hostname);
      if (cloudRankings.length > 0) {
        await kvSetJson("rankings:snapshot", cloudRankings, 30);
      }
    }
    const pool = [...cachedRankings];
    const existingIdx = pool.findIndex((r) => r.uid === rankingEntry.uid);
    if (existingIdx >= 0) pool[existingIdx] = rankingEntry;
    else pool.push(rankingEntry);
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
