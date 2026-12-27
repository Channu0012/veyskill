"use client";

import type { StandingsSummary } from "@/lib/authContext";
import type { PublicRankedLearner } from "@/lib/rankingShared";
import type {
  CompanionPrefs,
  Course,
  CourseProgress,
  IssuedCertificate,
  StreakState,
  StudentRankingEntry,
} from "@/lib/types";

function safeSlugKey(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

export interface UserCloudBundle {
  ok: boolean;
  status: number;
  progressMap: Record<string, CourseProgress>;
  customCourses: Course[];
  streakState: StreakState | null;
  companionPrefs: CompanionPrefs | null;
  anonymousRank: boolean;
  standings: StandingsSummary | null;
}

export interface LiveLeaderboardPayload {
  leaderboard: PublicRankedLearner[];
  totalLearners: number;
  myRank: number | null;
  myEntry: PublicRankedLearner | null;
  percentile: number | null;
  xpToNextRank: number | null;
  updatedAt: string;
}

const LIVE_SYNC_CHANNEL = "veyskill-live-sync";

export function publishLocalLiveEvent(
  kind: "progress" | "focus" | "companion" | "rankings"
): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(LIVE_SYNC_CHANNEL);
    ch.postMessage({ kind, at: Date.now() });
    ch.close();
  } catch {
    // Non-blocking fallback
  }
}

export function subscribeLocalLiveEvents(
  onEvent: (event: { kind: string; at: number }) => void
): () => void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return () => {};
  }
  let ch: BroadcastChannel | null = null;
  try {
    ch = new BroadcastChannel(LIVE_SYNC_CHANNEL);
    ch.onmessage = (ev: MessageEvent) => {
      const data = ev.data as { kind?: string; at?: number } | null;
      if (data?.kind) {
        onEvent({ kind: data.kind, at: Number(data.at) || Date.now() });
      }
    };
  } catch {
    return () => {};
  }
  return () => {
    try {
      ch?.close();
    } catch {
      // Ignore close errors
    }
  };
}

export async function recordLessonProgressDelta(payload: {
  courseSlug: string;
  lessonId?: string;
  lessons?: Array<{ lessonId: string; completed?: boolean; quizScore?: number }>;
  completed?: boolean;
  quizScore?: number;
  note?: string;
  lastLessonId?: string;
  idempotencyKey?: string;
}): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch("/api/progress/lesson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        tzOffsetMinutes: typeof Date !== "undefined" ? new Date().getTimezoneOffset() : 0,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) publishLocalLiveEvent("progress");
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs = 10_000,
  retries = 1
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastErr ?? new Error("Network request failed");
}

export async function fetchUserBundleFromCloud(): Promise<UserCloudBundle> {
  try {
    const res = await fetchWithRetry("/api/user-sync", { cache: "no-store" }, 10_000, 1);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        progressMap: {},
        customCourses: [],
        streakState: null,
        companionPrefs: null,
        anonymousRank: false,
        standings: null,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
      streakState?: StreakState | null;
      companionPrefs?: CompanionPrefs | null;
      anonymousRank?: boolean;
      standings?: StandingsSummary | null;
    };
    return {
      ok: Boolean(data.ok !== false),
      status: res.status,
      progressMap: data.progressMap ?? {},
      customCourses: Array.isArray(data.customCourses) ? data.customCourses : [],
      streakState: data.streakState ?? null,
      companionPrefs: data.companionPrefs ?? null,
      anonymousRank: Boolean(data.anonymousRank),
      standings: data.standings ?? null,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      progressMap: {},
      customCourses: [],
      streakState: null,
      companionPrefs: null,
      anonymousRank: false,
      standings: null,
    };
  }
}

export async function saveUserPreferencesToCloud(payload: {
  displayName?: string;
  userGender?: "male" | "female";
  companionChoice?: "momo" | "mili" | "off";
}): Promise<{
  ok: boolean;
  status: number;
  user?: import("@/lib/types").VeyskillUser;
  companionPrefs?: CompanionPrefs | null;
  error?: string;
}> {
  try {
    const res = await fetchWithRetry(
      "/api/user-preferences",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
      10_000,
      1
    );
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: import("@/lib/types").VeyskillUser;
      companionPrefs?: CompanionPrefs | null;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        status: res.status,
        error: data.error || "Could not save your preferences right now.",
      };
    }
    return {
      ok: true,
      status: res.status,
      user: data.user,
      companionPrefs: data.companionPrefs ?? null,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "Connection issue while saving your profile. Please try again.",
    };
  }
}

export async function syncUserBundleToCloud(
  progressMap: Record<string, CourseProgress>,
  customCourses: Course[],
  certificatesCount = 0,
  extra?: {
    focusMinutesByDay?: Record<string, number>;
    activityCountsByDay?: Record<string, number>;
    companionPrefs?: CompanionPrefs;
  }
): Promise<{
  ok: boolean;
  streakState?: StreakState | null;
  companionPrefs?: CompanionPrefs | null;
  standings?: StandingsSummary | null;
  ranking?: StudentRankingEntry | null;
}> {
  try {
    const tzOffsetMinutes =
      typeof Date !== "undefined" ? new Date().getTimezoneOffset() : 0;
    const res = await fetchWithRetry(
      "/api/user-sync",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          progressMap,
          customCourses,
          certificatesCount,
          tzOffsetMinutes,
          ...(extra?.focusMinutesByDay ? { focusMinutesByDay: extra.focusMinutesByDay } : {}),
          ...(extra?.activityCountsByDay ? { activityCountsByDay: extra.activityCountsByDay } : {}),
          ...(extra?.companionPrefs ? { companionPrefs: extra.companionPrefs } : {}),
        }),
      },
      10_000,
      1
    );
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      ok?: boolean;
      streakState?: StreakState | null;
      companionPrefs?: CompanionPrefs | null;
      standings?: StandingsSummary | null;
      ranking?: StudentRankingEntry | null;
    };
    return {
      ok: Boolean(data.ok),
      streakState: data.streakState ?? null,
      companionPrefs: data.companionPrefs ?? null,
      standings: data.standings ?? null,
      ranking: data.ranking ?? null,
    };
  } catch {
    return { ok: false };
  }
}

export interface PersistCertificateResult {
  ok: boolean;
  persisted: boolean;
  status: number;
  cert?: IssuedCertificate;
  error?: string;
}

export async function persistCertificateToCloud(
  cert: IssuedCertificate,
  uid?: string
): Promise<PersistCertificateResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch("/api/certificates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...cert,
        ...(uid ? { ownerUid: uid } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    let data: {
      ok?: boolean;
      persisted?: boolean;
      cert?: IssuedCertificate;
      error?: string;
    } = {};
    try {
      data = (await res.json()) as typeof data;
    } catch {
      data = {};
    }
    return {
      ok: res.ok && Boolean(data.ok),
      persisted: Boolean(data.persisted),
      status: res.status,
      cert: data.cert,
      error: data.error,
    };
  } catch {
    return {
      ok: false,
      persisted: false,
      status: 0,
      error: "Network error while securing your certificate. Please try again.",
    };
  }
}

export function subscribeCoursePresence(
  slug: string,
  sessionId: string,
  onCountChange: (activeCount: number) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  const ping = async () => {
    if (disposed || document.visibilityState === "hidden") return;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseSlug: slug, sessionId }),
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!disposed && res.ok) {
        const data = (await res.json()) as { activeLearners?: number };
        if (typeof data.activeLearners === "number") {
          onCountChange(Math.max(1, data.activeLearners));
        }
      }
    } catch {
      if (!disposed) onCountChange(1);
    }
  };

  void ping();
  const interval = setInterval(() => {
    void ping();
  }, 25_000);

  return () => {
    disposed = true;
    clearInterval(interval);
  };
}

export function subscribeTeamActivity(
  teamId: string,
  onUpdate: (updatedAt: string) => void
): () => void {
  if (typeof window === "undefined" || !teamId) {
    return () => {};
  }

  let disposed = false;
  let cleanupInner: (() => void) | null = null;
  let seenInitial = false;

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onValue, ref }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/database"),
      ]);

      if (disposed) return;
      const rtdb = getRealtimeDb();
      if (!rtdb) return;

      const activityRef = ref(rtdb, `team_activity/${safeSlugKey(teamId)}`);
      const unsubscribe = onValue(
        activityRef,
        (snapshot) => {
          if (disposed) return;
          const val = snapshot.val() as { updatedAt?: string } | null;
          if (!seenInitial) {
            seenInitial = true;
            return;
          }
          if (val?.updatedAt) {
            onUpdate(val.updatedAt);
          }
        },
        () => {
          // Non-blocking fallback handled by manual refresh
        }
      );

      cleanupInner = () => unsubscribe();
      if (disposed) {
        cleanupInner();
        cleanupInner = null;
      }
    } catch {
      // Ignore RTDB offline errors cleanly
    }
  })();

  return () => {
    disposed = true;
    if (cleanupInner) {
      cleanupInner();
      cleanupInner = null;
    }
  };
}

export interface CatalogLiveEvent {
  action: "created" | "updated" | "deleted";
  slug: string;
  updatedAt: string;
}

export function subscribeCatalogLive(
  onEvent: (event: CatalogLiveEvent) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  let cleanupInner: (() => void) | null = null;
  let seenInitial = false;

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onValue, ref }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/database"),
      ]);

      if (disposed) return;
      const rtdb = getRealtimeDb();
      if (!rtdb) return;

      const catalogRef = ref(rtdb, "catalog_live");
      const unsubscribe = onValue(
        catalogRef,
        (snapshot) => {
          if (disposed) return;
          const val = snapshot.val() as CatalogLiveEvent | null;
          if (!seenInitial) {
            seenInitial = true;
            return;
          }
          if (val?.slug && val?.updatedAt) {
            onEvent(val);
          }
        },
        () => {
          // Non-blocking fallback handled by REST /api/courses
        }
      );

      cleanupInner = () => unsubscribe();
      if (disposed) {
        cleanupInner();
        cleanupInner = null;
      }
    } catch {
      // Ignore RTDB offline errors cleanly
    }
  })();

  return () => {
    disposed = true;
    if (cleanupInner) {
      cleanupInner();
      cleanupInner = null;
    }
  };
}

let rankingsInflight: Promise<LiveLeaderboardPayload | null> | null = null;
let rankingsCache: { at: number; data: LiveLeaderboardPayload } | null = null;

/**
 * Coalesces simultaneous `GET /api/rankings?limit=10` calls across mounted widgets
 * (and caches briefly for 2.5s) so a single page load never fires duplicate fetches.
 */
export async function fetchRankingsCoalesced(force = false): Promise<LiveLeaderboardPayload | null> {
  if (typeof window === "undefined") return null;
  if (!force && rankingsCache && Date.now() - rankingsCache.at < 2500) {
    return rankingsCache.data;
  }
  if (rankingsInflight) return rankingsInflight;

  rankingsInflight = (async () => {
    try {
      const res = await fetch("/api/rankings?limit=10", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        ok?: boolean;
        leaderboard?: PublicRankedLearner[];
        totalLearners?: number;
        myRank?: number | null;
        myEntry?: PublicRankedLearner | null;
        percentile?: number | null;
        xpToNextRank?: number | null;
        updatedAt?: string;
      };
      if (!data?.ok) return null;
      const payload: LiveLeaderboardPayload = {
        leaderboard: Array.isArray(data.leaderboard) ? data.leaderboard : [],
        totalLearners: Number(data.totalLearners) || 0,
        myRank: typeof data.myRank === "number" ? data.myRank : null,
        myEntry: data.myEntry ?? null,
        percentile: typeof data.percentile === "number" ? data.percentile : null,
        xpToNextRank: typeof data.xpToNextRank === "number" ? data.xpToNextRank : null,
        updatedAt: data.updatedAt || new Date().toISOString(),
      };
      rankingsCache = { at: Date.now(), data: payload };
      return payload;
    } catch {
      return null;
    } finally {
      rankingsInflight = null;
    }
  })();

  return rankingsInflight;
}

export function subscribeLeaderboardLive(
  onUpdate: (payload: LiveLeaderboardPayload) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  let cleanupRtdb: (() => void) | null = null;
  let seenInitialPing = false;
  let inflightFetch = false;

  const pull = async () => {
    if (disposed || inflightFetch || document.visibilityState === "hidden") return;
    inflightFetch = true;
    try {
      const payload = await fetchRankingsCoalesced(true);
      if (!disposed && payload) {
        onUpdate(payload);
      }
    } finally {
      inflightFetch = false;
    }
  };

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onValue, ref }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/database"),
      ]);
      if (disposed) return;
      const rtdb = getRealtimeDb();
      if (!rtdb) return;

      const pingRef = ref(rtdb, "leaderboard_live");
      const unsubscribe = onValue(
        pingRef,
        (snap) => {
          if (disposed) return;
          if (!seenInitialPing) {
            seenInitialPing = true;
            return;
          }
          if (snap.exists()) {
            void pull();
          }
        },
        () => {
          // Graceful fallback to BroadcastChannel + 90s visibility poll
        }
      );
      cleanupRtdb = () => unsubscribe();
      if (disposed) {
        cleanupRtdb();
        cleanupRtdb = null;
      }
    } catch {
      // Ignore RTDB offline errors cleanly
    }
  })();

  const unsubLocal = subscribeLocalLiveEvents((ev) => {
    if (ev.kind === "progress" || ev.kind === "focus" || ev.kind === "rankings") {
      void pull();
    }
  });

  // Gentle 90s visibility-gated fallback poll when RTDB rules aren't active yet
  const timer = setInterval(() => {
    void pull();
  }, 90_000);

  return () => {
    disposed = true;
    clearInterval(timer);
    unsubLocal();
    if (cleanupRtdb) {
      cleanupRtdb();
      cleanupRtdb = null;
    }
  };
}

export function subscribeInstitutionActivity(
  institutionId: string,
  onUpdate: (updatedAt: string) => void
): () => void {
  if (typeof window === "undefined" || !institutionId) {
    return () => {};
  }

  let disposed = false;
  let cleanupInner: (() => void) | null = null;
  let seenInitial = false;

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onValue, ref }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/database"),
      ]);
      if (disposed) return;
      const rtdb = getRealtimeDb();
      if (!rtdb) return;

      const activityRef = ref(rtdb, `institution_activity/${safeSlugKey(institutionId)}`);
      const unsubscribe = onValue(
        activityRef,
        (snapshot) => {
          if (disposed) return;
          const val = snapshot.val() as { updatedAt?: string } | null;
          if (!seenInitial) {
            seenInitial = true;
            return;
          }
          if (val?.updatedAt) {
            onUpdate(val.updatedAt);
          }
        },
        () => {}
      );
      cleanupInner = () => unsubscribe();
      if (disposed) {
        cleanupInner();
        cleanupInner = null;
      }
    } catch {
      // Ignore RTDB offline errors cleanly
    }
  })();

  return () => {
    disposed = true;
    if (cleanupInner) {
      cleanupInner();
      cleanupInner = null;
    }
  };
}
