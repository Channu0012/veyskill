/**
 * Shared institutional onboarding, domain anti-spoofing, join-code, and token validation rules.
 */
import crypto from "node:crypto";
import type { InstitutionType, InstitutionVerificationBadge } from "@/lib/types";

export const INSTITUTION_MAX_COURSES = 3;
export const INSTITUTION_MIN_COURSES = 1;
export const INSTITUTION_DEFAULT_SEAT_LIMIT = 500;
export const COLLEGE_SHARD_COUNT = 50;
export const UNIVERSITY_SHARD_COUNT = 100;
export const OTP_MAX_ATTEMPTS = 5;
export const VERIFICATION_TTL_MS = 15 * 60 * 1000;
export const STUDENT_OTP_TTL_MS = 10 * 60 * 1000;

export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "yopmail.com",
  "guerrillamail.com",
  "10minutemail.com",
  "throwaway.email",
  "trashmail.com",
  "sharklasers.com",
  "dispostable.com",
  "maildrop.cc",
  "getnada.com",
  "fakeinbox.com",
]);

export const FREE_WEBMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "yahoo.co.in",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "tutanota.com",
  "rediffmail.com",
  "zoho.com",
  "yandex.com",
  "gmx.com",
]);

const PROTECTED_NAME_RE =
  /\b(iit|iim|nit|iiit|iisc|aiims|mit|stanford|harvard|oxford|cambridge|ugc|aicte|naac|vtu|anna university|delhi university|mumbai university)\b/i;

export function extractEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 ? parts[1].trim() : "";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim().toLowerCase());
}

export function hashSecret(raw: string): string {
  const secret =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    (process.env.NODE_ENV === "production" ? "" : "veyskill_dev_hmac_secret");
  if (!secret) {
    throw new Error("Missing AUTH_SESSION_SECRET");
  }
  return crypto.createHmac("sha256", secret).update(raw, "utf8").digest("hex");
}

export function sha256EmailLock(email: string): string {
  return crypto
    .createHash("sha256")
    .update(`inst_email:${email.trim().toLowerCase()}`, "utf8")
    .digest("hex")
    .slice(0, 40);
}

export function timingSafeHexMatch(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function generateOtp6(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function generateJoinCode(prefix?: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let body = "";
  for (let i = 0; i < 6; i += 1) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  const cleanPrefix = (prefix || "VEY")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  return `${cleanPrefix || "VEY"}-${body}`;
}

export function generateAffiliationCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let body = "";
  for (let i = 0; i < 6; i += 1) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  return `UNI-${body}`;
}

export function memberDocIdForUid(uid: string): string {
  return `m_${crypto.createHash("sha256").update(uid, "utf8").digest("hex").slice(0, 16)}`;
}

export function shardIndexForKey(key: string, shardCount: number): number {
  const hash = crypto.createHash("sha256").update(key, "utf8").digest();
  return hash.readUInt32BE(0) % Math.max(1, shardCount);
}

export function evaluateInstitutionDomainPolicy(args: {
  type: InstitutionType;
  officialEmail: string;
  institutionName: string;
}):
  | { ok: true; domain: string; verificationBadge: InstitutionVerificationBadge }
  | { ok: false; code: string; error: string } {
  const email = args.officialEmail.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return {
      ok: false,
      code: "INVALID_EMAIL",
      error: "Please enter a valid official email address.",
    };
  }
  const domain = extractEmailDomain(email);
  if (!domain || DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      code: "DISPOSABLE_EMAIL_BLOCKED",
      error: "Disposable email addresses cannot be used to register an institution.",
    };
  }

  const isFreeWebmail = FREE_WEBMAIL_DOMAINS.has(domain);
  if ((args.type === "college" || args.type === "university") && isFreeWebmail) {
    return {
      ok: false,
      code: "OFFICIAL_DOMAIN_REQUIRED",
      error:
        "Colleges and universities must register with an official institutional domain email (not Gmail, Yahoo, or Outlook).",
    };
  }

  if (args.type === "coaching" && isFreeWebmail && PROTECTED_NAME_RE.test(args.institutionName)) {
    return {
      ok: false,
      code: "PROTECTED_NAME_REQUIRES_DOMAIN",
      error:
        "Registering under a recognized university or national institute name requires an official matching domain email.",
    };
  }

  return {
    ok: true,
    domain,
    verificationBadge: isFreeWebmail ? "email-verified" : "domain-verified",
  };
}

export function validateCourseSelectionCap(courseSlugs: unknown):
  | { ok: true; slugs: string[] }
  | { ok: false; code: string; error: string } {
  if (!Array.isArray(courseSlugs)) {
    return {
      ok: false,
      code: "COURSE_SELECTION_REQUIRED",
      error: "Select 1 to 3 verified educational courses for this institution.",
    };
  }
  const unique = Array.from(
    new Set(
      courseSlugs
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9_-]{2,120}$/.test(s))
    )
  );
  if (unique.length < INSTITUTION_MIN_COURSES) {
    return {
      ok: false,
      code: "MIN_COURSES_REQUIRED",
      error: "Select at least 1 verified course to launch your institutional dashboard.",
    };
  }
  if (unique.length > INSTITUTION_MAX_COURSES) {
    return {
      ok: false,
      code: "COURSE_CAP_EXCEEDED",
      error:
        "Colleges and coaching institutes can select a maximum of 3 courses per workspace.",
    };
  }
  return { ok: true, slugs: unique };
}
