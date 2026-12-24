import { emitStorageChange } from "@/lib/storage";

export interface CookieConsentState {
  decided: boolean;
  essential: true;
  learningProgress: boolean;
  personalization: boolean;
  updatedAt: string;
}

export const CONSENT_COOKIE_NAME = "veyskill_consent";
export const PREFS_COOKIE_NAME = "veyskill_prefs";
const CONSENT_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export const OPEN_COOKIE_SETTINGS_EVENT = "veyskill:open-cookie-settings";
const CONSENT_CHANGED_EVENT = "veyskill:consent-changed";

const SERVER_SNAPSHOT: CookieConsentState = {
  decided: true,
  essential: true,
  learningProgress: true,
  personalization: false,
  updatedAt: "2027-01-01T00:00:00.000Z",
};

const DEFAULT_UNDECIDED: CookieConsentState = {
  decided: false,
  essential: true,
  learningProgress: true,
  personalization: false,
  updatedAt: "",
};

let cachedRawCookie: string | null = null;
let cachedConsent: CookieConsentState = DEFAULT_UNDECIDED;

function readRawCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const pairs = document.cookie.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function getCookieSecuritySuffix(): string {
  if (typeof window !== "undefined" && window.location.protocol === "https:") {
    return "; Secure";
  }
  return "";
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${getCookieSecuritySuffix()}`;
}

function expireCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${getCookieSecuritySuffix()}`;
}

function parseConsentCookieValue(raw: string | null): CookieConsentState {
  if (!raw || !raw.startsWith("v1_")) {
    return DEFAULT_UNDECIDED;
  }
  // Format: v1_e1_p<0|1>_r<0|1>_<epochMs>
  const parts = raw.split("_");
  const learningProgress = parts[2] === "p1";
  const personalization = parts[3] === "r1";
  const ts = Number(parts[4] || 0);
  const updatedAt = ts > 0 && Number.isFinite(ts) ? new Date(ts).toISOString() : "";

  return {
    decided: true,
    essential: true,
    learningProgress,
    personalization,
    updatedAt,
  };
}

export function getConsentSnapshot(): CookieConsentState {
  if (typeof document === "undefined") return SERVER_SNAPSHOT;
  const raw = readRawCookie(CONSENT_COOKIE_NAME);
  if (raw === cachedRawCookie && cachedConsent) {
    return cachedConsent;
  }
  cachedRawCookie = raw;
  cachedConsent = parseConsentCookieValue(raw);
  return cachedConsent;
}

export function getServerConsentSnapshot(): CookieConsentState {
  return SERVER_SNAPSHOT;
}

export function getLiveDocumentCookieSnapshot(): string {
  if (typeof document === "undefined") return "Waiting for browser session...";
  return document.cookie || "(no cookies set yet)";
}

export function getServerDocumentCookieSnapshot(): string {
  return "Waiting for browser session...";
}

export function subscribeConsent(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onChange = () => listener();
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
  };
}

export function saveCookiePreferences(prefs: {
  learningProgress: boolean;
  personalization: boolean;
}): CookieConsentState {
  const epoch = Date.now();
  const value = `v1_e1_p${prefs.learningProgress ? 1 : 0}_r${prefs.personalization ? 1 : 0}_${epoch}`;
  writeCookie(CONSENT_COOKIE_NAME, value, CONSENT_MAX_AGE_SECONDS);

  if (prefs.personalization) {
    writeCookie(PREFS_COOKIE_NAME, "light_studio_auto", CONSENT_MAX_AGE_SECONDS);
  } else {
    expireCookie(PREFS_COOKIE_NAME);
  }

  cachedRawCookie = value;
  cachedConsent = parseConsentCookieValue(value);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
  }
  return cachedConsent;
}

export function acceptAllCookies(): CookieConsentState {
  return saveCookiePreferences({ learningProgress: true, personalization: true });
}

export function rejectOptionalCookies(): CookieConsentState {
  return saveCookiePreferences({ learningProgress: false, personalization: false });
}

export function openCookieSettingsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT));
  }
}

export function eraseAllLocalVeyskillData(): {
  clearedStorageKeys: number;
  clearedCookies: number;
} {
  let clearedStorageKeys = 0;
  let clearedCookies = 0;

  if (typeof window !== "undefined" && typeof window.localStorage !== "undefined") {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("veyskill")) {
        keysToDelete.push(k);
      }
    }
    for (const key of keysToDelete) {
      window.localStorage.removeItem(key);
      clearedStorageKeys += 1;
    }
  }

  if (typeof document !== "undefined") {
    const cookieNames = [CONSENT_COOKIE_NAME, PREFS_COOKIE_NAME];
    for (const name of cookieNames) {
      if (readRawCookie(name) !== null) {
        clearedCookies += 1;
      }
      expireCookie(name);
    }
  }

  cachedRawCookie = null;
  cachedConsent = DEFAULT_UNDECIDED;

  if (typeof window !== "undefined") {
    emitStorageChange();
    window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
  }

  return { clearedStorageKeys, clearedCookies };
}
