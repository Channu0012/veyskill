import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import { kvGetJson, kvSetJson } from "@/lib/capacityControl";
import { getCloudAccount, hasAdminCredentials } from "@/lib/serverFirestoreRest";
import type { VeyskillUser } from "@/lib/types";

export const SESSION_COOKIE_NAME = "veyskill_session";
export const OAUTH_STATE_COOKIE_NAME = "veyskill_oauth_state";
export const OWNER_KEY_COOKIE_NAME = "veyskill_owner_key";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
const SESSION_RENEW_THRESHOLD_MS = 20 * 24 * 60 * 60 * 1000;

export function isHttpsRequest(request: Request | NextRequest): boolean {
  const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (fwdProto === "https") return true;
  if (fwdProto === "http") return false;
  try {
    const u = new URL(request.url);
    if (u.protocol === "https:") return true;
    if (isLocalHostname(u.hostname)) return false;
  } catch {
    // Fall through to NODE_ENV default
  }
  return process.env.NODE_ENV === "production";
}

export function getSessionCookieOptions(
  request: Request | NextRequest,
  maxAge = SESSION_TTL_SECONDS
): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(request),
    path: "/",
    maxAge,
  };
}

export function shouldRenewSession(expMs: number): boolean {
  return expMs - Date.now() < SESSION_RENEW_THRESHOLD_MS;
}

export function isLocalHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    clean === "localhost" ||
    clean === "127.0.0.1" ||
    clean === "::1" ||
    clean.endsWith(".local")
  );
}

export function isLocalDevRequest(hostname: string): boolean {
  return process.env.NODE_ENV !== "production" && isLocalHostname(hostname);
}

function getCanonicalSiteOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://veyskill.in";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://veyskill.in";
  }
}

function isAllowedOriginUrl(originStr: string, requestOrigin?: string): boolean {
  if (!originStr || originStr === "null") return false;
  let parsed: URL;
  try {
    parsed = new URL(originStr);
  } catch {
    return false;
  }
  const normalized = parsed.origin;
  const siteOrigin = getCanonicalSiteOrigin();
  if (normalized === siteOrigin) return true;
  if (siteOrigin === "https://veyskill.in" && normalized === "https://www.veyskill.in") {
    return true;
  }
  if (requestOrigin && normalized === requestOrigin) {
    if (process.env.NODE_ENV !== "production") return true;
    // In production, trust https requestOrigin, or exact same-origin http://localhost / 127.0.0.1 during local `npm run start`
    if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      return true;
    }
  }
  if (
    process.env.NODE_ENV !== "production" &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
  ) {
    return true;
  }
  return false;
}

export function validateSameOrigin(request: Request | NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  let requestOrigin: string | undefined;
  const hostHeader = request.headers.get("host")?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  if (hostHeader && /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(hostHeader)) {
    const hostOnly = hostHeader.split(":")[0]?.toLowerCase() || "";
    let proto: string;
    if (forwardedProto === "http" || forwardedProto === "https") {
      proto = forwardedProto;
    } else if (isLocalHostname(hostOnly)) {
      proto = "http";
    } else {
      proto = "https";
    }
    requestOrigin = `${proto}://${hostHeader.toLowerCase()}`;
  } else {
    try {
      requestOrigin = new URL(request.url).origin;
    } catch {
      if ("nextUrl" in request && request.nextUrl?.origin) {
        requestOrigin = request.nextUrl.origin;
      } else {
        requestOrigin = undefined;
      }
    }
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    return isAllowedOriginUrl(originHeader, requestOrigin);
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    return isAllowedOriginUrl(refererHeader, requestOrigin);
  }

  if (secFetchSite) {
    return (
      secFetchSite === "same-origin" ||
      secFetchSite === "same-site" ||
      secFetchSite === "none"
    );
  }

  return true;
}

export function hashOwnerKey(rawKey: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(`owner:${rawKey}`, "utf8")
    .digest("hex")
    .slice(0, 32);
}

export function generateOwnerKey(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export interface SessionPayload {
  user: VeyskillUser;
  sessionVersion?: number;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing AUTH_SESSION_SECRET in production environment");
  }
  return "veyskill_local_dev_only_secret";
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function accountKeyForEmail(email: string): string {
  return crypto
    .createHash("sha256")
    .update(email.trim().toLowerCase(), "utf8")
    .digest("hex")
    .slice(0, 32);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash?: string | null): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, originalHex] = storedHash.split(":");
  if (!salt || !originalHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const originalBuf = Buffer.from(originalHex, "hex");
    if (derivedBuf.length !== originalBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, originalBuf);
  } catch {
    return false;
  }
}

export function createSignedSessionToken(
  user: VeyskillUser,
  sessionVersion = 1
): string {
  const safeVersion =
    typeof sessionVersion === "number" && Number.isFinite(sessionVersion) && sessionVersion >= 1
      ? Math.floor(sessionVersion)
      : 1;
  const payload: SessionPayload = {
    user,
    sessionVersion: safeVersion,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(body);
  return `${body}.${sig}`;
}

export function verifySignedSessionPayload(token?: string | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;

  const expected = signPayload(body);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed?.user?.uid || Date.now() > parsed.exp) return null;
    return {
      user: parsed.user,
      sessionVersion:
        typeof parsed.sessionVersion === "number" && parsed.sessionVersion >= 1
          ? Math.floor(parsed.sessionVersion)
          : 1,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function verifySignedSessionToken(token?: string | null): VeyskillUser | null {
  return verifySignedSessionPayload(token)?.user ?? null;
}

export async function getServerSessionPayload(): Promise<SessionPayload | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    const payload = verifySignedSessionPayload(token);
    if (!payload) return null;

    if (payload.user.email && hasAdminCredentials()) {
      const accountKey = accountKeyForEmail(payload.user.email);
      const cacheKey = `acct_sv:${accountKey}`;
      let currentVersion: number | null = null;
      const cached = await kvGetJson<{ sessionVersion: number }>(cacheKey);
      if (cached && typeof cached.sessionVersion === "number") {
        currentVersion = cached.sessionVersion;
      } else {
        const account = await getCloudAccount(accountKey);
        if (account) {
          currentVersion =
            typeof account.sessionVersion === "number" && account.sessionVersion >= 1
              ? Math.floor(account.sessionVersion)
              : 1;
          await kvSetJson(cacheKey, { sessionVersion: currentVersion }, 30);
        }
      }
      if (currentVersion !== null && (payload.sessionVersion ?? 1) < currentVersion) {
        return null;
      }
    }

    return payload;
  } catch {
    return null;
  }
}

export async function getServerSessionUser(): Promise<VeyskillUser | null> {
  const payload = await getServerSessionPayload();
  return payload?.user ?? null;
}

export async function exchangeGoogleAuthCode(
  code: string,
  redirectUri: string
): Promise<VeyskillUser | null> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret || !code) return null;

  try {
    const params = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      cache: "no-store",
    });

    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      id_token?: string;
    };

    if (tokenData.access_token) {
      const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        cache: "no-store",
      });
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as {
          sub?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
          picture?: string;
        };
        if (profile.sub && profile.email) {
          const cleanEmail = profile.email.trim().toLowerCase();
          const googleName = profile.name?.trim() || "";
          const invalidName = isInvalidCertificateName(googleName, cleanEmail);
          return {
            uid: `google_${profile.sub}`,
            email: cleanEmail,
            displayName: invalidName ? "" : googleName,
            photoUrl: profile.picture,
            provider: "google-oauth",
            emailVerified: profile.email_verified === true,
            needsNameConfirmation: invalidName,
          };
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}
