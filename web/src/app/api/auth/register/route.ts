import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { createAccountIfNotExists } from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { saveCloudUserState, type CloudAuthAccount } from "@/lib/serverFirestoreRest";
import type { VeyskillUser } from "@/lib/types";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin signup requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const rlIp = await checkRateLimit({
      bucket: "auth-register",
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 60,
    });
    if (!rlIp.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many signup attempts. Please wait a minute and try again." },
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
      displayName?: string;
      email?: string;
      password?: string;
    };

    const displayName = body.displayName?.trim() || "";
    const email = body.email?.trim().toLowerCase() || "";
    const password = body.password || "";

    if (displayName.length < 2 || displayName.length > 80) {
      return NextResponse.json(
        { ok: false, error: "Please enter your full name (at least 2 characters)." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { ok: false, error: "Password must be at least 8 characters long." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rlEmail = await checkRateLimit({
      bucket: "auth-register-email",
      identifier: email,
      limit: 5,
      windowSeconds: 300,
    });
    if (!rlEmail.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many signup attempts for this email. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rlEmail.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const hostname = request.nextUrl.hostname;
    const nowIso = new Date().toISOString();
    const uid = `email_${crypto.randomBytes(8).toString("hex")}`;
    const accountKey = accountKeyForEmail(email);

    const account: CloudAuthAccount = {
      accountKey,
      uid,
      email,
      displayName,
      passwordHash: hashPassword(password),
      provider: "email",
      hasPassword: true,
      emailVerified: false,
      certNameConfirmed: true,
      sessionVersion: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const saved = await createAccountIfNotExists(account, hostname);
    if (saved.conflict) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "An account with this email already exists. Try signing in or resetting your password.",
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!saved.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Account creation is temporarily unavailable. Please try again shortly or continue with Google.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    void saveCloudUserState({
      uid,
      email,
      displayName,
      progressMap: {},
      customCourses: [],
      updatedAt: nowIso,
    });

    const user: VeyskillUser = {
      uid,
      email,
      displayName,
      provider: "email",
      emailVerified: false,
      certNameConfirmed: true,
    };

    const token = createSignedSessionToken(user, 1);
    const res = NextResponse.json(
      { ok: true, user },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid signup request payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
