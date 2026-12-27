import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { accountKeyForEmail, isLocalDevRequest } from "@/lib/authSession";
import { kvDel, kvSetJson } from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  getCloudAccount,
  saveCloudAccount,
  type CloudAuthAccount,
} from "@/lib/serverFirestoreRest";

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "veyskill-local-accounts-v1.json");

function readLocalAccountsMap(): Record<string, CloudAuthAccount> {
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) return {};
    const raw = fs.readFileSync(LOCAL_STORE_PATH, "utf8");
    return JSON.parse(raw) as Record<string, CloudAuthAccount>;
  } catch {
    return {};
  }
}

function writeLocalAccount(account: CloudAuthAccount): void {
  try {
    const map = readLocalAccountsMap();
    map[account.accountKey] = account;
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(map), "utf8");
  } catch {
    // Ignore local fallback write issues
  }
}

export async function findAccountByEmail(
  email: string,
  hostname = ""
): Promise<CloudAuthAccount | null> {
  const key = accountKeyForEmail(email);
  const cloud = await getCloudAccount(key);
  if (cloud?.uid) return cloud;

  if (isLocalDevRequest(hostname)) {
    const local = readLocalAccountsMap()[key];
    if (local?.uid) return local;
  }
  return null;
}

export async function persistAccount(
  account: CloudAuthAccount,
  hostname = ""
): Promise<{ ok: boolean; status: number; mode: "cloud" | "local-fallback" | "error" }> {
  const normalized: CloudAuthAccount = {
    ...account,
    sessionVersion:
      typeof account.sessionVersion === "number" && account.sessionVersion >= 1
        ? Math.floor(account.sessionVersion)
        : 1,
  };
  const res = await saveCloudAccount(normalized);
  if (res.ok) {
    await kvSetJson(
      `acct_sv:${normalized.accountKey}`,
      { sessionVersion: normalized.sessionVersion },
      30
    );
    return { ok: true, status: 200, mode: "cloud" };
  }

  if (isLocalDevRequest(hostname)) {
    writeLocalAccount(normalized);
    return { ok: true, status: 200, mode: "local-fallback" };
  }

  return { ok: false, status: res.status || 503, mode: "error" };
}

export async function createAccountIfNotExists(
  account: CloudAuthAccount,
  hostname = ""
): Promise<{
  ok: boolean;
  status: number;
  conflict?: boolean;
  existingAccount?: CloudAuthAccount;
  mode: "cloud" | "local-fallback" | "error";
}> {
  const key = account.accountKey || accountKeyForEmail(account.email);
  const nowIso = account.createdAt || new Date().toISOString();
  const normalized: CloudAuthAccount = {
    ...account,
    accountKey: key,
    email: account.email.trim().toLowerCase(),
    sessionVersion:
      typeof account.sessionVersion === "number" && account.sessionVersion >= 1
        ? Math.floor(account.sessionVersion)
        : 1,
    createdAt: nowIso,
    updatedAt: account.updatedAt || nowIso,
  };

  const db = await getAdminDb();
  if (db) {
    try {
      const outcome = await db.runTransaction(async (tx) => {
        const acctRef = db.collection("accounts").doc(key);
        const lockRef = db.collection("email_locks").doc(`acct_${key}`);
        const [acctSnap, lockSnap] = await Promise.all([
          tx.get(acctRef),
          tx.get(lockRef),
        ]);

        if (acctSnap.exists) {
          return {
            ok: false,
            status: 409,
            conflict: true,
            existingAccount: acctSnap.data() as CloudAuthAccount,
            mode: "cloud" as const,
          };
        }
        if (lockSnap.exists) {
          return {
            ok: false,
            status: 409,
            conflict: true,
            mode: "cloud" as const,
          };
        }

        tx.create(acctRef, normalized);
        tx.create(lockRef, {
          accountKey: key,
          uid: normalized.uid,
          lockedAt: nowIso,
        });
        return {
          ok: true,
          status: 200,
          mode: "cloud" as const,
        };
      });
      if (outcome.ok) {
        await kvSetJson(
          `acct_sv:${key}`,
          { sessionVersion: normalized.sessionVersion },
          30
        );
      }
      return outcome;
    } catch {
      return { ok: false, status: 503, mode: "error" };
    }
  }

  if (isLocalDevRequest(hostname)) {
    const map = readLocalAccountsMap();
    const existing = map[key];
    if (existing?.uid) {
      return {
        ok: false,
        status: 409,
        conflict: true,
        existingAccount: existing,
        mode: "local-fallback",
      };
    }
    writeLocalAccount(normalized);
    return { ok: true, status: 200, mode: "local-fallback" };
  }

  return { ok: false, status: 503, mode: "error" };
}

export async function bumpAccountSessionVersion(
  uid: string,
  newPasswordHash?: string,
  hostname = ""
): Promise<{ ok: boolean; sessionVersion: number }> {
  const nowIso = new Date().toISOString();
  const db = await getAdminDb();

  if (db) {
    try {
      const snap = await db
        .collection("accounts")
        .where("uid", "==", uid)
        .limit(1)
        .get();
      if (snap.empty) {
        return { ok: false, sessionVersion: 1 };
      }
      const docRef = snap.docs[0].ref;
      const nextVersion = await db.runTransaction(async (tx) => {
        const fresh = await tx.get(docRef);
        const data = (fresh.data() as CloudAuthAccount | undefined) ?? null;
        if (!data) return null;
        const curVer =
          typeof data.sessionVersion === "number" && data.sessionVersion >= 1
            ? Math.floor(data.sessionVersion)
            : 1;
        const bumped = curVer + 1;
        const patch: Record<string, unknown> = {
          sessionVersion: bumped,
          updatedAt: nowIso,
        };
        if (newPasswordHash) {
          patch.passwordHash = newPasswordHash;
          patch.hasPassword = true;
        }
        tx.set(docRef, patch, { merge: true });
        return { accountKey: data.accountKey, bumped };
      });
      if (!nextVersion) return { ok: false, sessionVersion: 1 };
      await kvDel(`acct_sv:${nextVersion.accountKey}`);
      await kvSetJson(
        `acct_sv:${nextVersion.accountKey}`,
        { sessionVersion: nextVersion.bumped },
        30
      );
      return { ok: true, sessionVersion: nextVersion.bumped };
    } catch {
      return { ok: false, sessionVersion: 1 };
    }
  }

  if (isLocalDevRequest(hostname)) {
    const map = readLocalAccountsMap();
    const matched = Object.values(map).find((a) => a.uid === uid);
    if (!matched) return { ok: false, sessionVersion: 1 };
    const curVer =
      typeof matched.sessionVersion === "number" && matched.sessionVersion >= 1
        ? Math.floor(matched.sessionVersion)
        : 1;
    const bumped = curVer + 1;
    const updated: CloudAuthAccount = {
      ...matched,
      sessionVersion: bumped,
      ...(newPasswordHash ? { passwordHash: newPasswordHash, hasPassword: true } : {}),
      updatedAt: nowIso,
    };
    writeLocalAccount(updated);
    return { ok: true, sessionVersion: bumped };
  }

  return { ok: false, sessionVersion: 1 };
}
