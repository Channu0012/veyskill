"use client";

import type { CompanionPreference } from "@/lib/types";

/**
 * Bump whenever companion video files are replaced so browsers & CDN edge
 * immediately fetch the fresh compressed clips instead of old cached entries.
 */
export const COMPANION_ASSET_VERSION = "v16";

export function withCompanionVersion(path: string): string {
  return path.includes("?") ? path : `${path}?v=${COMPANION_ASSET_VERSION}`;
}

const MAX_BLOB_CACHE_ENTRIES = 4;
const blobCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const warmedGenders = new Set<string>();

function setBoundedBlobCache(url: string, objUrl: string): void {
  const existing = blobCache.get(url);
  if (existing && existing !== objUrl) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // Ignore revoke errors
    }
    blobCache.delete(url);
  } else if (existing === objUrl) {
    blobCache.delete(url);
  }

  blobCache.set(url, objUrl);

  while (blobCache.size > MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = blobCache.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const oldestVal = blobCache.get(oldestKey);
    blobCache.delete(oldestKey);
    if (oldestVal) {
      try {
        URL.revokeObjectURL(oldestVal);
      } catch {
        // Ignore revoke errors
      }
    }
  }
}

export function clearCompanionBlobCache(): void {
  for (const objUrl of blobCache.values()) {
    try {
      URL.revokeObjectURL(objUrl);
    } catch {
      // Ignore revoke errors
    }
  }
  blobCache.clear();
}

export function getCachedCompanionUrl(rawUrl: string): string {
  const url = withCompanionVersion(rawUrl);
  const hit = blobCache.get(url);
  if (hit) {
    // Refresh LRU order
    blobCache.delete(url);
    blobCache.set(url, hit);
    return hit;
  }
  return url;
}

export function warmCompanionUrl(rawUrl: string): Promise<string | null> {
  const url = withCompanionVersion(rawUrl);
  const existing = blobCache.get(url);
  if (existing) {
    blobCache.delete(url);
    blobCache.set(url, existing);
    return Promise.resolve(existing);
  }
  const active = inflight.get(url);
  if (active) return active;

  const p = fetch(url, { priority: "low" as RequestPriority })
    .then((res) => (res.ok ? res.blob() : null))
    .then((blob) => {
      if (!blob || blob.size < 1000) return null;
      const objUrl = URL.createObjectURL(blob);
      setBoundedBlobCache(url, objUrl);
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
 * Silently warms the active gender's real 3D AI videos + posters into RAM during idle
 * so every single click starts cleanly in 0ms.
 */
export function preloadCompanionPack(
  gender: Exclude<CompanionPreference, "hidden">,
  preferWebm: boolean
): void {
  if (typeof window === "undefined") return;
  const key = `${COMPANION_ASSET_VERSION}:${gender}:${preferWebm ? "webm" : "webp"}`;
  if (warmedGenders.has(key)) return;
  warmedGenders.add(key);

  const ext = preferWebm ? "webm" : "webp";
  // 100% real 3D videos only — zero synthetic sticker loops!
  const clips =
    gender === "boy"
      ? [
          "welcome",
          "focus",
          "water",
          "celebrate",
          "create",
          "search",
          "thinking",
          "quiz",
          "reading",
          "heart-hands",
          "cheer",
          "certificate",
          "checkin",
          "angry",
          "missyou",
        ]
      : [
          "welcome",
          "focus",
          "water",
          "celebrate",
          "kiss",
          "create",
          "search",
          "reading",
          "thinking",
          "thumbsup",
          "coffee",
          "certificate",
          "angry",
          "missyou",
        ];

  const runQueue = async () => {
    // Only warm the single lightweight welcome clip + poster.
    const first = clips[0] || "welcome";
    const img = new Image();
    img.src = withCompanionVersion(`/companions/${gender}/${first}-poster.webp`);
    await warmCompanionUrl(`/companions/${gender}/${first}.${ext}`);
  };

  const ric = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void;
    }
  ).requestIdleCallback;
  if (typeof ric === "function") {
    ric(() => void runQueue(), { timeout: 1200 });
  } else {
    setTimeout(() => void runQueue(), 350);
  }
}
