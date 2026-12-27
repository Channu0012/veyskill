import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
  verifyPassword,
} from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import type { VeyskillUser } from "@/lib/types";

const UNIFORM_LOGIN_ERROR = "Invalid email or password.";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin sign-in requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const ip = getClientIp(request);
    const rlIp = await checkRateLimit({
      bucket: "auth-login-ip",
      identifier: ip,
      limit: 15,
      windowSeconds: 60,
    });
    if (!rlIp.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many sign-in attempts. Please wait a minute and try again." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rlIp.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = body.email?.trim().toLowerCase() || "";
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Email and password are required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rlEmail = await checkRateLimit({
      bucket: "auth-login-email",
      identifier: email,
      limit: 8,
      windowSeconds: 300,
    });
    if (!rlEmail.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many sign-in attempts for this account. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rlEmail.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const account = await findAccountByEmail(email, request.nextUrl.hostname);
    if (
      !account ||
      !account.hasPassword ||
      !account.passwordHash ||
      !verifyPassword(password, account.passwordHash)
    ) {
      return NextResponse.json(
        { ok: false, error: UNIFORM_LOGIN_ERROR },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const user: VeyskillUser = {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      photoUrl: account.photoUrl,
      provider: "email",
      emailVerified: Boolean(account.emailVerified),
      certNameConfirmed: Boolean(account.certNameConfirmed),
      ...(account.userGender === "male" || account.userGender === "female"
        ? { userGender: account.userGender, genderConfirmed: true }
        : {}),
      ...(account.companionChoice ? { companionChoice: account.companionChoice } : {}),
    };

    const sessionVersion =
      typeof account.sessionVersion === "number" && account.sessionVersion >= 1
        ? Math.floor(account.sessionVersion)
        : 1;
    const token = createSignedSessionToken(user, sessionVersion);
    const res = NextResponse.json(
      { ok: true, user },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(request));
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process sign-in request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
