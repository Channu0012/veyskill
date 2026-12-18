import { NextRequest, NextResponse } from "next/server";
import {
  createSignedSessionToken,
  getServerSessionUser,
  SESSION_COOKIE_NAME,
  verifyFirebaseIdToken,
} from "@/lib/authSession";

const COOKIE_MAX_AGE = 14 * 24 * 60 * 60;

export async function GET() {
  const user = await getServerSessionUser();
  return NextResponse.json({ ok: true, user });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { idToken?: string };
    const idToken = typeof body.idToken === "string" ? body.idToken.trim() : "";

    if (!idToken) {
      return NextResponse.json(
        { ok: false, error: "Firebase ID token is required." },
        { status: 400 }
      );
    }

    const user = await verifyFirebaseIdToken(idToken);
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Unable to verify Firebase ID token. Ensure Firebase Authentication is enabled for veyskill-app.",
        },
        { status: 401 }
      );
    }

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
      { ok: false, error: "Invalid session payload." },
      { status: 400 }
    );
  }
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
