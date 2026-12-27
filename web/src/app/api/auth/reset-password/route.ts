import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  hashPassword,
  isLocalDevRequest,
  validateSameOrigin,
} from "@/lib/authSession";
import { bumpAccountSessionVersion } from "@/lib/accountStore";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";

const LOCAL_RESET_STORE_PATH = path.join(os.tmpdir(), "veyskill-local-reset-tokens-v1.json");

interface PasswordResetTokenRecord {
  tokenHash: string;
  accountKey: string;
  uid: string;
  email: string;
  used: boolean;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
}

function consumeLocalResetToken(
  tokenHash: string,
  nowIso: string
): { ok: true; uid: string } | { ok: false; status: number; error: string } {
  try {
    if (!fs.existsSync(LOCAL_RESET_STORE_PATH)) {
      return { ok: false, status: 400, error: "This reset link is invalid or expired." };
    }
    const map = JSON.parse(fs.readFileSync(LOCAL_RESET_STORE_PATH, "utf8")) as Record<
      string,
      PasswordResetTokenRecord
    >;
    const rec = map[tokenHash];
    const expMs = rec?.expiresAt ? Date.parse(rec.expiresAt) : NaN;
    if (!rec || rec.used || !Number.isFinite(expMs) || Date.now() > expMs) {
      return { ok: false, status: 400, error: "This reset link is invalid or expired." };
    }
    map[tokenHash] = { ...rec, used: true, usedAt: nowIso };
    fs.writeFileSync(LOCAL_RESET_STORE_PATH, JSON.stringify(map), "utf8");
    return { ok: true, uid: rec.uid };
  } catch {
    return { ok: false, status: 400, error: "This reset link is invalid or expired." };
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
    const rl = await checkRateLimit({
      bucket: "auth-reset-ip",
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many reset attempts. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await request.json()) as {
      token?: string;
      newPassword?: string;
      password?: string;
    };

    const rawToken = body.token?.trim() || "";
    const newPassword = body.newPassword ?? body.password ?? "";

    if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
      return NextResponse.json(
        { ok: false, error: "Reset token is invalid or missing." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (newPassword.length < 8 || newPassword.length > 256) {
      return NextResponse.json(
        { ok: false, error: "New password must be at least 8 characters long." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken, "utf8")
      .digest("hex");
    const hostname = request.nextUrl.hostname;
    const nowIso = new Date().toISOString();

    let consumedUid: string | null = null;
    const db = await getAdminDb();

    if (db) {
      const ref = db.collection("password_reset_tokens").doc(tokenHash);
      const txResult = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          return {
            ok: false as const,
            status: 400,
            error: "This reset link is invalid or expired.",
          };
        }
        const rec = snap.data() as Partial<PasswordResetTokenRecord>;
        const expMs = rec.expiresAt ? Date.parse(rec.expiresAt) : NaN;
        if (!rec.uid || rec.used === true || !Number.isFinite(expMs) || Date.now() > expMs) {
          return {
            ok: false as const,
            status: 400,
            error: "This reset link has already been used or has expired.",
          };
        }
        tx.set(ref, { used: true, usedAt: nowIso }, { merge: true });
        return { ok: true as const, uid: rec.uid };
      });
      if (!txResult.ok) {
        return NextResponse.json(
          { ok: false, error: txResult.error },
          { status: txResult.status, headers: { "Cache-Control": "no-store" } }
        );
      }
      consumedUid = txResult.uid;
    } else if (isLocalDevRequest(hostname)) {
      const localRes = consumeLocalResetToken(tokenHash, nowIso);
      if (!localRes.ok) {
        return NextResponse.json(
          { ok: false, error: localRes.error },
          { status: localRes.status, headers: { "Cache-Control": "no-store" } }
        );
      }
      consumedUid = localRes.uid;
    } else {
      return NextResponse.json(
        { ok: false, error: "Password reset service is temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const newHash = hashPassword(newPassword);
    const bumped = await bumpAccountSessionVersion(consumedUid, newHash, hostname);
    if (!bumped.ok) {
      return NextResponse.json(
        { ok: false, error: "Could not update password right now. Please request a new reset link." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Password updated successfully. You can now sign in with your new password.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid password reset request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
