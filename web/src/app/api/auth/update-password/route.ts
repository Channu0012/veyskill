import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  getServerSessionPayload,
  getSessionCookieOptions,
  hashPassword,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
  verifyPassword,
} from "@/lib/authSession";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import {
  bumpAccountSessionVersion,
  findAccountByEmail,
  persistAccount,
} from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import type { CloudAuthAccount } from "@/lib/serverFirestoreRest";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin credential updates are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "You must be signed in to update account credentials." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const sessionUser = sessionPayload.user;

  const [rlUser, rlIp] = await Promise.all([
    checkRateLimit({
      bucket: "auth-update-pwd",
      identifier: sessionUser.uid,
      limit: 8,
      windowSeconds: 300,
    }),
    checkRateLimit({
      bucket: "auth-update-pwd-ip",
      identifier: getClientIp(request),
      limit: 15,
      windowSeconds: 300,
    }),
  ]);
  if (!rlUser.allowed || !rlIp.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many credential update attempts. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            Math.max(rlUser.retryAfterSeconds, rlIp.retryAfterSeconds)
          ),
          "Cache-Control": "no-store",
        },
      }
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
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const newPasswordRaw = body.newPassword || "";
    if (newPasswordRaw) {
      if (newPasswordRaw.length < 8) {
        return NextResponse.json(
          { ok: false, error: "New password must be at least 8 characters long." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (existing?.hasPassword && existing.passwordHash) {
        if (!verifyPassword(body.currentPassword || "", existing.passwordHash)) {
          return NextResponse.json(
            { ok: false, error: "Current password is incorrect." },
            { status: 403, headers: { "Cache-Control": "no-store" } }
          );
        }
      }
    }

    const nowIso = new Date().toISOString();
    const baseVersion =
      typeof existing?.sessionVersion === "number" && existing.sessionVersion >= 1
        ? Math.floor(existing.sessionVersion)
        : sessionPayload.sessionVersion ?? 1;
    const newPasswordHash = newPasswordRaw ? hashPassword(newPasswordRaw) : undefined;

    const updatedAccount: CloudAuthAccount = {
      accountKey: existing?.accountKey || accountKeyForEmail(sessionUser.email),
      uid: existing?.uid || sessionUser.uid,
      email: sessionUser.email,
      displayName: newName,
      photoUrl: existing?.photoUrl ?? sessionUser.photoUrl,
      passwordHash: newPasswordHash ?? existing?.passwordHash,
      provider: existing?.provider || sessionUser.provider,
      hasPassword: Boolean(newPasswordHash || existing?.hasPassword),
      emailVerified: existing?.emailVerified ?? sessionUser.emailVerified,
      certNameConfirmed: true,
      ...(existing?.userGender === "male" || existing?.userGender === "female"
        ? { userGender: existing.userGender, genderConfirmed: true }
        : sessionUser.userGender
        ? { userGender: sessionUser.userGender, genderConfirmed: true }
        : {}),
      ...(existing?.companionChoice
        ? { companionChoice: existing.companionChoice }
        : sessionUser.companionChoice
        ? { companionChoice: sessionUser.companionChoice }
        : {}),
      sessionVersion: baseVersion,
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
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    let nextSessionVersion = baseVersion;
    if (newPasswordHash) {
      const bumped = await bumpAccountSessionVersion(
        updatedAccount.uid,
        newPasswordHash,
        hostname
      );
      if (!bumped.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: "Could not rotate active sessions after password update. Please try again.",
          },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
      nextSessionVersion = bumped.sessionVersion;
    }

    const nextUser = {
      ...sessionUser,
      displayName: newName,
      needsNameConfirmation: false,
      certNameConfirmed: true,
      ...(updatedAccount.userGender ? { userGender: updatedAccount.userGender, genderConfirmed: true } : {}),
      ...(updatedAccount.companionChoice ? { companionChoice: updatedAccount.companionChoice } : {}),
    };
    const token = createSignedSessionToken(nextUser, nextSessionVersion);
    const res = NextResponse.json(
      {
        ok: true,
        user: nextUser,
        hasPassword: updatedAccount.hasPassword,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(request));
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid profile update request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
