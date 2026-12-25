import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";
import type { VeyskillUser } from "@/lib/types";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };

    const email = body.email?.trim().toLowerCase() || "";
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const account = await findAccountByEmail(email, request.nextUrl.hostname);
    if (!account) {
      return NextResponse.json(
        { ok: false, error: "No account matched that email and password." },
        { status: 401 }
      );
    }

    if (!account.hasPassword || !account.passwordHash) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "This email uses single sign-on. Click 'Continue with Google' above to access your account.",
        },
        { status: 400 }
      );
    }

    if (!verifyPassword(password, account.passwordHash)) {
      return NextResponse.json(
        { ok: false, error: "Incorrect password for this account." },
        { status: 401 }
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
    };

    const token = createSignedSessionToken(user);
    const res = NextResponse.json({ ok: true, user });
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
      { ok: false, error: "Unable to process sign-in request." },
      { status: 400 }
    );
  }
}
