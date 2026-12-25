"use client";

import type { StandingsSummary } from "@/lib/authContext";
import type {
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
  progressMap: Record<string, CourseProgress>;
  customCourses: Course[];
  streakState: StreakState | null;
  anonymousRank: boolean;
  standings: StandingsSummary | null;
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
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchUserBundleFromCloud(): Promise<UserCloudBundle> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch("/api/user-sync", {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        progressMap: {},
        customCourses: [],
        streakState: null,
        anonymousRank: false,
        standings: null,
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
      streakState?: StreakState | null;
      anonymousRank?: boolean;
      standings?: StandingsSummary | null;
    };
    return {
      progressMap: data.progressMap ?? {},
      customCourses: Array.isArray(data.customCourses) ? data.customCourses : [],
      streakState: data.streakState ?? null,
      anonymousRank: Boolean(data.anonymousRank),
      standings: data.standings ?? null,
    };
  } catch {
    return {
      progressMap: {},
      customCourses: [],
      streakState: null,
      anonymousRank: false,
      standings: null,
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
  }
): Promise<{
  ok: boolean;
  streakState?: StreakState | null;
  standings?: StandingsSummary | null;
  ranking?: StudentRankingEntry | null;
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const tzOffsetMinutes =
      typeof Date !== "undefined" ? new Date().getTimezoneOffset() : 0;
    const res = await fetch("/api/user-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        progressMap,
        customCourses,
        certificatesCount,
        tzOffsetMinutes,
        ...(extra?.focusMinutesByDay ? { focusMinutesByDay: extra.focusMinutesByDay } : {}),
        ...(extra?.activityCountsByDay ? { activityCountsByDay: extra.activityCountsByDay } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      ok?: boolean;
      streakState?: StreakState | null;
      standings?: StandingsSummary | null;
      ranking?: StudentRankingEntry | null;
    };
    return {
      ok: Boolean(data.ok),
      streakState: data.streakState ?? null,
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

export function subscribeLeaderboardLive(
  onUpdate: (entries: StudentRankingEntry[]) => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  const poll = async () => {
    if (disposed || document.visibilityState === "hidden") return;
    try {
      const res = await fetch("/api/rankings?limit=10", { cache: "no-store" });
      if (!disposed && res.ok) {
        const data = (await res.json()) as {
          leaderboard?: StudentRankingEntry[];
          rankings?: StudentRankingEntry[];
        };
        const rows = Array.isArray(data.leaderboard)
          ? data.leaderboard
          : Array.isArray(data.rankings)
          ? data.rankings
          : [];
        if (rows.length > 0) {
          onUpdate(rows);
        }
      }
    } catch {
      // Non-blocking fallback
    }
  };

  void poll();
  const timer = setInterval(() => {
    void poll();
  }, 60_000);

  return () => {
    disposed = true;
    clearInterval(timer);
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
