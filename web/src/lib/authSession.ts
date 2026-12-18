import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { VeyskillUser } from "@/lib/types";

export const SESSION_COOKIE_NAME = "veyskill_session";
export const OAUTH_STATE_COOKIE_NAME = "veyskill_oauth_state";
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface SignedSessionPayload {
  user: VeyskillUser;
  exp: number;
}

function getSessionSecret(): string {
  return (
    process.env.AUTH_SESSION_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "veyskill_dev_fallback_secret_change_in_prod"
  );
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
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

export async function verifyFirebaseIdToken(idToken: string): Promise<VeyskillUser | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || !idToken) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: {
        localId?: string;
        email?: string;
        displayName?: string;
        photoUrl?: string;
      }[];
    };
    const u = data.users?.[0];
    if (!u?.localId || !u?.email) return null;

    return {
      uid: u.localId,
      email: u.email,
      displayName: u.displayName?.trim() || u.email.split("@")[0],
      photoUrl: u.photoUrl,
      provider: "firebase-google",
    };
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
          name?: string;
          picture?: string;
        };
        if (profile.sub && profile.email) {
          return {
            uid: `google_${profile.sub}`,
            email: profile.email,
            displayName: profile.name?.trim() || profile.email.split("@")[0],
            photoUrl: profile.picture,
            provider: "google-oauth",
          };
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}
