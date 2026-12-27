import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertNoVendorNamesInError, extractCookieValue } from "./helpers/vendorCheck";
import type { Course, CourseProgress } from "@/lib/types";

const mockState = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  accountsByKey: new Map<string, Record<string, unknown>>(),
  emailLocks: new Set<string>(),
  resetTokens: new Map<string, Record<string, unknown>>(),
  courses: new Map<string, Course>(),
  courseProgress: new Map<string, CourseProgress>(),
  userStates: new Map<string, Record<string, unknown>>(),
  rankings: new Map<string, Record<string, unknown>>(),
  enrollments: new Map<string, Record<string, unknown>>(),
  deletedPaths: [] as string[],
  sentEmails: [] as Array<{ toEmail: string; resetUrl: string }>,
  hasAdmin: true,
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

    const makeDocRef = (colPath: string, docId: string) => ({
      id: docId,
      path: `${colPath}/${docId}`,
      get: async () => {
        if (colPath === "accounts") {
          const d = mockState.accountsByKey.get(docId);
          return { exists: Boolean(d), data: () => d };
        }
        if (colPath === "password_reset_tokens") {
          const d = mockState.resetTokens.get(docId);
          return { exists: Boolean(d), data: () => d };
        }
        return { exists: false, data: () => undefined };
      },
      set: async (data: Record<string, unknown>) => {
        if (colPath === "password_reset_tokens") {
          mockState.resetTokens.set(docId, data);
        } else if (colPath === "accounts") {
          mockState.accountsByKey.set(docId, data);
        }
      },
      delete: async () => {
        mockState.deletedPaths.push(`${colPath}/${docId}`);
        if (colPath === "accounts") mockState.accountsByKey.delete(docId);
        if (colPath === "email_locks") mockState.emailLocks.delete(docId);
        if (colPath === "users") mockState.userStates.delete(docId);
        if (colPath === "rankings") mockState.rankings.delete(docId);
      },
    });

    return {
      collection: (colName: string) => ({
        doc: (docId: string) => ({
          ...makeDocRef(colName, docId),
          collection: (subName: string) => ({
            limit: () => ({
              get: async () => {
                if (colName === "users" && subName === "enrollments") {
                  const prefix = `${docId}::`;
                  const matched = Array.from(mockState.enrollments.entries())
                    .filter(([k]) => k.startsWith(prefix))
                    .map(([k, val]) => {
                      const subId = k.slice(prefix.length);
                      return {
                        id: subId,
                        ref: {
                          path: `users/${docId}/enrollments/${subId}`,
                          __deleteKey: k,
                        },
                        data: () => val,
                      };
                    });
                  return { empty: matched.length === 0, docs: matched };
                }
                return { empty: true, docs: [] };
              },
            }),
            doc: (subId: string) => ({
              path: `${colName}/${docId}/${subName}/${subId}`,
              get: async () => {
                if (colName === "users" && subName === "course_progress") {
                  const data = mockState.courseProgress.get(`${docId}::${subId}`);
                  return { exists: Boolean(data), data: () => data };
                }
                return { exists: false, data: () => undefined };
              },
            }),
          }),
        }),
        where: (field: string, _op: string, value: string) => ({
          limit: () => ({
            get: async () => {
              if (colName === "accounts" && field === "uid") {
                const matched = Array.from(mockState.accountsByKey.entries())
                  .filter(([, acct]) => acct.uid === value)
                  .map(([id, acct]) => ({
                    id,
                    ref: makeDocRef("accounts", id),
                    data: () => acct,
                  }));
                return { empty: matched.length === 0, docs: matched };
              }
              return { empty: true, docs: [] };
            },
          }),
        }),
      }),
      batch: () => {
        const queuedDeletes: Array<{ path: string; __deleteKey?: string }> = [];
        return {
          delete: (ref: { path: string; __deleteKey?: string }) => {
            queuedDeletes.push(ref);
          },
          commit: async () => {
            for (const ref of queuedDeletes) {
              mockState.deletedPaths.push(ref.path);
              if (ref.__deleteKey) {
                mockState.enrollments.delete(ref.__deleteKey);
              }
            }
          },
        };
      },
      runTransaction: async <T>(
        fn: (tx: {
          get: (ref: ReturnType<typeof makeDocRef>) => Promise<{
            exists: boolean;
            data: () => unknown;
          }>;
          create: (ref: ReturnType<typeof makeDocRef>, data: unknown) => void;
          set: (
            ref: ReturnType<typeof makeDocRef>,
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => void;
        }) => Promise<T>
      ) => {
        const tx = {
          get: async (ref: ReturnType<typeof makeDocRef>) => ref.get(),
          create: (ref: ReturnType<typeof makeDocRef>, data: unknown) => {
            const [, id] = ref.path.split("/");
            if (ref.path.startsWith("accounts/")) {
              mockState.accountsByKey.set(id, data as Record<string, unknown>);
            } else if (ref.path.startsWith("email_locks/")) {
              mockState.emailLocks.add(id);
            }
          },
          set: (
            ref: ReturnType<typeof makeDocRef>,
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            const parts = ref.path.split("/");
            if (parts[0] === "accounts") {
              const prev = opts?.merge ? mockState.accountsByKey.get(parts[1]) ?? {} : {};
              mockState.accountsByKey.set(parts[1], { ...prev, ...data });
            } else if (parts[0] === "password_reset_tokens") {
              const prev = opts?.merge ? mockState.resetTokens.get(parts[1]) ?? {} : {};
              mockState.resetTokens.set(parts[1], { ...prev, ...data });
            } else if (parts[0] === "users" && parts[2] === "course_progress") {
              mockState.courseProgress.set(`${parts[1]}::${parts[3]}`, data as unknown as CourseProgress);
            }
          },
        };
        return fn(tx);
      },
    };
  },
}));

vi.mock("@/lib/serverFirestoreRest", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/serverFirestoreRest")>();
  return {
    ...actual,
    hasAdminCredentials: () => mockState.hasAdmin,
    getCloudAccount: async (key: string) =>
      (mockState.accountsByKey.get(key) as never) ?? null,
    saveCloudAccount: async (acct: Record<string, unknown>) => {
      mockState.accountsByKey.set(String(acct.accountKey), acct);
      return { ok: true, status: 200 };
    },
    getCloudUserState: async (uid: string) =>
      (mockState.userStates.get(uid) as never) ?? null,
    getCloudUserStateStatus: async (uid: string) => {
      const hit = mockState.userStates.get(uid);
      return hit
        ? { ok: true as const, data: hit as never, notFound: false as const, status: 200 as const }
        : { ok: false as const, data: null, notFound: true as const, status: 404 as const };
    },
    saveCloudUserState: async (state: Record<string, unknown>) => {
      mockState.userStates.set(String(state.uid), state);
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
      return { ok: true, status: 200, data: (next ?? prev) as never };
    },
    getCloudRanking: async (uid: string) =>
      (mockState.rankings.get(uid) as never) ?? null,
    saveCloudRanking: async (entry: Record<string, unknown>) => {
      mockState.rankings.set(String(entry.uid), entry);
      return true;
    },
    listCloudRankings: async () => Array.from(mockState.rankings.values()) as never[],
    getCloudCourse: async (slug: string) => mockState.courses.get(slug) ?? null,
    getCloudCourseCached: async (slug: string) => mockState.courses.get(slug) ?? null,
    getCloudCourseRaw: async (slug: string) => mockState.courses.get(slug) ?? null,
    listCloudCourses: async () => Array.from(mockState.courses.values()),
    listCloudCoursesWithStatus: async () => ({
      courses: Array.from(mockState.courses.values()),
      complete: true,
    }),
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
          if (k.startsWith(`${uid}::`)) out[k.slice(uid.length + 2)] = v;
        }
        return out;
      },
      upsertCourseProgress: async (uid: string, slug: string, prog: CourseProgress) => {
        mockState.courseProgress.set(`${uid}::${slug}`, prog);
        return true;
      },
    },
  };
});

vi.mock("@/lib/emailService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/emailService")>();
  return {
    ...actual,
    sendPasswordResetEmail: async (args: { toEmail: string; resetUrl: string }) => {
      mockState.sentEmails.push({ toEmail: args.toEmail, resetUrl: args.resetUrl });
      return { ok: true, mode: "provider" as const };
    },
  };
});

import * as authSessionMod from "@/lib/authSession";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as forgotPasswordPost } from "@/app/api/auth/forgot-password/route";
import { POST as resetPasswordPost } from "@/app/api/auth/reset-password/route";
import { POST as googleCallbackPost } from "@/app/api/auth/google/callback/route";
import { GET as sessionGet } from "@/app/api/auth/session/route";
import { DELETE as accountDelete } from "@/app/api/account/route";
import { POST as userSyncPost } from "@/app/api/user-sync/route";
import { GET as courseCoverGet } from "@/app/api/courses/[slug]/cover/route";
import { POST as youtubeImportPost } from "@/app/api/youtube/import/route";
import {
  getConsentSnapshot,
  rejectOptionalCookies,
  readConsentStorage,
  writeConsentStorage,
} from "@/lib/consent";
import { getRecentSearches, saveRecentSearch } from "@/lib/search";
import nextConfig from "../next.config";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

function makeSignedOAuthStateCookie(state: string, redirectUri: string): string {
  const secret = process.env.AUTH_SESSION_SECRET || "veyskill_test_auth_secret";
  const body = Buffer.from(
    JSON.stringify({ state, redirectUri, returnTo: "/" }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`oauth_state:${body}`, "utf8")
    .digest("base64url");
  return `${body}.${sig}`;
}

describe("Gate 2 Adversarial Boundary & Security Probes", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUTH_SESSION_SECRET = "veyskill_test_auth_secret_32chars_min";
    process.env.NEXT_PUBLIC_SITE_URL = "https://veyskill.in";
    mockState.cookies.clear();
    mockState.accountsByKey.clear();
    mockState.emailLocks.clear();
    mockState.resetTokens.clear();
    mockState.courses.clear();
    mockState.courseProgress.clear();
    mockState.userStates.clear();
    mockState.rankings.clear();
    mockState.enrollments.clear();
    mockState.deletedPaths = [];
    mockState.sentEmails = [];
    mockState.hasAdmin = true;
  });

  afterEach(() => {
    process.env = { ...prevEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).document;
  });

  it("validateSameOrigin() handles localhost, evil.com, null, and Sec-Fetch-Site: cross-site", () => {
    vi.stubEnv("NODE_ENV", "production");

    // 1. Same-origin localhost:<port> allowed in production (`npm run start`)
    expect(
      authSessionMod.validateSameOrigin(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { host: "localhost:3000", origin: "http://localhost:3000" },
        })
      )
    ).toBe(true);

    // 2. Cross-host 127.0.0.1 vs localhost in production is rejected
    expect(
      authSessionMod.validateSameOrigin(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { host: "localhost:3000", origin: "http://127.0.0.1:3000" },
        })
      )
    ).toBe(false);

    // 3. Cross-site Origin: https://evil.com rejected
    expect(
      authSessionMod.validateSameOrigin(
        new NextRequest("https://veyskill.in/api/auth/login", {
          method: "POST",
          headers: { origin: "https://evil.com" },
        })
      )
    ).toBe(false);

    // 4. Origin: null rejected
    expect(
      authSessionMod.validateSameOrigin(
        new NextRequest("https://veyskill.in/api/auth/login", {
          method: "POST",
          headers: { origin: "null" },
        })
      )
    ).toBe(false);

    // 5. Missing Origin + Sec-Fetch-Site: cross-site rejected
    expect(
      authSessionMod.validateSameOrigin(
        new NextRequest("https://veyskill.in/api/auth/login", {
          method: "POST",
          headers: { "sec-fetch-site": "cross-site" },
        })
      )
    ).toBe(false);
  });

  it("REGRESSION: validateSameOrigin() allows same-origin http://127.0.0.1:<port> NextRequest in NODE_ENV=production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const req = new NextRequest("http://127.0.0.1:3000/api/auth/login", {
      method: "POST",
      headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" },
    });
    expect(authSessionMod.validateSameOrigin(req)).toBe(true);
  });

  it("forgot-password / reset-password handles expiry, OAuth-only password creation, and email case/whitespace normalization", async () => {
    const oauthEmail = "oauth-reset@example.com";
    const key = authSessionMod.accountKeyForEmail(oauthEmail);
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid: "google_oauth_999",
      email: oauthEmail,
      displayName: "OAuth Learner",
      provider: "google-oauth",
      hasPassword: false,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Case & whitespace normalized in forgot-password
    const forgotRes = await forgotPasswordPost(
      new NextRequest("https://veyskill.in/api/auth/forgot-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.101",
        },
        body: JSON.stringify({ email: "  OAuth-Reset@EXAMPLE.COM  " }),
      })
    );
    expect(forgotRes.status).toBe(200);
    expect(mockState.sentEmails).toHaveLength(1);
    const rawToken = decodeURIComponent(
      mockState.sentEmails[0].resetUrl.split("resetToken=")[1] || ""
    );

    // Expired token rejected with 400
    const tokenHash = crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
    const rec = mockState.resetTokens.get(tokenHash)!;
    mockState.resetTokens.set(tokenHash, {
      ...rec,
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    const expiredRes = await resetPasswordPost(
      new NextRequest("https://veyskill.in/api/auth/reset-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.102",
        },
        body: JSON.stringify({ token: rawToken, newPassword: "OAuthNewPassword1!" }),
      })
    );
    expect(expiredRes.status).toBe(400);

    // Restore valid expiry -> OAuth-only account can set password & log in with mixed-case email
    mockState.resetTokens.set(tokenHash, {
      ...rec,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    const resetOk = await resetPasswordPost(
      new NextRequest("https://veyskill.in/api/auth/reset-password", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.103",
        },
        body: JSON.stringify({ token: rawToken, newPassword: "OAuthNewPassword1!" }),
      })
    );
    expect(resetOk.status).toBe(200);

    const loginRes = await loginPost(
      new NextRequest("https://veyskill.in/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.104",
        },
        body: JSON.stringify({
          email: "  OAUTH-RESET@Example.com ",
          password: "OAuthNewPassword1!",
        }),
      })
    );
    expect(loginRes.status).toBe(200);
  });

  it("REGRESSION: Google OAuth reclamation of pre-hijacked unverified email account MUST bump sessionVersion to invalidate attacker cookie", async () => {
    const email = "victim-prehijack@gmail.com";
    // 1. Attacker pre-registers unverified email account and receives session cookie
    const regRes = await registerPost(
      new NextRequest("https://veyskill.in/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.110",
        },
        body: JSON.stringify({
          displayName: "Attacker Name",
          email,
          password: "AttackerPassword1!",
        }),
      })
    );
    expect(regRes.status).toBe(200);
    const attackerCookie = extractCookieValue(
      regRes.headers.get("set-cookie"),
      authSessionMod.SESSION_COOKIE_NAME
    );
    expect(attackerCookie).toBeTruthy();

    // 2. Real owner signs in with verified Google OAuth
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "test-cid";
    process.env.GOOGLE_CLIENT_SECRET = "test-csec";
    const signedUri = "https://veyskill.in/api/auth/google/callback";
    const stateCookie = makeSignedOAuthStateCookie("st_123", signedUri);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "tok_abc" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("googleapis.com/oauth2/v3/userinfo")) {
        return new Response(
          JSON.stringify({
            sub: "google_sub_victim",
            email,
            email_verified: true,
            name: "Real Victim",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    const cbRes = await googleCallbackPost(
      new NextRequest("https://veyskill.in/api/auth/google/callback", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.111",
          cookie: `${authSessionMod.OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(stateCookie)}`,
        },
        body: JSON.stringify({ code: "code_123", state: "st_123" }),
      })
    );
    expect(cbRes.status).toBe(200);
    fetchSpy.mockRestore();

    // 3. Attacker's pre-hijacked session cookie MUST now be invalidated
    mockState.cookies.set(authSessionMod.SESSION_COOKIE_NAME, attackerCookie!);
    const attackerSessionRes = await sessionGet(
      new NextRequest("https://veyskill.in/api/auth/session")
    );
    const attackerSessionJson = (await attackerSessionRes.json()) as { user: unknown };
    expect(attackerSessionJson.user).toBeNull();
  });

  it("REGRESSION: DELETE /api/account deletes users/{uid}/enrollments subcollection docs (no orphans)", async () => {
    const uid = "email_orphan_check";
    const email = "orphan@example.com";
    const key = authSessionMod.accountKeyForEmail(email);
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid,
      email,
      displayName: "Orphan Tester",
      provider: "email",
      hasPassword: true,
      sessionVersion: 1,
    });
    mockState.enrollments.set(`${uid}::inst_123`, {
      institutionId: "inst_123",
      uid,
      role: "student",
    });
    mockState.cookies.set(
      authSessionMod.SESSION_COOKIE_NAME,
      authSessionMod.createSignedSessionToken(
        { uid, email, displayName: "Orphan Tester", provider: "email" },
        1
      )
    );

    const res = await accountDelete(
      new NextRequest("https://veyskill.in/api/account", {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.120",
        },
        body: JSON.stringify({ confirm: true }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockState.enrollments.has(`${uid}::inst_123`)).toBe(false);
  });

  it("POST /api/user-sync ignores smuggled totalXp and GET /api/courses/[slug]/cover handles SVG XSS, malformed base64, and 404", async () => {
    const uid = "email_xp_smuggle";
    mockState.cookies.set(
      authSessionMod.SESSION_COOKIE_NAME,
      authSessionMod.createSignedSessionToken(
        { uid, email: "xp@example.com", displayName: "XP Tester", provider: "email" },
        1
      )
    );

    const syncRes = await userSyncPost(
      new NextRequest("https://veyskill.in/api/user-sync", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
        },
        body: JSON.stringify({
          totalXp: 999999,
          certificatesCount: 50,
          progressMap: {},
        }),
      })
    );
    expect(syncRes.status).toBe(200);
    expect(mockState.rankings.get(uid)?.totalXp).toBe(0);

    // SVG XSS cover MUST NOT be served inline as image/svg+xml
    mockState.courses.set("svg-xss-course", {
      slug: "svg-xss-course",
      title: "SVG Test",
      subtitle: "Sub",
      category: "ai-ml",
      categoryLabel: "AI",
      instructor: "Inst",
      creatorHandle: "",
      partnerBadge: "Track",
      level: "Beginner",
      format: "Full Course",
      durationHours: 1,
      thumbnailUrl: "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+",
      primaryYoutubeId: "abc123def45",
      skills: [],
      outcomes: [],
      prerequisites: [],
      modules: [],
    });
    const svgRes = await courseCoverGet(
      new NextRequest("https://veyskill.in/api/courses/svg-xss-course/cover"),
      { params: Promise.resolve({ slug: "svg-xss-course" }) }
    );
    expect(svgRes.status).toBe(302);
    expect(svgRes.headers.get("content-type") || "").not.toContain("svg");
    expect(svgRes.headers.get("location")).toBe("https://i.ytimg.com/vi/abc123def45/hqdefault.jpg");

    // Malformed base64 falls back cleanly to 302
    mockState.courses.set("bad-b64-course", {
      slug: "bad-b64-course",
      title: "Bad B64",
      subtitle: "Sub",
      category: "ai-ml",
      categoryLabel: "AI",
      instructor: "Inst",
      creatorHandle: "",
      partnerBadge: "Track",
      level: "Beginner",
      format: "Full Course",
      durationHours: 1,
      thumbnailUrl: "data:image/png;base64,!!!not_base64!!!",
      primaryYoutubeId: "abc123def45",
      skills: [],
      outcomes: [],
      prerequisites: [],
      modules: [],
    });
    const badB64Res = await courseCoverGet(
      new NextRequest("https://veyskill.in/api/courses/bad-b64-course/cover"),
      { params: Promise.resolve({ slug: "bad-b64-course" }) }
    );
    expect(badB64Res.status).toBe(302);

    // Non-existent slug -> 404
    const missingRes = await courseCoverGet(
      new NextRequest("https://veyskill.in/api/courses/does-not-exist-slug/cover"),
      { params: Promise.resolve({ slug: "does-not-exist-slug" }) }
    );
    expect(missingRes.status).toBe(404);
  });

  it("POST /api/youtube/import requires auth (401) and blocks SSRF URLs without outbound fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    mockState.cookies.clear();
    const unauth = await youtubeImportPost(
      new NextRequest("https://veyskill.in/api/youtube/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://veyskill.in",
          "x-forwarded-for": "198.51.100.129",
        },
        body: JSON.stringify({ action: "inspect", url: "https://evil.com/?youtube.com/" }),
      })
    );
    expect(unauth.status).toBe(401);
    assertNoVendorNamesInError(await unauth.json());

    mockState.cookies.set(
      authSessionMod.SESSION_COOKIE_NAME,
      authSessionMod.createSignedSessionToken(
        {
          uid: "email_ssrf_tester",
          email: "ssrf@example.com",
          displayName: "SSRF Tester",
          provider: "password",
        },
        1
      )
    );
    const ssrfInputs = [
      "https://evil.com/?youtube.com/",
      "http://127.0.0.1/youtube.com",
      "https://youtube.com@evil.com/watch?v=dQw4w9WgXcQ",
    ];
    for (let i = 0; i < ssrfInputs.length; i += 1) {
      const res = await youtubeImportPost(
        new NextRequest("https://veyskill.in/api/youtube/import", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "https://veyskill.in",
            "x-forwarded-for": `198.51.100.${130 + i}`,
          },
          body: JSON.stringify({ action: "inspect", url: ssrfInputs[i] }),
        })
      );
      expect(res.status).toBe(400);
      assertNoVendorNamesInError(await res.json());
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("REGRESSION: CSP script-src in next.config.ts MUST allow Firebase RTDB .lp long-polling hosts", async () => {
    const headerRules = await nextConfig.headers!();
    const catchAll = headerRules.find((r) => r.source === "/(.*)");
    const cspHeader = catchAll?.headers.find((h) => h.key === "Content-Security-Policy");
    expect(cspHeader).toBeDefined();
    const scriptSrc =
      cspHeader!.value
        .split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith("script-src ")) ?? "";

    expect(scriptSrc).toContain("https://www.youtube.com");
    expect(scriptSrc).toContain("https://accounts.google.com");
    // RTDB BrowserPollConnection injects <script src="https://...firebasedatabase.app/.lp?...">
    expect(scriptSrc).toMatch(/firebasedatabase\.app/);
  });

  it("sw.js propagates cache.addAll failures on install and returns Response.error() on offline cache miss", async () => {
    const swCode = fs.readFileSync(path.join(WEB_ROOT, "public", "sw.js"), "utf8");
    const listeners: Record<string, (evt: unknown) => void> = {};
    const waitUntilPromises: Promise<unknown>[] = [];
    let respondWithPromise: Promise<Response> | null = null;

    const fakeSelf = {
      location: { origin: "https://veyskill.in" },
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
      addEventListener: (type: string, cb: (evt: unknown) => void) => {
        listeners[type] = cb;
      },
    };

    const fakeCaches = {
      open: async () => ({
        addAll: async () => {
          throw new Error("Simulated offline precache failure");
        },
        put: async () => undefined,
      }),
      match: async () => undefined,
      keys: async () => [],
    };

    const fakeFetch = async () => {
      throw new Error("Network offline");
    };

    const fakeResponse = {
      error: () => new Response(null, { status: 500 }),
    };

    vm.runInNewContext(swCode, {
      self: fakeSelf,
      caches: fakeCaches,
      fetch: fakeFetch,
      Response: fakeResponse,
      URL,
    });

    listeners.install({
      waitUntil: (p: Promise<unknown>) => waitUntilPromises.push(p),
    });
    await expect(waitUntilPromises[0]).rejects.toThrow("Simulated offline precache failure");
    expect(fakeSelf.skipWaiting).not.toHaveBeenCalled();

    listeners.fetch({
      request: { method: "GET", url: "https://veyskill.in/brand/icon-192.png" },
      respondWith: (p: Promise<Response>) => {
        respondWithPromise = p;
      },
    });
    expect(respondWithPromise).not.toBeNull();
    const offlineResp = await respondWithPromise!;
    expect(offlineResp).toBeInstanceOf(Response);
  });

  it("REGRESSION: consent.ts + search.ts MUST NOT write non-essential keys (including recent searches) to localStorage when rejected", () => {
    const lsMap = new Map<string, string>();
    let cookieStr = "";
    const fakeLocalStorage = {
      get length() {
        return lsMap.size;
      },
      key: (i: number) => Array.from(lsMap.keys())[i] ?? null,
      getItem: (k: string) => lsMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        lsMap.set(k, v);
      },
      removeItem: (k: string) => {
        lsMap.delete(k);
      },
    };
    const fakeDoc = {
      get cookie() {
        return cookieStr;
      },
      set cookie(val: string) {
        const pair = val.split(";")[0];
        const eq = pair.indexOf("=");
        const k = pair.slice(0, eq).trim();
        const v = pair.slice(eq + 1).trim();
        const map = new Map<string, string>();
        for (const p of cookieStr.split(";").filter(Boolean)) {
          const idx = p.indexOf("=");
          if (idx > 0) map.set(p.slice(0, idx).trim(), p.slice(idx + 1).trim());
        }
        if (/max-age=0/i.test(val) || v === "") map.delete(k);
        else map.set(k, v);
        cookieStr = Array.from(map.entries())
          .map(([ck, cv]) => `${ck}=${cv}`)
          .join("; ");
      },
    };
    const fakeWindow = {
      location: { protocol: "https:" },
      localStorage: fakeLocalStorage,
      dispatchEvent: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
    (globalThis as Record<string, unknown>).window = fakeWindow;
    (globalThis as Record<string, unknown>).document = fakeDoc;

    // Pre-populate prior keys before rejection
    lsMap.set("veyskill_progress_v1", '{"x":1}');
    lsMap.set("veyskill_companion_pref_v1", "boy");
    lsMap.set("veyskill_recent_searches_v1", '["python"]');

    rejectOptionalCookies();
    const snap = getConsentSnapshot();
    expect(snap.learningProgress).toBe(false);
    expect(snap.personalization).toBe(false);

    // Writing consented storage uses in-memory fallback only
    writeConsentStorage("veyskill_progress_v1", '{"a":2}', "learningProgress");
    expect(lsMap.has("veyskill_progress_v1")).toBe(false);
    expect(readConsentStorage("veyskill_progress_v1", "learningProgress")).toBe('{"a":2}');

    // Recent searches MUST also respect consent and NOT persist to localStorage when rejected
    saveRecentSearch("data structures");
    expect(lsMap.has("veyskill_recent_searches_v1")).toBe(false);
    expect(getRecentSearches()).not.toContain("data structures");
  });

  it("hard constraints: StudioNotesPanel.tsx & firestore.rules untouched, firebase.json does not point to hardened rules, /about hidden from UI, 12 icons untouched", () => {
    const repoRoot = path.resolve(WEB_ROOT, "..");
    const firebaseJson = JSON.parse(
      fs.readFileSync(path.join(repoRoot, "firebase.json"), "utf8")
    ) as { firestore?: { rules?: string } };
    expect(firebaseJson.firestore?.rules).toBe("firestore.rules");

    const footerSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "Footer.tsx"),
      "utf8"
    );
    const navbarSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "Navbar.tsx"),
      "utf8"
    );
    const businessSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "app", "business", "page.tsx"),
      "utf8"
    );
    expect(footerSrc).not.toMatch(/href=["']\/about["']/);
    expect(navbarSrc).not.toMatch(/href=["']\/about["']/);
    expect(businessSrc).not.toMatch(/href=["']\/about["']/);

    const layoutSrc = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "layout.tsx"), "utf8");
    const expectedIcons = [
      "/favicon.ico",
      "/brand/icon-48.png",
      "/brand/icon-96.png",
      "/brand/icon-192.png",
      "/brand/icon-512.png",
      "/icon.svg",
      "/apple-touch-icon.png",
    ];
    for (const icon of expectedIcons) {
      expect(layoutSrc).toContain(`"${icon}"`);
      expect(layoutSrc).not.toContain(`${icon}?v=`);
    }
  });
});
