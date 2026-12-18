"use client";

import {
  collection,
  doc,
  getDocs,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import {
  onDisconnect,
  onValue,
  ref,
  remove,
  set,
} from "firebase/database";
import { getFirestoreDb, getRealtimeDb } from "@/lib/firebase";
import type { Course, CourseProgress, IssuedCertificate } from "@/lib/types";

function safeSlugKey(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function syncUserProgressToCloud(
  uid: string,
  slug: string,
  progress: CourseProgress
): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db || !uid) return false;
  try {
    const target = doc(db, "users", uid, "progress", safeSlugKey(slug));
    await setDoc(
      target,
      {
        ...progress,
        courseSlug: slug,
        syncedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchUserProgressFromCloud(
  uid: string
): Promise<Record<string, CourseProgress>> {
  const db = getFirestoreDb();
  if (!db || !uid) return {};
  try {
    const snap = await withTimeout(
      getDocs(collection(db, "users", uid, "progress")),
      2500,
      null
    );
    if (!snap) return {};
    const out: Record<string, CourseProgress> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as CourseProgress & { courseSlug?: string };
      const slug = data.courseSlug || docSnap.id;
      out[slug] = {
        completedLessonIds: Array.isArray(data.completedLessonIds)
          ? data.completedLessonIds
          : [],
        quizScores: data.quizScores ?? {},
        defenseByLesson: data.defenseByLesson ?? {},
        notesByLesson: data.notesByLesson ?? {},
        lastLessonId: data.lastLessonId,
        updatedAt: data.updatedAt || new Date().toISOString(),
      };
    });
    return out;
  } catch {
    return {};
  }
}

export async function syncUserCourseToCloud(uid: string, course: Course): Promise<boolean> {
  const db = getFirestoreDb();
  if (!db || !uid) return false;
  try {
    await setDoc(
      doc(db, "users", uid, "custom_courses", safeSlugKey(course.slug)),
      {
        ...course,
        ownerUid: uid,
        syncedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchUserCoursesFromCloud(uid: string): Promise<Course[]> {
  const db = getFirestoreDb();
  if (!db || !uid) return [];
  try {
    const snap = await withTimeout(
      getDocs(collection(db, "users", uid, "custom_courses")),
      2500,
      null
    );
    if (!snap) return [];
    const list: Course[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Course;
      if (data?.slug && Array.isArray(data.modules)) {
        list.push(data);
      }
    });
    return list;
  } catch {
    return [];
  }
}

export async function persistCertificateToCloud(
  cert: IssuedCertificate,
  uid?: string
): Promise<boolean> {
  let saved = false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    const res = await fetch("/api/certificates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cert),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      saved = true;
    }
  } catch {
    // Fallback to background client Firestore sync if signed in
  }

  // Non-blocking background sync via Firestore Web SDK when signed in
  const db = uid ? getFirestoreDb() : null;
  if (db) {
    void setDoc(
      doc(db, "certificates", safeSlugKey(cert.certId)),
      {
        ...cert,
        ownerUid: uid ?? cert.ownerUid ?? null,
        syncedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
  }

  return saved;
}

export function subscribeCoursePresence(
  slug: string,
  sessionId: string,
  onCountChange: (activeCount: number) => void
): () => void {
  const rtdb = getRealtimeDb();
  if (!rtdb) {
    onCountChange(1);
    return () => {};
  }

  try {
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
        const val = snapshot.val() as Record<string, unknown> | null;
        const count = val ? Object.keys(val).length : 1;
        onCountChange(Math.max(1, count));
      },
      () => {
        onCountChange(1);
      }
    );

    return () => {
      unsubscribe();
      remove(myRef).catch(() => {});
    };
  } catch {
    onCountChange(1);
    return () => {};
  }
}
