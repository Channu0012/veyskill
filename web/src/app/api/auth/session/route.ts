import { NextResponse } from "next/server";
import { getServerSessionUser, SESSION_COOKIE_NAME } from "@/lib/authSession";

export async function GET() {
  const user = await getServerSessionUser();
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
