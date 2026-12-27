import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CURATED_COURSES } from "@/data/courses";
import { isLocalDevRequest } from "@/lib/authSession";
import { kvDel } from "@/lib/capacityControl";
import {
  computeDeduplicatedStandings,
  formatPublicRankName,
  isValidLeaderboardDisplayName,
  normalizeRankingNameKey,
  type PublicRankedLearner,
} from "@/lib/rankingShared";
import type { Course, CourseProgress, StreakState, StudentRankingEntry } from "@/lib/types";

export {
  formatPublicRankName,
  isValidLeaderboardDisplayName,
  normalizeRankingNameKey,
  type PublicRankedLearner,
};

const LOCAL_RANKINGS_PATH = path.join(os.tmpdir(), "veyskill-local-rankings-v1.json");
const CURATED_BY_SLUG = new Map<string, Course>(CURATED_COURSES.map((c) => [c.slug, c]));

export const RANKINGS_SNAPSHOT_CACHE_KEY = "rankings:snapshot";

export async function invalidateRankingsSnapshot(): Promise<void> {
  await kvDel(RANKINGS_SNAPSHOT_CACHE_KEY);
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

function computeStreakFromDays(
  sortedDays: string[],
  todayYmd: string,
  freezesRemaining: number
): { currentDays: number; longestDays: number; lastActiveDate: string | null } {
  if (sortedDays.length === 0) {
    return { currentDays: 0, longestDays: 0, lastActiveDate: null };
  }
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sortedDays.length; i += 1) {
    const gap = diffCalendarDays(sortedDays[i - 1], sortedDays[i]);
    if (gap === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (gap > 1) {
      run = 1;
    }
  }
  const lastDay = sortedDays[sortedDays.length - 1];
  const gapFromToday = diffCalendarDays(lastDay, todayYmd);
  let current = 0;
  if (gapFromToday <= 1 || (gapFromToday === 2 && freezesRemaining > 0)) {
    current = 1;
    for (let i = sortedDays.length - 2; i >= 0; i -= 1) {
      const gap = diffCalendarDays(sortedDays[i], sortedDays[i + 1]);
      if (gap === 1) current += 1;
      else break;
    }
  }
  return { currentDays: current, longestDays: longest, lastActiveDate: lastDay };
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
    // Reconcile historical ledger days so multi-day learners never get stuck at 1d
    const sortedActive = Array.from(activeSet).sort().slice(-370);
    const derived = computeStreakFromDays(sortedActive, todayYmd, freezesRemaining);
    if (derived.lastActiveDate && (!lastActiveDate || derived.lastActiveDate >= lastActiveDate)) {
      lastActiveDate = derived.lastActiveDate;
    }
    if (lastActiveDate) {
      const gap = diffCalendarDays(lastActiveDate, todayYmd);
      if (gap > 2 || (gap === 2 && freezesRemaining === 0)) {
        currentDays = 0;
      } else {
        currentDays = Math.max(currentDays, derived.currentDays);
      }
    } else {
      currentDays = derived.currentDays;
    }
    longestDays = Math.max(longestDays, derived.longestDays, currentDays);

    return {
      currentDays,
      longestDays,
      lastActiveDate,
      activeDays: sortedActive,
      activityCountsByDay: normalizeDailyCounts(counts),
      focusMinutesByDay,
      freezesRemaining,
      updatedAt: new Date().toISOString(),
    };
  }

  const delta = Math.max(1, Math.min(30, Math.round(options?.activityDelta ?? 1)));
  activeSet.add(todayYmd);
  counts[todayYmd] = Math.min(240, (counts[todayYmd] ?? 0) + delta);

  const sortedActive = Array.from(activeSet).sort().slice(-370);
  const derived = computeStreakFromDays(sortedActive, todayYmd, freezesRemaining);

  if (!lastActiveDate) {
    currentDays = Math.max(1, derived.currentDays);
    lastActiveDate = todayYmd;
  } else {
    const gap = diffCalendarDays(lastActiveDate, todayYmd);
    if (gap <= 0) {
      currentDays = Math.max(1, currentDays, derived.currentDays);
    } else if (gap === 1) {
      currentDays = Math.max(currentDays + 1, derived.currentDays);
      lastActiveDate = todayYmd;
      if (currentDays % 7 === 0 && freezesRemaining < 2) {
        freezesRemaining += 1;
      }
    } else if (gap === 2 && freezesRemaining > 0) {
      freezesRemaining -= 1;
      currentDays += 1;
      lastActiveDate = todayYmd;
    } else {
      currentDays = Math.max(1, derived.currentDays);
      lastActiveDate = todayYmd;
    }
  }

  longestDays = Math.max(longestDays, derived.longestDays, currentDays);

  return {
    currentDays,
    longestDays,
    lastActiveDate,
    activeDays: sortedActive,
    activityCountsByDay: normalizeDailyCounts(counts),
    focusMinutesByDay,
    freezesRemaining,
    updatedAt: new Date().toISOString(),
  };
}

type ProgressWithModuleScores = CourseProgress & {
  moduleQuizScores?: Record<string, number>;
};

export function countProgressDeltas(
  progressMap: Record<string, CourseProgress>,
  coursesBySlug?: Map<string, Course> | Record<string, Course>
): {
  completedLessons: number;
  passedQuizzes: number;
  defensesPassed: number;
  quizBonusPoints: number;
} {
  let completedLessons = 0;
  let passedQuizzes = 0;
  let defensesPassed = 0;
  let quizBonusPoints = 0;

  const lookupCourse = (slug: string): Course | undefined => {
    if (coursesBySlug instanceof Map) {
      const hit = coursesBySlug.get(slug);
      if (hit) return hit;
    } else if (coursesBySlug && typeof coursesBySlug === "object") {
      const hit = coursesBySlug[slug];
      if (hit) return hit;
    }
    return CURATED_BY_SLUG.get(slug);
  };

  const addPassedScore = (rawScore: unknown) => {
    const score = Number(rawScore);
    if (Number.isFinite(score) && score >= 70) {
      passedQuizzes += 1;
      quizBonusPoints += Math.min(30, Math.max(0, Math.round(score - 70)));
    }
  };

  for (const [slug, rawProg] of Object.entries(progressMap || {})) {
    if (!rawProg) continue;
    const prog = rawProg as ProgressWithModuleScores;
    const lessonsDone = Array.isArray(prog.completedLessonIds)
      ? Math.min(80, prog.completedLessonIds.length)
      : 0;
    completedLessons += lessonsDone;

    const moduleQuizScores =
      prog.moduleQuizScores && typeof prog.moduleQuizScores === "object"
        ? prog.moduleQuizScores
        : null;
    const lastModuleScoreById =
      prog.lastModuleScoreById && typeof prog.lastModuleScoreById === "object"
        ? prog.lastModuleScoreById
        : null;
    const quizScores =
      prog.quizScores && typeof prog.quizScores === "object" ? prog.quizScores : {};

    if (moduleQuizScores && Object.keys(moduleQuizScores).length > 0) {
      for (const score of Object.values(moduleQuizScores)) {
        addPassedScore(score);
      }
    } else {
      const course = lookupCourse(slug);
      if (course && Array.isArray(course.modules) && course.modules.length > 0) {
        const coveredLessonIds = new Set<string>();
        for (const mod of course.modules) {
          const modLessonScores: number[] = [];
          for (const lesson of mod.lessons ?? []) {
            coveredLessonIds.add(lesson.id);
            const s = quizScores[lesson.id];
            if (typeof s === "number" && Number.isFinite(s)) {
              modLessonScores.push(s);
            }
          }
          const hasModuleRecord = Boolean(
            lastModuleScoreById && mod.id in lastModuleScoreById
          );
          if (hasModuleRecord) {
            const best = Math.max(
              Number(lastModuleScoreById?.[mod.id] ?? 0),
              ...modLessonScores
            );
            addPassedScore(best);
          } else if (modLessonScores.length > 0) {
            const allIdentical =
              modLessonScores.length > 1 &&
              modLessonScores.every((s) => s === modLessonScores[0]);
            if (allIdentical) {
              addPassedScore(modLessonScores[0]);
            } else {
              for (const s of modLessonScores) {
                addPassedScore(s);
              }
            }
          }
        }
        for (const [lessonId, score] of Object.entries(quizScores)) {
          if (!coveredLessonIds.has(lessonId)) {
            addPassedScore(score);
          }
        }
      } else if (
        lastModuleScoreById &&
        Object.keys(lastModuleScoreById).length > 0 &&
        Object.keys(quizScores).length > Object.keys(lastModuleScoreById).length
      ) {
        // Module-level assessments mirrored across N lessons in unknown custom courses:
        // count once per module rather than multiplying N x 50 XP.
        const allLessonScores = Object.values(quizScores).filter(
          (v): v is number => typeof v === "number" && Number.isFinite(v)
        );
        for (const [modId, modScore] of Object.entries(lastModuleScoreById)) {
          const matchingLessonScores = Object.entries(quizScores)
            .filter(([k]) => k.includes(modId))
            .map(([, v]) => Number(v))
            .filter((v) => Number.isFinite(v));
          const best =
            matchingLessonScores.length > 0
              ? Math.max(Number(modScore ?? 0), ...matchingLessonScores)
              : Math.max(
                  Number(modScore ?? 0),
                  ...allLessonScores.filter((s) => s === Number(modScore))
                );
          addPassedScore(best);
        }
      } else {
        for (const rawScore of Object.values(quizScores)) {
          addPassedScore(rawScore);
        }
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
  streakDays: number,
  coursesBySlug?: Map<string, Course> | Record<string, Course>
): {
  totalXp: number;
  completedLessons: number;
  passedQuizzes: number;
  defensesPassed: number;
  certificatesCount: number;
} {
  const stats = countProgressDeltas(progressMap, coursesBySlug);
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

export function sortAndComputeStandings(
  rawEntries: StudentRankingEntry[],
  currentUid?: string
): {
  leaderboard: PublicRankedLearner[];
  totalLearners: number;
  myRank: number | null;
  myEntry: PublicRankedLearner | null;
  percentile: number | null;
  xpToNextRank: number | null;
} {
  return computeDeduplicatedStandings(rawEntries, currentUid);
}

export function readLocalRankings(hostname = ""): StudentRankingEntry[] {
  if (!isLocalDevRequest(hostname)) return [];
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
  if (!isLocalDevRequest(hostname)) return;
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
