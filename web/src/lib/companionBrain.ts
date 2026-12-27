/**
 * Internal mood, timing, and button-sense coordinator for Momo & Mili.
 * Runs silently client-side with zero exposed controls in Settings:
 * - Persists timestamps across reloads so refreshing NEVER replays the companion
 *   or flashes sad/angry clips.
 * - Keeps positive moods (welcome, focus, happy, heart, kiss, celebrate) tied to
 *   real moments and sustained study blocks.
 * - Reserves `missyou` strictly for genuine long absences (48h+ away on load, or
 *   6h+ away on tab return; max once per 24h).
 * - Reserves `angry` strictly for rare playful moments (never on load/refresh,
 *   max once per 4h, never in random rotation).
 * - Steps back automatically when a learner dismisses the companion repeatedly.
 */
import type { CompanionAction } from "@/lib/activity";
import {
  readConsentStorage,
  writeConsentStorage,
} from "@/lib/consent";

export const COMPANION_BRAIN_KEY = "veyskill_companion_mood_v2";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface CompanionBrainState {
  lastSeenAt: number;
  lastShownAt: number;
  lastAction: CompanionAction | null;
  recentActions: CompanionAction[];
  dayKey: string;
  shownTodayCount: number;
  lastMoodAt: Partial<Record<CompanionAction, number>>;
  dismissCountRecent: number;
  quietUntilAt: number;
}

export type CompanionTriggerKind =
  | "load"
  | "tab_return"
  | "study_early"
  | "study_mid"
  | "study_water"
  | "study_long"
  | "nav"
  | "achievement"
  | "course_create"
  | "focus_start"
  | "manual";

export interface BrainDecision {
  allow: boolean;
  action?: CompanionAction;
  reason?: string;
}

const DAILY_AUTO_CAP = 12;
const GLOBAL_LOAD_COOLDOWN_MS = 18 * MINUTE;
const TAB_RETURN_WELCOME_MIN_AWAY_MS = 20 * MINUTE;
const TAB_RETURN_MISSYOU_MIN_AWAY_MS = 6 * HOUR;
const LOAD_MISSYOU_MIN_AWAY_MS = 48 * HOUR;
const LOAD_WELCOME_MIN_AWAY_MS = 6 * HOUR;
const MISSYOU_COOLDOWN_MS = 24 * HOUR;
const ANGRY_COOLDOWN_MS = 4 * HOUR;
const WATER_COOLDOWN_MS = 25 * MINUTE;
const KISS_COOLDOWN_MS = 18 * MINUTE;
const NAV_GLOBAL_COOLDOWN_MS = 10 * MINUTE;
const AUTO_GLOBAL_COOLDOWN_MS = 5 * MINUTE;
const QUIET_AFTER_DISMISS_MS = 35 * MINUTE;

const HAPPY_MID_MILI: CompanionAction[] = ["thumbsup", "heart-hands", "coffee", "kiss", "cheer"];
const HAPPY_MID_MOMO: CompanionAction[] = ["heart-hands", "cheer", "celebrate", "checkin", "thumbsup"];

const EARLY_WORK_MILI: CompanionAction[] = ["coffee", "reading", "focus"];
const EARLY_WORK_MOMO: CompanionAction[] = ["reading", "focus", "thinking"];

const LONG_REWARD_MILI: CompanionAction[] = ["kiss", "celebrate", "heart-hands"];
const LONG_REWARD_MOMO: CompanionAction[] = ["celebrate", "heart-hands", "cheer"];

function localDayKey(nowMs: number): string {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function createEmptyBrainState(nowMs = Date.now()): CompanionBrainState {
  return {
    lastSeenAt: 0,
    lastShownAt: 0,
    lastAction: null,
    recentActions: [],
    dayKey: localDayKey(nowMs),
    shownTodayCount: 0,
    lastMoodAt: {},
    dismissCountRecent: 0,
    quietUntilAt: 0,
  };
}

export function readCompanionBrain(nowMs = Date.now()): CompanionBrainState {
  if (typeof window === "undefined") return createEmptyBrainState(nowMs);
  try {
    const raw = readConsentStorage(COMPANION_BRAIN_KEY, "personalization");
    if (!raw) return createEmptyBrainState(nowMs);
    const parsed = JSON.parse(raw) as Partial<CompanionBrainState>;
    const today = localDayKey(nowMs);
    const sameDay = parsed.dayKey === today;
    return {
      lastSeenAt: typeof parsed.lastSeenAt === "number" ? parsed.lastSeenAt : 0,
      lastShownAt: typeof parsed.lastShownAt === "number" ? parsed.lastShownAt : 0,
      lastAction: typeof parsed.lastAction === "string" ? (parsed.lastAction as CompanionAction) : null,
      recentActions: Array.isArray(parsed.recentActions)
        ? parsed.recentActions.filter((x): x is CompanionAction => typeof x === "string").slice(-5)
        : [],
      dayKey: today,
      shownTodayCount: sameDay && typeof parsed.shownTodayCount === "number" ? parsed.shownTodayCount : 0,
      lastMoodAt:
        parsed.lastMoodAt && typeof parsed.lastMoodAt === "object"
          ? (parsed.lastMoodAt as Partial<Record<CompanionAction, number>>)
          : {},
      dismissCountRecent:
        sameDay && typeof parsed.dismissCountRecent === "number" ? parsed.dismissCountRecent : 0,
      quietUntilAt: typeof parsed.quietUntilAt === "number" ? parsed.quietUntilAt : 0,
    };
  } catch {
    return createEmptyBrainState(nowMs);
  }
}

export function writeCompanionBrain(state: CompanionBrainState): void {
  if (typeof window === "undefined") return;
  try {
    writeConsentStorage(COMPANION_BRAIN_KEY, JSON.stringify(state), "personalization");
  } catch {
    // Ignore storage quota errors
  }
}

function pickNonRepeating(
  pool: CompanionAction[],
  recent: CompanionAction[],
  rng: () => number
): CompanionAction {
  const fresh = pool.filter((a) => !recent.includes(a));
  const candidates = fresh.length > 0 ? fresh : pool.filter((a) => a !== recent[recent.length - 1]);
  const list = candidates.length > 0 ? candidates : pool;
  return list[Math.floor(rng() * list.length)] ?? pool[0];
}

function moodReady(
  state: CompanionBrainState,
  action: CompanionAction,
  cooldownMs: number,
  nowMs: number
): boolean {
  const prev = state.lastMoodAt[action] ?? 0;
  return nowMs - prev >= cooldownMs;
}

/**
 * Pure decision function — easy to unit test exhaustively.
 */
export function evaluateCompanionMoment(input: {
  state: CompanionBrainState;
  assetGender: "boy" | "girl";
  kind: CompanionTriggerKind;
  requestedAction?: CompanionAction;
  awayMs?: number;
  nowMs?: number;
  rng?: () => number;
}): BrainDecision {
  const nowMs = input.nowMs ?? Date.now();
  const rng = input.rng ?? Math.random;
  const { state, assetGender, kind } = input;
  const awayMs = Math.max(0, input.awayMs ?? (state.lastSeenAt > 0 ? nowMs - state.lastSeenAt : 0));

  // Explicit settings / test action always bypasses mood cooldowns
  if (kind === "manual" && input.requestedAction) {
    return { allow: true, action: input.requestedAction, reason: "manual" };
  }

  // Respect automatic quiet mode after repeated dismissals (except big achievements / course create)
  if (
    state.quietUntilAt > nowMs &&
    kind !== "achievement" &&
    kind !== "course_create"
  ) {
    return { allow: false, reason: "quiet_after_dismiss" };
  }

  // Achievements & course creation always feel responsive and rewarding
  if (kind === "course_create") {
    const action: CompanionAction =
      input.requestedAction && input.requestedAction !== "angry" && input.requestedAction !== "missyou"
        ? input.requestedAction
        : assetGender === "girl"
        ? "kiss"
        : "heart-hands";
    return { allow: true, action, reason: "course_create" };
  }

  if (kind === "achievement") {
    const action: CompanionAction = input.requestedAction ?? "celebrate";
    return { allow: true, action, reason: "achievement" };
  }

  if (kind === "focus_start") {
    if (nowMs - state.lastShownAt < 2 * MINUTE) {
      return { allow: false, reason: "recent_clip" };
    }
    return { allow: true, action: input.requestedAction ?? "focus", reason: "focus_start" };
  }

  // Gentle daily cap for autonomous background appearances
  if (state.shownTodayCount >= DAILY_AUTO_CAP) {
    return { allow: false, reason: "daily_cap" };
  }

  // Page open / refresh / new tab — NEVER replay on refresh, NEVER show sad/angry on normal opens
  if (kind === "load") {
    if (state.lastShownAt > 0 && nowMs - state.lastShownAt < GLOBAL_LOAD_COOLDOWN_MS) {
      return { allow: false, reason: "refresh_cooldown" };
    }
    if (
      state.lastSeenAt > 0 &&
      awayMs >= LOAD_MISSYOU_MIN_AWAY_MS &&
      moodReady(state, "missyou", MISSYOU_COOLDOWN_MS, nowMs)
    ) {
      return { allow: true, action: "missyou", reason: "long_absence_days" };
    }
    if (state.lastSeenAt === 0 || awayMs >= LOAD_WELCOME_MIN_AWAY_MS) {
      return { allow: true, action: "welcome", reason: "fresh_visit_welcome" };
    }
    return { allow: false, reason: "recent_visit_stay_calm" };
  }

  // Tab return — NEVER trigger on 60s switches; reserve missyou for 6h+ away
  if (kind === "tab_return") {
    if (awayMs < TAB_RETURN_WELCOME_MIN_AWAY_MS) {
      return { allow: false, reason: "short_tab_switch" };
    }
    if (nowMs - state.lastShownAt < GLOBAL_LOAD_COOLDOWN_MS) {
      return { allow: false, reason: "tab_cooldown" };
    }
    if (
      awayMs >= TAB_RETURN_MISSYOU_MIN_AWAY_MS &&
      moodReady(state, "missyou", MISSYOU_COOLDOWN_MS, nowMs)
    ) {
      return { allow: true, action: "missyou", reason: "long_tab_absence" };
    }
    return { allow: true, action: "welcome", reason: "warm_return" };
  }

  // Subtle button sense on nav actions — only occasionally and never right after refresh
  if (kind === "nav") {
    if (state.lastShownAt > 0 && nowMs - state.lastShownAt < NAV_GLOBAL_COOLDOWN_MS) {
      return { allow: false, reason: "nav_cooldown" };
    }
    const safeAction = input.requestedAction ?? "search";
    if (safeAction === "angry" || safeAction === "missyou") {
      return { allow: false, reason: "no_negative_on_nav" };
    }
    return { allow: true, action: safeAction, reason: "nav_moment" };
  }

  // Mid-session pacing moments
  if (nowMs - state.lastShownAt < AUTO_GLOBAL_COOLDOWN_MS) {
    return { allow: false, reason: "global_auto_cooldown" };
  }

  if (kind === "study_early") {
    const pool = assetGender === "girl" ? EARLY_WORK_MILI : EARLY_WORK_MOMO;
    return {
      allow: true,
      action: pickNonRepeating(pool, state.recentActions, rng),
      reason: "early_study_companion",
    };
  }

  if (kind === "study_mid") {
    // Strictly positive, warm energy mid-session — NEVER angry/missyou
    const basePool = assetGender === "girl" ? HAPPY_MID_MILI : HAPPY_MID_MOMO;
    const filtered = basePool.filter(
      (a) => a !== "kiss" || moodReady(state, "kiss", KISS_COOLDOWN_MS, nowMs)
    );
    return {
      allow: true,
      action: pickNonRepeating(filtered.length > 0 ? filtered : basePool, state.recentActions, rng),
      reason: "mid_study_happy",
    };
  }

  if (kind === "study_water") {
    if (!moodReady(state, "water", WATER_COOLDOWN_MS, nowMs)) {
      return { allow: false, reason: "water_cooldown" };
    }
    return { allow: true, action: "water", reason: "hydration_check" };
  }

  if (kind === "study_long") {
    const pool = assetGender === "girl" ? LONG_REWARD_MILI : LONG_REWARD_MOMO;
    const filtered = pool.filter(
      (a) => a !== "kiss" || moodReady(state, "kiss", KISS_COOLDOWN_MS, nowMs)
    );
    return {
      allow: true,
      action: pickNonRepeating(filtered.length > 0 ? filtered : pool, state.recentActions, rng),
      reason: "long_study_reward",
    };
  }

  // Guard helper in case angry is ever evaluated elsewhere
  if (
    input.requestedAction === "angry" &&
    !moodReady(state, "angry", ANGRY_COOLDOWN_MS, nowMs)
  ) {
    return { allow: false, reason: "angry_cooldown" };
  }

  return { allow: false, reason: "unhandled_kind" };
}

/**
 * Pure state reducer after a companion clip is displayed.
 */
export function recordCompanionShownState(
  state: CompanionBrainState,
  action: CompanionAction,
  isAutonomous: boolean,
  nowMs = Date.now()
): CompanionBrainState {
  const today = localDayKey(nowMs);
  const sameDay = state.dayKey === today;
  return {
    ...state,
    dayKey: today,
    lastSeenAt: nowMs,
    lastShownAt: nowMs,
    lastAction: action,
    recentActions: [...state.recentActions.filter((a) => a !== action), action].slice(-5),
    shownTodayCount: (sameDay ? state.shownTodayCount : 0) + (isAutonomous ? 1 : 0),
    lastMoodAt: {
      ...state.lastMoodAt,
      [action]: nowMs,
    },
    dismissCountRecent: action === "celebrate" || action === "kiss" ? 0 : state.dismissCountRecent,
  };
}

/**
 * Pure state reducer when the learner dismisses the companion manually.
 * Two dismissals in the same day gently pause auto pop-ins for 35 minutes.
 */
export function recordCompanionDismissState(
  state: CompanionBrainState,
  nowMs = Date.now()
): CompanionBrainState {
  const today = localDayKey(nowMs);
  const nextCount = (state.dayKey === today ? state.dismissCountRecent : 0) + 1;
  return {
    ...state,
    dayKey: today,
    dismissCountRecent: nextCount,
    quietUntilAt: nextCount >= 2 ? nowMs + QUIET_AFTER_DISMISS_MS : state.quietUntilAt,
  };
}

export function touchCompanionLastSeen(nowMs = Date.now()): void {
  const state = readCompanionBrain(nowMs);
  writeCompanionBrain({ ...state, lastSeenAt: nowMs });
}

export function getRarePlayfulAngryAllowed(nowMs = Date.now()): boolean {
  const state = readCompanionBrain(nowMs);
  if (state.quietUntilAt > nowMs) return false;
  return moodReady(state, "angry", ANGRY_COOLDOWN_MS, nowMs) && state.shownTodayCount < DAILY_AUTO_CAP;
}

export const COMPANION_TIMING_MS = {
  MINUTE,
  HOUR,
  DAY,
  GLOBAL_LOAD_COOLDOWN_MS,
  TAB_RETURN_WELCOME_MIN_AWAY_MS,
  TAB_RETURN_MISSYOU_MIN_AWAY_MS,
  LOAD_MISSYOU_MIN_AWAY_MS,
  LOAD_WELCOME_MIN_AWAY_MS,
  MISSYOU_COOLDOWN_MS,
  ANGRY_COOLDOWN_MS,
  WATER_COOLDOWN_MS,
  KISS_COOLDOWN_MS,
  NAV_GLOBAL_COOLDOWN_MS,
  AUTO_GLOBAL_COOLDOWN_MS,
  QUIET_AFTER_DISMISS_MS,
};
