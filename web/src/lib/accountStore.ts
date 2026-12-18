import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { accountKeyForEmail } from "@/lib/authSession";
import {
  getCloudAccount,
  saveCloudAccount,
  type CloudAuthAccount,
} from "@/lib/serverFirestoreRest";

const LOCAL_STORE_PATH = path.join(os.tmpdir(), "veyskill-local-accounts-v1.json");

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".local")
  );
}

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

  if (isLocalHostname(hostname)) {
    const local = readLocalAccountsMap()[key];
    if (local?.uid) return local;
  }
  return null;
}

export async function persistAccount(
  account: CloudAuthAccount,
  hostname = ""
): Promise<{ ok: boolean; status: number; mode: "firestore" | "local-fallback" | "error" }> {
  const res = await saveCloudAccount(account);
  if (res.ok) {
    return { ok: true, status: 200, mode: "firestore" };
  }

  if (isLocalHostname(hostname)) {
    writeLocalAccount(account);
    return { ok: true, status: 200, mode: "local-fallback" };
  }

  return { ok: false, status: res.status || 503, mode: "error" };
}
