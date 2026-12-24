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

export async function persistCertificateToCloud(
  cert: IssuedCertificate,
  uid?: string
): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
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
    return res.ok;
  } catch {
    return false;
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
  let cleanupInner: (() => void) | null = null;

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onDisconnect, onValue, ref, remove, set }] =
        await Promise.all([
          import("@/lib/firebase"),
          import("firebase/database"),
        ]);

      if (disposed) return;

      const rtdb = getRealtimeDb();
      if (!rtdb) {
        onCountChange(1);
        return;
      }

      const safeCourse = safeSlugKey(slug);
      const safeSession = safeSlugKey(sessionId);
      const myRef = ref(rtdb, `live_presence/${safeCourse}/${safeSession}`);
      const roomRef = ref(rtdb, `live_presence/${safeCourse}`);

      set(myRef, {
        active: true,
        joinedAt: Date.now(),
      }).catch(() => {});

      onDisconnect(myRef)
        .remove()
        .catch(() => {});

      const unsubscribe = onValue(
        roomRef,
        (snapshot) => {
          if (disposed) return;
          const val = snapshot.val() as Record<string, unknown> | null;
          const count = val ? Object.keys(val).length : 1;
          onCountChange(Math.max(1, count));
        },
        () => {
          if (!disposed) onCountChange(1);
        }
      );

      cleanupInner = () => {
        unsubscribe();
        remove(myRef).catch(() => {});
      };

      if (disposed) {
        cleanupInner();
        cleanupInner = null;
      }
    } catch {
      if (!disposed) onCountChange(1);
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
  let cleanupInner: (() => void) | null = null;

  void (async () => {
    try {
      const [{ getRealtimeDb }, { onValue, ref }] = await Promise.all([
        import("@/lib/firebase"),
        import("firebase/database"),
      ]);

      if (disposed) return;
      const rtdb = getRealtimeDb();
      if (!rtdb) return;

      const boardRef = ref(rtdb, "leaderboard_live");
      const unsubscribe = onValue(
        boardRef,
        (snapshot) => {
          if (disposed) return;
          const raw = snapshot.val() as Record<string, StudentRankingEntry> | null;
          if (!raw) return;
          const entries = Object.values(raw).filter(
            (e) => Boolean(e?.uid) && typeof e.totalXp === "number"
          );
          if (entries.length > 0) {
            onUpdate(entries);
          }
        },
        () => {
          // Non-blocking fallback handled by REST /api/rankings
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
