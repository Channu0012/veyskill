import { CURATED_COURSES } from "@/data/courses";
import {
  buildCourseCertificateTitle,
  generateShortCodeFromSeed,
  getCertificateShortCode,
  isInvalidCertificateName,
  normalizeCertificateName,
} from "@/lib/certificateFormat";
import {
  CONSENT_CHANGED_EVENT,
  readConsentStorage,
  writeConsentStorage,
} from "@/lib/consent";
import { sanitizeCourseMediaUrls } from "@/lib/seo";
import type {
  ConceptDefenseRecord,
  Course,
  CourseProgress,
  IssuedCertificate,
} from "@/lib/types";

const STORAGE_KEYS = {
  learnerName: "veyskill_learner_name_v1",
  progressMap: "veyskill_progress_v1",
  certificates: "veyskill_certificates_v1",
  customCourses: "veyskill_custom_courses_v1",
  activityCounts: "veyskill_activity_counts_v1",
} as const;

function sanitizeCoursesForCache(courses: Course[]): Course[] {
  return courses.map((course) => sanitizeCourseMediaUrls(course));
}

function bumpLocalActivityCount(delta = 1): void {
  if (!safeBrowserWindow()) return;
  try {
    const now = new Date();
    const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const current = readJson<Record<string, number>>(STORAGE_KEYS.activityCounts, {});
    current[ymd] = Math.min(240, (Number(current[ymd]) || 0) + Math.max(1, Math.round(delta)));
    writeConsentStorage(
      STORAGE_KEYS.activityCounts,
      JSON.stringify(current),
      "learningProgress"
    );
  } catch {
    // Non-blocking local activity ledger write
  }
}

let storageRevision = 0;
const listeners = new Set<() => void>();
let catalogChannel: BroadcastChannel | null = null;

function getCatalogBroadcast(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!catalogChannel) {
    catalogChannel = new BroadcastChannel("veyskill_catalog_sync");
    catalogChannel.onmessage = () => {
      storageRevision += 1;
      for (const listener of listeners) listener();
    };
  }
  return catalogChannel;
}

export function emitStorageChange(broadcastCatalog = false): void {
  storageRevision += 1;
  for (const listener of listeners) {
    listener();
  }
  if (broadcastCatalog) {
    try {
      getCatalogBroadcast()?.postMessage({ at: Date.now() });
    } catch {
      // Non-blocking cross-tab signal
    }
  }
}

export function getStorageRevision(): number {
  return storageRevision;
}

export function subscribeStorage(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== "undefined") {
    getCatalogBroadcast();
    const onNativeStorage = () => {
      storageRevision += 1;
      listener();
    };
    window.addEventListener("storage", onNativeStorage);
    window.addEventListener(CONSENT_CHANGED_EVENT, onNativeStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onNativeStorage);
      window.removeEventListener(CONSENT_CHANGED_EVENT, onNativeStorage);
    };
  }
  return () => {
    listeners.delete(listener);
  };
}

function safeBrowserWindow(): boolean {
  return typeof window !== "undefined";
}

function readJson<T>(key: string, fallback: T): T {
  if (!safeBrowserWindow()) return fallback;
  try {
    const raw = readConsentStorage(key, "learningProgress");
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (!safeBrowserWindow()) return;
  try {
    writeConsentStorage(key, JSON.stringify(value), "learningProgress");
    emitStorageChange();
  } catch {
    // Ignore storage quota / private-mode write failures
  }
}

export function getLearnerName(): string {
  if (!safeBrowserWindow()) return "Open Scholar";
  const stored = readConsentStorage(STORAGE_KEYS.learnerName, "learningProgress");
  return stored && stored.trim().length > 0 ? stored.trim() : "Open Scholar";
}

export function setLearnerName(name: string): void {
  if (!safeBrowserWindow()) return;
  const clean = name.trim();
  if (clean.length > 0) {
    writeConsentStorage(STORAGE_KEYS.learnerName, clean, "learningProgress");
    emitStorageChange();
  }
}

export function getCustomCourses(): Course[] {
  return readJson<Course[]>(STORAGE_KEYS.customCourses, []);
}

export function saveCustomCourse(course: Course): void {
  const sanitized = sanitizeCourseMediaUrls(course);
  const existing = getCustomCourses().filter((item) => item.slug !== sanitized.slug);
  if (safeBrowserWindow()) {
    try {
      writeConsentStorage(
        STORAGE_KEYS.customCourses,
        JSON.stringify(sanitizeCoursesForCache([sanitized, ...existing])),
        "learningProgress"
      );
      emitStorageChange(true);
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function deleteCustomCourse(slug: string): void {
  const existing = getCustomCourses().filter((item) => item.slug !== slug);
  if (safeBrowserWindow()) {
    try {
      writeConsentStorage(
        STORAGE_KEYS.customCourses,
        JSON.stringify(sanitizeCoursesForCache(existing)),
        "learningProgress"
      );
      emitStorageChange(true);
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function updateCustomCourse(slug: string, patch: Partial<Course>): void {
  const current = getCustomCourses();
  const next = sanitizeCoursesForCache(
    current.map((item) => (item.slug === slug ? { ...item, ...patch } : item))
  );
  if (safeBrowserWindow()) {
    try {
      writeConsentStorage(
        STORAGE_KEYS.customCourses,
        JSON.stringify(next),
        "learningProgress"
      );
      emitStorageChange(true);
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function mergeCloudCreatedCourses(cloudCourses: Course[]): void {
  if (!safeBrowserWindow() || !Array.isArray(cloudCourses)) return;
  const local = getCustomCourses();
  const mergedMap = new Map<string, Course>();
  for (const c of local) {
    if (c?.slug) mergedMap.set(c.slug, sanitizeCourseMediaUrls(c));
  }
  for (const c of cloudCourses) {
    if (c?.slug && c.status !== "deleted") {
      const prev = mergedMap.get(c.slug);
      mergedMap.set(c.slug, sanitizeCourseMediaUrls(prev ? { ...prev, ...c } : c));
    }
  }
  try {
    writeConsentStorage(
      STORAGE_KEYS.customCourses,
      JSON.stringify(Array.from(mergedMap.values())),
      "learningProgress"
    );
    emitStorageChange(false);
  } catch {
    // Ignore storage quota errors
  }
}

export function getAllAvailableCourses(): Course[] {
  return [...getCustomCourses(), ...CURATED_COURSES];
}

export function findCourseBySlug(slug: string): Course | undefined {
  return getAllAvailableCourses().find((course) => course.slug === slug);
}

export function getAllProgressMap(): Record<string, CourseProgress> {
  return readJson<Record<string, CourseProgress>>(STORAGE_KEYS.progressMap, {});
}

export function getCourseProgress(slug: string): CourseProgress {
  const map = getAllProgressMap();
  return (
    map[slug] ?? {
      completedLessonIds: [],
      quizScores: {},
      notesByLesson: {},
      updatedAt: new Date().toISOString(),
    }
  );
}

export function saveCourseProgress(slug: string, progress: CourseProgress): CourseProgress {
  const map = getAllProgressMap();
  const next: CourseProgress = {
    ...progress,
    updatedAt: new Date().toISOString(),
  };
  map[slug] = next;
  writeJson(STORAGE_KEYS.progressMap, map);
  return next;
}

export function setLastVisitedLesson(slug: string, lessonId: string): CourseProgress {
  const current = getCourseProgress(slug);
  if (current.lastLessonId === lessonId) return current;
  return saveCourseProgress(slug, { ...current, lastLessonId: lessonId });
}

export function toggleLessonCompleted(
  slug: string,
  lessonId: string,
  forceComplete?: boolean
): CourseProgress {
  const current = getCourseProgress(slug);
  const exists = current.completedLessonIds.includes(lessonId);
  const shouldBeDone = forceComplete ?? !exists;
  const completedLessonIds = shouldBeDone
    ? exists
      ? current.completedLessonIds
      : [...current.completedLessonIds, lessonId]
    : current.completedLessonIds.filter((id) => id !== lessonId);
  if (shouldBeDone && !exists) {
    bumpLocalActivityCount(1);
  }
  return saveCourseProgress(slug, { ...current, completedLessonIds, lastLessonId: lessonId });
}

export function recordLessonQuizScore(
  slug: string,
  lessonId: string,
  scorePercent: number
): CourseProgress {
  const current = getCourseProgress(slug);
  const prevBest = current.quizScores[lessonId] ?? 0;
  const bestScore = Math.max(prevBest, Math.round(scorePercent));
  const completedLessonIds =
    bestScore >= 70 && !current.completedLessonIds.includes(lessonId)
      ? [...current.completedLessonIds, lessonId]
      : current.completedLessonIds;
  if (bestScore >= 70 && prevBest < 70) {
    bumpLocalActivityCount(2);
  }

  return saveCourseProgress(slug, {
    ...current,
    completedLessonIds,
    quizScores: {
      ...current.quizScores,
      [lessonId]: bestScore,
    },
    lastLessonId: lessonId,
  });
}

export function getModuleAssessmentQuestions(mod: Course["modules"][number]): {
  question: Course["modules"][number]["lessons"][number]["quiz"][number];
  lessonId: string;
  lessonTitle: string;
}[] {
  const seen = new Set<string>();
  const collected: {
    question: Course["modules"][number]["lessons"][number]["quiz"][number];
    lessonId: string;
    lessonTitle: string;
  }[] = [];

  for (const lesson of mod.lessons) {
    for (const q of lesson.quiz ?? []) {
      const sig = q.prompt.trim().toLowerCase();
      if (seen.has(sig)) continue;
      seen.add(sig);
      collected.push({ question: q, lessonId: lesson.id, lessonTitle: lesson.title });
    }
  }
  return collected.slice(0, 8);
}

export function computeModuleStatus(
  mod: Course["modules"][number],
  progress: CourseProgress
): {
  totalLessons: number;
  completedLessons: number;
  allLessonsDone: boolean;
  bestScore: number | null;
  passed: boolean;
  questionCount: number;
} {
  const totalLessons = mod.lessons.length;
  const completedLessons = mod.lessons.filter((l) =>
    progress.completedLessonIds.includes(l.id)
  ).length;
  const allLessonsDone = totalLessons > 0 && completedLessons === totalLessons;
  const scores = mod.lessons
    .map((l) => progress.quizScores[l.id])
    .filter((s): s is number => typeof s === "number");
  const passedAll =
    totalLessons > 0 && mod.lessons.every((l) => (progress.quizScores[l.id] ?? 0) >= 70);
  const bestScore =
    scores.length === totalLessons && scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : scores.length > 0
      ? Math.max(...scores)
      : null;

  return {
    totalLessons,
    completedLessons,
    allLessonsDone,
    bestScore,
    passed: passedAll,
    questionCount: getModuleAssessmentQuestions(mod).length,
  };
}

export function recordModuleAssessmentScore(
  slug: string,
  mod: Course["modules"][number],
  scorePercent: number
): CourseProgress {
  const current = getCourseProgress(slug);
  const rounded = Math.round(scorePercent);
  const updatedQuizScores: Record<string, number> = { ...current.quizScores };
  const completedSet = new Set(current.completedLessonIds);

  for (const lesson of mod.lessons) {
    updatedQuizScores[lesson.id] = Math.max(updatedQuizScores[lesson.id] ?? 0, rounded);
    if (rounded >= 70) {
      completedSet.add(lesson.id);
    }
  }

  if (rounded >= 70) {
    bumpLocalActivityCount(2);
  }

  return saveCourseProgress(slug, {
    ...current,
    completedLessonIds: Array.from(completedSet),
    quizScores: updatedQuizScores,
    lastLessonId: mod.lessons[mod.lessons.length - 1]?.id ?? current.lastLessonId,
  });
}

export function recordConceptDefense(
  slug: string,
  lessonId: string,
  defense: ConceptDefenseRecord
): CourseProgress {
  const current = getCourseProgress(slug);
  const completedLessonIds =
    defense.passed && !current.completedLessonIds.includes(lessonId)
      ? [...current.completedLessonIds, lessonId]
      : current.completedLessonIds;

  const prevScore = current.quizScores[lessonId] ?? 0;
  const boostedScore = defense.passed ? Math.max(prevScore, defense.score) : prevScore;

  return saveCourseProgress(slug, {
    ...current,
    completedLessonIds,
    quizScores: {
      ...current.quizScores,
      ...(boostedScore > 0 ? { [lessonId]: boostedScore } : {}),
    },
    defenseByLesson: {
      ...(current.defenseByLesson ?? {}),
      [lessonId]: defense,
    },
    lastLessonId: lessonId,
  });
}

export function mergeCloudProgressMap(
  cloudMap: Record<string, CourseProgress>
): Record<string, CourseProgress> {
  const localMap = getAllProgressMap();
  const merged: Record<string, CourseProgress> = { ...localMap };

  for (const [slug, cloud] of Object.entries(cloudMap)) {
    const local = merged[slug];
    if (!local) {
      merged[slug] = cloud;
      continue;
    }

    const completedSet = new Set([
      ...local.completedLessonIds,
      ...cloud.completedLessonIds,
    ]);
    const quizScores: Record<string, number> = { ...cloud.quizScores };
    for (const [lid, score] of Object.entries(local.quizScores)) {
      quizScores[lid] = Math.max(quizScores[lid] ?? 0, score);
    }

    const defenseByLesson = {
      ...(cloud.defenseByLesson ?? {}),
      ...(local.defenseByLesson ?? {}),
    };

    const notesByLesson = {
      ...cloud.notesByLesson,
      ...local.notesByLesson,
    };

    const latestTs =
      new Date(cloud.updatedAt).getTime() > new Date(local.updatedAt).getTime()
        ? cloud.updatedAt
        : local.updatedAt;

    merged[slug] = {
      completedLessonIds: Array.from(completedSet),
      quizScores,
      defenseByLesson,
      notesByLesson,
      lastLessonId: local.lastLessonId || cloud.lastLessonId,
      updatedAt: latestTs,
    };
  }

  writeJson(STORAGE_KEYS.progressMap, merged);
  return merged;
}

export function importCloudCourses(cloudCourses: Course[]): void {
  if (cloudCourses.length === 0) return;
  const local = getCustomCourses();
  const bySlug = new Map<string, Course>();
  for (const item of [...cloudCourses, ...local]) {
    if (!bySlug.has(item.slug)) {
      bySlug.set(item.slug, sanitizeCourseMediaUrls(item));
    }
  }
  writeJson(STORAGE_KEYS.customCourses, Array.from(bySlug.values()));
}

export function saveLessonNote(slug: string, lessonId: string, note: string): CourseProgress {
  const current = getCourseProgress(slug);
  return saveCourseProgress(slug, {
    ...current,
    notesByLesson: {
      ...current.notesByLesson,
      [lessonId]: note,
    },
  });
}

export function computeCourseCompletion(
  course: Course,
  progress: CourseProgress
): {
  totalLessons: number;
  completedLessons: number;
  passedQuizzes: number;
  averageQuizScore: number;
  percentComplete: number;
  eligibleForCertificate: boolean;
} {
  const lessons = course.modules.flatMap((m) => m.lessons);
  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((l) =>
    progress.completedLessonIds.includes(l.id)
  ).length;

  const scores = lessons
    .map((l) => progress.quizScores[l.id])
    .filter((s): s is number => typeof s === "number");

  const passedQuizzes = lessons.filter((l) => (progress.quizScores[l.id] ?? 0) >= 70).length;
  const averageQuizScore =
    scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  const percentComplete =
    totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);

  const eligibleForCertificate =
    totalLessons > 0 && passedQuizzes === totalLessons && completedLessons === totalLessons;

  return {
    totalLessons,
    completedLessons,
    passedQuizzes,
    averageQuizScore,
    percentComplete,
    eligibleForCertificate,
  };
}

export function getEarnedCertificates(): IssuedCertificate[] {
  return readJson<IssuedCertificate[]>(STORAGE_KEYS.certificates, []);
}

export function findCertificateById(certId: string): IssuedCertificate | undefined {
  const clean = certId.trim();
  return getEarnedCertificates().find((c) => c.certId === clean);
}

export function findCertificateByShortCode(code: string): IssuedCertificate | undefined {
  const clean = code.trim().toUpperCase();
  return getEarnedCertificates().find((c) => getCertificateShortCode(c) === clean);
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`.repeat(4);
}

export async function issueCourseCertificate(
  course: Course,
  learnerName: string,
  averageScore: number,
  options?: {
    assessmentMethod?: "checkpoints-plus-defense" | "checkpoints";
    ownerUid?: string;
    email?: string;
  }
): Promise<IssuedCertificate> {
  const cleanName = normalizeCertificateName(learnerName);
  if (isInvalidCertificateName(cleanName, options?.email)) {
    throw new Error("Please enter your real full name before issuing your certificate.");
  }

  // Immutable once issued for employer trust (returns existing certificate for this course)
  const existing = getEarnedCertificates().find((c) => c.courseSlug === course.slug);
  if (existing) {
    return existing;
  }

  const now = new Date();
  // Use Veyskill 2027 credential series prefix (matches live ledger rules VCR-2027 / VTM-2027 / VEY-2027)
  // while keeping issuedAt as the exact real calendar timestamp.
  const seriesYear = Math.max(2027, now.getFullYear());
  const issuedIso = now.toISOString();
  const cleanCertTitle = buildCourseCertificateTitle(course);

  const payload = `VEYSKILL|${course.slug}|${cleanName}|${Math.round(averageScore)}|${issuedIso}`;
  const sha256Hash = await sha256Hex(payload);
  const shortCode = generateShortCodeFromSeed(`${course.slug}|${cleanName}|${sha256Hash}`);
  const certId = `VEY-${seriesYear}-${shortCode}`;

  const cert: IssuedCertificate = {
    certId,
    shortCode,
    sha256Hash,
    courseSlug: course.slug,
    courseTitle: course.title,
    certificateTitle: cleanCertTitle,
    instructor: course.instructor,
    learnerName: cleanName,
    issuedAt: issuedIso,
    averageScore: Math.max(70, Math.min(100, Math.round(averageScore))),
    totalHours: course.durationHours,
    skills: course.skills.slice(0, 5),
    verifyPath: `/verify/${certId}`,
    assessmentMethod: options?.assessmentMethod ?? "checkpoints",
    ...(options?.ownerUid ? { ownerUid: options.ownerUid } : {}),
  };

  const next = [cert, ...getEarnedCertificates().filter((c) => c.courseSlug !== course.slug)];
  writeJson(STORAGE_KEYS.certificates, next);
  return cert;
}

export function saveAuthoritativeCertificate(cert: IssuedCertificate): void {
  const next = [cert, ...getEarnedCertificates().filter((c) => c.courseSlug !== cert.courseSlug)];
  writeJson(STORAGE_KEYS.certificates, next);
}
