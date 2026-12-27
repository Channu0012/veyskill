import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  accountKeyForEmail,
  getServerSessionPayload,
  isLocalDevRequest,
  SESSION_COOKIE_NAME,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, kvDel } from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { invalidateRankingsSnapshot } from "@/lib/ranking";

const LOCAL_ACCOUNTS_PATH = path.join(os.tmpdir(), "veyskill-local-accounts-v1.json");
const LOCAL_RANKINGS_PATH = path.join(os.tmpdir(), "veyskill-local-rankings-v1.json");

async function deleteSubcollectionDocs(
  db: NonNullable<Awaited<ReturnType<typeof getAdminDb>>>,
  uid: string,
  subcollection: string
): Promise<void> {
  const col = db.collection("users").doc(uid).collection(subcollection);
  while (true) {
    const snap = await col.limit(200).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
    if (snap.docs.length < 200) break;
  }
}

export async function DELETE(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin account deletion requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to delete your account." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  const rl = await checkRateLimit({
    bucket: "account-delete",
    identifier: user.uid,
    limit: 3,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { confirm?: boolean };
    if (body.confirm !== true) {
      return NextResponse.json(
        { ok: false, error: "Account deletion requires explicit confirmation." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const hostname = request.nextUrl.hostname;
    const primaryKey = user.email ? accountKeyForEmail(user.email) : "";
    const db = await getAdminDb();

    if (db) {
      const accountKeysToDelete = new Set<string>();
      if (primaryKey) accountKeysToDelete.add(primaryKey);

      try {
        const byUidSnap = await db
          .collection("accounts")
          .where("uid", "==", user.uid)
          .limit(10)
          .get();
        for (const doc of byUidSnap.docs) {
          accountKeysToDelete.add(doc.id);
        }
      } catch {
        // Proceed with primaryKey
      }

      await Promise.all([
        deleteSubcollectionDocs(db, user.uid, "course_progress"),
        deleteSubcollectionDocs(db, user.uid, "quiz_attempts"),
        deleteSubcollectionDocs(db, user.uid, "enrollments"),
      ]);

      const ops: Promise<unknown>[] = [
        db.collection("users").doc(user.uid).delete(),
        db.collection("rankings").doc(user.uid).delete(),
      ];
      for (const key of accountKeysToDelete) {
        ops.push(db.collection("accounts").doc(key).delete());
        ops.push(db.collection("email_locks").doc(`acct_${key}`).delete());
        ops.push(kvDel(`acct_sv:${key}`));
      }
      await Promise.all(ops);
    } else if (isLocalDevRequest(hostname)) {
      try {
        if (fs.existsSync(LOCAL_ACCOUNTS_PATH)) {
          const map = JSON.parse(fs.readFileSync(LOCAL_ACCOUNTS_PATH, "utf8")) as Record<
            string,
            { uid?: string }
          >;
          for (const [k, v] of Object.entries(map)) {
            if (k === primaryKey || v?.uid === user.uid) {
              delete map[k];
            }
          }
          fs.writeFileSync(LOCAL_ACCOUNTS_PATH, JSON.stringify(map), "utf8");
        }
        if (fs.existsSync(LOCAL_RANKINGS_PATH)) {
          const map = JSON.parse(fs.readFileSync(LOCAL_RANKINGS_PATH, "utf8")) as Record<
            string,
            unknown
          >;
          delete map[user.uid];
          fs.writeFileSync(LOCAL_RANKINGS_PATH, JSON.stringify(map), "utf8");
        }
      } catch {
        // Non-fatal in local dev
      }
    } else {
      return NextResponse.json(
        { ok: false, error: "Account deletion service is temporarily unavailable." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    await invalidateRankingsSnapshot();

    const res = NextResponse.json(
      { ok: true },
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
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to delete account right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
