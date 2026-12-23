"use client";

import type { CompanionPreference } from "@/lib/types";

const blobCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const warmedGenders = new Set<string>();

/**
 * Returns the instant in-memory blob: URL if already preloaded,
 * otherwise returns the original network URL (while kicking off caching).
 */
export function getCachedCompanionUrl(url: string): string {
  return blobCache.get(url) ?? url;
}

export function warmCompanionUrl(url: string): Promise<string | null> {
  const existing = blobCache.get(url);
  if (existing) return Promise.resolve(existing);
  const active = inflight.get(url);
  if (active) return active;

  const p = fetch(url, { priority: "low" as RequestPriority })
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob || blob.size < 1000) return null;
      const objUrl = URL.createObjectURL(blob);
      blobCache.set(url, objUrl);
      return objUrl;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(url);
    });

  inflight.set(url, p);
  return p;
}

/**
 * Silently warms the active gender's companion videos + posters in RAM during idle
 * so every single click plays instantly (0ms cold start) after deployment.
 */
export function preloadCompanionPack(
  gender: Exclude<CompanionPreference, "hidden">,
  preferWebm: boolean
): void {
  if (typeof window === "undefined") return;
  const key = `${gender}:${preferWebm ? "webm" : "webp"}`;
  if (warmedGenders.has(key)) return;
  warmedGenders.add(key);

  const ext = preferWebm ? "webm" : "webp";
  // Highest-priority clips first (arrival, feature clicks, reminders)
  const clips =
    gender === "boy"
      ? [
          "welcome",
          "focus",
          "water",
          "celebrate",
          "flying-kiss",
          "heart-hands",
          "cheer",
          "search",
          "create",
          "thinking",
          "quiz",
          "reading",
          "checkin",
          "thumbsup",
          "coffee",
        ]
      : [
          "welcome",
          "focus",
          "water",
          "celebrate",
          "kiss",
          "create",
          "thumbsup",
          "coffee",
          "certificate",
          "quiz",
          "thinking",
          "reading",
          "open-arms",
          "heart-wink",
          "heart-jump",
        ];

  const runQueue = async () => {
    // Immediately warm first 3 posters + hero clips in parallel
    for (const name of clips.slice(0, 3)) {
      const img = new Image();
      img.src = `/companions/${gender}/${name}-poster.webp`;
    }
    await Promise.all(
      clips.slice(0, 3).map((name) => warmCompanionUrl(`/companions/${gender}/${name}.${ext}`))
    );
    // Calmly trickle remaining clips one by one so main thread & bandwidth stay smooth
    for (const name of clips.slice(3)) {
      const img = new Image();
      img.src = `/companions/${gender}/${name}-poster.webp`;
      await warmCompanionUrl(`/companions/${gender}/${name}.${ext}`);
      await new Promise((r) => setTimeout(r, 120));
    }
  };

  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (typeof ric === "function") {
    ric(() => void runQueue(), { timeout: 1500 });
  } else {
    setTimeout(() => void runQueue(), 450);
  }
}
