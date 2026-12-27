import { revalidateTag, unstable_cache } from "next/cache";
import type {
  CollectionReference,
  DocumentReference,
  Firestore,
  Query,
  QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { getAdminDb, getAdminRtdb, hasAdminCredentials } from "@/lib/firebaseAdmin";
import type {
  CompanionPrefs,
  Course,
  CourseProgress,
  CourseReview,
  CreatorPartnerRequest,
  IssuedCertificate,
  StreakState,
  StudentRankingEntry,
  TeamLeadRequest,
  TeamMemberProgress,
  TeamPathway,
  TranscriptSegment,
} from "@/lib/types";

export { getAdminDb, getAdminRtdb, hasAdminCredentials };

function decodePathSegments(rawPath: string): string[] {
  const parts = rawPath
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
  for (const part of parts) {
    if (!part || part === "." || part === ".." || part.includes("/")) {
      throw new Error("Invalid document path segment");
    }
  }
  return parts;
}

function docRefForPath(db: Firestore, docPath: string): DocumentReference {
  const parts = decodePathSegments(docPath);
  if (parts.length < 2 || parts.length % 2 !== 0) {
    throw new Error("Invalid document path");
  }
  let ref = db.collection(parts[0]).doc(parts[1]);
  for (let i = 2; i < parts.length; i += 2) {
    ref = ref.collection(parts[i]).doc(parts[i + 1]);
  }
  return ref;
}

function colRefForPath(db: Firestore, colPath: string): CollectionReference {
  const parts = decodePathSegments(colPath);
  if (parts.length < 1 || parts.length % 2 !== 1) {
    throw new Error("Invalid collection path");
  }
  let ref = db.collection(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    ref = ref.doc(parts[i]).collection(parts[i + 1]);
  }
  return ref;
}

export function sanitizeCourseCoverForClient<T extends Partial<Course>>(course: T): T {
  if (!course || typeof course !== "object" || !course.slug) return course;
  const coverPath = `/api/courses/${encodeURIComponent(course.slug)}/cover`;
  const hasInlineThumb =
    typeof course.thumbnailUrl === "string" && course.thumbnailUrl.startsWith("data:image/");
  const hasInlineCover =
    typeof course.coverThumbnailUrl === "string" &&
    course.coverThumbnailUrl.startsWith("data:image/");
  if (!hasInlineThumb && !hasInlineCover) {
    return course;
  }
  return {
    ...course,
    ...(hasInlineThumb ? { thumbnailUrl: coverPath } : {}),
    ...(hasInlineCover ? { coverThumbnailUrl: coverPath } : {}),
  };
}

export function revalidateCoursesCache(slug?: string): void {
  try {
    revalidateTag("courses", "max");
    if (slug) {
      revalidateTag(`course:${slug}`, "max");
    }
  } catch {
    // Safe no-op outside Next.js server/request context (e.g. Vitest)
  }
}

async function getFsDocStatus<T>(
  docPath: string,
  _options?: { revalidateSeconds?: number }
): Promise<
  | { ok: true; data: T; notFound: false; status: 200 }
  | { ok: false; data: null; notFound: boolean; status: number }
> {
  void _options;
  const db = await getAdminDb();
  if (!db) {
    return { ok: false, data: null, notFound: false, status: 503 };
  }
  try {
    const snap = await docRefForPath(db, docPath).get();
    if (!snap.exists) {
      return { ok: false, data: null, notFound: true, status: 404 };
    }
    const data = snap.data();
    if (!data) {
      return { ok: false, data: null, notFound: true, status: 404 };
    }
    return { ok: true, data: data as T, notFound: false, status: 200 };
  } catch {
    return { ok: false, data: null, notFound: false, status: 503 };
  }
}

export async function getFsDoc<T>(
  docPath: string,
  options?: { revalidateSeconds?: number }
): Promise<T | null> {
  const result = await getFsDocStatus<T>(docPath, options);
  return result.ok ? result.data : null;
}

export async function setFsDoc(docPath: string, data: Record<string, unknown>): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    await docRefForPath(db, docPath).set(data);
    return true;
  } catch {
    return false;
  }
}

export async function patchFsDocFields(
  docPath: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  const db = await getAdminDb();
  if (!db) return { ok: false, status: 503 };
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) clean[k] = v;
  }
  if (Object.keys(clean).length === 0) return { ok: false, status: 400 };
  try {
    await docRefForPath(db, docPath).set(clean, { merge: true });
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 503 };
  }
}

async function setFsDocStatus(
  docPath: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  const db = await getAdminDb();
  if (!db) return { ok: false, status: 503 };
  try {
    await docRefForPath(db, docPath).set(data);
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 503 };
  }
}

export async function listFsCollection<T>(
  colPath: string,
  options?: {
    maskFields?: string[];
    pageSize?: number;
    maxPages?: number;
    timeoutMs?: number;
    revalidateSeconds?: number;
  }
): Promise<T[]> {
  const db = await getAdminDb();
  if (!db) return [];
  const results: T[] = [];
  const pageSize = Math.max(1, Math.min(500, options?.pageSize ?? 200));
  const maxPages =
    typeof options?.maxPages === "number" && options.maxPages > 0
      ? options.maxPages
      : 50;

  try {
    const colRef = colRefForPath(db, colPath);
    const maskFields = (options?.maskFields ?? []).filter(Boolean);
    let lastDoc: QueryDocumentSnapshot | null = null;

    for (let page = 0; page < maxPages; page += 1) {
      let q: Query = colRef.limit(pageSize);
      if (maskFields.length > 0) {
        q = q.select(...maskFields);
      }
      if (lastDoc) {
        q = q.startAfter(lastDoc);
      }
      const snap = await q.get();
      if (snap.empty) break;
      for (const doc of snap.docs) {
        results.push(doc.data() as T);
      }
      if (snap.docs.length < pageSize) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
    return results;
  } catch {
    return results;
  }
}

export async function deleteFsDoc(docPath: string): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    await docRefForPath(db, docPath).delete();
    return true;
  } catch {
    return false;
  }
}

export async function getCloudCertificate(certId: string): Promise<IssuedCertificate | null> {
  return getFsDoc<IssuedCertificate>(`certificates/${encodeURIComponent(certId)}`);
}

export async function saveCloudCertificate(cert: IssuedCertificate): Promise<boolean> {
  return setFsDoc(
    `certificates/${encodeURIComponent(cert.certId)}`,
    cert as unknown as Record<string, unknown>
  );
}

export interface ShortCertMapping {
  shortCode: string;
  certId: string;
  createdAt: string;
}

export async function getShortCertMap(shortCode: string): Promise<ShortCertMapping | null> {
  const clean = shortCode.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6,8}$/.test(clean)) return null;
  return getFsDoc<ShortCertMapping>(`short_certs/${encodeURIComponent(clean)}`);
}

export async function saveShortCertMap(mapping: ShortCertMapping): Promise<boolean> {
  return setFsDoc(
    `short_certs/${encodeURIComponent(mapping.shortCode.toUpperCase())}`,
    mapping as unknown as Record<string, unknown>
  );
}

export async function getCloudCertificateByShortCode(
  shortCode: string
): Promise<IssuedCertificate | null> {
  const clean = shortCode.trim().toUpperCase();
  // 1. Direct lookup on short_certs mapping
  const mapping = await getShortCertMap(clean);
  if (mapping?.certId) {
    const mapped = await getCloudCertificate(mapping.certId);
    if (mapped) return mapped;
  }
  // 2. Direct full certId lookup (VEY-YYYY-...)
  if (/^VEY-20[2-9][0-9]-[A-Z0-9-]{4,36}$/.test(clean)) {
    return getCloudCertificate(clean);
  }
  // 3. Direct O(1) lookup against certificates/VEY-YYYY-<SHORTCODE>
  if (/^[A-HJ-NP-Z2-9]{6,8}$/.test(clean)) {
    const nowYear = new Date().getFullYear();
    const candidateYears = Array.from(
      new Set([2027, nowYear, 2026, nowYear + 1, nowYear - 1])
    );
    const hits = await Promise.all(
      candidateYears.map((yr) => getCloudCertificate(`VEY-${yr}-${clean}`))
    );
    const directHit = hits.find((c): c is IssuedCertificate => Boolean(c));
    if (directHit) return directHit;

    // 4. Bounded query on certificates.shortCode via privileged Admin client
    const db = await getAdminDb();
    if (db) {
      try {
        const snap = await db
          .collection("certificates")
          .where("shortCode", "==", clean)
          .limit(1)
          .get();
        if (!snap.empty) {
          const data = snap.docs[0].data() as Partial<IssuedCertificate>;
          if (data?.certId) return data as IssuedCertificate;
        }
      } catch {
        // Non-fatal fallback
      }
    }
  }
  return null;
}

export async function getCloudCourse(slug: string): Promise<Course | null> {
  const doc = await getFsDoc<Course>(`courses/${encodeURIComponent(slug)}`);
  if (!doc || doc.status === "deleted" || doc.eduGate?.verdict === "blocked") {
    return null;
  }
  return sanitizeCourseCoverForClient(doc);
}

export async function getCloudCourseCached(slug: string): Promise<Course | null> {
  try {
    const cachedFetch = unstable_cache(
      async () => getCloudCourse(slug),
      ["veyskill-cloud-course", slug],
      { revalidate: 120, tags: ["courses", `course:${slug}`] }
    );
    return await cachedFetch();
  } catch {
    return getCloudCourse(slug);
  }
}

export async function getCloudCourseRaw(slug: string): Promise<Course | null> {
  return getFsDoc<Course>(`courses/${encodeURIComponent(slug)}`);
}

export async function getCloudCourseRawCover(slug: string): Promise<string | null> {
  const doc = await getCloudCourseRaw(slug);
  if (!doc || doc.status === "deleted" || doc.eduGate?.verdict === "blocked") {
    return null;
  }
  const raw = doc.coverThumbnailUrl || doc.thumbnailUrl;
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
}

export async function getCloudCourseRawStatus(slug: string) {
  return getFsDocStatus<Course>(`courses/${encodeURIComponent(slug)}`);
}

export async function updateCloudCourseFields(
  slug: string,
  fields: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  const res = await patchFsDocFields(`courses/${encodeURIComponent(slug)}`, {
    ...fields,
    updatedAt: new Date().toISOString(),
  });
  if (res.ok) revalidateCoursesCache(slug);
  return res;
}

export async function softDeleteCloudCourse(
  slug: string
): Promise<{ ok: boolean; status: number }> {
  const res = await patchFsDocFields(`courses/${encodeURIComponent(slug)}`, {
    status: "deleted",
    deletedAt: new Date().toISOString(),
  });
  if (res.ok) revalidateCoursesCache(slug);
  return res;
}

async function fetchCloudCoursesUncached(options?: {
  includeOwnerToken?: boolean;
}): Promise<Course[]> {
  const rows = await listFsCollection<Partial<Course>>("courses", {
    pageSize: 200,
    maxPages: 25,
    maskFields: [
      "slug",
      "title",
      "certificateTitle",
      "subtitle",
      "category",
      "categoryLabel",
      "instructor",
      "creatorNames",
      "creatorProfiles",
      "creatorHandle",
      "creatorAvatarUrl",
      "partnerBadge",
      "level",
      "format",
      "durationHours",
      "totalMinutes",
      "language",
      "languageCode",
      "sourceKey",
      "sourceType",
      "includedVideoIds",
      "autoDetected",
      "thumbnailUrl",
      "coverThumbnailUrl",
      "primaryYoutubeId",
      "skills",
      "isCustomImported",
      "isMultiCreator",
      "creatorCount",
      "verifiedYoutubeUrl",
      "ownerUid",
      ...(options?.includeOwnerToken ? ["ownerTokenHash"] : []),
      "status",
      "certEligible",
      "eduGate",
    ],
  });

  return rows
    .filter(
      (c): c is Partial<Course> & { slug: string; title: string } =>
        Boolean(
          c.slug &&
            c.title &&
            c.status !== "deleted" &&
            c.eduGate?.verdict !== "blocked"
        )
    )
    .map((c) => {
      const mapped: Course = {
        slug: c.slug,
        title: c.title,
        certificateTitle: c.certificateTitle,
        subtitle: c.subtitle ?? "",
        category: c.category ?? "software-dev",
        categoryLabel: c.categoryLabel ?? "Software Engineering",
        instructor: c.instructor ?? "YouTube Educator",
        creatorNames: Array.isArray(c.creatorNames)
          ? c.creatorNames.filter((n): n is string => typeof n === "string" && n.trim().length > 0)
          : undefined,
        creatorProfiles: Array.isArray(c.creatorProfiles)
          ? c.creatorProfiles.filter(
              (p): p is { name: string; avatarUrl?: string; channelUrl?: string } =>
                Boolean(p && typeof p === "object" && typeof p.name === "string" && p.name.trim())
            )
          : undefined,
        creatorHandle: c.creatorHandle ?? "",
        creatorAvatarUrl: c.creatorAvatarUrl,
        partnerBadge: c.partnerBadge ?? "Community Course",
        level: c.level ?? "Beginner",
        format: c.format ?? "Full Course",
        durationHours: typeof c.durationHours === "number" && c.durationHours > 0 ? c.durationHours : 1,
        totalMinutes: typeof c.totalMinutes === "number" && c.totalMinutes > 0 ? c.totalMinutes : undefined,
        language: c.language,
        languageCode: c.languageCode,
        sourceKey: c.sourceKey,
        sourceType: c.sourceType,
        includedVideoIds: Array.isArray(c.includedVideoIds)
          ? c.includedVideoIds.filter((v): v is string => typeof v === "string")
          : undefined,
        autoDetected: c.autoDetected,
        thumbnailUrl:
          c.coverThumbnailUrl ||
          c.thumbnailUrl ||
          (c.primaryYoutubeId
            ? `https://i.ytimg.com/vi/${c.primaryYoutubeId}/hqdefault.jpg`
            : "https://i.ytimg.com/vi/kCc8FmEb1nY/hqdefault.jpg"),
        coverThumbnailUrl: c.coverThumbnailUrl,
        primaryYoutubeId: c.primaryYoutubeId ?? "kCc8FmEb1nY",
        skills: Array.isArray(c.skills) ? c.skills : [],
        outcomes: [],
        prerequisites: [],
        modules: [],
        isCustomImported: Boolean(c.isCustomImported),
        isMultiCreator: Boolean(c.isMultiCreator),
        creatorCount: c.creatorCount,
        verifiedYoutubeUrl: c.verifiedYoutubeUrl,
        ownerUid: c.ownerUid,
        ...(options?.includeOwnerToken && c.ownerTokenHash
          ? { ownerTokenHash: c.ownerTokenHash }
          : {}),
        status: c.status ?? "active",
        certEligible: c.certEligible ?? true,
        eduGate: c.eduGate,
      };
      return sanitizeCourseCoverForClient(mapped);
    });
}

export async function listCloudCourses(options?: {
  fresh?: boolean;
  includeOwnerToken?: boolean;
}): Promise<Course[]> {
  if (options?.fresh || options?.includeOwnerToken) {
    return fetchCloudCoursesUncached({ includeOwnerToken: options?.includeOwnerToken });
  }
  try {
    const cachedList = unstable_cache(
      async () => fetchCloudCoursesUncached({ includeOwnerToken: false }),
      ["veyskill-cloud-courses-list"],
      { revalidate: 120, tags: ["courses"] }
    );
    return await cachedList();
  } catch {
    return fetchCloudCoursesUncached({ includeOwnerToken: false });
  }
}

export interface SourceIndexRecord {
  sourceKey: string;
  slug: string;
  sourceType: "playlist" | "long-video" | "single-video" | "multi-creator";
  title: string;
  instructor: string;
  thumbnailUrl: string;
  durationHours: number;
  totalMinutes?: number;
  language?: string;
  lessonCount: number;
  updatedAt: string;
}

export async function getSourceIndex(sourceKey: string): Promise<SourceIndexRecord | null> {
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(sourceKey)) return null;
  return getFsDoc<SourceIndexRecord>(`source_index/${encodeURIComponent(sourceKey)}`);
}

export async function saveSourceIndex(record: SourceIndexRecord): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(record.sourceKey)) return false;
  return setFsDoc(
    `source_index/${encodeURIComponent(record.sourceKey)}`,
    record as unknown as Record<string, unknown>
  );
}

export async function deleteSourceIndex(sourceKey: string): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(sourceKey)) return false;
  return deleteFsDoc(`source_index/${encodeURIComponent(sourceKey)}`);
}

export async function publishCatalogPing(
  action: "created" | "updated" | "deleted",
  slug: string
): Promise<void> {
  const rtdb = await getAdminRtdb();
  if (!rtdb) return;
  try {
    await rtdb
      .ref("catalog_live")
      .set({ action, slug, updatedAt: new Date().toISOString() });
  } catch {
    // Non-blocking real-time signal
  }
}

export async function saveCloudCourse(course: Course): Promise<boolean> {
  const ok = await setFsDoc(
    `courses/${encodeURIComponent(course.slug)}`,
    course as unknown as Record<string, unknown>
  );
  if (ok) revalidateCoursesCache(course.slug);
  return ok;
}

export async function saveCloudCourseImmutable(
  course: Course
): Promise<{ ok: boolean; status: number; conflict?: boolean; existingSlug?: string }> {
  const db = await getAdminDb();
  if (!db) return { ok: false, status: 503 };

  const cleanSourceKey =
    course.sourceKey && /^[a-zA-Z0-9_-]{6,80}$/.test(course.sourceKey)
      ? course.sourceKey
      : null;

  try {
    const outcome = await db.runTransaction(async (tx) => {
      const courseRef = db.collection("courses").doc(course.slug);
      const courseSnap = await tx.get(courseRef);
      if (courseSnap.exists) {
        const existing = courseSnap.data() as Partial<Course>;
        if (existing.status !== "deleted") {
          return {
            ok: false,
            status: 409,
            conflict: true,
            existingSlug: existing.slug || course.slug,
          };
        }
      }

      if (cleanSourceKey) {
        const idxRef = db.collection("source_index").doc(cleanSourceKey);
        const idxSnap = await tx.get(idxRef);
        if (idxSnap.exists) {
          const idxData = idxSnap.data() as Partial<SourceIndexRecord>;
          if (idxData.slug && idxData.slug !== course.slug) {
            const linkedCourseSnap = await tx.get(db.collection("courses").doc(idxData.slug));
            const linkedData = linkedCourseSnap.exists
              ? (linkedCourseSnap.data() as Partial<Course>)
              : null;
            if (linkedData && linkedData.status !== "deleted") {
              return {
                ok: false,
                status: 409,
                conflict: true,
                existingSlug: idxData.slug,
              };
            }
          }
        }

        const lessonCount = (course.modules ?? []).reduce(
          (sum, m) => sum + (m.lessons?.length ?? 0),
          0
        );
        const idxRecord: SourceIndexRecord = {
          sourceKey: cleanSourceKey,
          slug: course.slug,
          sourceType: course.sourceType ?? "single-video",
          title: course.title,
          instructor: course.instructor,
          thumbnailUrl: course.coverThumbnailUrl || course.thumbnailUrl,
          durationHours: course.durationHours,
          totalMinutes: course.totalMinutes,
          language: course.language,
          lessonCount,
          updatedAt: new Date().toISOString(),
        };
        tx.set(idxRef, idxRecord);
      }

      tx.set(courseRef, course);
      return { ok: true, status: 200 };
    });

    if (outcome.ok) {
      revalidateCoursesCache(course.slug);
    }
    return outcome;
  } catch {
    return { ok: false, status: 503 };
  }
}

function stripCourseTranscriptSegments(course: Course): {
  changed: boolean;
  modules: Course["modules"];
} {
  let changed = false;
  const modules = (course.modules ?? []).map((mod) => ({
    ...mod,
    lessons: (mod.lessons ?? []).map((lesson) => {
      if ("transcriptSegments" in lesson && lesson.transcriptSegments !== undefined) {
        changed = true;
        const copy = { ...lesson };
        delete copy.transcriptSegments;
        return copy;
      }
      return lesson;
    }),
  }));
  return { changed, modules };
}

export async function deleteCourseTranscriptSegments(slug: string): Promise<boolean> {
  const db = await getAdminDb();
  if (!db) return false;
  try {
    const ref = db.collection("courses").doc(slug);
    const snap = await ref.get();
    if (!snap.exists) return true;
    const course = snap.data() as Course;
    const { changed, modules } = stripCourseTranscriptSegments(course);
    if (changed) {
      await ref.set(
        { modules, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      revalidateCoursesCache(slug);
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeCreatorMatchToken(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\/(www\.|m\.)?/i, "").replace(/\/+$/, "");
}

function courseMatchesCreatorOrSlug(course: Partial<Course>, targetRaw: string): boolean {
  const cleanRaw = targetRaw.trim().toLowerCase();
  if (!cleanRaw) return false;
  if (course.slug?.toLowerCase() === cleanRaw) return true;

  const normTarget = normalizeCreatorMatchToken(cleanRaw);
  const candidates: string[] = [];
  if (course.verifiedYoutubeUrl) candidates.push(course.verifiedYoutubeUrl);
  if (course.creatorHandle) candidates.push(course.creatorHandle);
  for (const p of course.creatorProfiles ?? []) {
    if (p?.channelUrl) candidates.push(p.channelUrl);
  }
  for (const mod of course.modules ?? []) {
    for (const lesson of mod.lessons ?? []) {
      if (lesson?.authorUrl) candidates.push(lesson.authorUrl);
    }
  }

  for (const cand of candidates) {
    const normCand = normalizeCreatorMatchToken(cand);
    if (!normCand) continue;
    if (normCand === normTarget || normCand.includes(normTarget) || normTarget.includes(normCand)) {
      return true;
    }
  }
  return false;
}

export async function purgeCreatorTranscripts(
  channelUrlOrSlug: string
): Promise<{ coursesUpdated: number; cacheUpdated: number }> {
  const db = await getAdminDb();
  if (!db) return { coursesUpdated: 0, cacheUpdated: 0 };

  let coursesUpdated = 0;
  let cacheUpdated = 0;
  const nowIso = new Date().toISOString();

  try {
    let lastCourseDoc: QueryDocumentSnapshot | null = null;
    for (let page = 0; page < 50; page += 1) {
      let q: Query = db.collection("courses").limit(200);
      if (lastCourseDoc) q = q.startAfter(lastCourseDoc);
      const snap = await q.get();
      if (snap.empty) break;

      for (const doc of snap.docs) {
        const course = doc.data() as Course;
        if (!courseMatchesCreatorOrSlug(course, channelUrlOrSlug)) continue;
        const { changed, modules } = stripCourseTranscriptSegments(course);
        if (changed) {
          await doc.ref.set({ modules, updatedAt: nowIso }, { merge: true });
          coursesUpdated += 1;
          revalidateCoursesCache(course.slug);
        }
      }

      if (snap.docs.length < 200) break;
      lastCourseDoc = snap.docs[snap.docs.length - 1];
    }

    let lastCacheDoc: QueryDocumentSnapshot | null = null;
    for (let page = 0; page < 50; page += 1) {
      let q: Query = db.collection("course_cache").limit(200);
      if (lastCacheDoc) q = q.startAfter(lastCacheDoc);
      const snap = await q.get();
      if (snap.empty) break;

      for (const doc of snap.docs) {
        const payload = doc.data() as Partial<CachedSyllabusPayload>;
        const matched =
          (payload.course && courseMatchesCreatorOrSlug(payload.course, channelUrlOrSlug)) ||
          (payload.sourceId &&
            payload.sourceId.toLowerCase() === channelUrlOrSlug.trim().toLowerCase());
        if (!matched) continue;

        let dirty = false;
        const updatePayload: Record<string, unknown> = { updatedAt: nowIso };
        if ("transcriptSegments" in payload && payload.transcriptSegments !== undefined) {
          dirty = true;
          const { FieldValue } = await import("firebase-admin/firestore");
          updatePayload.transcriptSegments = FieldValue.delete();
        }
        if (payload.course) {
          const stripped = stripCourseTranscriptSegments(payload.course);
          if (stripped.changed) {
            dirty = true;
            updatePayload.course = { ...payload.course, modules: stripped.modules };
          }
        }
        if (dirty) {
          await doc.ref.set(updatePayload, { merge: true });
          cacheUpdated += 1;
        }
      }

      if (snap.docs.length < 200) break;
      lastCacheDoc = snap.docs[snap.docs.length - 1];
    }
  } catch {
    // Return counts processed so far
  }

  return { coursesUpdated, cacheUpdated };
}

export interface CachedSyllabusPayload {
  sourceId: string;
  transcriptSegments?: TranscriptSegment[];
  course: Course;
  importType: "playlist" | "long-video-playlist" | "single-video";
  episodeCount: number;
  moduleCount: number;
  updatedAt: string;
}

export async function getCachedCourseImport(
  cacheKey: string
): Promise<CachedSyllabusPayload | null> {
  return getFsDoc<CachedSyllabusPayload>(`course_cache/${encodeURIComponent(cacheKey)}`);
}

export async function saveCachedCourseImport(
  cacheKey: string,
  payload: CachedSyllabusPayload
): Promise<boolean> {
  return setFsDoc(
    `course_cache/${encodeURIComponent(cacheKey)}`,
    payload as unknown as Record<string, unknown>
  );
}

export async function getCloudTeamPathway(teamId: string): Promise<TeamPathway | null> {
  return getFsDoc<TeamPathway>(`team_paths/${encodeURIComponent(teamId)}`);
}

export async function listCloudTeamPathways(): Promise<TeamPathway[]> {
  return listFsCollection<TeamPathway>("team_paths", {
    pageSize: 200,
  });
}

export async function saveCloudTeamPathway(team: TeamPathway): Promise<boolean> {
  return setFsDoc(
    `team_paths/${encodeURIComponent(team.teamId)}`,
    team as unknown as Record<string, unknown>
  );
}

export async function patchCloudTeamPathway(
  teamId: string,
  fields: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  return patchFsDocFields(`team_paths/${encodeURIComponent(teamId)}`, fields);
}

export async function listCloudTeamMembers(teamId: string): Promise<TeamMemberProgress[]> {
  return listFsCollection<TeamMemberProgress>(
    `team_paths/${encodeURIComponent(teamId)}/members`,
    { pageSize: 200 }
  );
}

export async function saveCloudTeamMember(
  teamId: string,
  member: TeamMemberProgress
): Promise<boolean> {
  return setFsDoc(
    `team_paths/${encodeURIComponent(teamId)}/members/${encodeURIComponent(member.memberId)}`,
    member as unknown as Record<string, unknown>
  );
}

export async function patchCloudTeamMember(
  teamId: string,
  memberId: string,
  fields: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  return patchFsDocFields(
    `team_paths/${encodeURIComponent(teamId)}/members/${encodeURIComponent(memberId)}`,
    fields
  );
}

export async function saveCloudTeamLead(lead: TeamLeadRequest): Promise<boolean> {
  return setFsDoc(
    `team_leads/${encodeURIComponent(lead.ticketId)}`,
    lead as unknown as Record<string, unknown>
  );
}

export async function publishTeamActivityPing(teamId: string): Promise<void> {
  const rtdb = await getAdminRtdb();
  if (!rtdb) return;
  try {
    await rtdb
      .ref(`team_activity/${teamId}`)
      .set({ updatedAt: new Date().toISOString() });
  } catch {
    // Non-blocking real-time signal
  }
}

export async function saveCloudCreatorRequest(req: CreatorPartnerRequest): Promise<boolean> {
  return setFsDoc(
    `creator_requests/${encodeURIComponent(req.ticketId)}`,
    req as unknown as Record<string, unknown>
  );
}

export async function listCloudCreatorRequests(): Promise<CreatorPartnerRequest[]> {
  return listFsCollection<CreatorPartnerRequest>("creator_requests", { pageSize: 200 });
}

export interface CloudUserState {
  uid: string;
  email: string;
  displayName: string;
  progressMap: Record<string, CourseProgress>;
  customCourses: Course[];
  streakState?: StreakState;
  companionPrefs?: CompanionPrefs;
  xpTotal?: number;
  anonymousRank?: boolean;
  updatedAt: string;
}

export async function getCloudUserState(uid: string): Promise<CloudUserState | null> {
  return getFsDoc<CloudUserState>(`users/${encodeURIComponent(uid)}`);
}

export async function saveCloudUserState(state: CloudUserState): Promise<boolean> {
  return setFsDoc(
    `users/${encodeURIComponent(state.uid)}`,
    state as unknown as Record<string, unknown>
  );
}

export async function listCloudRankings(): Promise<StudentRankingEntry[]> {
  return listFsCollection<StudentRankingEntry>("rankings", { pageSize: 200 });
}

export async function getCloudRanking(uid: string): Promise<StudentRankingEntry | null> {
  return getFsDoc<StudentRankingEntry>(`rankings/${encodeURIComponent(uid)}`);
}

export async function publishRtdbPing(
  nodePath: string,
  payload: Record<string, unknown>
): Promise<void> {
  const rtdb = await getAdminRtdb();
  if (!rtdb) return;
  try {
    const cleanNode = nodePath.replace(/^\/+/, "");
    await rtdb.ref(cleanNode).set(payload);
  } catch {
    // Non-blocking real-time signal
  }
}

export async function saveCloudRanking(entry: StudentRankingEntry): Promise<boolean> {
  return setFsDoc(
    `rankings/${encodeURIComponent(entry.uid)}`,
    entry as unknown as Record<string, unknown>
  );
}

export async function listCloudCourseReviews(slug: string): Promise<CourseReview[]> {
  return listFsCollection<CourseReview>(`courses/${encodeURIComponent(slug)}/reviews`, {
    pageSize: 200,
  });
}

export async function saveCloudCourseReview(
  slug: string,
  review: CourseReview
): Promise<boolean> {
  return setFsDoc(
    `courses/${encodeURIComponent(slug)}/reviews/${encodeURIComponent(review.uid)}`,
    review as unknown as Record<string, unknown>
  );
}

export interface CloudAuthAccount {
  accountKey: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  passwordHash?: string;
  provider: "google-oauth" | "email";
  hasPassword: boolean;
  emailVerified?: boolean;
  certNameConfirmed?: boolean;
  sessionVersion?: number;
  createdAt: string;
  updatedAt: string;
}

export async function getCloudAccount(accountKey: string): Promise<CloudAuthAccount | null> {
  return getFsDoc<CloudAuthAccount>(`accounts/${encodeURIComponent(accountKey)}`);
}

export async function saveCloudAccount(
  account: CloudAuthAccount
): Promise<{ ok: boolean; status: number }> {
  return setFsDocStatus(
    `accounts/${encodeURIComponent(account.accountKey)}`,
    account as unknown as Record<string, unknown>
  );
}
