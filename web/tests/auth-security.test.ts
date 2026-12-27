import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertNoVendorNamesInError,
  extractCookieValue,
} from "./helpers/vendorCheck";

interface MockAccount {
  accountKey: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  passwordHash?: string;
  provider: "email" | "google-oauth";
  hasPassword: boolean;
  emailVerified: boolean;
  certNameConfirmed: boolean;
  sessionVersion: number;
  createdAt: string;
  updatedAt: string;
}

interface MockResetRecord {
  tokenHash: string;
  accountKey: string;
  uid: string;
  email: string;
  used: boolean;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
}

const mockState = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  accountsByKey: new Map<string, MockAccount>(),
  emailLocks: new Set<string>(),
  resetTokens: new Map<string, MockResetRecord>(),
  userStates: new Map<string, Record<string, unknown>>(),
  rankings: new Map<string, Record<string, unknown>>(),
  deletedPaths: [] as string[],
  sentEmails: [] as Array<{ toEmail: string; resetUrl: string }>,
  hasAdmin: true,
  googleExchangeResult: null as {
    uid: string;
    email: string;
    displayName: string;
    provider: "google-oauth";
    emailVerified: boolean;
  } | null,
  lastGoogleExchangeArgs: null as { code: string; redirectUri: string } | null,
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
  getAdminDb: async () => {
    if (!mockState.hasAdmin) return null;

    const makeDocRef = (colName: string, docId: string) => ({
      id: docId,
      path: `${colName}/${docId}`,
      get: async () => {
        if (colName === "accounts") {
          const data = mockState.accountsByKey.get(docId);
          return { exists: Boolean(data), data: () => data };
        }
        if (colName === "email_locks") {
          const exists = mockState.emailLocks.has(docId);
          return { exists, data: () => (exists ? { locked: true } : undefined) };
        }
        if (colName === "password_reset_tokens") {
          const data = mockState.resetTokens.get(docId);
          return { exists: Boolean(data), data: () => data };
        }
        return { exists: false, data: () => undefined };
      },
      set: async (data: Record<string, unknown>) => {
        if (colName === "password_reset_tokens") {
          mockState.resetTokens.set(docId, data as unknown as MockResetRecord);
        } else if (colName === "accounts") {
          mockState.accountsByKey.set(docId, data as unknown as MockAccount);
        }
      },
      delete: async () => {
        mockState.deletedPaths.push(`${colName}/${docId}`);
        if (colName === "accounts") mockState.accountsByKey.delete(docId);
        if (colName === "email_locks") mockState.emailLocks.delete(docId);
        if (colName === "users") mockState.userStates.delete(docId);
        if (colName === "rankings") mockState.rankings.delete(docId);
      },
    });

    return {
      collection: (colName: string) => ({
        doc: (docId: string) => ({
          ...makeDocRef(colName, docId),
          collection: (subName: string) => ({
            limit: () => ({
              get: async () => {
                void subName;
                return { empty: true, docs: [] };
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
      batch: () => ({
        delete: () => undefined,
        commit: async () => undefined,
      }),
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
            const [col, id] = ref.path.split("/");
            if (col === "accounts") {
              mockState.accountsByKey.set(id, data as MockAccount);
            } else if (col === "email_locks") {
              mockState.emailLocks.add(id);
            }
          },
          set: (
            ref: ReturnType<typeof makeDocRef>,
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            const [col, id] = ref.path.split("/");
            if (col === "accounts") {
              const prev = opts?.merge
                ? mockState.accountsByKey.get(id) ?? {}
                : {};
              mockState.accountsByKey.set(id, {
                ...prev,
                ...data,
              } as MockAccount);
            } else if (col === "password_reset_tokens") {
              const prev = opts?.merge
                ? mockState.resetTokens.get(id) ?? {}
                : {};
              mockState.resetTokens.set(id, {
                ...prev,
                ...data,
              } as MockResetRecord);
            }
          },
        };
        return fn(tx);
      },
    };
  },
}));

vi.mock("@/lib/serverFirestoreRest", () => ({
  hasAdminCredentials: () => mockState.hasAdmin,
  getCloudAccount: async (accountKey: string) =>
    mockState.accountsByKey.get(accountKey) ?? null,
  saveCloudAccount: async (account: MockAccount) => {
    mockState.accountsByKey.set(account.accountKey, account);
    return { ok: true, status: 200 };
  },
  getCloudUserState: async (uid: string) =>
    mockState.userStates.get(uid) ?? null,
  saveCloudUserState: async (state: Record<string, unknown>) => {
    if (typeof state.uid === "string") {
      mockState.userStates.set(state.uid, state);
    }
    return true;
  },
  getCloudRanking: async (uid: string) => mockState.rankings.get(uid) ?? null,
}));

vi.mock("@/lib/institutionServer", () => ({
  getActiveAffiliationsForUser: async () => [],
}));

vi.mock("@/lib/repositories/progressRepo", () => ({
  progressRepo: {
    getAllCourseProgress: async () => ({}),
  },
}));

vi.mock("@/lib/emailService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/emailService")>();
  return {
    ...actual,
    sendPasswordResetEmail: async (args: {
      toEmail: string;
      resetUrl: string;
      hostname?: string;
    }) => {
      mockState.sentEmails.push({
        toEmail: args.toEmail,
        resetUrl: args.resetUrl,
      });
      return { ok: true, mode: "provider" as const };
    },
  };
});

import * as authSessionMod from "@/lib/authSession";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as updatePasswordPost } from "@/app/api/auth/update-password/route";
import { POST as forgotPasswordPost } from "@/app/api/auth/forgot-password/route";
import { POST as resetPasswordPost } from "@/app/api/auth/reset-password/route";
import { POST as googleCallbackPost } from "@/app/api/auth/google/callback/route";
import {
  DELETE as sessionDelete,
  GET as sessionGet,
} from "@/app/api/auth/session/route";
import { GET as accountExportGet } from "@/app/api/account/export/route";
import { DELETE as accountDelete } from "@/app/api/account/route";

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      "content-type": "application/json",
      origin: "https://veyskill.in",
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

function makeSignedOAuthStateCookie(
  state: string,
  redirectUri: string,
  returnTo = "/"
): string {
  const secret = process.env.AUTH_SESSION_SECRET || "veyskill_test_auth_secret";
  const body = Buffer.from(
    JSON.stringify({ state, redirectUri, returnTo }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`oauth_state:${body}`, "utf8")
    .digest("base64url");
  return `${body}.${sig}`;
}

describe("Auth, CSRF & Account Rights Security", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.AUTH_SESSION_SECRET = "veyskill_test_auth_secret_32chars_min";
    process.env.NEXT_PUBLIC_SITE_URL = "https://veyskill.in";
    mockState.cookies.clear();
    mockState.accountsByKey.clear();
    mockState.emailLocks.clear();
    mockState.resetTokens.clear();
    mockState.userStates.clear();
    mockState.rankings.clear();
    mockState.deletedPaths = [];
    mockState.sentEmails = [];
    mockState.hasAdmin = true;
    mockState.googleExchangeResult = null;
    mockState.lastGoogleExchangeArgs = null;
  });

  afterEach(() => {
    process.env = { ...prevEnv };
    vi.restoreAllMocks();
  });

  it("validateSameOrigin() rejects cross-site mutations with 403", async () => {
    const crossHeaders = {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
      "x-forwarded-for": "198.51.100.1",
    };

    const routes: Array<() => Promise<Response>> = [
      () =>
        registerPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/register",
            "POST",
            { displayName: "Test User", email: "a@example.com", password: "password123" },
            crossHeaders
          )
        ),
      () =>
        loginPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/login",
            "POST",
            { email: "a@example.com", password: "password123" },
            crossHeaders
          )
        ),
      () =>
        updatePasswordPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/update-password",
            "POST",
            { displayName: "Test User" },
            crossHeaders
          )
        ),
      () =>
        forgotPasswordPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/forgot-password",
            "POST",
            { email: "a@example.com" },
            crossHeaders
          )
        ),
      () =>
        resetPasswordPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/reset-password",
            "POST",
            { token: "x".repeat(24), newPassword: "password123" },
            crossHeaders
          )
        ),
      () =>
        googleCallbackPost(
          makeJsonReq(
            "https://veyskill.in/api/auth/google/callback",
            "POST",
            { code: "abc", state: "def" },
            crossHeaders
          )
        ),
      () =>
        sessionDelete(
          makeJsonReq(
            "https://veyskill.in/api/auth/session",
            "DELETE",
            undefined,
            crossHeaders
          )
        ),
      () =>
        accountDelete(
          makeJsonReq(
            "https://veyskill.in/api/account",
            "DELETE",
            { confirm: true },
            crossHeaders
          )
        ),
    ];

    for (const invoke of routes) {
      const res = await invoke();
      expect(res.status).toBe(403);
      const data = await res.json();
      assertNoVendorNamesInError(data);
    }
  });

  it("POST /api/auth/register omits storageMode, enforces transactional 409 conflict, and rate limits at 429", async () => {
    const email = "student-reg@example.com";
    const ip = "203.0.113.10";

    const first = await registerPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/register",
        "POST",
        { displayName: "Aarav Sharma", email, password: "StrongPassword1!" },
        { "x-forwarded-for": ip }
      )
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as Record<string, unknown>;
    expect(firstJson.ok).toBe(true);
    expect("storageMode" in firstJson).toBe(false);
    expect(JSON.stringify(firstJson)).not.toContain("storageMode");

    const conflict = await registerPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/register",
        "POST",
        { displayName: "Aarav Sharma", email, password: "StrongPassword1!" },
        { "x-forwarded-for": ip }
      )
    );
    expect(conflict.status).toBe(409);
    const conflictJson = await conflict.json();
    assertNoVendorNamesInError(conflictJson);

    // Trigger IP rate limit (limit = 10 per 60s; 2 already used)
    let rateLimitedRes: Response | null = null;
    for (let i = 0; i < 10; i += 1) {
      const res = await registerPost(
        makeJsonReq(
          "https://veyskill.in/api/auth/register",
          "POST",
          {
            displayName: "Rate Tester",
            email: `ratelimit-${i}@example.com`,
            password: "StrongPassword1!",
          },
          { "x-forwarded-for": ip }
        )
      );
      if (res.status === 429) {
        rateLimitedRes = res;
        break;
      }
    }
    expect(rateLimitedRes).not.toBeNull();
    expect(rateLimitedRes!.status).toBe(429);
    assertNoVendorNamesInError(await rateLimitedRes!.json());
  });

  it("POST /api/auth/login returns uniform 401 without provider/existence leak, includes sessionVersion in cookie, and rate limits at 429", async () => {
    const emailKey = authSessionMod.accountKeyForEmail("oauth-only@example.com");
    mockState.accountsByKey.set(emailKey, {
      accountKey: emailKey,
      uid: "google_12345",
      email: "oauth-only@example.com",
      displayName: "OAuth Learner",
      provider: "google-oauth",
      hasPassword: false,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 3,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const missingUserRes = await loginPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/login",
        "POST",
        { email: "nonexistent@example.com", password: "WrongPassword1!" },
        { "x-forwarded-for": "203.0.113.21" }
      )
    );
    const oauthUserRes = await loginPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/login",
        "POST",
        { email: "oauth-only@example.com", password: "WrongPassword1!" },
        { "x-forwarded-for": "203.0.113.22" }
      )
    );

    expect(missingUserRes.status).toBe(401);
    expect(oauthUserRes.status).toBe(401);
    const missingBody = await missingUserRes.json();
    const oauthBody = await oauthUserRes.json();
    expect(missingBody).toEqual(oauthBody);
    assertNoVendorNamesInError(oauthBody);

    // Valid password account with sessionVersion 4
    const pwdKey = authSessionMod.accountKeyForEmail("valid-login@example.com");
    mockState.accountsByKey.set(pwdKey, {
      accountKey: pwdKey,
      uid: "email_valid01",
      email: "valid-login@example.com",
      displayName: "Valid Learner",
      passwordHash: authSessionMod.hashPassword("CorrectHorse1!"),
      provider: "email",
      hasPassword: true,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 4,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const okRes = await loginPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/login",
        "POST",
        { email: "valid-login@example.com", password: "CorrectHorse1!" },
        { "x-forwarded-for": "203.0.113.23" }
      )
    );
    expect(okRes.status).toBe(200);
    const cookieVal = extractCookieValue(
      okRes.headers.get("set-cookie"),
      authSessionMod.SESSION_COOKIE_NAME
    );
    expect(cookieVal).toBeTruthy();
    const decoded = authSessionMod.verifySignedSessionPayload(cookieVal);
    expect(decoded?.sessionVersion).toBe(4);
    expect(decoded?.user.uid).toBe("email_valid01");

    // Rate limit 429 on repeated login attempts
    let rlRes: Response | null = null;
    for (let i = 0; i < 18; i += 1) {
      const res = await loginPost(
        makeJsonReq(
          "https://veyskill.in/api/auth/login",
          "POST",
          { email: `brute-${i}@example.com`, password: "WrongPassword1!" },
          { "x-forwarded-for": "203.0.113.24" }
        )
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

  it("POST /api/auth/update-password bumps sessionVersion and reissues session cookie", async () => {
    const email = "updater@example.com";
    const key = authSessionMod.accountKeyForEmail(email);
    const oldPass = "OldPassword1!";
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid: "email_updater1",
      email,
      displayName: "Updater User",
      passwordHash: authSessionMod.hashPassword(oldPass),
      provider: "email",
      hasPassword: true,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const user = {
      uid: "email_updater1",
      email,
      displayName: "Updater User",
      provider: "email" as const,
      emailVerified: true,
      certNameConfirmed: true,
    };
    mockState.cookies.set(
      authSessionMod.SESSION_COOKIE_NAME,
      authSessionMod.createSignedSessionToken(user, 1)
    );

    const res = await updatePasswordPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/update-password",
        "POST",
        {
          displayName: "Updater User",
          currentPassword: oldPass,
          newPassword: "NewStrongPassword2!",
        },
        { "x-forwarded-for": "203.0.113.30" }
      )
    );
    expect(res.status).toBe(200);
    expect(mockState.accountsByKey.get(key)?.sessionVersion).toBe(2);

    const reissued = extractCookieValue(
      res.headers.get("set-cookie"),
      authSessionMod.SESSION_COOKIE_NAME
    );
    expect(reissued).toBeTruthy();
    const payload = authSessionMod.verifySignedSessionPayload(reissued);
    expect(payload?.sessionVersion).toBe(2);
  });

  it("POST /api/auth/forgot-password returns anti-enumeration 200 and /api/auth/reset-password enforces atomic single-use token consumption + sessionVersion bump", async () => {
    const email = "resetme@example.com";
    const key = authSessionMod.accountKeyForEmail(email);
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid: "email_reset1",
      email,
      displayName: "Reset Learner",
      passwordHash: authSessionMod.hashPassword("BeforeReset1!"),
      provider: "email",
      hasPassword: true,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const missingRes = await forgotPasswordPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/forgot-password",
        "POST",
        { email: "nobody-here@example.com" },
        { "x-forwarded-for": "203.0.113.40" }
      )
    );
    const existingRes = await forgotPasswordPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/forgot-password",
        "POST",
        { email },
        { "x-forwarded-for": "203.0.113.41" }
      )
    );

    expect(missingRes.status).toBe(200);
    expect(existingRes.status).toBe(200);
    expect(await missingRes.json()).toEqual(await existingRes.json());
    expect(mockState.sentEmails).toHaveLength(1);

    const resetUrl = mockState.sentEmails[0].resetUrl;
    const rawToken = decodeURIComponent(resetUrl.split("resetToken=")[1] || "");
    expect(rawToken.length).toBeGreaterThanOrEqual(16);

    const firstReset = await resetPasswordPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/reset-password",
        "POST",
        { token: rawToken, newPassword: "BrandNewPassword9!" },
        { "x-forwarded-for": "203.0.113.42" }
      )
    );
    expect(firstReset.status).toBe(200);
    expect(mockState.accountsByKey.get(key)?.sessionVersion).toBe(3);
    expect(
      authSessionMod.verifyPassword(
        "BrandNewPassword9!",
        mockState.accountsByKey.get(key)?.passwordHash
      )
    ).toBe(true);

    // Replay / reuse of the same token must fail
    const secondReset = await resetPasswordPost(
      makeJsonReq(
        "https://veyskill.in/api/auth/reset-password",
        "POST",
        { token: rawToken, newPassword: "AnotherPassword9!" },
        { "x-forwarded-for": "203.0.113.43" }
      )
    );
    expect(secondReset.status).toBe(400);
    assertNoVendorNamesInError(await secondReset.json());
  });

  it("POST /api/auth/google/callback rejects mismatched/tampered state and enforces signed cookie redirectUri", async () => {
    const signedUri = "https://veyskill.in/api/auth/google/callback";
    const cookieVal = makeSignedOAuthStateCookie("state_xyz_123", signedUri, "/learn");

    // 1. Mismatched state is rejected
    const badStateReq = new NextRequest("https://veyskill.in/api/auth/google/callback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://veyskill.in",
        "x-forwarded-for": "203.0.113.50",
        cookie: `${authSessionMod.OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(cookieVal)}`,
      },
      body: JSON.stringify({ code: "auth_code_1", state: "wrong_state" }),
    });
    const badStateRes = await googleCallbackPost(badStateReq);
    expect(badStateRes.status).toBe(400);
    assertNoVendorNamesInError(await badStateRes.json());

    // 2. Tampered redirectUri in signed cookie fails signature check
    const [rawBody] = cookieVal.split(".");
    const tamperedCookie = `${rawBody}.invalidsignature`;
    const tamperedReq = new NextRequest("https://veyskill.in/api/auth/google/callback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://veyskill.in",
        "x-forwarded-for": "203.0.113.51",
        cookie: `${authSessionMod.OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(tamperedCookie)}`,
      },
      body: JSON.stringify({ code: "auth_code_1", state: "state_xyz_123" }),
    });
    const tamperedRes = await googleCallbackPost(tamperedReq);
    expect(tamperedRes.status).toBe(400);

    // 3. Even if caller passes a malicious body.redirectUri, server strictly uses stored.redirectUri from cookie
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("oauth2.googleapis.com/token")) {
        const bodyStr = String(init?.body ?? "");
        const params = new URLSearchParams(bodyStr);
        mockState.lastGoogleExchangeArgs = {
          code: params.get("code") || "",
          redirectUri: params.get("redirect_uri") || "",
        };
        return new Response(JSON.stringify({ access_token: "tok_123" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("googleapis.com/oauth2/v3/userinfo")) {
        return new Response(
          JSON.stringify({
            sub: "998877",
            email: "oauth-user@example.com",
            email_verified: true,
            name: "Priya Nair",
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response("Not found", { status: 404 });
    });

    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

    const validReq = new NextRequest("https://veyskill.in/api/auth/google/callback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://veyskill.in",
        "x-forwarded-for": "203.0.113.52",
        cookie: `${authSessionMod.OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(cookieVal)}`,
      },
      body: JSON.stringify({
        code: "auth_code_1",
        state: "state_xyz_123",
        redirectUri: "https://attacker.evil/steal",
      }),
    });
    const validRes = await googleCallbackPost(validReq);
    expect(validRes.status).toBe(200);
    expect(mockState.lastGoogleExchangeArgs?.redirectUri).toBe(signedUri);
    fetchSpy.mockRestore();
  });

  it("GET /api/auth/session returns { user: null } when sessionVersion is invalidated", async () => {
    const email = "stale-session@example.com";
    const key = authSessionMod.accountKeyForEmail(email);
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid: "email_stale1",
      email,
      displayName: "Stale Learner",
      provider: "email",
      hasPassword: true,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 5,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Old cookie issued at sessionVersion 2
    const oldToken = authSessionMod.createSignedSessionToken(
      {
        uid: "email_stale1",
        email,
        displayName: "Stale Learner",
        provider: "email",
      },
      2
    );
    mockState.cookies.set(authSessionMod.SESSION_COOKIE_NAME, oldToken);

    const res = await sessionGet(
      new NextRequest("https://veyskill.in/api/auth/session")
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; user: unknown };
    expect(json.user).toBeNull();
  });

  it("GET /api/account/export & DELETE /api/account enforce session, strip secrets, require confirm, delete data, and clear cookie", async () => {
    // 1. Unauthenticated -> 401
    const unauthExport = await accountExportGet(
      new NextRequest("https://veyskill.in/api/account/export")
    );
    expect(unauthExport.status).toBe(401);

    const unauthDelete = await accountDelete(
      makeJsonReq("https://veyskill.in/api/account", "DELETE", { confirm: true })
    );
    expect(unauthDelete.status).toBe(401);

    // 2. Authenticated user
    const email = "export-del@example.com";
    const key = authSessionMod.accountKeyForEmail(email);
    const uid = "email_export1";
    mockState.accountsByKey.set(key, {
      accountKey: key,
      uid,
      email,
      displayName: "Export User",
      passwordHash: "secret_salt:secret_hash_value",
      provider: "email",
      hasPassword: true,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    mockState.emailLocks.add(`acct_${key}`);
    mockState.userStates.set(uid, {
      uid,
      email,
      displayName: "Export User",
      customCourses: [
        {
          slug: "custom-course-1",
          title: "Custom Course",
          ownerTokenHash: "secret_owner_token_hash",
          ownerUid: uid,
        },
      ],
    });

    mockState.cookies.set(
      authSessionMod.SESSION_COOKIE_NAME,
      authSessionMod.createSignedSessionToken(
        {
          uid,
          email,
          displayName: "Export User",
          provider: "email",
        },
        1
      )
    );

    const exportRes = await accountExportGet(
      new NextRequest("https://veyskill.in/api/account/export")
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("content-disposition")).toContain(
      'filename="veyskill-account-export.json"'
    );
    expect(exportRes.headers.get("cache-control")).toBe("no-store");
    const exportText = await exportRes.text();
    expect(exportText).not.toContain("passwordHash");
    expect(exportText).not.toContain("secret_hash_value");
    expect(exportText).not.toContain("ownerTokenHash");
    expect(exportText).not.toContain("secret_owner_token_hash");

    // 3. DELETE requires { confirm: true }
    const missingConfirm = await accountDelete(
      makeJsonReq("https://veyskill.in/api/account", "DELETE", { confirm: false })
    );
    expect(missingConfirm.status).toBe(400);
    assertNoVendorNamesInError(await missingConfirm.json());

    // 4. DELETE with { confirm: true } removes data and clears cookie
    const deleteRes = await accountDelete(
      makeJsonReq("https://veyskill.in/api/account", "DELETE", { confirm: true })
    );
    expect(deleteRes.status).toBe(200);
    expect(mockState.accountsByKey.has(key)).toBe(false);
    expect(mockState.emailLocks.has(`acct_${key}`)).toBe(false);
    expect(mockState.userStates.has(uid)).toBe(false);
    expect(mockState.deletedPaths).toContain(`users/${uid}`);
    expect(mockState.deletedPaths).toContain(`rankings/${uid}`);
    expect(mockState.deletedPaths).toContain(`accounts/${key}`);
    expect(mockState.deletedPaths).toContain(`email_locks/acct_${key}`);

    const setCookie = deleteRes.headers.get("set-cookie") || "";
    expect(setCookie).toContain(`${authSessionMod.SESSION_COOKIE_NAME}=;`);
    expect(setCookie).toMatch(/Max-Age=0/i);
  });
});
