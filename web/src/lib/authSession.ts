import crypto from "node:crypto";
import { cookies } from "next/headers";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import type { VeyskillUser } from "@/lib/types";

export const SESSION_COOKIE_NAME = "veyskill_session";
export const OAUTH_STATE_COOKIE_NAME = "veyskill_oauth_state";
export const OWNER_KEY_COOKIE_NAME = "veyskill_owner_key";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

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

interface SignedSessionPayload {
  user: VeyskillUser;
  exp: number;
}

function getSessionSecret(): string {
  const configured =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim();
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

export function createSignedSessionToken(user: VeyskillUser): string {
  const payload: SignedSessionPayload = {
    user,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(body);
  return `${body}.${sig}`;
}

export function verifySignedSessionToken(token?: string | null): VeyskillUser | null {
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
    ) as SignedSessionPayload;
    if (!parsed?.user?.uid || Date.now() > parsed.exp) return null;
    return parsed.user;
  } catch {
    return null;
  }
}

export async function getServerSessionUser(): Promise<VeyskillUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    return verifySignedSessionToken(token);
  } catch {
    return null;
  }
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
