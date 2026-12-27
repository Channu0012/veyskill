import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  getServerSessionPayload,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  shouldRenewSession,
  validateSameOrigin,
} from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";
import { hasAdminCredentials } from "@/lib/firebaseAdmin";
import { getCloudUserStateStatus } from "@/lib/serverFirestoreRest";
import type { CompanionPrefs, VeyskillUser } from "@/lib/types";

export async function GET(request: NextRequest) {
  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: true, user: null, companionPrefs: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  let user: VeyskillUser = payload.user;
  let companionPrefs: CompanionPrefs | null = null;
  let enrichedFromServer = false;

  if (hasAdminCredentials()) {
    const [stateRes, acct] = await Promise.all([
      getCloudUserStateStatus(user.uid),
      request.nextUrl.searchParams.get("details") === "1" || !user.genderConfirmed
        ? findAccountByEmail(user.email, request.nextUrl.hostname)
        : Promise.resolve(null),
    ]);

    if (stateRes.ok && stateRes.data?.companionPrefs) {
      companionPrefs = stateRes.data.companionPrefs;
    }

    const serverGender =
      acct?.userGender === "male" || acct?.userGender === "female"
        ? acct.userGender
        : companionPrefs?.userGender === "male" || companionPrefs?.userGender === "female"
        ? companionPrefs.userGender
        : user.userGender;
    const serverChoice =
      acct?.companionChoice ?? companionPrefs?.companionChoice ?? user.companionChoice;
    const serverCertConfirmed = Boolean(acct?.certNameConfirmed || user.certNameConfirmed);

    if (
      (serverGender && (!user.genderConfirmed || user.userGender !== serverGender)) ||
      (serverChoice && user.companionChoice !== serverChoice) ||
      (serverCertConfirmed && !user.certNameConfirmed)
    ) {
      user = {
        ...user,
        certNameConfirmed: serverCertConfirmed,
        needsNameConfirmation: serverCertConfirmed
          ? false
          : Boolean(user.needsNameConfirmation),
        ...(serverGender ? { userGender: serverGender, genderConfirmed: true } : {}),
        ...(serverChoice ? { companionChoice: serverChoice } : {}),
      };
      enrichedFromServer = true;
    }

    if (request.nextUrl.searchParams.get("details") === "1") {
      const res = NextResponse.json(
        {
          ok: true,
          user,
          companionPrefs,
          hasPassword: Boolean(acct?.hasPassword),
        },
        { headers: { "Cache-Control": "no-store" } }
      );
      if (enrichedFromServer || shouldRenewSession(payload.exp)) {
        const refreshed = createSignedSessionToken(user, payload.sessionVersion ?? 1);
        res.cookies.set(SESSION_COOKIE_NAME, refreshed, getSessionCookieOptions(request));
      }
      return res;
    }
  } else if (request.nextUrl.searchParams.get("details") === "1") {
    const account = await findAccountByEmail(user.email, request.nextUrl.hostname);
    const res = NextResponse.json(
      {
        ok: true,
        user,
        companionPrefs: null,
        hasPassword: Boolean(account?.hasPassword),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (shouldRenewSession(payload.exp)) {
      const refreshed = createSignedSessionToken(user, payload.sessionVersion ?? 1);
      res.cookies.set(SESSION_COOKIE_NAME, refreshed, getSessionCookieOptions(request));
    }
    return res;
  }

  const res = NextResponse.json(
    { ok: true, user, companionPrefs },
    { headers: { "Cache-Control": "no-store" } }
  );
  if (enrichedFromServer || shouldRenewSession(payload.exp)) {
    const refreshed = createSignedSessionToken(user, payload.sessionVersion ?? 1);
    res.cookies.set(SESSION_COOKIE_NAME, refreshed, getSessionCookieOptions(request));
  }
  return res;
}

export async function DELETE(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin sign-out requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const res = NextResponse.json(
    { ok: true, user: null },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(request, 0));
  return res;
}
