import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  exchangeGoogleAuthCode,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/authSession";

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

  const user = await exchangeGoogleAuthCode(code, stored.redirectUri);
  if (!user) {
    const failRes = NextResponse.redirect(
      new URL(`${returnTo}?auth_error=oauth_exchange_failed`, request.nextUrl.origin)
    );
    failRes.cookies.set(OAUTH_STATE_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    return failRes;
  }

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

    const user = await exchangeGoogleAuthCode(
      code,
      body.redirectUri?.trim() || stored.redirectUri
    );
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Google token exchange failed." },
        { status: 401 }
      );
    }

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
