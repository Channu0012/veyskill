import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  isLocalDevRequest,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, kvGetJson, kvSetJson } from "@/lib/capacityControl";
import { getAdminDb, hasAdminCredentials } from "@/lib/firebaseAdmin";
import {
  computeDateKey,
  computeUserXpFromProgress,
  evaluateStreakTransition,
  invalidateRankingsSnapshot,
  RANKINGS_SNAPSHOT_CACHE_KEY,
  readLocalRankings,
  sortAndComputeStandings,
  writeLocalRanking,
} from "@/lib/ranking";
import {
  publishLeaderboardPing,
  sanitizeCompanionPrefs,
} from "@/lib/realtimeSync";
import {
  mergeCourseProgressMonotonic,
  progressRepo,
} from "@/lib/repositories/progressRepo";
import {
  getCloudRanking,
  getCloudUserState,
  listCloudCoursesWithStatus,
  listCloudRankings,
  sanitizeCourseCoverForClient,
  saveCloudRanking,
  saveCloudUserState,
  type CloudUserState,
} from "@/lib/serverFirestoreRest";
import type { CompanionPrefs, Course, CourseProgress, StudentRankingEntry } from "@/lib/types";

export async function GET(request: NextRequest) {
  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to sync learning progress across devices." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  const [state, ranking, canonicalProgress] = await Promise.all([
    getCloudUserState(user.uid),
    getCloudRanking(user.uid),
    progressRepo.getAllCourseProgress(user.uid),
  ]);

  const hostname = request.nextUrl.hostname;
  let merged = await kvGetJson<StudentRankingEntry[]>(RANKINGS_SNAPSHOT_CACHE_KEY);
  if (!merged) {
    const allRankings = await listCloudRankings();
    merged = allRankings.length > 0 ? allRankings : readLocalRankings(hostname);
    if (allRankings.length > 0) {
      await kvSetJson(RANKINGS_SNAPSHOT_CACHE_KEY, allRankings, 30);
    }
  }
  const standings = sortAndComputeStandings(merged, user.uid);

  const safeCustomCourses = Array.isArray(state?.customCourses)
    ? state.customCourses.map((c) => {
        const sanitized = sanitizeCourseCoverForClient(c);
        const { ownerTokenHash: _th, ownerUid: _ou, ...rest } = sanitized;
        void _th;
        void _ou;
        return rest;
      })
    : [];

  return NextResponse.json(
    {
      ok: true,
      progressMap: canonicalProgress,
      customCourses: safeCustomCourses,
      streakState: state?.streakState ?? null,
      companionPrefs: state?.companionPrefs ?? null,
      anonymousRank: Boolean(state?.anonymousRank ?? ranking?.anonymousRank),
      standings: {
        myRank: standings.myRank,
        totalLearners: standings.totalLearners,
        percentile: standings.percentile,
        xpToNextRank: standings.xpToNextRank,
        myEntry: standings.myEntry,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin sync requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to sync learning progress across devices." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = sessionPayload.user;

  const rl = await checkRateLimit({
    bucket: "user-sync",
    identifier: user.uid,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Syncing too fast. Please try again in a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const body = (await request.json()) as {
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
      tzOffsetMinutes?: number;
      anonymousRank?: boolean;
      companionPrefs?: CompanionPrefs;
      focusMinutesByDay?: Record<string, number>;
      activityCountsByDay?: Record<string, number>;
    };

    const hostname = request.nextUrl.hostname;
    const db = await getAdminDb();

    const [prevState, prevRank, prevCanonical, serverCertsSnap] = await Promise.all([
      getCloudUserState(user.uid),
      getCloudRanking(user.uid),
      progressRepo.getAllCourseProgress(user.uid),
      db
        ? db
            .collection("certificates")
            .where("ownerUid", "==", user.uid)
            .limit(100)
            .get()
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const incomingProgressMap: Record<string, CourseProgress> =
      body.progressMap && typeof body.progressMap === "object" ? body.progressMap : {};

    // Server-authoritative merge: ignore client-supplied quizScores, defenseByLesson,
    // moduleAttemptCounts, lastModuleScoreById, and moduleQuizScores.
    const nextProgressMap: Record<string, CourseProgress> = { ...prevCanonical };
    const changedSlugs: string[] = [];
    for (const [slug, incoming] of Object.entries(incomingProgressMap)) {
      if (!slug || !/^[a-zA-Z0-9_-]{2,120}$/.test(slug)) continue;
      if (!incoming || typeof incoming !== "object") continue;

      const sanitizedIncoming: CourseProgress = {
        completedLessonIds: Array.isArray(incoming.completedLessonIds)
          ? incoming.completedLessonIds
              .filter((id): id is string => typeof id === "string" && id.length <= 100)
              .slice(0, 120)
          : [],
        quizScores: {},
        notesByLesson:
          incoming.notesByLesson && typeof incoming.notesByLesson === "object"
            ? incoming.notesByLesson
            : {},
        lastLessonId:
          typeof incoming.lastLessonId === "string"
            ? incoming.lastLessonId.slice(0, 100)
            : undefined,
        updatedAt:
          typeof incoming.updatedAt === "string"
            ? incoming.updatedAt
            : new Date().toISOString(),
      };

      const prevForSlug = prevCanonical[slug];
      const merged = mergeCourseProgressMonotonic(prevForSlug, sanitizedIncoming);
      const prevLen = prevForSlug?.completedLessonIds?.length ?? 0;
      const prevNotesCount = Object.keys(prevForSlug?.notesByLesson ?? {}).length;
      const nextNotesCount = Object.keys(merged.notesByLesson ?? {}).length;

      if (
        !prevForSlug ||
        merged.completedLessonIds.length > prevLen ||
        nextNotesCount > prevNotesCount ||
        merged.lastLessonId !== prevForSlug.lastLessonId ||
        (merged.updatedAt || "") > (prevForSlug.updatedAt || "")
      ) {
        changedSlugs.push(slug);
      }
      nextProgressMap[slug] = merged;
    }

    if (changedSlugs.length > 0) {
      const upsertResults = await Promise.all(
        changedSlugs.slice(0, 20).map((slug) =>
          progressRepo.upsertCourseProgress(user.uid, slug, nextProgressMap[slug])
        )
      );
      if (hasAdminCredentials() && upsertResults.some((ok) => !ok)) {
        return NextResponse.json(
          { ok: false, error: "Could not save course progress right now." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const incomingCourses = Array.isArray(body.customCourses)
      ? body.customCourses.slice(0, 40)
      : [];
    // Never resurrect soft-deleted or blocked courses from stale tabs,
    // and never prune courses on an incomplete/failed catalog read.
    let activeSlugs: Set<string> | null = null;
    if (incomingCourses.length > 0) {
      const catalog = await listCloudCoursesWithStatus();
      if (catalog.complete && catalog.courses.length > 0) {
        activeSlugs = new Set(catalog.courses.map((c) => c.slug));
      }
    }
    const nextCourses = incomingCourses
      .filter((c) => {
        if (!c?.slug || c.status === "deleted" || c.eduGate?.verdict === "blocked") {
          return false;
        }
        if (activeSlugs && c.isCustomImported && c.ownerUid && !activeSlugs.has(c.slug)) {
          return false;
        }
        return true;
      })
      .map((c) => {
        const sanitized = sanitizeCourseCoverForClient(c);
        const { ownerTokenHash: _th, ownerUid: _ou, ...rest } = sanitized;
        void _th;
        void _ou;
        return rest;
      });

    // Server-authoritative certificates count (ignores client-supplied certificatesCount)
    const serverCertCount = serverCertsSnap
      ? serverCertsSnap.size
      : prevRank?.certificatesCount ?? 0;

    const prevXpSnapshot = computeUserXpFromProgress(
      prevCanonical,
      prevRank?.certificatesCount ?? serverCertCount,
      prevState?.streakState?.currentDays ?? 0
    );
    const rawNewSnapshot = computeUserXpFromProgress(
      nextProgressMap,
      serverCertCount,
      0
    );

    const lessonDelta = Math.max(0, rawNewSnapshot.completedLessons - prevXpSnapshot.completedLessons);
    const quizDelta = Math.max(0, rawNewSnapshot.passedQuizzes - prevXpSnapshot.passedQuizzes);
    const defenseDelta = Math.max(0, rawNewSnapshot.defensesPassed - prevXpSnapshot.defensesPassed);
    const certDelta = Math.max(0, serverCertCount - (prevRank?.certificatesCount ?? 0));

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
      serverCertCount,
      nextStreak.currentDays
    );

    const anonymousRank =
      typeof body.anonymousRank === "boolean"
        ? body.anonymousRank
        : Boolean(prevState?.anonymousRank ?? prevRank?.anonymousRank);

    const incomingCompanionPrefs = sanitizeCompanionPrefs(body.companionPrefs);
    const nextCompanionPrefs = incomingCompanionPrefs ?? prevState?.companionPrefs;

    const nowIso = new Date().toISOString();

    const statePayload: CloudUserState = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      progressMap: nextProgressMap,
      customCourses: nextCourses,
      streakState: nextStreak,
      ...(nextCompanionPrefs ? { companionPrefs: nextCompanionPrefs } : {}),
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
      certificatesCount: serverCertCount,
      currentStreakDays: nextStreak.currentDays,
      longestStreakDays: nextStreak.longestDays,
      lastActiveDate: nextStreak.lastActiveDate,
      updatedAt: nowIso,
    };

    const [persistedUser, persistedRank] = await Promise.all([
      saveCloudUserState(statePayload),
      saveCloudRanking(rankingEntry),
    ]);

    if (!persistedUser || !persistedRank) {
      if (isLocalDevRequest(hostname) && !hasAdminCredentials()) {
        if (!persistedRank) writeLocalRanking(rankingEntry, hostname);
      } else {
        return NextResponse.json(
          { ok: false, error: "Could not save learning progress right now. Please try again." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    await invalidateRankingsSnapshot();
    const rankChanged =
      hasNewActivity ||
      prevRank?.totalXp !== rankingEntry.totalXp ||
      prevRank?.displayName !== rankingEntry.displayName ||
      prevRank?.anonymousRank !== rankingEntry.anonymousRank;
    if (rankChanged) {
      await publishLeaderboardPing();
    }

    const cloudRankings = await listCloudRankings();
    const pool = cloudRankings.length > 0 ? cloudRankings : readLocalRankings(hostname);
    if (cloudRankings.length > 0) {
      await kvSetJson(RANKINGS_SNAPSHOT_CACHE_KEY, cloudRankings, 30);
    }
    const standings = sortAndComputeStandings(pool, user.uid);

    return NextResponse.json(
      {
        ok: true,
        persisted: persistedUser && persistedRank,
        streakState: nextStreak,
        companionPrefs: nextCompanionPrefs ?? null,
        anonymousRank,
        ranking: standings.myEntry ?? rankingEntry,
        standings: {
          myRank: standings.myRank,
          totalLearners: standings.totalLearners,
          percentile: standings.percentile,
          xpToNextRank: standings.xpToNextRank,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to serialize user sync state." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
