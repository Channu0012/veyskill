import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
} from "@/lib/authSession";
import { findAccountByEmail, persistAccount } from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { saveCloudUserState, type CloudAuthAccount } from "@/lib/serverFirestoreRest";
import type { VeyskillUser } from "@/lib/types";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: "auth-register",
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many signup attempts. Please wait a minute and try again." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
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
        { status: 400 }
      );
    }

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { ok: false, error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const hostname = request.nextUrl.hostname;
    const existing = await findAccountByEmail(email, hostname);
    if (existing) {
      if (existing.hasPassword) {
        return NextResponse.json(
          {
            ok: false,
            error: "An account with this email already exists. Try signing in instead.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error:
            "This email already uses Google Sign-In. Continue with Google first, then set an optional backup password in Account Settings.",
        },
        { status: 409 }
      );
    }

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
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const saved = await persistAccount(account, hostname);
    if (!saved.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Account creation is temporarily unavailable. Please try again shortly or continue with Google.",
        },
        { status: 503 }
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

    const token = createSignedSessionToken(user);
    const res = NextResponse.json({ ok: true, user, storageMode: saved.mode });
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
      { status: 400 }
    );
  }
}
