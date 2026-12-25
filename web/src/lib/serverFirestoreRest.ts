import type {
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

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "veyskill-app";
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "";
const RTDB_BASE = (
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
  `https://${PROJECT_ID}-default-rtdb.asia-southeast1.firebasedatabase.app`
).replace(/\/+$/, "");

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocResponse {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function toFsValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFsValue(item)) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFsValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(val?: FirestoreValue): unknown {
  if (!val) return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    return (val.arrayValue?.values ?? []).map((v) => fromFsValue(v));
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields ?? {})) {
      out[k] = fromFsValue(v);
    }
    return out;
  }
  return undefined;
}

function docUrl(docPath: string): string {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    PROJECT_ID
  )}/databases/(default)/documents/${docPath}`;
  return API_KEY ? `${base}?key=${encodeURIComponent(API_KEY)}` : base;
}

async function getFsDocStatus<T>(
  docPath: string,
  options?: { revalidateSeconds?: number }
): Promise<
  | { ok: true; data: T; notFound: false; status: 200 }
  | { ok: false; data: null; notFound: boolean; status: number }
> {
  if (!PROJECT_ID) {
    return { ok: false, data: null, notFound: false, status: 500 };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3800);
    const cacheInit: RequestInit =
      typeof options?.revalidateSeconds === "number" && options.revalidateSeconds > 0
        ? { next: { revalidate: options.revalidateSeconds } }
        : { cache: "no-store" };
    const res = await fetch(docUrl(docPath), {
      signal: controller.signal,
      ...cacheInit,
    });
    clearTimeout(timer);
    if (res.status === 404) {
      return { ok: false, data: null, notFound: true, status: 404 };
    }
    if (!res.ok) {
      return { ok: false, data: null, notFound: false, status: res.status };
    }
    const json = (await res.json()) as FirestoreDocResponse;
    if (!json.fields) {
      return { ok: false, data: null, notFound: true, status: 404 };
    }
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(json.fields)) {
      obj[k] = fromFsValue(v);
    }
    return { ok: true, data: obj as T, notFound: false, status: 200 };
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
  if (!PROJECT_ID) return false;
  try {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(docUrl(docPath), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function patchFsDocFields(
  docPath: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  if (!PROJECT_ID) return { ok: false, status: 500 };
  try {
    const fields: Record<string, FirestoreValue> = {};
    const keys: string[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) {
        fields[k] = toFsValue(v);
        keys.push(k);
      }
    }
    if (keys.length === 0) return { ok: false, status: 400 };
    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      PROJECT_ID
    )}/databases/(default)/documents/${docPath}`;
    const params = new URLSearchParams();
    if (API_KEY) params.set("key", API_KEY);
    for (const k of keys) params.append("updateMask.fieldPaths", k);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2400);
    const res = await fetch(`${base}?${params.toString()}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 503 };
  }
}

async function setFsDocStatus(
  docPath: string,
  data: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  if (!PROJECT_ID) return { ok: false, status: 500 };
  try {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(docUrl(docPath), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    return { ok: res.ok, status: res.status };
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
  if (!PROJECT_ID) return [];
  const results: T[] = [];
  let pageToken = "";
  const maxPages = Math.max(1, options?.maxPages ?? 1);

  try {
    for (let page = 0; page < maxPages; page += 1) {
      const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        PROJECT_ID
      )}/databases/(default)/documents/${colPath}`;
      const params = new URLSearchParams();
      if (API_KEY) params.set("key", API_KEY);
      if (options?.pageSize) params.set("pageSize", String(options.pageSize));
      if (pageToken) params.set("pageToken", pageToken);
      if (options?.maskFields) {
        for (const field of options.maskFields) {
          params.append("mask.fieldPaths", field);
        }
      }
      const qs = params.toString();
      const url = qs ? `${base}?${qs}` : base;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 2800);
      const cacheInit: RequestInit =
        typeof options?.revalidateSeconds === "number" && options.revalidateSeconds > 0
          ? { next: { revalidate: options.revalidateSeconds } }
          : { cache: "no-store" };
      const res = await fetch(url, {
        signal: controller.signal,
        ...cacheInit,
      });
      clearTimeout(timer);
      if (!res.ok) break;
      const json = (await res.json()) as {
        documents?: FirestoreDocResponse[];
        nextPageToken?: string;
      };
      for (const doc of json.documents ?? []) {
        const obj: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(doc.fields ?? {})) {
          obj[k] = fromFsValue(v);
        }
        results.push(obj as T);
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }
    return results;
  } catch {
    return results;
  }
}

export async function deleteFsDoc(docPath: string): Promise<boolean> {
  if (!PROJECT_ID) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2800);
    const res = await fetch(docUrl(docPath), {
      method: "DELETE",
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    return res.ok || res.status === 404;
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
  // 1. Direct lookup on short_certs mapping (preferred once rules cutover is live)
  const mapping = await getShortCertMap(clean);
  if (mapping?.certId) {
    const mapped = await getCloudCertificate(mapping.certId);
    if (mapped) return mapped;
  }
  // 2. Direct full certId lookup (VEY-YYYY-...)
  if (/^VEY-20[2-9][0-9]-[A-Z0-9-]{4,36}$/.test(clean)) {
    return getCloudCertificate(clean);
  }
  // 3. Direct O(1) fallback against certificates/VEY-YYYY-<SHORTCODE>
  //    (works seamlessly even when live rules only expose `certificates`)
  if (/^[A-HJ-NP-Z2-9]{6,8}$/.test(clean)) {
    const nowYear = new Date().getFullYear();
    const candidateYears = Array.from(
      new Set([nowYear, 2026, 2027, nowYear - 1, nowYear + 1])
    );
    const hits = await Promise.all(
      candidateYears.map((yr) => getCloudCertificate(`VEY-${yr}-${clean}`))
    );
    const directHit = hits.find((c): c is IssuedCertificate => Boolean(c));
    if (directHit) return directHit;

    // 4. Bounded structured query fallback on certificates.shortCode (legacy IDs)
    if (PROJECT_ID) {
      try {
        const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          PROJECT_ID
        )}/databases/(default)/documents:runQuery`;
        const url = API_KEY ? `${base}?key=${encodeURIComponent(API_KEY)}` : base;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: "certificates" }],
              where: {
                fieldFilter: {
                  field: { fieldPath: "shortCode" },
                  op: "EQUAL",
                  value: { stringValue: clean },
                },
              },
              limit: 1,
            },
          }),
          signal: controller.signal,
          cache: "no-store",
        });
        clearTimeout(timer);
        if (res.ok) {
          const rows = (await res.json()) as Array<{ document?: FirestoreDocResponse }>;
          const fields = rows?.[0]?.document?.fields;
          if (fields) {
            const obj: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(fields)) {
              obj[k] = fromFsValue(v);
            }
            if (obj.certId) return obj as unknown as IssuedCertificate;
          }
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
  return doc;
}

export async function getCloudCourseCached(slug: string): Promise<Course | null> {
  const doc = await getFsDoc<Course>(`courses/${encodeURIComponent(slug)}`, {
    revalidateSeconds: 120,
  });
  if (!doc || doc.status === "deleted" || doc.eduGate?.verdict === "blocked") {
    return null;
  }
  return doc;
}

export async function getCloudCourseRaw(slug: string): Promise<Course | null> {
  return getFsDoc<Course>(`courses/${encodeURIComponent(slug)}`);
}

export async function getCloudCourseRawStatus(slug: string) {
  return getFsDocStatus<Course>(`courses/${encodeURIComponent(slug)}`);
}

export async function updateCloudCourseFields(
  slug: string,
  fields: Record<string, unknown>
): Promise<{ ok: boolean; status: number }> {
  return patchFsDocFields(`courses/${encodeURIComponent(slug)}`, {
    ...fields,
    updatedAt: new Date().toISOString(),
  });
}

export async function softDeleteCloudCourse(
  slug: string
): Promise<{ ok: boolean; status: number }> {
  return patchFsDocFields(`courses/${encodeURIComponent(slug)}`, {
    status: "deleted",
    deletedAt: new Date().toISOString(),
  });
}

export async function listCloudCourses(options?: {
  fresh?: boolean;
  includeOwnerToken?: boolean;
}): Promise<Course[]> {
  const rows = await listFsCollection<Partial<Course>>("courses", {
    pageSize: 60,
    maxPages: 3, // Scales smoothly up to 180 courses cleanly
    timeoutMs: 4200,
    revalidateSeconds: options?.fresh ? undefined : 120,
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
    .map((c) => ({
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
      status: c.status ?? "active",
      certEligible: c.certEligible ?? true,
      eduGate: c.eduGate,
    }));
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
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    await fetch(`${RTDB_BASE}/catalog_live.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, slug, updatedAt: new Date().toISOString() }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
  } catch {
    // Non-blocking real-time signal
  }
}

export async function saveCloudCourse(course: Course): Promise<boolean> {
  return setFsDoc(
    `courses/${encodeURIComponent(course.slug)}`,
    course as unknown as Record<string, unknown>
  );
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
    pageSize: 80,
    timeoutMs: 3800,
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
    { pageSize: 100, timeoutMs: 3800 }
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
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    await fetch(`${RTDB_BASE}/team_activity/${encodeURIComponent(teamId)}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ updatedAt: new Date().toISOString() }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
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
  return listFsCollection<CreatorPartnerRequest>("creator_requests");
}

export interface CloudUserState {
  uid: string;
  email: string;
  displayName: string;
  progressMap: Record<string, CourseProgress>;
  customCourses: Course[];
  streakState?: StreakState;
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
  return listFsCollection<StudentRankingEntry>("rankings");
}

export async function getCloudRanking(uid: string): Promise<StudentRankingEntry | null> {
  return getFsDoc<StudentRankingEntry>(`rankings/${encodeURIComponent(uid)}`);
}

export async function publishRtdbPing(nodePath: string, payload: Record<string, unknown>): Promise<void> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    await fetch(`${RTDB_BASE}/${nodePath.replace(/^\/+/, "")}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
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
  return listFsCollection<CourseReview>(`courses/${encodeURIComponent(slug)}/reviews`);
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
