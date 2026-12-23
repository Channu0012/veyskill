import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { CourseProgress, StreakState, StudentRankingEntry } from "@/lib/types";

const LOCAL_RANKINGS_PATH = path.join(os.tmpdir(), "veyskill-local-rankings-v1.json");

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".local")
  );
}

export function computeDateKey(tzOffsetMinutes?: number): string {
  const safeOffset =
    typeof tzOffsetMinutes === "number" &&
    Number.isFinite(tzOffsetMinutes) &&
    tzOffsetMinutes >= -720 &&
    tzOffsetMinutes <= 840
      ? tzOffsetMinutes
      : 0;
  // JS getTimezoneOffset() is minutes behind UTC (e.g. IST +5:30 -> -330)
  const localMs = Date.now() - safeOffset * 60_000;
  return new Date(localMs).toISOString().slice(0, 10);
}

function diffCalendarDays(prevYmd: string, nextYmd: string): number {
  const a = Date.parse(`${prevYmd}T00:00:00Z`);
  const b = Date.parse(`${nextYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

export function createInitialStreakState(): StreakState {
  return {
    currentDays: 0,
    longestDays: 0,
    lastActiveDate: null,
    activeDays: [],
    activityCountsByDay: {},
    focusMinutesByDay: {},
    freezesRemaining: 0,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeDailyCounts(
  raw: Record<string, number> | undefined,
  fallbackActiveDays: string[] = []
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const day of fallbackActiveDays) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      out[day] = Math.max(out[day] ?? 0, 1);
    }
  }
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n > 0) {
        out[k] = Math.max(out[k] ?? 0, Math.min(240, n));
      }
    }
  }
  // Retain last 400 days so a full 53-week (365-day) heatmap never truncates
  const keys = Object.keys(out).sort().slice(-400);
  const trimmed: Record<string, number> = {};
  for (const k of keys) trimmed[k] = out[k];
  return trimmed;
}

export function mergeFocusMinutesMap(
  prev: Record<string, number> | undefined,
  incoming: Record<string, number> | undefined
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [prev, incoming]) {
    if (!src || typeof src !== "object") continue;
    for (const [k, v] of Object.entries(src)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n > 0) {
        out[k] = Math.max(out[k] ?? 0, Math.min(960, n));
      }
    }
  }
  const keys = Object.keys(out).sort().slice(-400);
  const trimmed: Record<string, number> = {};
  for (const k of keys) trimmed[k] = out[k];
  return trimmed;
}

export function evaluateStreakTransition(
  prevInput: StreakState | undefined,
  activityTriggered: boolean,
  todayYmd: string,
  options?: {
    activityDelta?: number;
    focusMinutesByDay?: Record<string, number>;
    incomingActivityCountsByDay?: Record<string, number>;
  }
): StreakState {
  const prev = prevInput ?? createInitialStreakState();
  const activeSet = new Set(Array.isArray(prev.activeDays) ? prev.activeDays : []);
  const counts = normalizeDailyCounts(prev.activityCountsByDay, Array.from(activeSet));
  if (options?.incomingActivityCountsByDay) {
    for (const [k, v] of Object.entries(options.incomingActivityCountsByDay)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n > 0) {
        counts[k] = Math.max(counts[k] ?? 0, Math.min(240, n));
        activeSet.add(k);
      }
    }
  }
  const focusMinutesByDay = mergeFocusMinutesMap(
    prev.focusMinutesByDay,
    options?.focusMinutesByDay
  );
  for (const day of Object.keys(focusMinutesByDay)) {
    if ((focusMinutesByDay[day] ?? 0) > 0) {
      activeSet.add(day);
      counts[day] = Math.max(counts[day] ?? 0, 1);
    }
  }

  let currentDays = Math.max(0, prev.currentDays || 0);
  let longestDays = Math.max(currentDays, prev.longestDays || 0);
  let lastActiveDate = prev.lastActiveDate || null;
  let freezesRemaining = Math.max(0, prev.freezesRemaining || 0);

  if (!activityTriggered) {
    // Decay expired streak visually if user missed > 1 day (or > 2 days with freeze) without breaking records
    if (lastActiveDate) {
      const gap = diffCalendarDays(lastActiveDate, todayYmd);
      if (gap > 2 || (gap === 2 && freezesRemaining === 0)) {
        currentDays = 0;
      }
    }
    return {
      currentDays,
      longestDays,
      lastActiveDate,
      activeDays: Array.from(activeSet).sort().slice(-370),
      activityCountsByDay: normalizeDailyCounts(counts),
      focusMinutesByDay,
      freezesRemaining,
      updatedAt: new Date().toISOString(),
    };
  }

  const delta = Math.max(1, Math.min(30, Math.round(options?.activityDelta ?? 1)));
  activeSet.add(todayYmd);
  counts[todayYmd] = Math.min(240, (counts[todayYmd] ?? 0) + delta);

  if (!lastActiveDate) {
    currentDays = 1;
    lastActiveDate = todayYmd;
  } else {
    const gap = diffCalendarDays(lastActiveDate, todayYmd);
    if (gap <= 0) {
      // Same calendar day — maintain streak idempotently (ensure minimum 1)
      currentDays = Math.max(1, currentDays);
    } else if (gap === 1) {
      currentDays += 1;
      lastActiveDate = todayYmd;
      if (currentDays % 7 === 0 && freezesRemaining < 2) {
        freezesRemaining += 1;
      }
    } else if (gap === 2 && freezesRemaining > 0) {
      freezesRemaining -= 1;
      currentDays += 1;
      lastActiveDate = todayYmd;
    } else {
      currentDays = 1;
      lastActiveDate = todayYmd;
    }
  }

  longestDays = Math.max(longestDays, currentDays);

  return {
    currentDays,
    longestDays,
    lastActiveDate,
    activeDays: Array.from(activeSet).sort().slice(-370),
    activityCountsByDay: normalizeDailyCounts(counts),
    focusMinutesByDay,
    freezesRemaining,
    updatedAt: new Date().toISOString(),
  };
}

export function countProgressDeltas(progressMap: Record<string, CourseProgress>): {
  completedLessons: number;
  passedQuizzes: number;
  defensesPassed: number;
  quizBonusPoints: number;
} {
  let completedLessons = 0;
  let passedQuizzes = 0;
  let defensesPassed = 0;
  let quizBonusPoints = 0;

  for (const prog of Object.values(progressMap || {})) {
    const lessonsDone = Array.isArray(prog.completedLessonIds)
      ? Math.min(80, prog.completedLessonIds.length)
      : 0;
    completedLessons += lessonsDone;

    for (const rawScore of Object.values(prog.quizScores || {})) {
      const score = Number(rawScore);
      if (score >= 70) {
        passedQuizzes += 1;
        quizBonusPoints += Math.min(30, Math.max(0, Math.round(score - 70)));
      }
    }

    for (const defense of Object.values(prog.defenseByLesson || {})) {
      if (defense?.passed) {
        defensesPassed += 1;
      }
    }
  }

  return { completedLessons, passedQuizzes, defensesPassed, quizBonusPoints };
}

export function computeUserXpFromProgress(
  progressMap: Record<string, CourseProgress>,
  certificatesCount: number,
  streakDays: number
): {
  totalXp: number;
  completedLessons: number;
  passedQuizzes: number;
  defensesPassed: number;
  certificatesCount: number;
} {
  const stats = countProgressDeltas(progressMap);
  const safeCerts = Math.max(0, Math.min(50, Math.round(certificatesCount || 0)));
  const streakBonus = Math.min(900, Math.max(0, streakDays) * 30);

  const totalXp =
    stats.completedLessons * 25 +
    stats.passedQuizzes * 50 +
    stats.quizBonusPoints +
    stats.defensesPassed * 75 +
    safeCerts * 150 +
    streakBonus;

  return {
    totalXp,
    completedLessons: stats.completedLessons,
    passedQuizzes: stats.passedQuizzes,
    defensesPassed: stats.defensesPassed,
    certificatesCount: safeCerts,
  };
}

export function formatPublicRankName(entry: {
  uid: string;
  displayName: string;
  anonymousRank?: boolean;
}): string {
  if (entry.anonymousRank) {
    return `Learner #${entry.uid.slice(-4).toUpperCase()}`;
  }
  return entry.displayName;
}

export function sortAndComputeStandings(
  rawEntries: StudentRankingEntry[],
  currentUid?: string
): {
  leaderboard: Array<StudentRankingEntry & { rank: number; publicName: string }>;
  totalLearners: number;
  myRank: number | null;
  myEntry: (StudentRankingEntry & { rank: number; publicName: string }) | null;
  percentile: number | null;
  xpToNextRank: number | null;
} {
  const deduped = new Map<string, StudentRankingEntry>();
  for (const item of rawEntries) {
    if (!item?.uid) continue;
    const prev = deduped.get(item.uid);
    if (!prev || (item.updatedAt || "") > (prev.updatedAt || "")) {
      deduped.set(item.uid, item);
    }
  }

  const sorted = Array.from(deduped.values()).sort((a, b) => {
    if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
    if (b.currentStreakDays !== a.currentStreakDays) {
      return b.currentStreakDays - a.currentStreakDays;
    }
    if (b.completedLessons !== a.completedLessons) {
      return b.completedLessons - a.completedLessons;
    }
    return a.uid.localeCompare(b.uid);
  });

  const ranked = sorted.map((entry, idx) => ({
    ...entry,
    photoUrl: entry.anonymousRank ? undefined : entry.photoUrl,
    publicName: formatPublicRankName(entry),
    rank: idx + 1,
  }));

  const totalLearners = ranked.length;
  const myEntry = currentUid ? ranked.find((r) => r.uid === currentUid) ?? null : null;
  const myRank = myEntry ? myEntry.rank : null;

  let percentile: number | null = null;
  if (myRank !== null && totalLearners > 0) {
    percentile = Math.max(
      1,
      Math.round(((totalLearners - myRank + 1) / totalLearners) * 100)
    );
  }

  let xpToNextRank: number | null = null;
  if (myRank !== null && myRank > 1) {
    const ahead = ranked[myRank - 2];
    if (ahead && myEntry) {
      xpToNextRank = Math.max(1, ahead.totalXp - myEntry.totalXp + 1);
    }
  }

  return {
    leaderboard: ranked,
    totalLearners,
    myRank,
    myEntry,
    percentile,
    xpToNextRank,
  };
}

export function readLocalRankings(hostname = ""): StudentRankingEntry[] {
  if (!isLocalHostname(hostname)) return [];
  try {
    if (!fs.existsSync(LOCAL_RANKINGS_PATH)) return [];
    const map = JSON.parse(
      fs.readFileSync(LOCAL_RANKINGS_PATH, "utf8")
    ) as Record<string, StudentRankingEntry>;
    return Object.values(map);
  } catch {
    return [];
  }
}

export function writeLocalRanking(entry: StudentRankingEntry, hostname = ""): void {
  if (!isLocalHostname(hostname)) return;
  try {
    const current: Record<string, StudentRankingEntry> = fs.existsSync(LOCAL_RANKINGS_PATH)
      ? (JSON.parse(fs.readFileSync(LOCAL_RANKINGS_PATH, "utf8")) as Record<
          string,
          StudentRankingEntry
        >)
      : {};
    current[entry.uid] = entry;
    fs.writeFileSync(LOCAL_RANKINGS_PATH, JSON.stringify(current), "utf8");
  } catch {
    // Non-blocking dev fallback
  }
}
