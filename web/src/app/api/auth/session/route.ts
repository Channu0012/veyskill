import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";

export async function GET(request: NextRequest) {
  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: true, user: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  if (request.nextUrl.searchParams.get("details") === "1") {
    const account = await findAccountByEmail(user.email, request.nextUrl.hostname);
    return NextResponse.json(
      {
        ok: true,
        user,
        hasPassword: Boolean(account?.hasPassword),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { ok: true, user },
    { headers: { "Cache-Control": "no-store" } }
  );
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
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
