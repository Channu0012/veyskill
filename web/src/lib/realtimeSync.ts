import {
  getAdminDb,
  getAdminRtdb,
  hasAdminCredentials,
} from "@/lib/firebaseAdmin";
import { kvSetJson } from "@/lib/capacityControl";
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
import { progressRepo } from "@/lib/repositories/progressRepo";
import {
  getCloudRanking,
  getCloudUserState,
  getCloudUserStateStatus,
  listCloudRankings,
  saveCloudRanking,
  saveCloudUserState,
  updateCloudUserStateTx,
  type CloudUserState,
} from "@/lib/serverFirestoreRest";
import type {
  CompanionChoice,
  CompanionPrefs,
  LearnerGender,
  StreakState,
  StudentRankingEntry,
  VeyskillUser,
} from "@/lib/types";

const VALID_CHOICES = new Set<CompanionChoice>(["momo", "mili", "off"]);
const VALID_GENDERS = new Set<LearnerGender>(["male", "female", "neutral"]);
const VALID_CADENCES = new Set(["milestones", "charming", "calm", "active"]);

let lastPingMs = 0;

/**
 * Validates and normalizes companion preferences sent by clients so only safe enum
 * values are ever stored in Firestore.
 */
export function sanitizeCompanionPrefs(raw: unknown): CompanionPrefs | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<CompanionPrefs>;
  const choice = obj.companionChoice;
  if (!choice || !VALID_CHOICES.has(choice)) return null;
  const gender: LearnerGender =
    obj.userGender && VALID_GENDERS.has(obj.userGender) ? obj.userGender : "neutral";
  const cadence =
    obj.cadence && VALID_CADENCES.has(obj.cadence) ? obj.cadence : "charming";
  const soundEnabled = typeof obj.soundEnabled === "boolean" ? obj.soundEnabled : false;
  const updatedAt =
    typeof obj.updatedAt === "string" && obj.updatedAt.length <= 40
      ? obj.updatedAt
      : new Date().toISOString();

  return {
    companionChoice: choice,
    userGender: gender,
    cadence,
    soundEnabled,
    updatedAt,
  };
}

/**
 * Emits a tiny timestamp-only ping (`{ updatedAt, version }`) to RTDB `leaderboard_live`.
 * Strictly zero PII (no names, emails, UIDs, or XP values in RTDB).
 */
export async function publishLeaderboardPing(force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastPingMs < 800) return;
  lastPingMs = now;
  if (typeof getAdminRtdb !== "function") return;
  try {
    const rtdb = await getAdminRtdb();
    if (!rtdb) return;
    await rtdb.ref("leaderboard_live").set({
      updatedAt: new Date(now).toISOString(),
      version: now,
    });
  } catch {
    // Non-blocking real-time signal
  }
}

export interface ServerActivityResult {
  streakState: StreakState;
  ranking: StudentRankingEntry;
  standings: {
    myRank: number | null;
    totalLearners: number;
    percentile: number | null;
    xpToNextRank: number | null;
  };
}

/**
 * Recomputes streak, XP, and public standings after a real server-verified mutation
 * (lesson completion, graded quiz submission, certificate issuance), persists both
 * `users/{uid}` and `rankings/{uid}`, invalidates the KV snapshot, and emits a
 * timestamp-only `leaderboard_live` RTDB ping.
 */
export async function recordServerActivityAndRanking(params: {
  user: VeyskillUser;
  hostname?: string;
  activityDelta: number;
  tzOffsetMinutes?: number;
  focusMinutesByDay?: Record<string, number>;
  incomingActivityCountsByDay?: Record<string, number>;
}): Promise<ServerActivityResult | null> {
  try {
    const { user, hostname = "", activityDelta, tzOffsetMinutes } = params;
    const db = await getAdminDb();

    const [prevStateRes, prevRank, canonicalProgressRes, serverCertsSnap] = await Promise.all([
      hasAdminCredentials() && typeof getCloudUserStateStatus === "function"
        ? getCloudUserStateStatus(user.uid)
        : getCloudUserState(user.uid).then((d) =>
            d
              ? { ok: true as const, data: d, notFound: false as const, status: 200 as const }
              : { ok: false as const, data: null, notFound: true as const, status: 404 as const }
          ),
      getCloudRanking(user.uid),
      typeof progressRepo.getAllCourseProgressStatus === "function"
        ? progressRepo.getAllCourseProgressStatus(user.uid)
        : progressRepo.getAllCourseProgress(user.uid).then((data) => ({
            ok: true as const,
            data,
          })),
      db
        ? db
            .collection("certificates")
            .where("ownerUid", "==", user.uid)
            .limit(100)
            .get()
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    // Never overwrite existing user history on a transient read outage
    if (
      hasAdminCredentials() &&
      ((!prevStateRes.ok && !prevStateRes.notFound) || !canonicalProgressRes.ok)
    ) {
      return null;
    }
    const prevState = prevStateRes.ok ? prevStateRes.data : null;
    const canonicalProgress = canonicalProgressRes.ok ? canonicalProgressRes.data : {};

    const serverCertCount = serverCertsSnap
      ? serverCertsSnap.size
      : prevRank?.certificatesCount ?? 0;

    const todayKey = computeDateKey(tzOffsetMinutes);
    const nowIso = new Date().toISOString();

    let nextStreak: StreakState;
    let anonymousRank: boolean;
    let xpSnapshot: ReturnType<typeof computeUserXpFromProgress>;
    let persistedUser = false;

    if (hasAdminCredentials() && typeof updateCloudUserStateTx === "function") {
      const txRes = await updateCloudUserStateTx(user.uid, (freshPrev) => {
        const computedStreak = evaluateStreakTransition(
          freshPrev?.streakState ?? prevState?.streakState,
          activityDelta > 0,
          todayKey,
          {
            activityDelta: Math.max(0, activityDelta),
            focusMinutesByDay: params.focusMinutesByDay,
            incomingActivityCountsByDay: params.incomingActivityCountsByDay,
          }
        );
        const computedXp = computeUserXpFromProgress(
          canonicalProgress,
          serverCertCount,
          computedStreak.currentDays
        );
        const anon = Boolean(freshPrev?.anonymousRank ?? prevRank?.anonymousRank);
        return {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          progressMap: canonicalProgress,
          customCourses: Array.isArray(freshPrev?.customCourses) ? freshPrev.customCourses : [],
          streakState: computedStreak,
          ...(freshPrev?.companionPrefs ? { companionPrefs: freshPrev.companionPrefs } : {}),
          xpTotal: computedXp.totalXp,
          anonymousRank: anon,
          updatedAt: nowIso,
        };
      });
      if (!txRes.ok || !txRes.data || !txRes.data.streakState) {
        return null;
      }
      persistedUser = true;
      nextStreak = txRes.data.streakState;
      anonymousRank = Boolean(txRes.data.anonymousRank);
      xpSnapshot = computeUserXpFromProgress(
        canonicalProgress,
        serverCertCount,
        nextStreak.currentDays
      );
    } else {
      nextStreak = evaluateStreakTransition(
        prevState?.streakState,
        activityDelta > 0,
        todayKey,
        {
          activityDelta: Math.max(0, activityDelta),
          focusMinutesByDay: params.focusMinutesByDay,
          incomingActivityCountsByDay: params.incomingActivityCountsByDay,
        }
      );
      xpSnapshot = computeUserXpFromProgress(
        canonicalProgress,
        serverCertCount,
        nextStreak.currentDays
      );
      anonymousRank = Boolean(prevState?.anonymousRank ?? prevRank?.anonymousRank);
      const statePayload: CloudUserState = {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        progressMap: canonicalProgress,
        customCourses: Array.isArray(prevState?.customCourses) ? prevState.customCourses : [],
        streakState: nextStreak,
        ...(prevState?.companionPrefs ? { companionPrefs: prevState.companionPrefs } : {}),
        xpTotal: xpSnapshot.totalXp,
        anonymousRank,
        updatedAt: nowIso,
      };
      persistedUser = await saveCloudUserState(statePayload);
    }

    const rankingEntry: StudentRankingEntry = {
      uid: user.uid,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      anonymousRank,
      totalXp: xpSnapshot.totalXp,
      completedLessons: xpSnapshot.completedLessons,
      passedQuizzes: xpSnapshot.passedQuizzes,
      defensesPassed: xpSnapshot.defensesPassed,
      certificatesCount: serverCertCount,
      currentStreakDays: nextStreak.currentDays,
      longestStreakDays: nextStreak.longestDays,
      lastActiveDate: nextStreak.lastActiveDate,
      updatedAt: nowIso,
    };

    const persistedRank = await saveCloudRanking(rankingEntry);

    if (!persistedRank && !hasAdminCredentials()) {
      writeLocalRanking(rankingEntry, hostname);
    }

    if (persistedUser || persistedRank) {
      await invalidateRankingsSnapshot();
      await publishLeaderboardPing();
    }

    const cloudRankings = await listCloudRankings();
    const pool = cloudRankings.length > 0 ? cloudRankings : readLocalRankings(hostname);
    if (cloudRankings.length > 0) {
      await kvSetJson(RANKINGS_SNAPSHOT_CACHE_KEY, cloudRankings, 30);
    }
    const standings = sortAndComputeStandings(pool, user.uid);

    return {
      streakState: nextStreak,
      ranking: standings.myEntry ?? rankingEntry,
      standings: {
        myRank: standings.myRank,
        totalLearners: standings.totalLearners,
        percentile: standings.percentile,
        xpToNextRank: standings.xpToNextRank,
      },
    };
  } catch {
    return null;
  }
}
