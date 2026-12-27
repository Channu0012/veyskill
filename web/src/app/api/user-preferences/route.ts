import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  createSignedSessionToken,
  getServerSessionPayload,
  getSessionCookieOptions,
  isLocalDevRequest,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import { findAccountByEmail, persistAccount } from "@/lib/accountStore";
import { checkRateLimit } from "@/lib/capacityControl";
import { hasAdminCredentials } from "@/lib/firebaseAdmin";
import {
  updateCloudUserStateTx,
  type CloudAuthAccount,
  type CloudUserState,
} from "@/lib/serverFirestoreRest";
import type { CompanionChoice, CompanionPrefs, VeyskillUser } from "@/lib/types";

const VALID_CHOICES = new Set<CompanionChoice>(["momo", "mili", "off"]);

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin preference updates are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to save account preferences." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const sessionUser = sessionPayload.user;

  const rl = await checkRateLimit({
    bucket: "user-preferences",
    identifier: sessionUser.uid,
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many updates. Please wait a moment." },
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
      displayName?: string;
      userGender?: string;
      companionChoice?: string;
    };

    let nextDisplayName = sessionUser.displayName;
    let certNameConfirmed = Boolean(sessionUser.certNameConfirmed);
    if (typeof body.displayName === "string") {
      const cleanName = body.displayName.trim().replace(/\s+/g, " ");
      if (isInvalidCertificateName(cleanName, sessionUser.email)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Enter your real full name (not an email address or username prefix).",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      nextDisplayName = cleanName;
      certNameConfirmed = true;
    }

    let nextGender: "male" | "female" | undefined;
    if (body.userGender !== undefined) {
      if (body.userGender !== "male" && body.userGender !== "female") {
        return NextResponse.json(
          { ok: false, error: "Gender must be Male or Female." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      nextGender = body.userGender;
    }

    let nextChoice: CompanionChoice | undefined;
    if (body.companionChoice !== undefined) {
      if (!VALID_CHOICES.has(body.companionChoice as CompanionChoice)) {
        return NextResponse.json(
          { ok: false, error: "Invalid study companion choice." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      nextChoice = body.companionChoice as CompanionChoice;
    }

    if (!nextGender && !nextChoice && body.displayName === undefined) {
      return NextResponse.json(
        { ok: false, error: "No preference changes provided." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hostname = request.nextUrl.hostname;
    const nowIso = new Date().toISOString();
    const existingAcct = await findAccountByEmail(sessionUser.email, hostname);

    const effectiveGender: "male" | "female" | undefined =
      nextGender ??
      (existingAcct?.userGender === "male" || existingAcct?.userGender === "female"
        ? existingAcct.userGender
        : sessionUser.userGender);

    // Automatically pair companion secretly on first gender confirmation if none chosen yet
    const effectiveChoice: CompanionChoice | undefined =
      nextChoice ??
      existingAcct?.companionChoice ??
      sessionUser.companionChoice ??
      (effectiveGender === "male"
        ? "mili"
        : effectiveGender === "female"
        ? "momo"
        : undefined);

    const companionPrefs: CompanionPrefs | undefined = effectiveChoice
      ? {
          companionChoice: effectiveChoice,
          userGender: effectiveGender ?? "neutral",
          cadence: "charming",
          soundEnabled: false,
          updatedAt: nowIso,
        }
      : undefined;

    if (hasAdminCredentials()) {
      const txRes = await updateCloudUserStateTx(sessionUser.uid, (prev) => {
        const mergedChoice =
          nextChoice ?? prev?.companionPrefs?.companionChoice ?? effectiveChoice ?? "off";
        const prevGender =
          prev?.companionPrefs?.userGender === "male" ||
          prev?.companionPrefs?.userGender === "female"
            ? prev.companionPrefs.userGender
            : undefined;
        const mergedGender = nextGender ?? prevGender ?? effectiveGender ?? "neutral";
        const nextPrefs: CompanionPrefs = {
          companionChoice: mergedChoice,
          userGender: mergedGender,
          cadence: "charming",
          soundEnabled: false,
          updatedAt: nowIso,
        };
        const base: CloudUserState = {
          uid: sessionUser.uid,
          email: sessionUser.email,
          displayName: nextDisplayName || prev?.displayName || sessionUser.email,
          progressMap: prev?.progressMap ?? {},
          customCourses: Array.isArray(prev?.customCourses) ? prev.customCourses : [],
          ...(prev?.streakState ? { streakState: prev.streakState } : {}),
          ...(typeof prev?.xpTotal === "number" ? { xpTotal: prev.xpTotal } : {}),
          ...(typeof prev?.anonymousRank === "boolean"
            ? { anonymousRank: prev.anonymousRank }
            : {}),
          companionPrefs: nextPrefs,
          updatedAt: nowIso,
        };
        return base;
      });

      if (!txRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save your preferences right now. Please try again." },
          { status: 503, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    const baseVersion =
      typeof existingAcct?.sessionVersion === "number" && existingAcct.sessionVersion >= 1
        ? Math.floor(existingAcct.sessionVersion)
        : sessionPayload.sessionVersion ?? 1;

    const updatedAccount: CloudAuthAccount = {
      accountKey: existingAcct?.accountKey || accountKeyForEmail(sessionUser.email),
      uid: existingAcct?.uid || sessionUser.uid,
      email: sessionUser.email,
      displayName: nextDisplayName || existingAcct?.displayName || sessionUser.email,
      photoUrl: existingAcct?.photoUrl ?? sessionUser.photoUrl,
      ...(existingAcct?.passwordHash ? { passwordHash: existingAcct.passwordHash } : {}),
      provider: existingAcct?.provider || sessionUser.provider,
      hasPassword: Boolean(existingAcct?.hasPassword),
      emailVerified: existingAcct?.emailVerified ?? sessionUser.emailVerified,
      certNameConfirmed,
      ...(effectiveGender ? { userGender: effectiveGender, genderConfirmed: true } : {}),
      ...(effectiveChoice ? { companionChoice: effectiveChoice } : {}),
      sessionVersion: baseVersion,
      createdAt: existingAcct?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const acctRes = await persistAccount(updatedAccount, hostname);
    if (!acctRes.ok && !(isLocalDevRequest(hostname) && !hasAdminCredentials())) {
      return NextResponse.json(
        { ok: false, error: "Could not save your profile right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const nextUser: VeyskillUser = {
      ...sessionUser,
      displayName: updatedAccount.displayName,
      needsNameConfirmation: certNameConfirmed
        ? false
        : Boolean(sessionUser.needsNameConfirmation),
      certNameConfirmed,
      ...(effectiveGender ? { userGender: effectiveGender, genderConfirmed: true } : {}),
      ...(effectiveChoice ? { companionChoice: effectiveChoice } : {}),
    };

    const token = createSignedSessionToken(nextUser, baseVersion);
    const res = NextResponse.json(
      {
        ok: true,
        user: nextUser,
        companionPrefs: companionPrefs ?? null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions(request));
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid preferences payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
