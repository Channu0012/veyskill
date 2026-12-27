import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  exchangeGoogleAuthCode,
  getSessionCookieOptions,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import { findAccountByEmail, persistAccount } from "@/lib/accountStore";
import { checkRateLimit, getClientIp, kvDel } from "@/lib/capacityControl";
import type { CloudAuthAccount } from "@/lib/serverFirestoreRest";
import type { VeyskillUser } from "@/lib/types";

interface StoredOAuthState {
  state: string;
  redirectUri: string;
  returnTo: string;
}

function getOAuthStateSigningSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing AUTH_SESSION_SECRET in production environment");
  }
  return "veyskill_local_dev_only_secret";
}

function parseStateCookie(raw?: string): StoredOAuthState | null {
  if (!raw || !raw.includes(".")) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;

  try {
    const expected = crypto
      .createHmac("sha256", getOAuthStateSigningSecret())
      .update(`oauth_state:${body}`, "utf8")
      .digest("base64url");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as Partial<StoredOAuthState>;
    if (!parsed.state || !parsed.redirectUri) return null;
    return {
      state: parsed.state,
      redirectUri: parsed.redirectUri,
      returnTo:
        parsed.returnTo && parsed.returnTo.startsWith("/") && !parsed.returnTo.startsWith("//")
          ? parsed.returnTo
          : "/",
    };
  } catch {
    return null;
  }
}

async function unifyGoogleUserAccount(
  oauthUser: VeyskillUser,
  hostname: string
): Promise<{ user: VeyskillUser; sessionVersion: number }> {
  const existing = await findAccountByEmail(oauthUser.email, hostname);
  const nowIso = new Date().toISOString();
  const unifiedUid = existing?.uid || oauthUser.uid;
  const candidateName = existing?.displayName || oauthUser.displayName || "";
  const invalidName = isInvalidCertificateName(candidateName, oauthUser.email);
  const displayName = invalidName ? oauthUser.email.split("@")[0] : candidateName;
  const photoUrl = oauthUser.photoUrl || existing?.photoUrl;
  const baseVersion =
    typeof existing?.sessionVersion === "number" && existing.sessionVersion >= 1
      ? Math.floor(existing.sessionVersion)
      : 1;

  const alreadyConfirmed = Boolean(existing?.certNameConfirmed) && !invalidName;
  // Prevent account pre-hijacking: drop unverified email passwordHash when genuine OAuth proves ownership
  const keepVerifiedPassword =
    Boolean(existing?.passwordHash) &&
    (existing?.provider === "google-oauth" || existing?.emailVerified === true);
  const droppedUnverifiedPassword = Boolean(
    existing?.passwordHash && !keepVerifiedPassword
  );
  const sessionVersion = droppedUnverifiedPassword ? baseVersion + 1 : baseVersion;
  const accountKey = existing?.accountKey || accountKeyForEmail(oauthUser.email);
  const isVerified = oauthUser.emailVerified === true;
  const account: CloudAuthAccount = {
    accountKey,
    uid: unifiedUid,
    email: oauthUser.email,
    displayName,
    photoUrl,
    ...(keepVerifiedPassword ? { passwordHash: existing?.passwordHash } : {}),
    provider: droppedUnverifiedPassword
      ? "google-oauth"
      : existing?.provider || "google-oauth",
    hasPassword: keepVerifiedPassword && Boolean(existing?.hasPassword),
    emailVerified: isVerified,
    certNameConfirmed: alreadyConfirmed,
    ...(existing?.userGender === "male" || existing?.userGender === "female"
      ? { userGender: existing.userGender, genderConfirmed: true }
      : {}),
    ...(existing?.companionChoice ? { companionChoice: existing.companionChoice } : {}),
    sessionVersion,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const persistRes = await persistAccount(account, hostname);
  if (!persistRes.ok) {
    throw new Error("ACCOUNT_SAVE_FAILED");
  }
  if (droppedUnverifiedPassword) {
    await kvDel(`acct_sv:${accountKey}`);
  }

  return {
    user: {
      uid: unifiedUid,
      email: oauthUser.email,
      displayName: invalidName ? "" : displayName,
      photoUrl,
      provider: "google-oauth",
      emailVerified: isVerified,
      needsNameConfirmation: invalidName,
      certNameConfirmed: alreadyConfirmed,
      ...(existing?.userGender === "male" || existing?.userGender === "female"
        ? { userGender: existing.userGender, genderConfirmed: true }
        : {}),
      ...(existing?.companionChoice ? { companionChoice: existing.companionChoice } : {}),
    },
    sessionVersion,
  };
}

function buildLoginErrorUrl(origin: string, returnTo: string, errorCode: string): URL {
  const safeReturn =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : "/dashboard";
  const url = new URL("/login", origin);
  url.searchParams.set("next", safeReturn);
  url.searchParams.set("auth_error", errorCode);
  return url;
}

export async function GET(request: NextRequest) {
  const rl = await checkRateLimit({
    bucket: "auth-google-cb",
    identifier: getClientIp(request),
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many sign-in attempts. Please wait a minute." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const oauthError = request.nextUrl.searchParams.get("error");

  const stored = parseStateCookie(request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value);
  const returnTo = stored?.returnTo ?? "/dashboard";

  if (oauthError || !code || !state || !stored || stored.state !== state) {
    const failRes = NextResponse.redirect(
      buildLoginErrorUrl(
        request.nextUrl.origin,
        returnTo,
        oauthError || "oauth_state_mismatch"
      )
    );
    failRes.headers.set("Cache-Control", "no-store");
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }

  const rawGoogleUser = await exchangeGoogleAuthCode(code, stored.redirectUri);
  if (!rawGoogleUser) {
    const failRes = NextResponse.redirect(
      buildLoginErrorUrl(request.nextUrl.origin, returnTo, "oauth_exchange_failed")
    );
    failRes.headers.set("Cache-Control", "no-store");
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }

  let unified: { user: VeyskillUser; sessionVersion: number };
  try {
    unified = await unifyGoogleUserAccount(rawGoogleUser, request.nextUrl.hostname);
  } catch {
    const failRes = NextResponse.redirect(
      buildLoginErrorUrl(request.nextUrl.origin, returnTo, "account_save_failed")
    );
    failRes.headers.set("Cache-Control", "no-store");
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }
  const { user, sessionVersion } = unified;
  const sessionToken = createSignedSessionToken(user, sessionVersion);
  const targetOrigin = (() => {
    try {
      return new URL(stored.redirectUri).origin;
    } catch {
      return request.nextUrl.origin;
    }
  })();
  const okRes = NextResponse.redirect(new URL(returnTo, targetOrigin));
  okRes.headers.set("Cache-Control", "no-store");
  okRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  okRes.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions(request));
  return okRes;
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin callback requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rl = await checkRateLimit({
    bucket: "auth-google-cb",
    identifier: getClientIp(request),
    limit: 15,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many sign-in attempts. Please wait a minute." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const body = (await request.json()) as {
      code?: string;
      state?: string;
    };
    const code = body.code?.trim() || "";
    const state = body.state?.trim() || "";
    const stored = parseStateCookie(request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value);

    if (!code || !state || !stored || stored.state !== state) {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired OAuth state." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Strictly enforce server-issued redirectUri from signed state cookie
    const rawGoogleUser = await exchangeGoogleAuthCode(code, stored.redirectUri);
    if (!rawGoogleUser) {
      return NextResponse.json(
        { ok: false, error: "Google token exchange failed." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    let unified: { user: VeyskillUser; sessionVersion: number };
    try {
      unified = await unifyGoogleUserAccount(rawGoogleUser, request.nextUrl.hostname);
    } catch {
      return NextResponse.json(
        { ok: false, error: "Could not save your account right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    const { user, sessionVersion } = unified;
    const sessionToken = createSignedSessionToken(user, sessionVersion);
    const res = NextResponse.json(
      {
        ok: true,
        user,
        returnTo: stored.returnTo,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions(request));
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed callback payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
