import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertNoVendorNamesInError } from "./helpers/vendorCheck";
import type {
  Course,
  CourseProgress,
  IssuedCertificate,
  QuizBankRecord,
  StudentRankingEntry,
} from "@/lib/types";
import type { QuizAttemptDoc } from "@/lib/quizGenerator";

const mockState = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  hasAdmin: true,
  userStates: new Map<string, Record<string, unknown>>(),
  courseProgress: new Map<string, CourseProgress>(),
  courses: new Map<string, Course>(),
  certificates: new Map<string, IssuedCertificate>(),
  shortCerts: new Map<string, { shortCode: string; certId: string; createdAt: string }>(),
  rankings: new Map<string, StudentRankingEntry>(),
  quizAttempts: new Map<string, QuizAttemptDoc>(),
  quizBanks: new Map<string, QuizBankRecord>(),
  savedCertCalls: 0,
  txTail: Promise.resolve() as Promise<unknown>,
  upsertProgressCalls: [] as Array<{ uid: string; slug: string; progress: CourseProgress }>,
  institutions: new Map<
    string,
    {
      institutionId: string;
      type: "college" | "university";
      name: string;
      coordinatorUid: string;
      parentUniversityId?: string;
      parentUniversityName?: string;
      status: string;
      courseSlugs: string[];
    }
  >(),
  pendingLinkRequest: null as {
    requestId: string;
    universityId: string;
    universityName: string;
    targetEmailHash: string;
    expiresAt: string;
  } | null,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockState.cookies.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  }),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  hasAdminCredentials: () => mockState.hasAdmin,
  getAdminRtdb: async () => null,
  getAdminDb: async () => {
    if (!mockState.hasAdmin) return null;

    const makeCourseProgressRef = (uid: string, slug: string) => ({
      path: `course_progress/${uid}/${slug}`,
      get: async () => {
        const data = mockState.courseProgress.get(`${uid}::${slug}`);
        return { exists: Boolean(data), data: () => data };
      },
    });

    const makeAttemptRef = (uid: string, attemptId: string) => ({
      path: `quiz_attempts/${uid}/${attemptId}`,
      get: async () => {
        const data = mockState.quizAttempts.get(`${uid}::${attemptId}`);
        return { exists: Boolean(data), data: () => data };
      },
    });

    const makeCertRef = (certId: string) => ({
      path: `certificates/${certId}`,
      get: async () => {
        const data = mockState.certificates.get(certId);
        return { exists: Boolean(data), data: () => data };
      },
    });

    const makeShortCertRef = (shortCode: string) => ({
      path: `short_certs/${shortCode}`,
      get: async () => {
        const data = mockState.shortCerts.get(shortCode);
        return { exists: Boolean(data), data: () => data };
      },
    });

    return {
      collection: (colName: string) => {
        if (colName === "certificates") {
          return {
            doc: (id: string) => makeCertRef(id),
            where: (field: string, _op: string, value: string) => ({
              limit: () => ({
                get: async () => {
                  const matched = Array.from(mockState.certificates.values()).filter((c) =>
                    field === "ownerUid" ? c.ownerUid === value : false
                  );
                  return {
                    size: matched.length,
                    empty: matched.length === 0,
                    docs: matched.map((c) => ({ id: c.certId, data: () => c })),
                  };
                },
              }),
            }),
          };
        }
        if (colName === "short_certs") {
          return { doc: (id: string) => makeShortCertRef(id) };
        }
        if (colName === "users") {
          return {
            doc: (uid: string) => ({
              collection: (sub: string) => ({
                doc: (docId: string) =>
                  sub === "quiz_attempts"
                    ? makeAttemptRef(uid, docId)
                    : makeCourseProgressRef(uid, docId),
              }),
            }),
          };
        }
        return {
          doc: (id: string) => ({
            path: `${colName}/${id}`,
            get: async () => ({ exists: false, data: () => undefined }),
          }),
        };
      },
      runTransaction: async <T>(
        fn: (tx: {
          get: (ref: {
            path: string;
            get: () => Promise<{ exists: boolean; data: () => unknown }>;
          }) => Promise<{ exists: boolean; data: () => unknown }>;
          create: (ref: { path: string }, data: unknown) => void;
          set: (ref: { path: string }, data: unknown, opts?: { merge?: boolean }) => void;
        }) => Promise<T>
      ) => {
        const run = async () => {
          const tx = {
            get: async (ref: {
              path: string;
              get: () => Promise<{ exists: boolean; data: () => unknown }>;
            }) => ref.get(),
            create: (ref: { path: string }, data: unknown) => {
              const parts = ref.path.split("/");
              if (parts[0] === "certificates") {
                mockState.savedCertCalls += 1;
                mockState.certificates.set(parts[1], data as IssuedCertificate);
              } else if (parts[0] === "short_certs") {
                mockState.shortCerts.set(
                  parts[1],
                  data as { shortCode: string; certId: string; createdAt: string }
                );
              }
            },
            set: (ref: { path: string }, data: unknown) => {
              const parts = ref.path.split("/");
              if (parts[0] === "quiz_attempts") {
                mockState.quizAttempts.set(`${parts[1]}::${parts[2]}`, data as QuizAttemptDoc);
              } else if (parts[0] === "course_progress") {
                mockState.courseProgress.set(`${parts[1]}::${parts[2]}`, data as CourseProgress);
              }
            },
          };
          return fn(tx);
        };
        const queued = mockState.txTail.then(run, run);
        mockState.txTail = queued.catch(() => undefined);
        return queued;
      },
    };
  },
}));

vi.mock("@/lib/serverFirestoreRest", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/serverFirestoreRest")>();
  return {
    ...actual,
    hasAdminCredentials: () => mockState.hasAdmin,
    getCloudAccount: async () => null,
    getCloudUserState: async (uid: string) => mockState.userStates.get(uid) ?? null,
    getCloudUserStateStatus: async (uid: string) => {
      const hit = mockState.userStates.get(uid);
      return hit
        ? { ok: true as const, data: hit, notFound: false as const, status: 200 as const }
        : { ok: false as const, data: null, notFound: true as const, status: 404 as const };
    },
    saveCloudUserState: async (state: Record<string, unknown>) => {
      if (typeof state.uid === "string") {
        mockState.userStates.set(state.uid, state);
      }
      return true;
    },
    updateCloudUserStateTx: async (
      uid: string,
      updater: (prev: Record<string, unknown> | null) => Record<string, unknown> | null
    ) => {
      const prev = (mockState.userStates.get(uid) as Record<string, unknown> | undefined) ?? null;
      const next = updater(prev);
      if (next) {
        mockState.userStates.set(uid, { ...(prev ?? {}), ...next });
      }
      return { ok: true, status: 200, data: next ?? prev };
    },
    getCloudRanking: async (uid: string) => mockState.rankings.get(uid) ?? null,
    saveCloudRanking: async (entry: StudentRankingEntry) => {
      mockState.rankings.set(entry.uid, entry);
      return true;
    },
    listCloudRankings: async () => Array.from(mockState.rankings.values()),
    getCloudCourse: async (slug: string) => mockState.courses.get(slug) ?? null,
    getCloudCourseCached: async (slug: string) => mockState.courses.get(slug) ?? null,
    getCloudCourseRaw: async (slug: string) => mockState.courses.get(slug) ?? null,
    getCloudCourseRawCover: async (slug: string) => {
      const hit = mockState.courses.get(slug);
      if (!hit || hit.status === "deleted" || hit.eduGate?.verdict === "blocked") return null;
      return hit.coverThumbnailUrl || hit.thumbnailUrl || null;
    },
    getCloudCourseRawStatus: async (slug: string) => {
      const hit = mockState.courses.get(slug);
      return hit
        ? { ok: true as const, data: hit, notFound: false as const }
        : { ok: false as const, data: null, notFound: true as const };
    },
    listCloudCourses: async () => Array.from(mockState.courses.values()),
    listCloudCoursesWithStatus: async () => ({
      courses: Array.from(mockState.courses.values()),
      complete: true,
    }),
    saveCloudCourse: async (course: Course) => {
      mockState.courses.set(course.slug, course);
      return true;
    },
    getSourceIndex: async () => null,
    saveSourceIndex: async () => true,
    getCachedCourseImport: async () => null,
    saveCachedCourseImport: async () => true,
    publishCatalogPing: async () => undefined,
    getCloudCertificate: async (certId: string) =>
      mockState.certificates.get(certId) ?? null,
    getCloudCertificateByShortCode: async (shortCode: string) => {
      const rec = mockState.shortCerts.get(shortCode);
      return rec ? mockState.certificates.get(rec.certId) ?? null : null;
    },
    saveCloudCertificate: async (cert: IssuedCertificate) => {
      mockState.certificates.set(cert.certId, cert);
      return true;
    },
    saveShortCertMap: async (rec: { shortCode: string; certId: string; createdAt: string }) => {
      mockState.shortCerts.set(rec.shortCode, rec);
      return true;
    },
  };
});

vi.mock("@/lib/repositories/progressRepo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/repositories/progressRepo")>();
  return {
    ...actual,
    progressRepo: {
      getCourseProgress: async (uid: string, slug: string) =>
        mockState.courseProgress.get(`${uid}::${slug}`) ?? null,
      getAllCourseProgress: async (uid: string) => {
        const out: Record<string, CourseProgress> = {};
        for (const [k, v] of mockState.courseProgress.entries()) {
          if (k.startsWith(`${uid}::`)) {
            out[k.slice(uid.length + 2)] = v;
          }
        }
        return out;
      },
      upsertCourseProgress: async (
        uid: string,
        slug: string,
        progress: CourseProgress
      ) => {
        mockState.upsertProgressCalls.push({ uid, slug, progress });
        mockState.courseProgress.set(`${uid}::${slug}`, progress);
        return true;
      },
    },
  };
});

vi.mock("@/lib/quizGenerator", () => ({
  createVerifiedAttemptId: () => `qa_test_${crypto.randomBytes(4).toString("hex")}`,
  getOrGenerateModuleQuizBank: async (course: Course, mod: { id: string; title: string }) => {
    const existing = mockState.quizBanks.get(`${course.slug}::${mod.id}`);
    if (existing) return existing;
    return {
      bankId: `qb_${course.slug}_${mod.id}`,
      courseSlug: course.slug,
      moduleId: mod.id,
      moduleTitle: mod.title,
      version: 1,
      groundingSource: "curated-bank",
      passThreshold: 70,
      generatedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      questions: Array.from({ length: 5 }, (_, idx) => ({
        id: `q${idx + 1}`,
        type: "single" as const,
        prompt: `Question ${idx + 1} on core engineering principle`,
        options: ["Correct answer", "Distractor A", "Distractor B", "Distractor C"],
        correctIndex: 0,
        conceptTag: `Concept ${idx + 1}`,
        bloomLevel: "apply" as const,
        explanation: "Because option 0 is grounded in the module lecture.",
      })),
    } satisfies QuizBankRecord;
  },
  getCachedQuizBank: async (bankId: string) => {
    for (const bank of mockState.quizBanks.values()) {
      if (bank.bankId === bankId) return bank;
    }
    return null;
  },
  listUserModuleAttempts: async (uid: string, courseSlug: string, moduleId: string) =>
    Array.from(mockState.quizAttempts.values())
      .filter(
        (a) =>
          a.uid === uid &&
          a.courseSlug === courseSlug &&
          a.moduleId === moduleId &&
          a.submitted
      )
      .map((a) => ({
        attemptId: a.attemptId,
        attemptNumber: a.attemptNumber,
        scorePercent: a.scorePercent ?? 0,
        correctCount: a.correctCount ?? 0,
        totalCount: a.totalCount ?? 5,
        passed: Boolean(a.passed),
        submittedAt: a.submittedAt || a.createdAt,
        missedConcepts: a.missedConcepts ?? [],
      })),
  saveQuizAttempt: async (doc: QuizAttemptDoc) => {
    mockState.quizAttempts.set(`${doc.uid}::${doc.attemptId}`, doc);
    return true;
  },
  getQuizAttempt: async (uid: string, attemptId: string) =>
    mockState.quizAttempts.get(`${uid}::${attemptId}`) ?? null,
}));

vi.mock("@/lib/institutionServer", () => ({
  getInstitution: async (id: string) => mockState.institutions.get(id) ?? null,
  getInstitutionFresh: async (id: string) => mockState.institutions.get(id) ?? null,
  listUserEnrollments: async () => [],
  propagateCourseProgressToInstitutions: async () => undefined,
  findPendingLinkRequestByCode: async () => mockState.pendingLinkRequest,
  patchDoc: async () => true,
  patchInstitution: async () => true,
  syncCollegeMirrorToUniversity: async () => undefined,
}));

vi.mock("@/lib/youtubeExtractor", () => ({
  extractPlaylistFull: async () => null,
  fetchChannelAvatarCached: async () => "https://yt3.googleusercontent.com/avatar",
  fetchOembedCached: async () => ({
    title: "Structured Python Data Structures Course",
    authorName: "CS Educator",
    authorUrl: "https://www.youtube.com/@cseducator",
    thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  }),
  fetchVideoDetailsMultiTier: async () => ({
    lengthSeconds: 1800,
    title: "Structured Python Data Structures Course",
    authorName: "CS Educator",
    authorUrl: "https://www.youtube.com/@cseducator",
    description: "Complete tutorial on Python algorithms and data structures.",
    watchHtml: "",
    tags: ["python", "algorithms", "tutorial"],
    youtubeCategoryId: "27",
    youtubeCategoryLabel: "Education",
    durationSource: "youtube-api" as const,
  }),
}));

vi.mock("@/lib/youtubeTranscript", () => ({
  extractTranscriptKeyConcepts: () => ["Recursion", "Graphs"],
  fetchYoutubeTranscript: async () => [],
  sliceTranscriptForWindow: () => [],
}));

import { createSignedSessionToken, SESSION_COOKIE_NAME } from "@/lib/authSession";
import {
  computeUserXpFromProgress,
  invalidateRankingsSnapshot,
} from "@/lib/ranking";
import { POST as userSyncPost } from "@/app/api/user-sync/route";
import { POST as quizStartPost } from "@/app/api/quiz/start/route";
import { POST as quizSubmitPost } from "@/app/api/quiz/submit/route";
import {
  GET as certificatesGet,
  POST as certificatesPost,
} from "@/app/api/certificates/route";
import { GET as coursesGet } from "@/app/api/courses/route";
import { GET as courseSlugGet } from "@/app/api/courses/[slug]/route";
import { GET as courseCoverGet } from "@/app/api/courses/[slug]/cover/route";
import { GET as rankingsGet } from "@/app/api/rankings/route";
import { POST as youtubeImportPost } from "@/app/api/youtube/import/route";
import { POST as acceptUniPost } from "@/app/api/institutions/[instId]/accept-university/route";

function setAuthSession(uid: string, email = "learner@example.com", displayName = "Ananya Rao") {
  mockState.cookies.set(
    SESSION_COOKIE_NAME,
    createSignedSessionToken(
      {
        uid,
        email,
        displayName,
        provider: "email",
        emailVerified: true,
        certNameConfirmed: true,
      },
      1
    )
  );
}

function makeCourseFixture(slug: string, overrides: Partial<Course> = {}): Course {
  return {
    slug,
    title: "Algorithms & Systems Mastery",
    subtitle: "Structured multi-lesson course",
    category: "computer-science",
    categoryLabel: "Computer Science",
    instructor: "Prof. Verma",
    creatorHandle: "https://www.youtube.com/@profverma",
    partnerBadge: "Structured Track",
    level: "Intermediate",
    format: "Full Course",
    durationHours: 6,
    thumbnailUrl: "https://i.ytimg.com/vi/abc123def45/hqdefault.jpg",
    primaryYoutubeId: "abc123def45",
    skills: ["Algorithms", "Graphs"],
    outcomes: ["Design efficient algorithms"],
    prerequisites: ["Basic programming"],
    ownerUid: "owner_secret_uid",
    ownerTokenHash: "secret_owner_token_hash_999",
    status: "active",
    certEligible: true,
    modules: [
      {
        id: `${slug}-m1`,
        title: "Module 1: Core Foundations",
        summary: "Three lessons",
        lessons: [
          {
            id: `${slug}-l1`,
            title: "Lesson 1",
            durationMinutes: 20,
            youtubeId: "abc123def45",
            summary: "Intro",
            chapters: [],
            quiz: [],
          },
          {
            id: `${slug}-l2`,
            title: "Lesson 2",
            durationMinutes: 20,
            youtubeId: "abc123def46",
            summary: "Middle",
            chapters: [],
            quiz: [],
          },
          {
            id: `${slug}-l3`,
            title: "Lesson 3",
            durationMinutes: 20,
            youtubeId: "abc123def47",
            summary: "End",
            chapters: [],
            quiz: [],
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("Write, Quiz, Certificate & Anti-Spoofing Security", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUTH_SESSION_SECRET = "veyskill_test_auth_secret_32chars_min";
    process.env.QUIZ_SIGNING_SECRET = "veyskill_test_quiz_secret_32chars_min";
    process.env.NEXT_PUBLIC_SITE_URL = "https://veyskill.in";
    mockState.cookies.clear();
    mockState.hasAdmin = true;
    mockState.userStates.clear();
    mockState.courseProgress.clear();
    mockState.courses.clear();
    mockState.certificates.clear();
    mockState.shortCerts.clear();
    mockState.rankings.clear();
    mockState.quizAttempts.clear();
    mockState.quizBanks.clear();
    mockState.savedCertCalls = 0;
    mockState.upsertProgressCalls = [];
    mockState.institutions.clear();
    mockState.pendingLinkRequest = null;
  });

  afterEach(() => {
    process.env = { ...prevEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("POST /api/user-sync ignores client-forged quizScores, defenseByLesson, moduleQuizScores, and certificatesCount, computing server certificatesCount", async () => {
    const uid = "email_sync_spoof";
    setAuthSession(uid, "spoof@example.com", "Rohan Mehta");

    // Server has 1 verified certificate for this user and existing progress with 0 quizzes
    mockState.certificates.set("VEY-2026-ABCD12", {
      certId: "VEY-2026-ABCD12",
      shortCode: "ABCD12",
      sha256Hash: "a".repeat(64),
      courseSlug: "algo-course",
      courseTitle: "Algo Course",
      certificateTitle: "Algo Course",
      instructor: "Prof. Verma",
      learnerName: "Rohan Mehta",
      issuedAt: "2026-01-01T00:00:00.000Z",
      averageScore: 90,
      totalHours: 4,
      skills: ["Algorithms"],
      verifyPath: "/verify/VEY-2026-ABCD12",
      assessmentMethod: "checkpoints",
      ownerUid: uid,
    });

    const req = new NextRequest("https://veyskill.in/api/user-sync", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://veyskill.in",
      },
      body: JSON.stringify({
        certificatesCount: 99,
        progressMap: {
          "algo-course": {
            completedLessonIds: ["l1"],
            quizScores: { l1: 100, l2: 100 },
            defenseByLesson: {
              l1: {
                prompt: "p",
                responseText: "r",
                score: 100,
                passed: true,
                feedback: "ok",
                matchedConcepts: [],
                evaluatedAt: "2026-01-01T00:00:00.000Z",
              },
            },
            moduleQuizScores: { m1: 100 },
            notesByLesson: { l1: "Legitimate note" },
          },
        },
      }),
    });

    const res = await userSyncPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      ranking: StudentRankingEntry;
    };
    expect(json.ok).toBe(true);

    // Server certificatesCount must be 1 (not forged 99)
    const savedRank = mockState.rankings.get(uid);
    expect(savedRank?.certificatesCount).toBe(1);
    expect(savedRank?.passedQuizzes).toBe(0);
    expect(savedRank?.defensesPassed).toBe(0);

    // Stored progress must preserve notes while dropping forged scores & defenses
    const savedProg = mockState.courseProgress.get(`${uid}::algo-course`);
    expect(savedProg?.notesByLesson).toEqual({ l1: "Legitimate note" });
    expect(savedProg?.quizScores).toEqual({});
    expect(savedProg?.defenseByLesson).toBeUndefined();
    expect(
      (savedProg as unknown as Record<string, unknown>)?.moduleQuizScores
    ).toBeUndefined();
  });

  it("POST /api/quiz/start & /api/quiz/submit fail closed in production without signing secret, reject duplicate/parallel submission, and award XP without N x 50 inflation", async () => {
    const course = makeCourseFixture("multi-lesson-course");
    mockState.courses.set(course.slug, course);

    // 1. Fail closed in production when signing secrets are absent (guest practice mode)
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.QUIZ_SIGNING_SECRET;
    delete process.env.AUTH_SESSION_SECRET;

    const failStart = await quizStartPost(
      new NextRequest("https://veyskill.in/api/quiz/start", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.70",
        },
        body: JSON.stringify({
          courseSlug: course.slug,
          moduleId: `${course.slug}-m1`,
        }),
      })
    );
    expect(failStart.status).toBe(503);
    assertNoVendorNamesInError(await failStart.json());

    const failSubmit = await quizSubmitPost(
      new NextRequest("https://veyskill.in/api/quiz/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.71",
        },
        body: JSON.stringify({
          attemptId: "forged.token",
          courseSlug: course.slug,
          moduleId: `${course.slug}-m1`,
          learnerName: "Test Learner",
          honorConfirmed: true,
          answers: { q1: [0] },
        }),
      })
    );
    expect(failSubmit.status).toBe(503);
    assertNoVendorNamesInError(await failSubmit.json());

    // 2. Restore secrets and sign in learner with all 3 module lessons completed
    vi.stubEnv("NODE_ENV", "test");
    process.env.AUTH_SESSION_SECRET = "veyskill_test_auth_secret_32chars_min";
    process.env.QUIZ_SIGNING_SECRET = "veyskill_test_quiz_secret_32chars_min";

    const uid = "email_quiz_runner";
    setAuthSession(uid, "quizzer@example.com", "Kavya Iyer");
    mockState.courseProgress.set(`${uid}::${course.slug}`, {
      completedLessonIds: [`${course.slug}-l1`, `${course.slug}-l2`, `${course.slug}-l3`],
      quizScores: {},
      notesByLesson: {},
    });

    const startRes = await quizStartPost(
      new NextRequest("https://veyskill.in/api/quiz/start", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.72",
        },
        body: JSON.stringify({
          courseSlug: course.slug,
          moduleId: `${course.slug}-m1`,
        }),
      })
    );
    expect(startRes.status).toBe(200);
    const startJson = (await startRes.json()) as {
      attemptId: string;
      questions: Array<{ id: string; options: string[] }>;
    };

    const answers: Record<string, number[]> = {};
    for (const q of startJson.questions) {
      const correctIdx = q.options.indexOf("Correct answer");
      answers[q.id] = [correctIdx >= 0 ? correctIdx : 0];
    }

    const makeSubmitReq = (ip: string) =>
      new NextRequest("https://veyskill.in/api/quiz/submit", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({
          attemptId: startJson.attemptId,
          courseSlug: course.slug,
          moduleId: `${course.slug}-m1`,
          learnerName: "Kavya Iyer",
          honorConfirmed: true,
          answers,
        }),
      });

    // Simulate parallel/duplicate submission race
    const [subA, subB] = await Promise.all([
      quizSubmitPost(makeSubmitReq("198.51.100.73")),
      quizSubmitPost(makeSubmitReq("198.51.100.74")),
    ]);
    const statuses = [subA.status, subB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const errRes = subA.status === 409 ? subA : subB;
    assertNoVendorNamesInError(await errRes.json());

    // Subsequent sequential duplicate submission must also return 409
    const subC = await quizSubmitPost(makeSubmitReq("198.51.100.75"));
    expect(subC.status).toBe(409);

    // Verify XP computation counts 1 module quiz (50 XP + 30 bonus), NOT 3 x 50 XP
    const updatedProg = mockState.courseProgress.get(`${uid}::${course.slug}`)!;
    const xp = computeUserXpFromProgress(
      { [course.slug]: updatedProg },
      0,
      0,
      new Map([[course.slug, course]])
    );
    expect(xp.passedQuizzes).toBe(1);
    expect(xp.completedLessons).toBe(3);
    // 3 * 25 (lessons) + 1 * 50 (quiz) + 30 (100% score bonus) = 155 XP (not 255+!)
    expect(xp.totalXp).toBe(155);
  });

  it("POST /api/certificates rejects missing server courseDoc (no body.averageScore fallback), enforces immutable .create(), and strips ownerTokenHash/ownerUid", async () => {
    const uid = "email_cert_user";
    setAuthSession(uid, "cert@example.com", "Vikram Desai");

    // 1. Missing server courseDoc -> 404 (never falls back to body.averageScore)
    const missingCourseRes = await certificatesPost(
      new NextRequest("https://veyskill.in/api/certificates", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
        },
        body: JSON.stringify({
          certId: "VEY-2026-ABCDEF",
          sha256Hash: "b".repeat(64),
          courseSlug: "nonexistent-course-slug",
          courseTitle: "Fake Course",
          learnerName: "Vikram Desai",
          averageScore: 100,
        }),
      })
    );
    expect(missingCourseRes.status).toBe(404);
    assertNoVendorNamesInError(await missingCourseRes.json());

    // 2. Real course + verified completion -> succeeds, immutable create blocks duplicate
    const course = makeCourseFixture("cert-eligible-course");
    mockState.courses.set(course.slug, course);
    mockState.courseProgress.set(`${uid}::${course.slug}`, {
      completedLessonIds: [`${course.slug}-l1`, `${course.slug}-l2`, `${course.slug}-l3`],
      quizScores: {
        [`${course.slug}-l1`]: 92,
        [`${course.slug}-l2`]: 92,
        [`${course.slug}-l3`]: 92,
      },
      notesByLesson: {},
    });

    const createPayload = {
      certId: "VEY-2026-XYZ789",
      sha256Hash: "c".repeat(64),
      courseSlug: course.slug,
      courseTitle: course.title,
      learnerName: "Vikram Desai",
      averageScore: 100, // client tries to inflate from 92 -> 100
    };

    const okRes = await certificatesPost(
      new NextRequest("https://veyskill.in/api/certificates", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
        },
        body: JSON.stringify(createPayload),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      ok: boolean;
      cert: Record<string, unknown>;
    };
    expect(okJson.cert.averageScore).toBe(92);
    expect("ownerUid" in okJson.cert).toBe(false);
    expect("ownerTokenHash" in okJson.cert).toBe(false);

    // Duplicate certificate ID rejected with 409
    const dupRes = await certificatesPost(
      new NextRequest("https://veyskill.in/api/certificates", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
        },
        body: JSON.stringify(createPayload),
      })
    );
    expect(dupRes.status).toBe(409);

    // GET /api/certificates also strips ownerUid/ownerTokenHash
    const getRes = await certificatesGet(
      new NextRequest("https://veyskill.in/api/certificates?certId=VEY-2026-XYZ789")
    );
    expect(getRes.status).toBe(200);
    const getJson = (await getRes.json()) as { cert: Record<string, unknown> };
    expect("ownerUid" in getJson.cert).toBe(false);
    expect("ownerTokenHash" in getJson.cert).toBe(false);
  });

  it("GET /api/courses, /api/courses/[slug], and /api/courses/[slug]/cover decode data:image covers and strip ownerTokenHash/ownerUid & inline base64", async () => {
    const pngBase64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const dataUri = `data:image/png;base64,${pngBase64}`;
    const course = makeCourseFixture("base64-cover-course", {
      thumbnailUrl: dataUri,
      coverThumbnailUrl: dataUri,
      ownerUid: "secret_owner_uid",
      ownerTokenHash: "secret_owner_hash",
    });
    mockState.courses.set(course.slug, course);

    const listRes = await coursesGet(
      new NextRequest("https://veyskill.in/api/courses")
    );
    expect(listRes.status).toBe(200);
    const listText = await listRes.text();
    expect(listText).not.toContain("data:image/");
    expect(listText).not.toContain("secret_owner_hash");
    expect(listText).not.toContain("secret_owner_uid");
    const listJson = JSON.parse(listText) as { courses: Course[] };
    const listed = listJson.courses.find((c) => c.slug === course.slug);
    expect(listed?.thumbnailUrl).toBe(`/api/courses/${course.slug}/cover`);

    const detailRes = await courseSlugGet(
      new NextRequest(`https://veyskill.in/api/courses/${course.slug}`),
      { params: Promise.resolve({ slug: course.slug }) }
    );
    expect(detailRes.status).toBe(200);
    const detailText = await detailRes.text();
    expect(detailText).not.toContain("data:image/");
    expect(detailText).not.toContain("secret_owner_hash");
    expect(detailText).not.toContain("secret_owner_uid");

    const coverRes = await courseCoverGet(
      new NextRequest(`https://veyskill.in/api/courses/${course.slug}/cover`),
      { params: Promise.resolve({ slug: course.slug }) }
    );
    expect(coverRes.status).toBe(200);
    expect(coverRes.headers.get("content-type")).toBe("image/png");
    const bytes = new Uint8Array(await coverRes.arrayBuffer());
    expect(bytes.byteLength).toBe(Buffer.from(pngBase64, "base64").byteLength);
  });

  it("GET /api/rankings masks raw uids, sets isCurrentUser, and sets Cache-Control: no-store", async () => {
    await invalidateRankingsSnapshot();
    const uid = "google_sensitive_uid_123";
    setAuthSession(uid, "ranked@example.com", "Meera Krishnan");

    mockState.rankings.set(uid, {
      uid,
      displayName: "Meera Krishnan",
      totalXp: 500,
      completedLessons: 10,
      passedQuizzes: 4,
      defensesPassed: 1,
      certificatesCount: 1,
      currentStreakDays: 3,
      longestStreakDays: 5,
      lastActiveDate: "2026-06-01",
      updatedAt: "2026-06-01T10:00:00.000Z",
    });
    mockState.rankings.set("email_other_999", {
      uid: "email_other_999",
      displayName: "Arjun Singh",
      totalXp: 300,
      completedLessons: 6,
      passedQuizzes: 2,
      defensesPassed: 0,
      certificatesCount: 0,
      currentStreakDays: 1,
      longestStreakDays: 2,
      lastActiveDate: "2026-06-01",
      updatedAt: "2026-06-01T09:00:00.000Z",
    });

    const res = await rankingsGet(
      new NextRequest("https://veyskill.in/api/rankings")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as {
      leaderboard: Array<{ uid: string; isCurrentUser: boolean }>;
    };
    const serialized = JSON.stringify(json.leaderboard);
    expect(serialized).not.toContain("google_sensitive_uid_123");
    expect(serialized).not.toContain("email_other_999");

    const me = json.leaderboard.find((e) => e.isCurrentUser);
    const other = json.leaderboard.find((e) => !e.isCurrentUser);
    expect(me?.uid).toMatch(/^r_[0-9a-f]{10}$/);
    expect(other?.uid).toMatch(/^r_[0-9a-f]{10}$/);
  });

  it("POST /api/youtube/import enforces validateSameOrigin, rate limiting, and strips ownerTokenHash", async () => {
    // 1. Cross-origin -> 403
    const crossRes = await youtubeImportPost(
      new NextRequest("https://veyskill.in/api/youtube/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://attacker.example",
          "sec-fetch-site": "cross-site",
          "x-forwarded-for": "198.51.100.80",
        },
        body: JSON.stringify({ action: "build", url: "dQw4w9WgXcQ" }),
      })
    );
    expect(crossRes.status).toBe(403);
    assertNoVendorNamesInError(await crossRes.json());

    // 2. Successful build strips ownerTokenHash
    setAuthSession("email_yt_importer", "creator@example.com", "Creator Name");
    const okBuild = await youtubeImportPost(
      new NextRequest("https://veyskill.in/api/youtube/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.81",
        },
        body: JSON.stringify({
          action: "build",
          mode: "long-video",
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        }),
      })
    );
    expect(okBuild.status).toBe(200);
    const buildText = await okBuild.text();
    expect(buildText).not.toContain("ownerTokenHash");

    // 3. Unauthenticated request -> strictly 401 fail-closed
    mockState.cookies.clear();
    const unauthRes = await youtubeImportPost(
      new NextRequest("https://veyskill.in/api/youtube/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.82",
        },
        body: JSON.stringify({ action: "inspect", url: "invalid" }),
      })
    );
    expect(unauthRes.status).toBe(401);
    assertNoVendorNamesInError(await unauthRes.json());

    // 4. Authenticated rate limiting -> 429 on burst (limit = 20)
    setAuthSession("email_rl_user", "rl@example.com", "Rate Limit Tester");
    let rlRes: Response | null = null;
    for (let i = 0; i < 24; i += 1) {
      const res = await youtubeImportPost(
        new NextRequest("https://veyskill.in/api/youtube/import", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://veyskill.in",
            "x-forwarded-for": "198.51.100.83",
          },
          body: JSON.stringify({ action: "inspect", url: "invalid" }),
        })
      );
      if (res.status === 429) {
        rlRes = res;
        break;
      }
    }
    expect(rlRes).not.toBeNull();
    expect(rlRes!.status).toBe(429);
    assertNoVendorNamesInError(await rlRes!.json());
  });

  it("POST /api/institutions/[instId]/accept-university rejects mismatched targetEmailHash", async () => {
    const uid = "email_college_coord";
    setAuthSession(uid, "dean@collegeA.edu", "Dr. Dean");
    mockState.institutions.set("inst_college_1", {
      institutionId: "inst_college_1",
      type: "college",
      name: "College A",
      coordinatorUid: uid,
      status: "active",
      courseSlugs: ["algo-course"],
    });
    mockState.pendingLinkRequest = {
      requestId: "req_1",
      universityId: "uni_1",
      universityName: "State University",
      targetEmailHash: crypto
        .createHash("sha256")
        .update("inst_email:other@collegeB.edu", "utf8")
        .digest("hex")
        .slice(0, 40),
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };

    const res = await acceptUniPost(
      new NextRequest(
        "https://veyskill.in/api/institutions/inst_college_1/accept-university",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://veyskill.in",
            "x-forwarded-for": "198.51.100.90",
          },
          body: JSON.stringify({ affiliationCode: "UNI-ABC234" }),
        }
      ),
      { params: Promise.resolve({ instId: "inst_college_1" }) }
    );
    expect(res.status).toBe(404);
    assertNoVendorNamesInError(await res.json());
  });
});
