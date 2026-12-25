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

function normalizeRawServiceAccount(raw: string): string {
  let s = raw.trim();
  // Strip accidental wrapping quotes added by shells or clipboard managers
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  // Handle double-encoded JSON string or backslash-escaped quotes
  if (s.startsWith('{\\"') || s.startsWith('{\\n')) {
    s = s.replace(/\\"/g, '"').replace(/\\\\n/g, "\\n");
  }
  // Support base64-encoded service account JSON
  if (!s.startsWith("{") && /^[A-Za-z0-9+/=\s]+$/.test(s) && s.length > 100) {
    try {
      const decoded = Buffer.from(s.replace(/\s+/g, ""), "base64").toString("utf8").trim();
      if (decoded.startsWith("{")) s = decoded;
    } catch {
      // Keep original string for diagnostic error reporting
    }
  }
  return s;
}

function extractFirstJsonObject(input: string): string | null {
  const start = input.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return input.slice(start, i + 1);
      }
    }
  }
  return null;
}

function parseServiceAccount(): ServiceAccountShape | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    const normalized = normalizeRawServiceAccount(rawJson);
    let parsed: {
      project_id?: string;
      projectId?: string;
      client_email?: string;
      clientEmail?: string;
      private_key?: string;
      privateKey?: string;
    } | null = null;

    const candidates = [
      normalized,
      normalized.replace(
        /("private_key"\s*:\s*")([\s\S]*?)(")/,
        (_m, p1: string, body: string, p3: string) =>
          `${p1}${body.replace(/\r?\n/g, "\\n")}${p3}`
      ),
    ];
    const firstObj = extractFirstJsonObject(normalized);
    if (firstObj && firstObj !== normalized) {
      candidates.push(firstObj);
      candidates.push(
        firstObj.replace(
          /("private_key"\s*:\s*")([\s\S]*?)(")/,
          (_m, p1: string, body: string, p3: string) =>
            `${p1}${body.replace(/\r?\n/g, "\\n")}${p3}`
        )
      );
    }

    let lastErr: unknown = null;
    for (const candidate of candidates) {
      try {
        parsed = JSON.parse(candidate);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
      }
    }

    if (!parsed && lastErr) {
      const reason = lastErr instanceof Error ? lastErr.message.slice(0, 80) : "parse_error";
      console.error(
        `[veyskill] Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON (len=${rawJson.length}, starts=${normalized.slice(0, 1) === "{" ? "brace" : "other"}, ends=${normalized.endsWith("}") ? "brace" : "other"}, reason=${reason})`
      );
      return null;
    }

    if (parsed) {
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
      console.error(
        `[veyskill] FIREBASE_SERVICE_ACCOUNT_JSON missing fields (projectId=${Boolean(projectId)}, clientEmail=${Boolean(clientEmail)}, privateKey=${Boolean(privateKey)})`
      );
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
