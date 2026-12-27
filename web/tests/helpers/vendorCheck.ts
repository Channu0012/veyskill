import { expect } from "vitest";

export const FORBIDDEN_VENDOR_PATTERN =
  /\b(gemini|openai|firebase|firestore|rtdb|vercel|upstash|redis|cashfree|resend)\b/i;

export function assertNoVendorNamesInError(payload: unknown): void {
  if (!payload || typeof payload !== "object") return;
  const rec = payload as Record<string, unknown>;
  if (typeof rec.error === "string") {
    expect(rec.error).not.toMatch(FORBIDDEN_VENDOR_PATTERN);
  }
  if (typeof rec.message === "string") {
    expect(rec.message).not.toMatch(FORBIDDEN_VENDOR_PATTERN);
  }
}

export function extractCookieValue(
  setCookieHeader: string | null,
  cookieName: string
): string | null {
  if (!setCookieHeader) return null;
  const escaped = cookieName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = setCookieHeader.match(new RegExp(`(?:^|,\\s*)${escaped}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}
