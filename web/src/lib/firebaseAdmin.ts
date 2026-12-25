/**
 * Server-side privileged data-client singleton.
 * Initializes lazily only when service-account credentials are configured in env.
 * Returns null cleanly during `next build` or local/pre-cutover runs so callers
 * can degrade gracefully without leaking credentials or failing builds.
 */
import type { App } from "firebase-admin/app";
import type { Database } from "firebase-admin/database";
import type { Firestore } from "firebase-admin/firestore";

interface ServiceAccountShape {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

let cachedApp: App | null | undefined;
let cachedDb: Firestore | null | undefined;
let cachedRtdb: Database | null | undefined;

function parseServiceAccount(): ServiceAccountShape | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        projectId?: string;
        client_email?: string;
        clientEmail?: string;
        private_key?: string;
        privateKey?: string;
      };
      const projectId =
        parsed.project_id ||
        parsed.projectId ||
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
        "";
      const clientEmail = parsed.client_email || parsed.clientEmail || "";
      const privateKey = (parsed.private_key || parsed.privateKey || "").replace(
        /\\n/g,
        "\n"
      );
      if (projectId && clientEmail && privateKey) {
        return { projectId, clientEmail, privateKey };
      }
    } catch {
      console.error("[veyskill] Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON");
      return null;
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || "";
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    "";

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

export function hasAdminCredentials(): boolean {
  return parseServiceAccount() !== null;
}

async function ensureAdminApp(): Promise<App | null> {
  if (cachedApp !== undefined) return cachedApp;
  const creds = parseServiceAccount();
  if (!creds) {
    cachedApp = null;
    return null;
  }

  try {
    const { cert, getApps, initializeApp } = await import("firebase-admin/app");
    const existing = getApps();
    if (existing.length > 0) {
      cachedApp = existing[0];
      return cachedApp;
    }
    const dbUrl = (
      process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
      `https://${creds.projectId}-default-rtdb.asia-southeast1.firebasedatabase.app`
    ).replace(/\/+$/, "");

    cachedApp = initializeApp({
      credential: cert({
        projectId: creds.projectId,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      }),
      databaseURL: dbUrl,
      projectId: creds.projectId,
    });
    return cachedApp;
  } catch (err) {
    console.error("[veyskill] Admin initialization failed:", err);
    cachedApp = null;
    return null;
  }
}

export async function getAdminDb(): Promise<Firestore | null> {
  if (cachedDb !== undefined) return cachedDb;
  const app = await ensureAdminApp();
  if (!app) {
    cachedDb = null;
    return null;
  }
  try {
    const { getFirestore } = await import("firebase-admin/firestore");
    const db = getFirestore(app);
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Settings already locked on hot reload
    }
    cachedDb = db;
    return cachedDb;
  } catch {
    cachedDb = null;
    return null;
  }
}

export async function getAdminRtdb(): Promise<Database | null> {
  if (cachedRtdb !== undefined) return cachedRtdb;
  const app = await ensureAdminApp();
  if (!app) {
    cachedRtdb = null;
    return null;
  }
  try {
    const { getDatabase } = await import("firebase-admin/database");
    cachedRtdb = getDatabase(app);
    return cachedRtdb;
  } catch {
    cachedRtdb = null;
    return null;
  }
}
