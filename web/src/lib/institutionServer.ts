/**
 * Server-side institutional engine for Colleges, Universities, and Coaching Institutes.
 *
 * Uses privileged server Admin DB transactions and non-transactional 50/100-shard increments.
 * Fails closed when privileged server credentials are not configured.
 */
import crypto from "node:crypto";
import type { Query, QueryDocumentSnapshot } from "firebase-admin/firestore";
import { CURATED_COURSES } from "@/data/courses";
import {
  acquireDistributedLock,
  kvGetJson,
  kvSetJson,
  releaseDistributedLock,
  releaseSeatSlot,
  reserveSeatSlot,
} from "@/lib/capacityControl";
import { getAdminDb, getAdminRtdb } from "@/lib/firebaseAdmin";
import {
  COLLEGE_SHARD_COUNT,
  generateAffiliationCode,
  generateJoinCode,
  hashSecret,
  INSTITUTION_MAX_COURSES,
  memberDocIdForUid,
  OTP_MAX_ATTEMPTS,
  sha256EmailLock,
  shardIndexForKey,
  timingSafeHexMatch,
  UNIVERSITY_SHARD_COUNT,
  VERIFICATION_TTL_MS,
} from "@/lib/institutionValidation";
import { progressRepo } from "@/lib/repositories/progressRepo";
import {
  getCloudCourse,
  listCloudCourses,
  listCloudTeamMembers,
  listCloudTeamPathways,
} from "@/lib/serverFirestoreRest";
import { computeVerifiedCourseStats } from "@/lib/teamServer";
import type {
  ActiveAffiliationSummary,
  Course,
  CourseProgress,
  InstitutionCourseProgressItem,
  InstitutionCourseSummary,
  InstitutionMemberRecord,
  InstitutionRecord,
  InstitutionStatsSummary,
  UniversityCollegeMirror,
  UniversityLinkRequest,
  UserEnrollmentRecord,
  VeyskillUser,
} from "@/lib/types";

export interface JoinCodeDoc {
  joinCode: string;
  institutionId: string;
  type: InstitutionRecord["type"];
  active: boolean;
  createdAt: string;
  rotatedAt?: string;
}

export interface InstitutionVerificationDoc {
  verifId: string;
  institutionId: string;
  uid: string;
  officialEmail: string;
  emailLockKey: string;
  otpHash: string;
  tokenHash: string;
  attempts: number;
  consumed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface StudentOtpDoc {
  otpId: string;
  uid: string;
  email: string;
  institutionId: string;
  otpHash: string;
  attempts: number;
  consumed: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface StatsShardDoc {
  totalEnrolled?: number;
  totalLessonsCompleted?: number;
  courseCompletions?: number;
  certificatesIssued?: number;
  scoreSum?: number;
  scoreCount?: number;
  percentSum?: number;
  percentCount?: number;
  perCourse?: Record<
    string,
    {
      enrolled?: number;
      lessonsCompleted?: number;
      completions?: number;
      certificates?: number;
    }
  >;
  updatedAt?: string;
}

export interface InstitutionCatalogItem {
  slug: string;
  title: string;
  instructor: string;
  category: string;
  categoryLabel: string;
  level: string;
  language: string;
  durationHours: number;
  totalLessons: number;
  moduleCount: number;
  thumbnailUrl: string;
  primaryYoutubeId: string;
}

export function toInstitutionCatalogItem(course: Course): InstitutionCatalogItem {
  const totalLessons = (course.modules ?? []).reduce(
    (sum, mod) => sum + (mod.lessons?.length ?? 0),
    0
  );
  return {
    slug: course.slug,
    title: course.title,
    instructor: course.instructor,
    category: course.category,
    categoryLabel: course.categoryLabel,
    level: course.level,
    language: course.language || "English",
    durationHours: course.durationHours,
    totalLessons,
    moduleCount: (course.modules ?? []).length,
    thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
    primaryYoutubeId: course.primaryYoutubeId,
  };
}

/**
 * Lightweight SSR-ready course catalog for Institutions pickers.
 * Strips heavy lesson/transcript payloads so initial HTML stays ultra-fast.
 */
export async function getInstitutionCourseCatalog(): Promise<InstitutionCatalogItem[]> {
  let cloud: Course[] = [];
  try {
    cloud = await listCloudCourses();
  } catch {
    cloud = [];
  }

  const bySlug = new Map<string, InstitutionCatalogItem>();
  for (const c of [...CURATED_COURSES, ...cloud]) {
    if (!c?.slug || bySlug.has(c.slug)) continue;
    if (c.status === "deleted") continue;
    if (c.eduGate?.verdict === "blocked") continue;
    if (c.certEligible === false) continue;
    bySlug.set(c.slug, toInstitutionCatalogItem(c));
  }
  return Array.from(bySlug.values());
}

export function toInstitutionCourseSummary(course: Course): InstitutionCourseSummary {
  const totalLessons = (course.modules ?? []).reduce(
    (sum, mod) => sum + (mod.lessons?.length ?? 0),
    0
  );
  return {
    slug: course.slug,
    title: course.title,
    instructor: course.instructor,
    categoryLabel: course.categoryLabel,
    durationHours: course.durationHours,
    thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
    primaryYoutubeId: course.primaryYoutubeId,
    creatorAvatarUrl: course.creatorAvatarUrl,
    creatorHandle: course.creatorHandle,
    creatorProfiles: course.creatorProfiles,
    totalLessons,
  };
}

export async function resolveVerifiedInstitutionCourses(
  slugs: string[]
): Promise<Course[]> {
  const unique = Array.from(
    new Set(slugs.map((s) => s.trim()).filter((s) => s.length >= 2))
  ).slice(0, INSTITUTION_MAX_COURSES);

  const resolved = await Promise.all(
    unique.map(async (slug) => {
      const curated = CURATED_COURSES.find((c) => c.slug === slug);
      if (curated) return curated;
      const cloud = await getCloudCourse(slug);
      if (
        cloud &&
        cloud.status !== "deleted" &&
        cloud.eduGate?.verdict !== "blocked" &&
        cloud.certEligible !== false
      ) {
        return cloud;
      }
      return null;
    })
  );
  return resolved.filter((c): c is Course => Boolean(c));
}

// ---------- Low-level single/collection helpers (Admin DB only, zero REST fallback) ----------

async function readDoc<T>(col: string, id: string): Promise<T | null> {
  const db = await getAdminDb();
  if (!db) return null;
  try {
    const snap = await db.collection(col).doc(id).get();
    return snap.exists ? (snap.data() as T) : null;
  } catch {
    return null;
  }
}

async function writeDoc(col: string, id: string, data: Record<string, unknown>): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) {
    console.error(`[veyskill] writeDoc rejected for ${col}/${id}: privileged storage client unavailable.`);
    return false;
  }
  try {
    await db.collection(col).doc(id).set(data);
    return true;
  } catch (err) {
    console.error(`[veyskill] writeDoc failed for ${col}/${id}:`, err);
    return false;
  }
}

async function patchDoc(
  col: string,
  id: string,
  fields: Record<string, unknown>
): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    await db.collection(col).doc(id).set(fields, { merge: true });
    return true;
  } catch (err) {
    console.error(`[veyskill] patchDoc failed for ${col}/${id}:`, err);
    return false;
  }
}

async function deleteDoc(col: string, id: string): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    await db.collection(col).doc(id).delete();
    return true;
  } catch (err) {
    console.error(`[veyskill] deleteDoc failed for ${col}/${id}:`, err);
    return false;
  }
}

async function readSubDoc<T>(
  col: string,
  id: string,
  sub: string,
  subId: string
): Promise<T | null> {
  const db = await getAdminDb();
  if (!db) return null;
  try {
    const snap = await db.collection(col).doc(id).collection(sub).doc(subId).get();
    return snap.exists ? (snap.data() as T) : null;
  } catch {
    return null;
  }
}

async function writeSubDoc(
  col: string,
  id: string,
  sub: string,
  subId: string,
  data: Record<string, unknown>
): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    await db.collection(col).doc(id).collection(sub).doc(subId).set(data);
    return true;
  } catch (err) {
    console.error(`[veyskill] writeSubDoc failed for ${col}/${id}/${sub}/${subId}:`, err);
    return false;
  }
}

async function listSubDocs<T>(
  col: string,
  id: string,
  sub: string,
  limit?: number,
  whereEq?: { field: string; value: unknown }
): Promise<T[]> {
  const db = await getAdminDb();
  if (!db) return [];

  const results: T[] = [];
  const hasExplicitLimit = typeof limit === "number" && limit > 0;
  const maxTotal = hasExplicitLimit ? limit : 10_000;
  const batchSize = Math.min(500, maxTotal);

  try {
    let baseQuery: Query = db.collection(col).doc(id).collection(sub);
    if (whereEq) {
      baseQuery = baseQuery.where(whereEq.field, "==", whereEq.value);
    }

    let lastDoc: QueryDocumentSnapshot | null = null;
    while (results.length < maxTotal) {
      const remaining = maxTotal - results.length;
      const pageLimit = Math.min(batchSize, remaining);
      let q: Query = baseQuery.limit(pageLimit);
      if (lastDoc) {
        q = q.startAfter(lastDoc);
      }
      const snap = await q.get();
      if (snap.empty) break;
      for (const doc of snap.docs) {
        results.push(doc.data() as T);
      }
      if (snap.docs.length < pageLimit) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
    return results;
  } catch {
    return results;
  }
}

async function deleteSubDoc(col: string, id: string, sub: string, subId: string): Promise<void> {
  const db = await getAdminDb();
  if (!db) return;
  try {
    await db.collection(col).doc(id).collection(sub).doc(subId).delete();
  } catch (err) {
    console.error(`[veyskill] deleteSubDoc failed for ${col}/${id}/${sub}/${subId}:`, err);
  }
}

export async function deleteInstitutionDraft(
  institutionId: string,
  verifId?: string
): Promise<void> {
  await Promise.all([
    deleteDoc("institutions", institutionId),
    verifId ? deleteDoc("institution_verifications", verifId) : Promise.resolve(true),
  ]);
}

// ---------- Institution CRUD ----------

export function buildInstitutionId(type: InstitutionRecord["type"], name: string): string {
  const prefix = type === "university" ? "uni" : type === "coaching" ? "coach" : "inst";
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  return `${prefix}-${slug || "org"}-${crypto.randomBytes(3).toString("hex")}`;
}

export async function getInstitution(institutionId: string): Promise<InstitutionRecord | null> {
  if (!institutionId || !/^[a-z0-9_-]{4,80}$/.test(institutionId)) return null;
  const cacheKey = `inst:${institutionId}`;
  const cached = await kvGetJson<InstitutionRecord>(cacheKey);
  if (cached) return cached;
  const doc = await readDoc<InstitutionRecord>("institutions", institutionId);
  if (doc) {
    await kvSetJson(cacheKey, doc, 15);
  }
  return doc;
}

export async function getInstitutionFresh(
  institutionId: string
): Promise<InstitutionRecord | null> {
  if (!institutionId || !/^[a-z0-9_-]{4,80}$/.test(institutionId)) return null;
  return readDoc<InstitutionRecord>("institutions", institutionId);
}

export async function saveInstitution(record: InstitutionRecord): Promise<boolean> {
  const ok = await writeDoc(
    "institutions",
    record.institutionId,
    record as unknown as Record<string, unknown>
  );
  if (ok) {
    await kvSetJson(`inst:${record.institutionId}`, record, 15);
  }
  return ok;
}

export async function patchInstitution(
  institutionId: string,
  fields: Partial<InstitutionRecord>
): Promise<boolean> {
  const ok = await patchDoc("institutions", institutionId, {
    ...fields,
    updatedAt: new Date().toISOString(),
  });
  if (ok) {
    const fresh = await readDoc<InstitutionRecord>("institutions", institutionId);
    if (fresh) await kvSetJson(`inst:${institutionId}`, fresh, 15);
  }
  return ok;
}

export async function getEmailLock(email: string): Promise<{
  emailHash: string;
  institutionId: string;
  lockedAt: string;
} | null> {
  const hash = sha256EmailLock(email);
  return readDoc("email_locks", hash);
}

export async function getJoinCodeDoc(joinCode: string): Promise<JoinCodeDoc | null> {
  const clean = joinCode.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(clean)) return null;
  return readDoc<JoinCodeDoc>("join_codes", clean);
}

export async function createInstitutionVerificationRecord(args: {
  institutionId: string;
  uid: string;
  officialEmail: string;
  otpCode: string;
  rawToken: string;
}): Promise<InstitutionVerificationDoc | null> {
  const nowMs = Date.now();
  const verif: InstitutionVerificationDoc = {
    verifId: `vf_${crypto.randomBytes(12).toString("hex")}`,
    institutionId: args.institutionId,
    uid: args.uid,
    officialEmail: args.officialEmail.trim().toLowerCase(),
    emailLockKey: sha256EmailLock(args.officialEmail),
    otpHash: hashSecret(`inst_otp:${args.institutionId}:${args.otpCode}`),
    tokenHash: hashSecret(`inst_tok:${args.rawToken}`),
    attempts: 0,
    consumed: false,
    expiresAt: new Date(nowMs + VERIFICATION_TTL_MS).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
  };
  const saved = await writeDoc(
    "institution_verifications",
    verif.verifId,
    verif as unknown as Record<string, unknown>
  );
  return saved ? verif : null;
}

export async function getVerificationDoc(
  verifId: string
): Promise<InstitutionVerificationDoc | null> {
  if (!/^vf_[a-f0-9]{24}$/.test(verifId)) return null;
  return readDoc<InstitutionVerificationDoc>("institution_verifications", verifId);
}

async function commitInstitutionActivation(args: {
  inst: InstitutionRecord;
  emailLockKey: string;
  verifId?: string;
  createFreshInstitution?: boolean;
}): Promise<
  | { ok: true; institution: InstitutionRecord }
  | { ok: false; status: number; code: string; error: string }
> {
  const { inst, emailLockKey, verifId, createFreshInstitution } = args;
  const nowIso = new Date().toISOString();
  const db = await getAdminDb();
  if (!db) {
    return {
      ok: false,
      status: 503,
      code: "STORAGE_UNAVAILABLE",
      error: "Could not save your institution workspace right now. Please try again shortly.",
    };
  }

  // Check duplicate email lock before claiming
  const existingLock = await readDoc<{ institutionId: string }>("email_locks", emailLockKey);
  if (existingLock && existingLock.institutionId !== inst.institutionId) {
    return {
      ok: false,
      status: 409,
      code: "EMAIL_ALREADY_REGISTERED",
      error: "This official email is already linked to another active institution.",
    };
  }

  let finalJoinCode = inst.joinCode || generateJoinCode(inst.type === "university" ? "UNI" : "VEY");
  const activeInstPayload: InstitutionRecord = {
    ...inst,
    status: "active",
    joinCode: finalJoinCode,
    verifiedAt: nowIso,
    updatedAt: nowIso,
  };

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await db.runTransaction(async (tx) => {
        const lockRef = db.collection("email_locks").doc(emailLockKey);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists && lockSnap.data()?.institutionId !== inst.institutionId) {
          throw new Error("EMAIL_LOCK_CONFLICT");
        }

        const codeRef = db.collection("join_codes").doc(finalJoinCode);
        const codeSnap = await tx.get(codeRef);
        if (codeSnap.exists && codeSnap.data()?.institutionId !== inst.institutionId) {
          throw new Error("JOIN_CODE_COLLISION");
        }

        const instRef = db.collection("institutions").doc(inst.institutionId);
        const memberDocId = memberDocIdForUid(inst.coordinatorUid);
        const memberRef = instRef.collection("members").doc(memberDocId);
        const enrollRef = db
          .collection("users")
          .doc(inst.coordinatorUid)
          .collection("enrollments")
          .doc(inst.institutionId);

        tx.set(lockRef, {
          emailHash: emailLockKey,
          institutionId: inst.institutionId,
          lockedAt: nowIso,
        });
        tx.set(codeRef, {
          joinCode: finalJoinCode,
          institutionId: inst.institutionId,
          type: inst.type,
          active: true,
          createdAt: nowIso,
        });
        if (verifId) {
          tx.update(db.collection("institution_verifications").doc(verifId), {
            consumed: true,
          });
        }
        if (createFreshInstitution) {
          tx.set(instRef, { ...activeInstPayload, joinCode: finalJoinCode });
        } else {
          tx.set(
            instRef,
            {
              status: "active",
              joinCode: finalJoinCode,
              verifiedAt: nowIso,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        }
        tx.set(memberRef, {
          memberDocId,
          uid: inst.coordinatorUid,
          role: "admin",
          name: inst.coordinatorName,
          email: inst.officialEmail,
          emailVerified: true,
          enrolledCourseSlugs: inst.courseSlugs,
          courseProgress: {},
          completedCoursesCount: 0,
          completedLessonsTotal: 0,
          totalLessonsAssigned: 0,
          percentComplete: 0,
          averageQuizScore: null,
          certificatesCount: 0,
          removed: false,
          joinedAt: nowIso,
          lastActiveAt: nowIso,
        });
        tx.set(enrollRef, {
          institutionId: inst.institutionId,
          type: inst.type,
          name: inst.name,
          role: "admin",
          ...(inst.parentUniversityId
            ? {
                parentUniversityId: inst.parentUniversityId,
                parentUniversityName: inst.parentUniversityName,
              }
            : {}),
          verificationBadge: inst.verificationBadge,
          removed: false,
          joinedAt: nowIso,
          updatedAt: nowIso,
        });
      });
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "EMAIL_LOCK_CONFLICT") {
        return {
          ok: false,
          status: 409,
          code: "EMAIL_ALREADY_REGISTERED",
          error: "This official email is already registered to an active institution.",
        };
      }
      if (msg === "JOIN_CODE_COLLISION") {
        finalJoinCode = generateJoinCode(inst.type === "university" ? "UNI" : "VEY");
        continue;
      }
      console.error("[veyskill] Institution activation transaction failed:", err);
      return {
        ok: false,
        status: 503,
        code: "STORAGE_UNAVAILABLE",
        error: "Could not save your institution workspace right now. Please try again shortly.",
      };
    }
  }

  const activeInst: InstitutionRecord = {
    ...inst,
    status: "active",
    joinCode: finalJoinCode,
    verifiedAt: nowIso,
    updatedAt: nowIso,
  };
  await kvSetJson(`inst:${activeInst.institutionId}`, activeInst, 15);

  if (activeInst.parentUniversityId) {
    await syncCollegeMirrorToUniversity(activeInst.parentUniversityId, activeInst.institutionId);
  }

  return { ok: true, institution: activeInst };
}

export async function activateInstitutionDirectly(
  inst: InstitutionRecord
): Promise<
  | { ok: true; institution: InstitutionRecord }
  | { ok: false; status: number; code: string; error: string }
> {
  return commitInstitutionActivation({
    inst,
    emailLockKey: sha256EmailLock(inst.officialEmail),
    createFreshInstitution: true,
  });
}

export async function verifyAndActivateInstitution(args: {
  verifId: string;
  otpCode?: string;
  rawToken?: string;
  sessionUser: VeyskillUser | null;
}): Promise<
  | { ok: true; institution: InstitutionRecord; requiresSignInForDashboard: boolean }
  | { ok: false; status: number; code: string; error: string }
> {
  const verif = await getVerificationDoc(args.verifId);
  if (!verif) {
    return { ok: false, status: 404, code: "NOT_FOUND", error: "Verification record not found." };
  }
  if (verif.consumed) {
    const inst = await getInstitutionFresh(verif.institutionId);
    if (inst?.status === "active") {
      return {
        ok: true,
        institution: inst,
        requiresSignInForDashboard: !args.sessionUser || args.sessionUser.uid !== inst.coordinatorUid,
      };
    }
    return { ok: false, status: 409, code: "ALREADY_USED", error: "This verification link was already used." };
  }
  if (Date.now() > Date.parse(verif.expiresAt)) {
    return {
      ok: false,
      status: 410,
      code: "EXPIRED",
      error: "This verification code expired. Request a fresh code from onboarding.",
    };
  }
  if (verif.attempts >= OTP_MAX_ATTEMPTS) {
    return {
      ok: false,
      status: 429,
      code: "LOCKED",
      error: "Too many failed attempts. Please request a new verification email.",
    };
  }

  let matched = false;
  if (args.rawToken) {
    const expected = hashSecret(`inst_tok:${args.rawToken.trim()}`);
    matched = timingSafeHexMatch(expected, verif.tokenHash);
  } else if (args.otpCode) {
    if (!args.sessionUser || args.sessionUser.uid !== verif.uid) {
      return {
        ok: false,
        status: 401,
        code: "AUTH_REQUIRED",
        error: "Please sign in with the account that started onboarding to enter the 6-digit code.",
      };
    }
    const expected = hashSecret(`inst_otp:${verif.institutionId}:${args.otpCode.trim()}`);
    matched = timingSafeHexMatch(expected, verif.otpHash);
  } else {
    return {
      ok: false,
      status: 400,
      code: "MISSING_PROOF",
      error: "Enter the 6-digit verification code or confirm via your emailed link.",
    };
  }

  if (!matched) {
    await patchDoc("institution_verifications", verif.verifId, {
      attempts: verif.attempts + 1,
    });
    return {
      ok: false,
      status: 400,
      code: "INVALID_CODE",
      error: "Invalid verification code. Please check your inbox and try again.",
    };
  }

  const inst = await getInstitutionFresh(verif.institutionId);
  if (!inst) {
    return { ok: false, status: 404, code: "INST_NOT_FOUND", error: "Institution draft not found." };
  }

  const committed = await commitInstitutionActivation({
    inst,
    emailLockKey: verif.emailLockKey,
    verifId: verif.verifId,
    createFreshInstitution: false,
  });
  if (!committed.ok) return committed;

  return {
    ok: true,
    institution: committed.institution,
    requiresSignInForDashboard:
      !args.sessionUser || args.sessionUser.uid !== committed.institution.coordinatorUid,
  };
}

// ---------- Non-transactional 50/100 Sharded Stats ----------

export async function incrementInstitutionShard(args: {
  institutionId: string;
  isUniversity: boolean;
  routingKey: string;
  totalEnrolledDelta?: number;
  lessonsDelta?: number;
  completionsDelta?: number;
  certificatesDelta?: number;
  courseSlug?: string;
  courseEnrolledDelta?: number;
  courseLessonsDelta?: number;
  courseCompletionsDelta?: number;
  courseCertsDelta?: number;
}): Promise<void> {
  const db = await getAdminDb();
  if (!db) return;

  const shardCount = args.isUniversity ? UNIVERSITY_SHARD_COUNT : COLLEGE_SHARD_COUNT;
  const idx = shardIndexForKey(args.routingKey, shardCount);
  const shardId = `shard_${idx}`;
  const nowIso = new Date().toISOString();

  const { FieldValue } = await import("firebase-admin/firestore");
  const update: Record<string, unknown> = { updatedAt: nowIso };
  if (args.totalEnrolledDelta) {
    update.totalEnrolled = FieldValue.increment(args.totalEnrolledDelta);
  }
  if (args.lessonsDelta) {
    update.totalLessonsCompleted = FieldValue.increment(args.lessonsDelta);
  }
  if (args.completionsDelta) {
    update.courseCompletions = FieldValue.increment(args.completionsDelta);
  }
  if (args.certificatesDelta) {
    update.certificatesIssued = FieldValue.increment(args.certificatesDelta);
  }
  if (args.courseSlug) {
    const safe = args.courseSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
    if (args.courseEnrolledDelta) {
      update[`perCourse.${safe}.enrolled`] = FieldValue.increment(args.courseEnrolledDelta);
    }
    if (args.courseLessonsDelta) {
      update[`perCourse.${safe}.lessonsCompleted`] = FieldValue.increment(
        args.courseLessonsDelta
      );
    }
    if (args.courseCompletionsDelta) {
      update[`perCourse.${safe}.completions`] = FieldValue.increment(
        args.courseCompletionsDelta
      );
    }
    if (args.courseCertsDelta) {
      update[`perCourse.${safe}.certificates`] = FieldValue.increment(args.courseCertsDelta);
    }
  }
  await db
    .collection("institutions")
    .doc(args.institutionId)
    .collection("stats")
    .doc(shardId)
    .set(update, { merge: true });
}

export async function getInstitutionStatsSummary(
  institutionId: string,
  members?: InstitutionMemberRecord[]
): Promise<InstitutionStatsSummary> {
  const shards = await listSubDocs<StatsShardDoc>("institutions", institutionId, "stats", 200);
  let totalEnrolled = 0;
  let totalLessonsCompleted = 0;
  let courseCompletions = 0;
  let certificatesIssued = 0;
  const perCourse: InstitutionStatsSummary["perCourse"] = {};

  for (const s of shards) {
    totalEnrolled += s.totalEnrolled ?? 0;
    totalLessonsCompleted += s.totalLessonsCompleted ?? 0;
    courseCompletions += s.courseCompletions ?? 0;
    certificatesIssued += s.certificatesIssued ?? 0;
    for (const [slug, item] of Object.entries(s.perCourse ?? {})) {
      const cur = perCourse[slug] ?? {
        enrolled: 0,
        lessonsCompleted: 0,
        completions: 0,
        certificates: 0,
      };
      cur.enrolled += item?.enrolled ?? 0;
      cur.lessonsCompleted += item?.lessonsCompleted ?? 0;
      cur.completions += item?.completions ?? 0;
      cur.certificates += item?.certificates ?? 0;
      perCourse[slug] = cur;
    }
  }

  let activeLast7d = 0;
  let avgPercentComplete = 0;
  let avgQuizScore = 0;
  if (members) {
    const studentMembers = members.filter((m) => !m.removed && m.role === "student");
    if (studentMembers.length > 0) {
      totalEnrolled = Math.max(totalEnrolled, studentMembers.length);
      const sevenDaysAgo = Date.now() - 7 * 86400_000;
      activeLast7d = studentMembers.filter(
        (m) => Date.parse(m.lastActiveAt || "") >= sevenDaysAgo
      ).length;
      avgPercentComplete = Math.round(
        studentMembers.reduce((sum, m) => sum + (m.percentComplete ?? 0), 0) /
          studentMembers.length
      );
      const scored = studentMembers.filter(
        (m) => m.averageQuizScore != null && Number.isFinite(Number(m.averageQuizScore))
      );
      avgQuizScore =
        scored.length > 0
          ? Math.round(
              scored.reduce((sum, m) => sum + Number(m.averageQuizScore), 0) / scored.length
            )
          : 0;
      totalLessonsCompleted = Math.max(
        totalLessonsCompleted,
        studentMembers.reduce((sum, m) => sum + (m.completedLessonsTotal ?? 0), 0)
      );
      courseCompletions = Math.max(
        courseCompletions,
        studentMembers.reduce((sum, m) => sum + (m.completedCoursesCount ?? 0), 0)
      );
      certificatesIssued = Math.max(
        certificatesIssued,
        studentMembers.reduce((sum, m) => sum + (m.certificatesCount ?? 0), 0)
      );

      // Reconcile perCourse shards with actual active student members
      const memberPerCourse: InstitutionStatsSummary["perCourse"] = {};
      for (const m of studentMembers) {
        const coveredSlugs = new Set<string>([
          ...(m.enrolledCourseSlugs ?? []),
          ...Object.keys(m.courseProgress ?? {}),
        ]);
        for (const rawSlug of coveredSlugs) {
          const safe = rawSlug.replace(/[^a-zA-Z0-9_-]/g, "_");
          const cp = m.courseProgress?.[rawSlug] ?? m.courseProgress?.[safe];
          const cur = memberPerCourse[safe] ?? {
            enrolled: 0,
            lessonsCompleted: 0,
            completions: 0,
            certificates: 0,
          };
          cur.enrolled += 1;
          cur.lessonsCompleted += cp?.completedLessons ?? 0;
          cur.completions += cp?.completed ? 1 : 0;
          cur.certificates += cp?.certId ? 1 : 0;
          memberPerCourse[safe] = cur;
        }
      }
      for (const [slug, mCourse] of Object.entries(memberPerCourse)) {
        const existing = perCourse[slug] ?? {
          enrolled: 0,
          lessonsCompleted: 0,
          completions: 0,
          certificates: 0,
        };
        perCourse[slug] = {
          enrolled: Math.max(existing.enrolled, mCourse.enrolled),
          lessonsCompleted: Math.max(existing.lessonsCompleted, mCourse.lessonsCompleted),
          completions: Math.max(existing.completions, mCourse.completions),
          certificates: Math.max(existing.certificates, mCourse.certificates),
        };
      }
    }
  }

  return {
    totalEnrolled,
    activeLast7d,
    totalLessonsCompleted,
    courseCompletions,
    certificatesIssued,
    avgPercentComplete,
    avgQuizScore,
    perCourse,
    updatedAt: new Date().toISOString(),
  };
}

export async function publishInstitutionActivityPing(
  institutionId: string,
  parentUniversityId?: string
): Promise<void> {
  const rtdb = await getAdminRtdb();
  if (!rtdb) return;
  const nowIso = new Date().toISOString();
  await Promise.all([
    rtdb.ref(`institution_activity/${institutionId}`).set({ updatedAt: nowIso }),
    parentUniversityId
      ? rtdb.ref(`university_activity/${parentUniversityId}`).set({ updatedAt: nowIso })
      : Promise.resolve(),
  ]).catch(() => {});
}

// ---------- Members, Enrollments & Export Aggregation ----------

export async function listInstitutionMembers(
  institutionId: string,
  limit = 500,
  options?: { activeOnly?: boolean }
): Promise<InstitutionMemberRecord[]> {
  return listSubDocs<InstitutionMemberRecord>(
    "institutions",
    institutionId,
    "members",
    limit,
    options?.activeOnly ? { field: "removed", value: false } : undefined
  );
}

export async function listAllInstitutionMembers(
  institutionId: string,
  options?: { activeOnly?: boolean }
): Promise<InstitutionMemberRecord[]> {
  return listSubDocs<InstitutionMemberRecord>(
    "institutions",
    institutionId,
    "members",
    undefined,
    options?.activeOnly ? { field: "removed", value: false } : undefined
  );
}

export async function aggregateMemberTimeSpentSeconds(
  uid: string,
  courseSlugs?: string[]
): Promise<number> {
  const db = await getAdminDb();
  if (!db) return 0;
  const allowedSet =
    Array.isArray(courseSlugs) && courseSlugs.length > 0 ? new Set(courseSlugs) : null;
  let totalSeconds = 0;

  try {
    let lastDoc: QueryDocumentSnapshot | null = null;
    for (let page = 0; page < 20; page += 1) {
      let q: Query = db
        .collection("users")
        .doc(uid)
        .collection("quiz_attempts")
        .where("submitted", "==", true)
        .limit(500);
      if (lastDoc) q = q.startAfter(lastDoc);
      const snap = await q.get();
      if (snap.empty) break;
      for (const doc of snap.docs) {
        const data = doc.data() as { courseSlug?: string; timeSpentSeconds?: unknown };
        if (allowedSet && (!data.courseSlug || !allowedSet.has(data.courseSlug))) {
          continue;
        }
        const secs = Number(data.timeSpentSeconds);
        if (Number.isFinite(secs) && secs > 0) {
          totalSeconds += Math.round(secs);
        }
      }
      if (snap.docs.length < 500) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
  } catch {
    // Non-fatal aggregation fallback
  }

  return totalSeconds;
}

export async function exportInstitutionRoster(
  institutionId: string,
  courseSlugs?: string[]
): Promise<Array<InstitutionMemberRecord & { timeSpentSeconds: number }>> {
  const members = await listAllInstitutionMembers(institutionId, { activeOnly: true });
  const students = members
    .filter((m) => !m.removed && m.role === "student")
    .sort((a, b) => (b.percentComplete ?? 0) - (a.percentComplete ?? 0));

  const enriched: Array<InstitutionMemberRecord & { timeSpentSeconds: number }> = [];
  for (let i = 0; i < students.length; i += 20) {
    const wave = students.slice(i, i + 20);
    const waveRes = await Promise.all(
      wave.map(async (m) => ({
        ...m,
        timeSpentSeconds: await aggregateMemberTimeSpentSeconds(
          m.uid,
          courseSlugs ?? m.enrolledCourseSlugs
        ),
      }))
    );
    enriched.push(...waveRes);
  }
  return enriched;
}

export async function listUserEnrollments(uid: string): Promise<UserEnrollmentRecord[]> {
  return listSubDocs<UserEnrollmentRecord>("users", uid, "enrollments", 100);
}

export function buildMemberProgressSnapshot(
  assignedCourses: Course[],
  progressMap: Record<string, CourseProgress>,
  existingCertIds?: Record<string, string | undefined>
): {
  courseProgress: Record<string, InstitutionCourseProgressItem>;
  completedCoursesCount: number;
  completedLessonsTotal: number;
  totalLessonsAssigned: number;
  percentComplete: number;
  averageQuizScore: number;
  certificatesCount: number;
} {
  const nowIso = new Date().toISOString();
  const courseProgress: Record<string, InstitutionCourseProgressItem> = {};
  let completedCoursesCount = 0;
  let completedLessonsTotal = 0;
  let totalLessonsAssigned = 0;
  const quizScores: number[] = [];
  let certificatesCount = 0;

  for (const course of assignedCourses) {
    const stats = computeVerifiedCourseStats(course, progressMap[course.slug]);
    const percent =
      stats.totalLessons > 0
        ? Math.round((stats.completedLessons / stats.totalLessons) * 100)
        : 0;
    const certId = existingCertIds?.[course.slug];
    if (certId) certificatesCount += 1;
    if (stats.eligibleForCertificate) completedCoursesCount += 1;
    if (stats.attemptedQuizzes > 0) quizScores.push(stats.averageQuizScore);

    completedLessonsTotal += stats.completedLessons;
    totalLessonsAssigned += stats.totalLessons;

    courseProgress[course.slug] = {
      completedLessons: stats.completedLessons,
      totalLessons: stats.totalLessons,
      percentComplete: percent,
      passedQuizzes: stats.passedQuizzes,
      averageQuizScore:
        stats.attemptedQuizzes > 0
          ? stats.averageQuizScore
          : (null as unknown as number),
      completed: stats.eligibleForCertificate,
      ...(certId ? { certId } : {}),
      updatedAt: nowIso,
    };
  }

  return {
    courseProgress,
    completedCoursesCount,
    completedLessonsTotal,
    totalLessonsAssigned,
    percentComplete:
      totalLessonsAssigned > 0
        ? Math.round((completedLessonsTotal / totalLessonsAssigned) * 100)
        : 0,
    averageQuizScore:
      quizScores.length > 0
        ? Math.round(quizScores.reduce((a, b) => a + b, 0) / quizScores.length)
        : (null as unknown as number),
    certificatesCount,
  };
}

export async function rotateInstitutionJoinCode(
  institutionId: string
): Promise<string | null> {
  const inst = await getInstitutionFresh(institutionId);
  if (!inst) return null;
  const oldCode = inst.joinCode;
  const nextCode = generateJoinCode(inst.type === "university" ? "UNI" : "VEY");
  const nowIso = new Date().toISOString();

  await Promise.all([
    writeDoc("join_codes", nextCode, {
      joinCode: nextCode,
      institutionId,
      type: inst.type,
      active: true,
      createdAt: nowIso,
    }),
    oldCode
      ? patchDoc("join_codes", oldCode, { active: false, rotatedAt: nowIso })
      : Promise.resolve(true),
    patchInstitution(institutionId, { joinCode: nextCode }),
  ]);

  if (inst.parentUniversityId) {
    await syncCollegeMirrorToUniversity(inst.parentUniversityId, institutionId);
  }
  return nextCode;
}

// ---------- Atomic Student Join ----------

export async function joinInstitutionAtomic(args: {
  joinCode: string;
  user: VeyskillUser;
  emailVerifiedOverride?: boolean;
}): Promise<
  | {
      ok: true;
      alreadyEnrolled: boolean;
      institution: InstitutionRecord;
      member: InstitutionMemberRecord;
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const db = await getAdminDb();
  if (!db) {
    return {
      ok: false,
      status: 503,
      code: "STORAGE_UNAVAILABLE",
      error: "Could not complete enrollment right now. Please try again shortly.",
    };
  }

  const cleanCode = args.joinCode.trim().toUpperCase();
  const codeDoc = await getJoinCodeDoc(cleanCode);
  if (!codeDoc || !codeDoc.active) {
    return {
      ok: false,
      status: 404,
      code: "JOIN_CODE_INVALID",
      error: "This invite link is invalid or has been rotated by your coordinator.",
    };
  }

  const inst = await getInstitutionFresh(codeDoc.institutionId);
  if (!inst || inst.status !== "active") {
    return {
      ok: false,
      status: 404,
      code: "INSTITUTION_INACTIVE",
      error: "This institution workspace is not currently active.",
    };
  }
  if (inst.joinCode !== cleanCode) {
    return {
      ok: false,
      status: 409,
      code: "JOIN_CODE_ROTATED",
      error: "This join link was recently replaced. Ask your coordinator for the latest link.",
    };
  }

  const isVerified = Boolean(args.emailVerifiedOverride || args.user.emailVerified);
  if (inst.requireDomainMatchForStudents) {
    const emailDomain = args.user.email.trim().toLowerCase().split("@")[1] || "";
    if (emailDomain !== inst.officialDomain.toLowerCase()) {
      return {
        ok: false,
        status: 403,
        code: "DOMAIN_MISMATCH",
        error: `This institution requires a @${inst.officialDomain} student email address.`,
      };
    }
    if (!isVerified) {
      return {
        ok: false,
        status: 403,
        code: "EMAIL_OTP_REQUIRED",
        error: `Please verify ownership of ${args.user.email} with the 6-digit code we send to finish joining.`,
      };
    }
  }

  const memberDocId = memberDocIdForUid(args.user.uid);
  const existingMember = await readSubDoc<InstitutionMemberRecord>(
    "institutions",
    inst.institutionId,
    "members",
    memberDocId
  );
  if (existingMember && !existingMember.removed) {
    return {
      ok: true,
      alreadyEnrolled: true,
      institution: inst,
      member: existingMember,
    };
  }

  // Reserve seat slot atomically outside shard counter lock; query active-only members
  // so >5 removed members never skew active seat counting.
  const activeMembers = await listInstitutionMembers(inst.institutionId, inst.seatLimit + 5, {
    activeOnly: true,
  });
  const activeCount = activeMembers.filter((m) => !m.removed && m.role === "student").length;
  const reservation = await reserveSeatSlot(inst.institutionId, inst.seatLimit, activeCount);
  if (!reservation.reserved) {
    return {
      ok: false,
      status: 409,
      code: "SEAT_LIMIT_REACHED",
      error:
        "This cohort has reached its current student seat capacity. Ask your coordinator to expand seats.",
    };
  }

  const courses = await resolveVerifiedInstitutionCourses(inst.courseSlugs);
  const progressMap = await progressRepo.getAllCourseProgress(args.user.uid);
  const snap = buildMemberProgressSnapshot(courses, progressMap);
  const nowIso = new Date().toISOString();

  const member: InstitutionMemberRecord = {
    memberDocId,
    uid: args.user.uid,
    role: existingMember?.role === "admin" || inst.coordinatorUid === args.user.uid ? "admin" : "student",
    name: args.user.displayName?.trim() || "Veyskill Student",
    email: args.user.email,
    photoUrl: args.user.photoUrl,
    emailVerified: isVerified,
    enrolledCourseSlugs: inst.courseSlugs,
    ...snap,
    removed: false,
    joinedAt: existingMember?.joinedAt || nowIso,
    lastActiveAt: nowIso,
  };

  const enrollDoc: UserEnrollmentRecord = {
    institutionId: inst.institutionId,
    type: inst.type,
    name: inst.name,
    role: member.role,
    ...(inst.parentUniversityId
      ? {
          parentUniversityId: inst.parentUniversityId,
          parentUniversityName: inst.parentUniversityName,
        }
      : {}),
    verificationBadge: inst.verificationBadge,
    removed: false,
    joinedAt: member.joinedAt,
    updatedAt: nowIso,
  };

  try {
    await db.runTransaction(async (tx) => {
      const codeRef = db.collection("join_codes").doc(cleanCode);
      const freshCode = await tx.get(codeRef);
      if (!freshCode.exists || !freshCode.data()?.active) {
        throw new Error("JOIN_CODE_INACTIVE");
      }
      const instRef = db.collection("institutions").doc(inst.institutionId);
      const memRef = instRef.collection("members").doc(memberDocId);
      const enrRef = db
        .collection("users")
        .doc(args.user.uid)
        .collection("enrollments")
        .doc(inst.institutionId);

      tx.set(memRef, member);
      tx.set(enrRef, enrollDoc);
    });
  } catch (err) {
    await releaseSeatSlot(inst.institutionId);
    if (err instanceof Error && err.message === "JOIN_CODE_INACTIVE") {
      return {
        ok: false,
        status: 409,
        code: "JOIN_CODE_ROTATED",
        error: "This join link was rotated while you were joining. Please request the new link.",
      };
    }
    throw err;
  }

  // Emit non-transactional sharded counter increments (zero contention!)
  if (member.role === "student") {
    await Promise.all([
      incrementInstitutionShard({
        institutionId: inst.institutionId,
        isUniversity: false,
        routingKey: args.user.uid,
        totalEnrolledDelta: 1,
        lessonsDelta: member.completedLessonsTotal,
        completionsDelta: member.completedCoursesCount,
      }),
      inst.parentUniversityId
        ? incrementInstitutionShard({
            institutionId: inst.parentUniversityId,
            isUniversity: true,
            routingKey: `${inst.institutionId}:${args.user.uid}`,
            totalEnrolledDelta: 1,
            lessonsDelta: member.completedLessonsTotal,
            completionsDelta: member.completedCoursesCount,
          })
        : Promise.resolve(),
    ]);
  }

  void publishInstitutionActivityPing(inst.institutionId, inst.parentUniversityId);

  return { ok: true, alreadyEnrolled: false, institution: inst, member };
}

// ---------- Progress Propagation & Course Swap Reconciliation ----------

export async function propagateCourseProgressToInstitutions(args: {
  uid: string;
  courseSlug: string;
  prevProgress: CourseProgress | null;
  nextProgress: CourseProgress;
  certIdIssued?: string;
}): Promise<void> {
  const enrollments = await listUserEnrollments(args.uid);
  const active = enrollments.filter((e) => !e.removed);
  if (active.length === 0) return;

  const memberDocId = memberDocIdForUid(args.uid);
  const coursesCache = new Map<string, Course[]>();

  for (const enr of active) {
    const inst = await getInstitution(enr.institutionId);
    if (!inst || inst.status !== "active") continue;
    // Live courseSlugs check so PATCH course swaps never orphan existing students
    if (!inst.courseSlugs.includes(args.courseSlug)) continue;

    let assigned = coursesCache.get(inst.institutionId);
    if (!assigned) {
      assigned = await resolveVerifiedInstitutionCourses(inst.courseSlugs);
      coursesCache.set(inst.institutionId, assigned);
    }
    const targetCourse = assigned.find((c) => c.slug === args.courseSlug);
    if (!targetCourse) continue;

    const existingMember = await readSubDoc<InstitutionMemberRecord>(
      "institutions",
      inst.institutionId,
      "members",
      memberDocId
    );
    if (!existingMember || existingMember.removed) continue;

    const allProgress = await progressRepo.getAllCourseProgress(args.uid);
    allProgress[args.courseSlug] = args.nextProgress;

    const certIds: Record<string, string | undefined> = {};
    for (const [slug, item] of Object.entries(existingMember.courseProgress ?? {})) {
      if (item?.certId) certIds[slug] = item.certId;
    }
    const alreadyHadCertForCourse = Boolean(certIds[args.courseSlug]);
    if (args.certIdIssued) {
      certIds[args.courseSlug] = args.certIdIssued;
    }

    const prevCourseSnap = existingMember.courseProgress?.[args.courseSlug];
    const snap = buildMemberProgressSnapshot(assigned, allProgress, certIds);
    const nextCourseSnap = snap.courseProgress[args.courseSlug];

    const lessonsDelta = Math.max(
      0,
      (nextCourseSnap?.completedLessons ?? 0) - (prevCourseSnap?.completedLessons ?? 0)
    );
    const completionsDelta =
      nextCourseSnap?.completed && !prevCourseSnap?.completed ? 1 : 0;
    const certDelta = args.certIdIssued && !alreadyHadCertForCourse ? 1 : 0;

    await writeSubDoc("institutions", inst.institutionId, "members", memberDocId, {
      ...existingMember,
      enrolledCourseSlugs: inst.courseSlugs,
      ...snap,
      lastActiveAt: new Date().toISOString(),
    });

    if (
      existingMember.role === "student" &&
      (lessonsDelta > 0 || completionsDelta > 0 || certDelta > 0)
    ) {
      await Promise.all([
        incrementInstitutionShard({
          institutionId: inst.institutionId,
          isUniversity: false,
          routingKey: `${args.uid}:${Date.now()}`,
          lessonsDelta,
          completionsDelta,
          certificatesDelta: certDelta,
          courseSlug: args.courseSlug,
          courseLessonsDelta: lessonsDelta,
          courseCompletionsDelta: completionsDelta,
          courseCertsDelta: certDelta,
        }),
        inst.parentUniversityId
          ? incrementInstitutionShard({
              institutionId: inst.parentUniversityId,
              isUniversity: true,
              routingKey: `${inst.institutionId}:${args.uid}:${Date.now()}`,
              lessonsDelta,
              completionsDelta,
              certificatesDelta: certDelta,
              courseSlug: args.courseSlug,
              courseLessonsDelta: lessonsDelta,
              courseCompletionsDelta: completionsDelta,
              courseCertsDelta: certDelta,
            })
          : Promise.resolve(),
      ]);
      void publishInstitutionActivityPing(inst.institutionId, inst.parentUniversityId);
    }
  }
}

export async function recomputeMembersForCourseSwap(
  institutionId: string,
  nextCourseSlugs: string[]
): Promise<number> {
  const [courses, members] = await Promise.all([
    resolveVerifiedInstitutionCourses(nextCourseSlugs),
    listAllInstitutionMembers(institutionId, { activeOnly: true }),
  ]);
  let updated = 0;
  for (const m of members) {
    if (m.removed) continue;
    const progressMap = await progressRepo.getAllCourseProgress(m.uid);
    const certIds: Record<string, string | undefined> = {};
    for (const [slug, item] of Object.entries(m.courseProgress ?? {})) {
      if (item?.certId) certIds[slug] = item.certId;
    }
    const snap = buildMemberProgressSnapshot(courses, progressMap, certIds);
    await writeSubDoc("institutions", institutionId, "members", m.memberDocId, {
      ...m,
      enrolledCourseSlugs: nextCourseSlugs,
      ...snap,
    });
    updated += 1;
  }
  return updated;
}

// ---------- University Hierarchy & Single-Writer Leased Rollup Sync ----------

export async function syncCollegeMirrorToUniversity(
  universityId: string,
  collegeId: string
): Promise<UniversityCollegeMirror | null> {
  const lockKey = `uni_sync:${collegeId}`;
  const acquired = await acquireDistributedLock(lockKey, 20);
  if (!acquired) {
    return readSubDoc<UniversityCollegeMirror>(
      "institutions",
      universityId,
      "colleges",
      collegeId
    );
  }
  try {
    const college = await getInstitutionFresh(collegeId);
    if (!college || college.parentUniversityId !== universityId) return null;
    const members = await listAllInstitutionMembers(collegeId, { activeOnly: true });
    const stats = await getInstitutionStatsSummary(collegeId, members);
    const nowIso = new Date().toISOString();

    const mirror: UniversityCollegeMirror = {
      collegeId: college.institutionId,
      name: college.name,
      city: college.city,
      state: college.state,
      officialDomain: college.officialDomain,
      verificationBadge: college.verificationBadge,
      joinCode: college.joinCode,
      courseSlugs: college.courseSlugs,
      totalEnrolled: stats.totalEnrolled,
      totalLessonsCompleted: stats.totalLessonsCompleted,
      courseCompletions: stats.courseCompletions,
      certificatesIssued: stats.certificatesIssued,
      avgPercentComplete: stats.avgPercentComplete,
      avgQuizScore: stats.avgQuizScore,
      shareStudentContactsWithUniversity: college.shareStudentContactsWithUniversity,
      status: college.status,
      linkedAt: college.verifiedAt || college.createdAt,
      updatedAt: nowIso,
    };

    await writeSubDoc(
      "institutions",
      universityId,
      "colleges",
      collegeId,
      mirror as unknown as Record<string, unknown>
    );
    return mirror;
  } finally {
    await releaseDistributedLock(lockKey);
  }
}

export async function listUniversityColleges(
  universityId: string
): Promise<UniversityCollegeMirror[]> {
  return listSubDocs<UniversityCollegeMirror>("institutions", universityId, "colleges");
}

export async function exportUniversityRollup(
  universityId: string
): Promise<
  Array<{
    college: UniversityCollegeMirror;
    members: Array<InstitutionMemberRecord & { timeSpentSeconds: number }>;
  }>
> {
  const colleges = await listUniversityColleges(universityId);
  const out: Array<{
    college: UniversityCollegeMirror;
    members: Array<InstitutionMemberRecord & { timeSpentSeconds: number }>;
  }> = [];
  for (const college of colleges) {
    const members = await exportInstitutionRoster(college.collegeId, college.courseSlugs);
    out.push({ college, members });
  }
  return out;
}

export async function unlinkCollegeFromUniversity(
  universityId: string,
  collegeId: string
): Promise<void> {
  await Promise.all([
    deleteSubDoc("institutions", universityId, "colleges", collegeId),
    patchInstitution(collegeId, {
      parentUniversityId: undefined,
      parentUniversityName: undefined,
    }),
  ]);
  void publishInstitutionActivityPing(collegeId, universityId);
}

export async function createUniversityLinkRequest(args: {
  university: InstitutionRecord;
  targetEmail: string;
}): Promise<{ request: UniversityLinkRequest; affiliationCode: string }> {
  const cleanEmail = args.targetEmail.trim().toLowerCase();
  const affiliationCode = generateAffiliationCode();
  const nowMs = Date.now();
  const request: UniversityLinkRequest = {
    requestId: `ulr_${crypto.randomBytes(10).toString("hex")}`,
    universityId: args.university.institutionId,
    universityName: args.university.name,
    targetEmailHash: sha256EmailLock(cleanEmail),
    targetEmail: cleanEmail,
    affiliationCodeHash: hashSecret(`uni_aff:${affiliationCode}`),
    status: "pending",
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 7 * 86400_000).toISOString(),
  };
  await writeDoc(
    "university_link_requests",
    request.requestId,
    request as unknown as Record<string, unknown>
  );
  return { request, affiliationCode };
}

export async function findPendingLinkRequestByCode(
  affiliationCode: string,
  targetEmail?: string
): Promise<UniversityLinkRequest | null> {
  const expectedHash = hashSecret(`uni_aff:${affiliationCode.trim().toUpperCase()}`);
  const db = await getAdminDb();
  if (!db) return null;

  try {
    const snap = await db
      .collection("university_link_requests")
      .where("affiliationCodeHash", "==", expectedHash)
      .where("status", "==", "pending")
      .limit(5)
      .get();
    if (snap.empty) return null;

    const cleanTarget = targetEmail?.trim().toLowerCase();
    const expectedEmailHash = cleanTarget ? sha256EmailLock(cleanTarget) : null;

    for (const doc of snap.docs) {
      const req = doc.data() as UniversityLinkRequest;
      if (!timingSafeHexMatch(req.affiliationCodeHash, expectedHash)) continue;
      if (expectedEmailHash && !timingSafeHexMatch(req.targetEmailHash, expectedEmailHash)) {
        continue;
      }
      return req;
    }
    return null;
  } catch {
    return null;
  }
}

// ---------- Active Affiliations for Navbar Pill & Hover Popover ----------

export async function getActiveAffiliationsForUser(
  user: VeyskillUser
): Promise<ActiveAffiliationSummary[]> {
  const enrollments = (await listUserEnrollments(user.uid)).filter((e) => !e.removed);
  const memberDocId = memberDocIdForUid(user.uid);
  const out: ActiveAffiliationSummary[] = [];

  await Promise.all(
    enrollments.map(async (enr) => {
      const inst = await getInstitution(enr.institutionId);
      if (!inst || inst.status !== "active") return;
      const [member, courses] = await Promise.all([
        readSubDoc<InstitutionMemberRecord>(
          "institutions",
          inst.institutionId,
          "members",
          memberDocId
        ),
        inst.type === "university"
          ? Promise.resolve<Course[]>([])
          : resolveVerifiedInstitutionCourses(inst.courseSlugs),
      ]);
      if (member?.removed) return;

      out.push({
        id: inst.institutionId,
        kind: "institution",
        type: inst.type,
        name: inst.name,
        role: enr.role,
        verificationBadge: inst.verificationBadge,
        parentUniversityId: inst.parentUniversityId,
        parentUniversityName: inst.parentUniversityName,
        dashboardHref:
          inst.type === "university"
            ? `/university/${inst.institutionId}`
            : `/institution/${inst.institutionId}`,
        courses: courses.map((c) => {
          const prog = member?.courseProgress?.[c.slug];
          const totalLessons = (c.modules ?? []).reduce(
            (sum, m) => sum + (m.lessons?.length ?? 0),
            0
          );
          return {
            slug: c.slug,
            title: c.title,
            completedLessons: prog?.completedLessons ?? 0,
            totalLessons: prog?.totalLessons || totalLessons,
            percentComplete: prog?.percentComplete ?? 0,
            completed: Boolean(prog?.completed),
            certId: prog?.certId,
          };
        }),
      });
    })
  );

  // Also include active corporate team_paths memberships gracefully
  try {
    const allTeams = await listCloudTeamPathways();
    const teamActive = allTeams.filter((t) => t.status !== "archived").slice(0, 12);
    await Promise.all(
      teamActive.map(async (t) => {
        const isOwner = Boolean(t.ownerUid && t.ownerUid === user.uid);
        if (!isOwner) {
          const members = await listCloudTeamMembers(t.teamId);
          const found = members.some(
            (m) => !m.removed && (m.uid === user.uid || m.memberId === memberDocId)
          );
          if (!found) return;
        }
        out.push({
          id: t.teamId,
          kind: "team",
          type: "team",
          name: t.teamName,
          role: isOwner ? "owner" : "member",
          dashboardHref: `/team/${t.teamId}`,
          courses: t.courseSlugs.slice(0, 3).map((slug) => ({
            slug,
            title: slug.replace(/-/g, " "),
            completedLessons: 0,
            totalLessons: 0,
            percentComplete: 0,
            completed: false,
          })),
        });
      })
    );
  } catch {
    // Non-blocking
  }

  return out;
}

// ---------- Student OTP Challenge ----------

export async function createStudentOtp(args: {
  uid: string;
  email: string;
  institutionId: string;
  otpCode: string;
}): Promise<StudentOtpDoc | null> {
  const doc: StudentOtpDoc = {
    otpId: `so_${crypto.randomBytes(10).toString("hex")}`,
    uid: args.uid,
    email: args.email.trim().toLowerCase(),
    institutionId: args.institutionId,
    otpHash: hashSecret(`stu_otp:${args.uid}:${args.institutionId}:${args.otpCode}`),
    attempts: 0,
    consumed: false,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  const saved = await writeDoc("student_otps", doc.otpId, doc as unknown as Record<string, unknown>);
  return saved ? doc : null;
}

export async function verifyStudentOtp(args: {
  otpId: string;
  uid: string;
  otpCode: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const doc = await readDoc<StudentOtpDoc>("student_otps", args.otpId);
  if (!doc || doc.uid !== args.uid || doc.consumed) {
    return { ok: false, error: "Verification code not found or already used." };
  }
  if (Date.now() > Date.parse(doc.expiresAt)) {
    return { ok: false, error: "Verification code expired. Please request a new one." };
  }
  if (doc.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, error: "Too many incorrect attempts. Request a new code." };
  }
  const expected = hashSecret(`stu_otp:${args.uid}:${doc.institutionId}:${args.otpCode.trim()}`);
  if (!timingSafeHexMatch(expected, doc.otpHash)) {
    await patchDoc("student_otps", doc.otpId, { attempts: doc.attempts + 1 });
    return { ok: false, error: "Incorrect 6-digit code." };
  }
  await patchDoc("student_otps", doc.otpId, { consumed: true });
  return { ok: true };
}

export { patchDoc, readDoc, writeDoc };
