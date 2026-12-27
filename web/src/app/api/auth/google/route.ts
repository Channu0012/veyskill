import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { OAUTH_STATE_COOKIE_NAME } from "@/lib/authSession";

function safeReturnTo(raw?: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function resolveGoogleRedirectUri(request: NextRequest): string {
  const configured = process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim();
  if (configured) return configured;

  const host = request.headers.get("host") || request.nextUrl.host;
  if (host === "www.veyskill.in" || host === "veyskill.in") {
    return "https://veyskill.in/api/auth/google/callback";
  }
  return `${request.nextUrl.origin}/api/auth/google/callback`;
}

function getOAuthStateSigningSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing AUTH_SESSION_SECRET in production environment");
  }
  return "veyskill_local_dev_only_secret";
}

function signStateCookiePayload(payload: {
  state: string;
  redirectUri: string;
  returnTo: string;
}): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOAuthStateSigningSecret())
    .update(`oauth_state:${body}`, "utf8")
    .digest("base64url");
  return `${body}.${sig}`;
}

export async function GET(request: NextRequest) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));

  if (!clientId) {
    return NextResponse.redirect(
      new URL(
        `/login?next=${encodeURIComponent(returnTo)}&auth_error=missing_oauth_client`,
        request.nextUrl.origin
      )
    );
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const redirectUri = resolveGoogleRedirectUri(request);

  // Align local dev cookie host (127.0.0.1 vs localhost) so the OAuth state cookie
  // is ALWAYS sent back to /api/auth/google/callback after choosing a Google account.
  const hostHeader = (request.headers.get("host") || "").toLowerCase();
  const redirectOrigin = new URL(redirectUri).origin;
  if (
    process.env.NODE_ENV !== "production" &&
    hostHeader.startsWith("127.0.0.1:") &&
    redirectOrigin.startsWith("http://localhost:")
  ) {
    const aligned = new URL("/api/auth/google", redirectOrigin);
    aligned.searchParams.set("returnTo", returnTo);
    const hopRes = NextResponse.redirect(aligned.toString());
    hopRes.headers.set("Cache-Control", "no-store");
    return hopRes;
  }

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("access_type", "online");

  const stateCookiePayload = signStateCookiePayload({ state, redirectUri, returnTo });
  const res = NextResponse.redirect(authUrl.toString());
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, stateCookiePayload, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });

  return res;
}
