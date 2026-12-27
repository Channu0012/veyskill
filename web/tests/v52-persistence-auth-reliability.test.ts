import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  shouldRenewSession,
  verifySignedSessionPayload,
} from "../src/lib/authSession";
import { evaluateStreakTransition } from "../src/lib/ranking";
import { fetchUserBundleFromCloud } from "../src/lib/cloudClient";
import type { CourseProgress, StreakState, VeyskillUser } from "../src/lib/types";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

const store = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  hasAdmin: true,
  failUserRead: false,
  users: new Map<string, Record<string, unknown>>(),
  accounts: new Map<string, Record<string, unknown>>(),
  progress: new Map<string, CourseProgress>(),
  rankings: new Map<string, Record<string, unknown>>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = store.cookies.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  }),
}));

vi.mock("@/lib/firebaseAdmin", () => ({
  hasAdminCredentials: () => store.hasAdmin,
  getAdminRtdb: async () => null,
  getAdminDb: async () => {
    if (!store.hasAdmin) return null;
    const resolveMap = (col: string) => {
      if (col === "users") return store.users;
      if (col === "accounts") return store.accounts;
      if (col === "rankings") return store.rankings;
      return new Map<string, Record<string, unknown>>();
    };
    const makeDocRef = (col: string, id: string) => ({
      id,
      col,
      get: async () => {
        if (col === "users" && store.failUserRead) {
          throw new Error("Simulated transient Firestore read error");
        }
        const d = resolveMap(col).get(id);
        return { exists: Boolean(d), data: () => d };
      },
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => {
        const m = resolveMap(col);
        m.set(id, opts?.merge ? { ...(m.get(id) ?? {}), ...data } : data);
      },
      collection: (sub: string) => ({
        get: async () => {
          if (sub === "course_progress") {
            const docs: Array<{ id: string; data: () => CourseProgress }> = [];
            for (const [k, v] of store.progress.entries()) {
              if (k.startsWith(`${id}::`)) {
                docs.push({ id: k.split("::")[1], data: () => v });
              }
            }
            return { docs, empty: docs.length === 0 };
          }
          return { docs: [], empty: true };
        },
        doc: (subId: string) => ({
          get: async () => {
            const v = store.progress.get(`${id}::${subId}`);
            return { exists: Boolean(v), data: () => v };
          },
          set: async (data: CourseProgress) => {
            store.progress.set(`${id}::${subId}`, data);
          },
        }),
      }),
    });
    return {
      collection: (col: string) => ({
        doc: (id: string) => makeDocRef(col, id),
        where: () => ({
          limit: () => ({
            get: async () => ({ size: 0, docs: [], empty: true }),
          }),
        }),
        get: async () => {
          const docs = Array.from(resolveMap(col).entries()).map(([id, data]) => ({
            id,
            data: () => data,
          }));
          return { docs, empty: docs.length === 0 };
        },
      }),
      runTransaction: async <T>(
        fn: (tx: {
          get: (ref: ReturnType<typeof makeDocRef>) => Promise<{ exists: boolean; data: () => unknown }>;
          set: (ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) => void;
        }) => Promise<T>
      ) => {
        const pending: Array<() => void> = [];
        const tx = {
          get: (ref: ReturnType<typeof makeDocRef>) => ref.get(),
          set: (ref: ReturnType<typeof makeDocRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) => {
            pending.push(() => {
              const m = resolveMap(ref.col);
              m.set(ref.id, opts?.merge ? { ...(m.get(ref.id) ?? {}), ...data } : data);
            });
          },
        };
        const out = await fn(tx);
        for (const commit of pending) commit();
        return out;
      },
    };
  },
}));

describe("V52 database atomicity, rolling sessions & zero re-prompts", () => {
  const origFetch = globalThis.fetch;
  const baseUser: VeyskillUser = {
    uid: "google_u123",
    email: "learner@example.com",
    displayName: "Channu Patil",
    provider: "google-oauth",
    emailVerified: true,
    certNameConfirmed: true,
  };

  beforeEach(() => {
    store.cookies.clear();
    store.users.clear();
    store.accounts.clear();
    store.progress.clear();
    store.rankings.clear();
    store.hasAdmin = true;
    store.failUserRead = false;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
  });

  it("uses 30-day rolling sessions and HTTPS-aware cookie security flags", () => {
    expect(SESSION_TTL_SECONDS).toBe(30 * 24 * 60 * 60);
    const httpsReq = new NextRequest("https://veyskill.in/api/auth/session", {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(getSessionCookieOptions(httpsReq).secure).toBe(true);
    expect(getSessionCookieOptions(httpsReq).maxAge).toBe(SESSION_TTL_SECONDS);

    const localReq = new NextRequest("http://localhost:3000/api/auth/session");
    expect(getSessionCookieOptions(localReq).secure).toBe(false);

    expect(shouldRenewSession(Date.now() + 10 * 86_400_000)).toBe(true);
    expect(shouldRenewSession(Date.now() + 28 * 86_400_000)).toBe(false);
  });

  it("persists Male/Female gender immediately in POST /api/user-preferences, rejects Neutral, and updates signed cookie", async () => {
    const token = createSignedSessionToken(baseUser, 1);
    store.cookies.set(SESSION_COOKIE_NAME, token);
    store.accounts.set(accountKeyForEmail(baseUser.email), {
      accountKey: accountKeyForEmail(baseUser.email),
      uid: baseUser.uid,
      email: baseUser.email,
      displayName: baseUser.displayName,
      provider: "google-oauth",
      hasPassword: false,
      emailVerified: true,
      certNameConfirmed: true,
      sessionVersion: 1,
      createdAt: "2026-12-20T00:00:00.000Z",
      updatedAt: "2026-12-20T00:00:00.000Z",
    });

    const { POST } = await import("../src/app/api/user-preferences/route");

    // 1. Cross-origin blocked
    const csrfRes = await POST(
      new NextRequest("https://veyskill.in/api/user-preferences", {
        method: "POST",
        headers: { origin: "https://evil.example", "Content-Type": "application/json" },
        body: JSON.stringify({ userGender: "male" }),
      })
    );
    expect(csrfRes.status).toBe(403);

    // 2. Neutral rejected
    const badRes = await POST(
      new NextRequest("https://veyskill.in/api/user-preferences", {
        method: "POST",
        headers: { origin: "https://veyskill.in", "Content-Type": "application/json" },
        body: JSON.stringify({ userGender: "neutral" }),
      })
    );
    expect(badRes.status).toBe(400);

    // 3. Valid male selection saves atomically to users + accounts + session cookie
    store.users.set(baseUser.uid, {
      uid: baseUser.uid,
      email: baseUser.email,
      displayName: baseUser.displayName,
      progressMap: {},
      customCourses: [],
      streakState: {
        currentDays: 4,
        longestDays: 6,
        lastActiveDate: "2026-12-27",
        activeDays: ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"],
        freezesRemaining: 1,
        updatedAt: "2026-12-27T00:00:00.000Z",
      },
      anonymousRank: true,
      updatedAt: "2026-12-27T00:00:00.000Z",
    });

    const okRes = await POST(
      new NextRequest("https://veyskill.in/api/user-preferences", {
        method: "POST",
        headers: { origin: "https://veyskill.in", "Content-Type": "application/json" },
        body: JSON.stringify({ userGender: "male", companionChoice: "mili" }),
      })
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as {
      ok: boolean;
      user: VeyskillUser;
      companionPrefs: { userGender: string; companionChoice: string };
    };
    expect(json.ok).toBe(true);
    expect(json.user.userGender).toBe("male");
    expect(json.user.genderConfirmed).toBe(true);
    expect(json.user.companionChoice).toBe("mili");

    // Existing streakState & anonymousRank preserved untouched!
    const userDoc = store.users.get(baseUser.uid) as {
      streakState?: StreakState;
      anonymousRank?: boolean;
      companionPrefs?: { userGender: string; companionChoice: string };
    };
    expect(userDoc.streakState?.currentDays).toBe(4);
    expect(userDoc.anonymousRank).toBe(true);
    expect(userDoc.companionPrefs?.userGender).toBe("male");

    const acctDoc = store.accounts.get(accountKeyForEmail(baseUser.email)) as {
      userGender?: string;
      genderConfirmed?: boolean;
      companionChoice?: string;
    };
    expect(acctDoc.userGender).toBe("male");
    expect(acctDoc.genderConfirmed).toBe(true);
    expect(acctDoc.companionChoice).toBe("mili");

    const setCookie = okRes.headers.get("set-cookie") || "";
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("Max-Age=2592000");
    const cookieVal = setCookie.split(";")[0].split("=").slice(1).join("=");
    const verified = verifySignedSessionPayload(decodeURIComponent(cookieVal));
    expect(verified?.user.genderConfirmed).toBe(true);
    expect(verified?.user.userGender).toBe("male");
  });

  it("never overwrites users/{uid} when Firestore read throws transiently during POST /api/user-sync", async () => {
    const token = createSignedSessionToken(baseUser, 1);
    store.cookies.set(SESSION_COOKIE_NAME, token);
    const existingDoc = {
      uid: baseUser.uid,
      email: baseUser.email,
      displayName: baseUser.displayName,
      progressMap: {},
      customCourses: [],
      streakState: {
        currentDays: 7,
        longestDays: 10,
        lastActiveDate: "2026-12-27",
        activeDays: ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"],
        freezesRemaining: 1,
        updatedAt: "2026-12-27T00:00:00.000Z",
      },
      companionPrefs: {
        companionChoice: "mili",
        userGender: "male",
        updatedAt: "2026-12-27T00:00:00.000Z",
      },
      updatedAt: "2026-12-27T00:00:00.000Z",
    };
    store.users.set(baseUser.uid, existingDoc);
    store.failUserRead = true;

    const { POST } = await import("../src/app/api/user-sync/route");
    const res = await POST(
      new NextRequest("https://veyskill.in/api/user-sync", {
        method: "POST",
        headers: { origin: "https://veyskill.in", "Content-Type": "application/json" },
        body: JSON.stringify({ progressMap: {}, tzOffsetMinutes: -330 }),
      })
    );
    expect(res.status).toBe(503);
    // Original doc remains 100% intact!
    expect(store.users.get(baseUser.uid)).toEqual(existingDoc);
  });

  it("reconciles multi-day streak counts from merged activeDays ledger even when activityTriggered is false", () => {
    const prev: StreakState = {
      currentDays: 1,
      longestDays: 1,
      lastActiveDate: "2026-12-26",
      activeDays: ["2026-12-25", "2026-12-26", "2026-12-27"],
      activityCountsByDay: {
        "2026-12-25": 2,
        "2026-12-26": 3,
        "2026-12-27": 1,
      },
      focusMinutesByDay: {},
      freezesRemaining: 0,
      updatedAt: "2026-12-27T00:00:00.000Z",
    };
    const reconciled = evaluateStreakTransition(prev, false, "2026-12-27");
    expect(reconciled.currentDays).toBe(3);
    expect(reconciled.longestDays).toBe(3);
    expect(reconciled.lastActiveDate).toBe("2026-12-27");
  });

  it("retries once on transient 503 inside fetchUserBundleFromCloud and reports ok: false when offline", async () => {
    let calls = 0;
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({ ok: false }), { status: 503 });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          progressMap: {},
          customCourses: [],
          streakState: null,
          companionPrefs: { companionChoice: "mili", userGender: "male" },
          anonymousRank: false,
          standings: null,
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const okBundle = await fetchUserBundleFromCloud();
    expect(calls).toBe(2);
    expect(okBundle.ok).toBe(true);
    expect(okBundle.companionPrefs?.userGender).toBe("male");

    globalThis.fetch = vi.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch;
    const failedBundle = await fetchUserBundleFromCloud();
    expect(failedBundle.ok).toBe(false);
    expect(failedBundle.status).toBe(0);
  });

  it("enforces zero unawaited register writes and gates onboarding strictly on cloudBundleLoaded", () => {
    const registerSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "app", "api", "auth", "register", "route.ts"),
      "utf8"
    );
    expect(registerSrc).toContain("await saveCloudUserState(");
    expect(registerSrc).not.toContain("void saveCloudUserState(");

    const authProviderSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "AuthProvider.tsx"),
      "utf8"
    );
    expect(authProviderSrc).toContain("cloudBundleLoaded");
    expect(authProviderSrc).toContain("saveUserPreferencesToCloud");
    expect(authProviderSrc).toContain("user?.genderConfirmed");
  });
});
