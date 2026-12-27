import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { isLocalDevRequest, validateSameOrigin } from "@/lib/authSession";
import { findAccountByEmail } from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { sendPasswordResetEmail } from "@/lib/emailService";
import { getAdminDb } from "@/lib/firebaseAdmin";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESET_TTL_MS = 30 * 60 * 1000;
const LOCAL_RESET_STORE_PATH = path.join(os.tmpdir(), "veyskill-local-reset-tokens-v1.json");
const UNIFORM_RESPONSE = {
  ok: true,
  message: "If an account exists for that email, a reset link has been sent.",
};

interface PasswordResetTokenRecord {
  tokenHash: string;
  accountKey: string;
  uid: string;
  email: string;
  used: boolean;
  createdAt: string;
  expiresAt: string;
}

function writeLocalResetToken(record: PasswordResetTokenRecord): void {
  try {
    let map: Record<string, PasswordResetTokenRecord> = {};
    if (fs.existsSync(LOCAL_RESET_STORE_PATH)) {
      map = JSON.parse(fs.readFileSync(LOCAL_RESET_STORE_PATH, "utf8")) as Record<
        string,
        PasswordResetTokenRecord
      >;
    }
    map[record.tokenHash] = record;
    fs.writeFileSync(LOCAL_RESET_STORE_PATH, JSON.stringify(map), "utf8");
  } catch {
    // Non-fatal in local dev
  }
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin password reset requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const ip = getClientIp(request);
    const rlIp = await checkRateLimit({
      bucket: "auth-forgot-ip",
      identifier: ip,
      limit: 8,
      windowSeconds: 300,
    });
    if (!rlIp.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many password reset requests. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rlIp.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await request.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase() || "";
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rlEmail = await checkRateLimit({
      bucket: "auth-forgot-email",
      identifier: email,
      limit: 4,
      windowSeconds: 300,
    });
    if (!rlEmail.allowed) {
      return NextResponse.json(UNIFORM_RESPONSE, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const hostname = request.nextUrl.hostname;
    const account = await findAccountByEmail(email, hostname);
    if (account) {
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = crypto
        .createHash("sha256")
        .update(rawToken, "utf8")
        .digest("hex");
      const nowMs = Date.now();
      const record: PasswordResetTokenRecord = {
        tokenHash,
        accountKey: account.accountKey,
        uid: account.uid,
        email: account.email,
        used: false,
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + RESET_TTL_MS).toISOString(),
      };

      let stored = false;
      const db = await getAdminDb();
      if (db) {
        try {
          await db.collection("password_reset_tokens").doc(tokenHash).set(record);
          stored = true;
        } catch {
          stored = false;
        }
      }
      if (!stored && isLocalDevRequest(hostname)) {
        writeLocalResetToken(record);
        stored = true;
      }

      if (stored) {
        await sendPasswordResetEmail({
          toEmail: account.email,
          resetUrl: `/login?resetToken=${encodeURIComponent(rawToken)}`,
          hostname,
        });
      }
    }

    return NextResponse.json(UNIFORM_RESPONSE, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid password reset request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
