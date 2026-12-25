import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  exchangeGoogleAuthCode,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/authSession";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import { findAccountByEmail, persistAccount } from "@/lib/accountStore";
import type { CloudAuthAccount } from "@/lib/serverFirestoreRest";
import type { VeyskillUser } from "@/lib/types";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;

interface StoredOAuthState {
  state: string;
  redirectUri: string;
  returnTo: string;
}

function parseStateCookie(raw?: string): StoredOAuthState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredOAuthState>;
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
): Promise<VeyskillUser> {
  const existing = await findAccountByEmail(oauthUser.email, hostname);
  const nowIso = new Date().toISOString();
  const unifiedUid = existing?.uid || oauthUser.uid;
  const candidateName = existing?.displayName || oauthUser.displayName || "";
  const invalidName = isInvalidCertificateName(candidateName, oauthUser.email);
  const displayName = invalidName ? oauthUser.email.split("@")[0] : candidateName;
  const photoUrl = oauthUser.photoUrl || existing?.photoUrl;

  const alreadyConfirmed = Boolean(existing?.certNameConfirmed) && !invalidName;
  // Prevent account pre-hijacking: drop unverified email passwordHash when genuine OAuth proves ownership
  const keepVerifiedPassword =
    Boolean(existing?.passwordHash) &&
    (existing?.provider === "google-oauth" || existing?.emailVerified === true);
  const isVerified = oauthUser.emailVerified === true;
  const account: CloudAuthAccount = {
    accountKey: existing?.accountKey || accountKeyForEmail(oauthUser.email),
    uid: unifiedUid,
    email: oauthUser.email,
    displayName,
    photoUrl,
    ...(keepVerifiedPassword ? { passwordHash: existing?.passwordHash } : {}),
    provider: existing?.provider || "google-oauth",
    hasPassword: keepVerifiedPassword && Boolean(existing?.hasPassword),
    emailVerified: isVerified,
    certNameConfirmed: alreadyConfirmed,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await persistAccount(account, hostname);

  return {
    uid: unifiedUid,
    email: oauthUser.email,
    displayName: invalidName ? "" : displayName,
    photoUrl,
    provider: "google-oauth",
    emailVerified: isVerified,
    needsNameConfirmation: invalidName,
    certNameConfirmed: alreadyConfirmed,
  };
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const oauthError = request.nextUrl.searchParams.get("error");

  const stored = parseStateCookie(request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value);
  const returnTo = stored?.returnTo ?? "/";

  if (oauthError || !code || !state || !stored || stored.state !== state) {
    const failRes = NextResponse.redirect(
      new URL(
        `${returnTo}?auth_error=${encodeURIComponent(oauthError || "oauth_state_mismatch")}`,
        request.nextUrl.origin
      )
    );
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }

  const rawGoogleUser = await exchangeGoogleAuthCode(code, stored.redirectUri);
  if (!rawGoogleUser) {
    const failRes = NextResponse.redirect(
      new URL(`${returnTo}?auth_error=oauth_exchange_failed`, request.nextUrl.origin)
    );
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }

  const user = await unifyGoogleUserAccount(rawGoogleUser, request.nextUrl.hostname);
  const sessionToken = createSignedSessionToken(user);
  const okRes = NextResponse.redirect(new URL(returnTo, request.nextUrl.origin));
  okRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  okRes.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return okRes;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      code?: string;
      state?: string;
      redirectUri?: string;
    };
    const code = body.code?.trim() || "";
    const state = body.state?.trim() || "";
    const stored = parseStateCookie(request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value);

    if (!code || !state || !stored || stored.state !== state) {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired OAuth state." },
        { status: 400 }
      );
    }

    const rawGoogleUser = await exchangeGoogleAuthCode(
      code,
      body.redirectUri?.trim() || stored.redirectUri
    );
    if (!rawGoogleUser) {
      return NextResponse.json(
        { ok: false, error: "Google token exchange failed." },
        { status: 401 }
      );
    }

    const user = await unifyGoogleUserAccount(rawGoogleUser, request.nextUrl.hostname);
    const sessionToken = createSignedSessionToken(user);
    const res = NextResponse.json({
      ok: true,
      user,
      returnTo: stored.returnTo,
    });
    res.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });
    return res;
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed callback payload." }, { status: 400 });
  }
}
