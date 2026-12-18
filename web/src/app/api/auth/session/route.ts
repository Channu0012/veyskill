import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser, SESSION_COOKIE_NAME } from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";

export async function GET(request: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ ok: true, user: null });
  }

  if (request.nextUrl.searchParams.get("details") === "1") {
    const account = await findAccountByEmail(user.email, request.nextUrl.hostname);
    return NextResponse.json({
      ok: true,
      user,
      hasPassword: Boolean(account?.hasPassword),
    });
  }

  return NextResponse.json({ ok: true, user });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, user: null });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
