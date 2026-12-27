import {
  readConsentStorage,
  removeConsentStorage,
  writeConsentStorage,
} from "@/lib/consent";
import { emitStorageChange } from "@/lib/storage";
import type {
  CompanionChoice,
  CompanionPreference,
  CompanionPrefs,
  LearnerGender,
  StreakState,
} from "@/lib/types";

const FOCUS_MINUTES_KEY = "veyskill_focus_minutes_v1";
const ACTIVITY_COUNTS_KEY = "veyskill_activity_counts_v1";
const COMPANION_PREF_KEY = "veyskill_companion_pref_v1";
const COMPANION_CHOICE_KEY = "veyskill_companion_choice_v2";
const LEARNER_GENDER_KEY = "veyskill_learner_gender_v2";
const USER_GENDER_KEY = "veyskill_user_gender_v1";
const COMPANION_AUTO_KEY = "veyskill_companion_auto_v1";
const COMPANION_SNOOZE_KEY = "veyskill_companion_snooze_until_v1";
const TIMER_THEME_KEY = "veyskill_timer_theme_v1";
const TIMER_STATE_KEY = "veyskill_focus_timer_v1";
const STUDY_PREFS_KEY = "veyskill_study_prefs_v1";

export type StudyGoalId = "ai-ml" | "coding" | "business" | "exams" | "daily-focus";
export type BuddyVibeId = "playful" | "calm" | "minimal";

export interface UserStudyPreferences {
  goal: StudyGoalId;
  vibe: BuddyVibeId;
  dailyMinutes: 15 | 30 | 60;
  updatedAt: string;
}

export const STUDY_GOAL_OPTIONS: { id: StudyGoalId; label: string; route: string }[] = [
  { id: "ai-ml", label: "AI & ML", route: "/explore?category=ai-ml" },
  { id: "coding", label: "Coding", route: "/explore?category=software-dev" },
  { id: "business", label: "Business", route: "/explore?category=business-marketing" },
  { id: "exams", label: "Exam Prep", route: "/explore" },
  { id: "daily-focus", label: "Daily Focus", route: "/dashboard" },
];

export const BUDDY_VIBE_OPTIONS: { id: BuddyVibeId; label: string; sub: string }[] = [
  { id: "playful", label: "Playful & Warm", sub: "Greetings, cute smiles & water" },
  { id: "calm", label: "Calm Focus", sub: "Gentle check-ins & water" },
  { id: "minimal", label: "On Click Only", sub: "No automatic pop-ins" },
];

export const COMPANION_EVENT_NAME = "veyskill:companion-event";
export const COMPANION_DISPLAY_NAMES: Record<"boy" | "girl", string> = {
  boy: "Momo",
  girl: "Mili",
};
export function getCompanionDisplayName(gender: "boy" | "girl"): string {
  return COMPANION_DISPLAY_NAMES[gender];
}
export type UserGenderProfile = "boy" | "girl" | "unspecified";
export type CompanionAction =
  | "welcome"
  | "focus"
  | "checkin"
  | "water"
  | "celebrate"
  | "heart"
  | "heart-hands"
  | "kiss"
  | "cheer"
  | "jump"
  | "thinking"
  | "search"
  | "create"
  | "quiz"
  | "certificate"
  | "thumbsup"
  | "coffee"
  | "reading"
  | "angry"
  | "missyou";

export type CompanionTriggerAction = CompanionAction;

export function getUserStudyPreferences(): UserStudyPreferences | null {
  if (!safeWin()) return null;
  try {
    const raw = readConsentStorage(STUDY_PREFS_KEY, "personalization");
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<UserStudyPreferences>;
    if (!p.goal || !p.vibe || !p.dailyMinutes) return null;
    return {
      goal: p.goal,
      vibe: p.vibe,
      dailyMinutes: p.dailyMinutes,
      updatedAt: p.updatedAt || "",
    };
  } catch {
    return null;
  }
}

export function setUserStudyPreferences(prefs: Omit<UserStudyPreferences, "updatedAt">): void {
  if (!safeWin()) return;
  writeConsentStorage(
    STUDY_PREFS_KEY,
    JSON.stringify({ ...prefs, updatedAt: new Date().toISOString() }),
    "personalization"
  );
  emitStorageChange();
}

/**
 * Maps a decoupled companion choice (`momo` | `mili` | `off`) to its 3D asset pack.
 * Anyone of any gender can freely pick Momo or Mili.
 */
export function companionChoiceToAsset(
  choice: CompanionChoice | null | undefined
): CompanionPreference {
  if (choice === "momo") return "boy";
  if (choice === "mili") return "girl";
  return "hidden";
}

/**
 * Legacy helper alias — resolves strictly from chosen companion (never assumes learner gender).
 */
export function resolveSameGenderCompanion(
  gender: UserGenderProfile | null | undefined
): CompanionPreference {
  if (gender === "boy") return "boy";
  if (gender === "girl") return "girl";
  return "hidden";
}

export function hasSelectedUserGender(): boolean {
  const c = getCompanionChoice();
  return c === "momo" || c === "mili";
}

let lastCompanionEventAt = 0;
let lastCompanionEventAction: CompanionAction | null = null;

export type CompanionCadenceMode = "milestones" | "charming" | "calm" | "active";
export type AmbientSoundId = "silent" | "rain" | "ocean" | "brown";

const COMPANION_CADENCE_KEY = "veyskill_companion_cadence_v1";
const COMPANION_SOUND_KEY = "veyskill_companion_sound_v1";
const TIMER_AMBIENT_KEY = "veyskill_timer_ambient_v1";

export function getCompanionCadence(): CompanionCadenceMode {
  if (!safeWin()) return "charming";
  const raw = readConsentStorage(COMPANION_CADENCE_KEY, "personalization");
  if (raw === "milestones" || raw === "charming" || raw === "calm" || raw === "active") {
    return raw;
  }
  return "charming";
}

export function setCompanionCadence(mode: CompanionCadenceMode): void {
  if (!safeWin()) return;
  writeConsentStorage(COMPANION_CADENCE_KEY, mode, "personalization");
  emitStorageChange();
}

/**
 * Default secret companion pairing based on confirmed learner gender:
 * Male -> Mili, Female -> Momo. Learners may override in Settings anytime.
 */
export function genderToDefaultCompanionChoice(
  gender: "male" | "female"
): CompanionChoice {
  return gender === "male" ? "mili" : "momo";
}

export function hasConfirmedLearnerGender(): boolean {
  if (!safeWin()) return false;
  const val = readConsentStorage(LEARNER_GENDER_KEY, "personalization");
  return val === "male" || val === "female";
}

export function getCompanionSoundEnabled(): boolean {
  // Dolls always appear silently (no entrance/exit sound effects).
  return false;
}

export function setCompanionSoundEnabled(enabled: boolean): void {
  void enabled;
  if (!safeWin()) return;
  writeConsentStorage(COMPANION_SOUND_KEY, "0", "personalization");
  emitStorageChange();
}

export interface TimerAmbientSettings {
  watermarkEnabled: boolean;
  soundId: AmbientSoundId;
  volume: number;
}

export function getTimerAmbientSettings(): TimerAmbientSettings {
  const defaults: TimerAmbientSettings = {
    watermarkEnabled: false,
    soundId: "silent",
    volume: 0.35,
  };
  if (!safeWin()) return defaults;
  try {
    const raw = readConsentStorage(TIMER_AMBIENT_KEY, "personalization");
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TimerAmbientSettings>;
    return {
      watermarkEnabled: false,
      soundId:
        parsed.soundId === "rain" ||
        parsed.soundId === "ocean" ||
        parsed.soundId === "brown" ||
        parsed.soundId === "silent"
          ? parsed.soundId
          : "silent",
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.35,
    };
  } catch {
    return defaults;
  }
}

export function saveTimerAmbientSettings(next: TimerAmbientSettings): void {
  if (!safeWin()) return;
  try {
    writeConsentStorage(TIMER_AMBIENT_KEY, JSON.stringify(next), "personalization");
  } catch {
    // Ignore storage quota errors
  }
}

export function triggerCompanionEvent(
  action: CompanionAction,
  messageOverride?: string,
  options?: {
    force?: boolean;
    genderOverride?: "boy" | "girl";
    onceKey?: string;
    cooldownMs?: number;
    kind?: "nav" | "achievement" | "course_create" | "focus_start" | "manual";
  }
): void {
  if (typeof window === "undefined") return;
  const now = Date.now();

  if (!options?.force) {
    // Achievements and course creation delegate smartly to companionBrain instead of global debounce.
    const bypassDebounce =
      options?.kind === "course_create" || options?.kind === "achievement";
    if (!bypassDebounce) {
      if (!options?.onceKey) {
        const minGap = options?.cooldownMs ?? (options?.kind === "nav" ? 120_000 : 30_000);
        if (now - lastCompanionEventAt < minGap) return;
        if (lastCompanionEventAction === action && now - lastCompanionEventAt < 60_000) return;
      } else {
        const storageKey = `veyskill_buddy_once_${options.onceKey}`;
        try {
          if (window.sessionStorage.getItem(storageKey) === "1") return;
        } catch {
          // Ignore sessionStorage restrictions
        }
      }
    }
  }

  lastCompanionEventAt = now;
  lastCompanionEventAction = action;
  window.dispatchEvent(
    new CustomEvent(COMPANION_EVENT_NAME, {
      detail: {
        action,
        message: messageOverride,
        genderOverride: options?.genderOverride,
        onceKey: options?.onceKey,
        kind: options?.force ? "manual" : options?.kind,
      },
    })
  );
}

export type TimerThemeId =
  | "porcelain-studio"
  | "kyoto-rain"
  | "alpine-dawn"
  | "midnight-library";

export interface TimerThemeOption {
  id: TimerThemeId;
  label: string;
  subtitle: string;
  imageSrc: string;
  isLight: boolean;
}

export const TIMER_THEMES: TimerThemeOption[] = [
  {
    id: "porcelain-studio",
    label: "Porcelain",
    subtitle: "Morning studio",
    imageSrc: "/timer-themes/porcelain-studio.webp",
    isLight: true,
  },
  {
    id: "kyoto-rain",
    label: "Kyoto Rain",
    subtitle: "Evening glass",
    imageSrc: "/timer-themes/kyoto-rain.webp",
    isLight: false,
  },
  {
    id: "alpine-dawn",
    label: "Alpine Dawn",
    subtitle: "Mist & horizon",
    imageSrc: "/timer-themes/alpine-dawn.webp",
    isLight: false,
  },
  {
    id: "midnight-library",
    label: "Library",
    subtitle: "Warm lamp glow",
    imageSrc: "/timer-themes/midnight-library.webp",
    isLight: false,
  },
];

export interface PersistedTimerState {
  mode: "focus" | "break";
  focusMinutes: number;
  breakMinutes: number;
  hydrationMinutes: number;
  chimeEnabled: boolean;
  running: boolean;
  endAtMs: number | null;
  remainingSeconds: number;
  nextHydrationAtMs: number | null;
  sessionsToday: number;
  sessionsDate: string;
}

function safeWin(): boolean {
  return typeof window !== "undefined";
}

export function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function readMap(key: string): Record<string, number> {
  if (!safeWin()) return {};
  try {
    const raw = readConsentStorage(key, "learningProgress");
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

export function getLocalFocusMinutesByDay(): Record<string, number> {
  return readMap(FOCUS_MINUTES_KEY);
}

export function getLocalActivityCountsByDay(): Record<string, number> {
  return readMap(ACTIVITY_COUNTS_KEY);
}

export function recordLocalActivityEvent(delta = 1, dateKey = getLocalDateKey()): void {
  if (!safeWin()) return;
  try {
    const counts = readMap(ACTIVITY_COUNTS_KEY);
    counts[dateKey] = Math.min(240, (counts[dateKey] ?? 0) + Math.max(1, Math.round(delta)));
    writeConsentStorage(ACTIVITY_COUNTS_KEY, JSON.stringify(counts), "learningProgress");
    emitStorageChange();
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("veyskill-live-sync");
      ch.postMessage({ kind: "progress", at: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function recordCompletedFocusMinutes(
  minutes: number,
  dateKey = getLocalDateKey()
): { focusMinutesByDay: Record<string, number>; activityCountsByDay: Record<string, number> } {
  const safeMins = Math.max(1, Math.min(180, Math.round(minutes)));
  const focus = readMap(FOCUS_MINUTES_KEY);
  const counts = readMap(ACTIVITY_COUNTS_KEY);
  focus[dateKey] = Math.min(960, (focus[dateKey] ?? 0) + safeMins);
  counts[dateKey] = Math.min(240, (counts[dateKey] ?? 0) + 1);
  if (safeWin()) {
    try {
      writeConsentStorage(FOCUS_MINUTES_KEY, JSON.stringify(focus), "learningProgress");
      writeConsentStorage(ACTIVITY_COUNTS_KEY, JSON.stringify(counts), "learningProgress");
      emitStorageChange();
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("veyskill-live-sync");
        ch.postMessage({ kind: "focus", at: Date.now() });
        ch.close();
      }
    } catch {
      // Ignore storage quota errors
    }
  }
  return { focusMinutesByDay: focus, activityCountsByDay: counts };
}

export function mergeActivityLedgers(
  streakState: StreakState | null | undefined,
  localActivity: Record<string, number>,
  localFocus: Record<string, number>
): {
  countsByDay: Record<string, number>;
  focusByDay: Record<string, number>;
} {
  const countsByDay: Record<string, number> = {};
  const focusByDay: Record<string, number> = {};

  for (const day of streakState?.activeDays ?? []) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      countsByDay[day] = Math.max(countsByDay[day] ?? 0, 1);
    }
  }
  for (const src of [streakState?.activityCountsByDay, localActivity]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      if (v > 0) countsByDay[k] = Math.max(countsByDay[k] ?? 0, Math.round(v));
    }
  }
  for (const src of [streakState?.focusMinutesByDay, localFocus]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      if (v > 0) {
        focusByDay[k] = Math.max(focusByDay[k] ?? 0, Math.round(v));
        countsByDay[k] = Math.max(countsByDay[k] ?? 0, 1);
      }
    }
  }
  return { countsByDay, focusByDay };
}

export function computeLocalStreakStats(countsByDay: Record<string, number>): {
  currentDays: number;
  longestDays: number;
  totalActiveDays: number;
} {
  const days = Object.keys(countsByDay)
    .filter((d) => (countsByDay[d] ?? 0) > 0)
    .sort();
  if (days.length === 0) {
    return { currentDays: 0, longestDays: 0, totalActiveDays: 0 };
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i += 1) {
    const gap = Math.round(
      (Date.parse(`${days[i]}T00:00:00Z`) - Date.parse(`${days[i - 1]}T00:00:00Z`)) / 86_400_000
    );
    if (gap === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (gap > 1) {
      run = 1;
    }
  }

  const today = getLocalDateKey();
  const lastDay = days[days.length - 1];
  const gapFromToday = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDay}T00:00:00Z`)) / 86_400_000
  );
  let current = 0;
  if (gapFromToday <= 1) {
    current = 1;
    for (let i = days.length - 2; i >= 0; i -= 1) {
      const gap = Math.round(
        (Date.parse(`${days[i + 1]}T00:00:00Z`) - Date.parse(`${days[i]}T00:00:00Z`)) / 86_400_000
      );
      if (gap === 1) current += 1;
      else break;
    }
  }
  return { currentDays: current, longestDays: longest, totalActiveDays: days.length };
}

export function getCompanionChoice(): CompanionChoice | null {
  if (!safeWin()) return null;
  const v2 = readConsentStorage(COMPANION_CHOICE_KEY, "personalization");
  if (v2 === "momo" || v2 === "mili" || v2 === "off") return v2;
  // One-time migration from legacy key
  const legacy = readConsentStorage(USER_GENDER_KEY, "personalization");
  if (legacy === "boy") return "momo";
  if (legacy === "girl") return "mili";
  if (legacy === "unspecified") return "off";
  return null;
}

export function setCompanionChoice(choice: CompanionChoice): void {
  if (!safeWin()) return;
  writeConsentStorage(COMPANION_CHOICE_KEY, choice, "personalization");
  const legacyMap: Record<CompanionChoice, UserGenderProfile> = {
    momo: "boy",
    mili: "girl",
    off: "unspecified",
  };
  writeConsentStorage(USER_GENDER_KEY, legacyMap[choice], "personalization");
  writeConsentStorage(COMPANION_PREF_KEY, companionChoiceToAsset(choice), "personalization");
  if (choice !== "off") {
    writeConsentStorage(COMPANION_AUTO_KEY, "1", "personalization");
    removeConsentStorage(COMPANION_SNOOZE_KEY, "personalization");
  } else {
    writeConsentStorage(COMPANION_AUTO_KEY, "0", "personalization");
  }
  emitStorageChange();
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("veyskill-live-sync");
      ch.postMessage({ kind: "companion", at: Date.now() });
      ch.close();
    }
  } catch {
    // Non-blocking
  }
}

export function getLearnerGender(): LearnerGender {
  if (!safeWin()) return "neutral";
  const val = readConsentStorage(LEARNER_GENDER_KEY, "personalization");
  if (val === "male" || val === "female" || val === "neutral") return val;
  return "neutral";
}

export function setLearnerGender(gender: LearnerGender): void {
  if (!safeWin()) return;
  writeConsentStorage(LEARNER_GENDER_KEY, gender, "personalization");
  emitStorageChange();
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("veyskill-live-sync");
      ch.postMessage({ kind: "companion", at: Date.now() });
      ch.close();
    }
  } catch {
    // Non-blocking
  }
}

export function getCompanionPrefs(): CompanionPrefs | undefined {
  if (!safeWin()) return undefined;
  const choice = getCompanionChoice();
  if (!choice) return undefined;
  return {
    companionChoice: choice,
    userGender: getLearnerGender(),
    cadence: getCompanionCadence(),
    soundEnabled: getCompanionSoundEnabled(),
    updatedAt: new Date().toISOString(),
  };
}

export function applyCloudCompanionPrefs(prefs: CompanionPrefs | null | undefined): void {
  if (!safeWin() || !prefs) return;
  const existing = getCompanionChoice();
  if (!existing && (prefs.companionChoice === "momo" || prefs.companionChoice === "mili" || prefs.companionChoice === "off")) {
    setCompanionChoice(prefs.companionChoice);
    if (prefs.userGender === "male" || prefs.userGender === "female" || prefs.userGender === "neutral") {
      setLearnerGender(prefs.userGender);
    }
    if (prefs.cadence === "milestones" || prefs.cadence === "charming" || prefs.cadence === "calm" || prefs.cadence === "active") {
      setCompanionCadence(prefs.cadence);
    }
    if (typeof prefs.soundEnabled === "boolean") {
      setCompanionSoundEnabled(prefs.soundEnabled);
    }
  }
}

export function getUserGenderProfile(): UserGenderProfile | null {
  if (!safeWin()) return null;
  const choice = getCompanionChoice();
  if (choice === "momo") return "boy";
  if (choice === "mili") return "girl";
  if (choice === "off") return "unspecified";
  return null;
}

export function setUserGenderProfile(gender: UserGenderProfile): void {
  if (!safeWin()) return;
  const mapped: CompanionChoice =
    gender === "boy" ? "momo" : gender === "girl" ? "mili" : "off";
  setCompanionChoice(mapped);
}

export function getCompanionPreference(): CompanionPreference | null {
  if (!safeWin()) return null;
  const choice = getCompanionChoice();
  if (choice) return companionChoiceToAsset(choice);
  const val = readConsentStorage(COMPANION_PREF_KEY, "personalization");
  if (val === "girl" || val === "boy" || val === "hidden") return val;
  return null;
}

export function setCompanionPreference(pref: CompanionPreference): void {
  if (!safeWin()) return;
  writeConsentStorage(COMPANION_PREF_KEY, pref, "personalization");
  emitStorageChange();
}

export function getCompanionAutoEnabled(): boolean {
  if (!safeWin()) return true;
  const raw = readConsentStorage(COMPANION_AUTO_KEY, "personalization");
  return raw !== "0";
}

export function setCompanionAutoEnabled(enabled: boolean): void {
  if (!safeWin()) return;
  writeConsentStorage(COMPANION_AUTO_KEY, enabled ? "1" : "0", "personalization");
  if (enabled) removeConsentStorage(COMPANION_SNOOZE_KEY, "personalization");
  emitStorageChange();
}

export function getCompanionSnoozeUntilMs(): number {
  if (!safeWin()) return 0;
  const n = Number(readConsentStorage(COMPANION_SNOOZE_KEY, "personalization") || 0);
  return Number.isFinite(n) && n > Date.now() ? n : 0;
}

export function snoozeCompanionForMinutes(minutes = 30): void {
  if (!safeWin()) return;
  const until = Date.now() + Math.max(1, minutes) * 60_000;
  writeConsentStorage(COMPANION_SNOOZE_KEY, String(until), "personalization");
  emitStorageChange();
}

export function clearCompanionSnooze(): void {
  if (!safeWin()) return;
  removeConsentStorage(COMPANION_SNOOZE_KEY, "personalization");
  emitStorageChange();
}

export function getTimerThemeId(): TimerThemeId {
  if (!safeWin()) return "porcelain-studio";
  const val = readConsentStorage(TIMER_THEME_KEY, "personalization");
  if (TIMER_THEMES.some((t) => t.id === val)) return val as TimerThemeId;
  return "porcelain-studio";
}

export function setTimerThemeId(id: TimerThemeId): void {
  if (!safeWin()) return;
  writeConsentStorage(TIMER_THEME_KEY, id, "personalization");
  emitStorageChange();
}

export function getDefaultTimerState(): PersistedTimerState {
  return {
    mode: "focus",
    focusMinutes: 25,
    breakMinutes: 5,
    hydrationMinutes: 0,
    chimeEnabled: true,
    running: false,
    endAtMs: null,
    remainingSeconds: 25 * 60,
    nextHydrationAtMs: null,
    sessionsToday: 0,
    sessionsDate: getLocalDateKey(),
  };
}

export function loadPersistedTimerState(): PersistedTimerState {
  const base = getDefaultTimerState();
  if (!safeWin()) return base;
  try {
    const raw = readConsentStorage(TIMER_STATE_KEY, "learningProgress");
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const today = getLocalDateKey();
    const sessionsToday = parsed.sessionsDate === today ? parsed.sessionsToday ?? 0 : 0;
    return {
      ...base,
      ...parsed,
      sessionsToday,
      sessionsDate: today,
    };
  } catch {
    return base;
  }
}

export function savePersistedTimerState(state: PersistedTimerState): void {
  if (!safeWin()) return;
  try {
    writeConsentStorage(TIMER_STATE_KEY, JSON.stringify(state), "learningProgress");
  } catch {
    // Ignore storage quota errors
  }
}
