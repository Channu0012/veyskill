"use client";

import type { Course, CourseProgress, IssuedCertificate } from "@/lib/types";

function safeSlugKey(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

export async function fetchUserBundleFromCloud(): Promise<{
  progressMap: Record<string, CourseProgress>;
  customCourses: Course[];
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch("/api/user-sync", {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    if (!res.ok) return { progressMap: {}, customCourses: [] };
    const data = (await res.json()) as {
      ok?: boolean;
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
    };
    return {
      progressMap: data.progressMap ?? {},
      customCourses: Array.isArray(data.customCourses) ? data.customCourses : [],
    };
  } catch {
    return { progressMap: {}, customCourses: [] };
  }
}

export async function syncUserBundleToCloud(
  progressMap: Record<string, CourseProgress>,
  customCourses: Course[]
): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch("/api/user-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ progressMap, customCourses }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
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
