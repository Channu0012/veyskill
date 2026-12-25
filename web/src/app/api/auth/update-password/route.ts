import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  getServerSessionUser,
  hashPassword,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/authSession";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import { findAccountByEmail, persistAccount } from "@/lib/accountStore";
import type { CloudAuthAccount } from "@/lib/serverFirestoreRest";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  const sessionUser = await getServerSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: "You must be signed in to update account credentials." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      displayName?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    const hostname = request.nextUrl.hostname;
    const existing = await findAccountByEmail(sessionUser.email, hostname);
    const newName = (body.displayName?.trim() || sessionUser.displayName || "").replace(/\s+/g, " ");

    if (isInvalidCertificateName(newName, sessionUser.email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter your real full name (not an email address or username prefix).",
        },
        { status: 400 }
      );
    }

    if (body.newPassword) {
      if (body.newPassword.length < 8) {
        return NextResponse.json(
          { ok: false, error: "New password must be at least 8 characters long." },
          { status: 400 }
        );
      }
      if (existing?.hasPassword && existing.passwordHash) {
        if (!verifyPassword(body.currentPassword || "", existing.passwordHash)) {
          return NextResponse.json(
            { ok: false, error: "Current password is incorrect." },
            { status: 403 }
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const updatedAccount: CloudAuthAccount = {
      accountKey: existing?.accountKey || accountKeyForEmail(sessionUser.email),
      uid: existing?.uid || sessionUser.uid,
      email: sessionUser.email,
      displayName: newName,
      photoUrl: existing?.photoUrl ?? sessionUser.photoUrl,
      passwordHash: body.newPassword ? hashPassword(body.newPassword) : existing?.passwordHash,
      provider: existing?.provider || sessionUser.provider,
      hasPassword: Boolean(body.newPassword || existing?.hasPassword),
      certNameConfirmed: true,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const saved = await persistAccount(updatedAccount, hostname);
    if (!saved.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not save profile changes right now. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    const nextUser = {
      ...sessionUser,
      displayName: newName,
      needsNameConfirmation: false,
      certNameConfirmed: true,
    };
    const token = createSignedSessionToken(nextUser);
    const res = NextResponse.json({
      ok: true,
      user: nextUser,
      hasPassword: updatedAccount.hasPassword,
    });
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
      { ok: false, error: "Invalid profile update request." },
      { status: 400 }
    );
  }
}
