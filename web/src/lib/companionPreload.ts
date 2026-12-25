"use client";

import type { CompanionPreference } from "@/lib/types";

/**
 * Bump whenever companion video files are replaced so browsers & CDN edge
 * immediately fetch the fresh 1080p real clips instead of old immutable cache entries.
 */
export const COMPANION_ASSET_VERSION = "v14";

export function withCompanionVersion(path: string): string {
  return path.includes("?") ? path : `${path}?v=${COMPANION_ASSET_VERSION}`;
}

const blobCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const warmedGenders = new Set<string>();

export function getCachedCompanionUrl(rawUrl: string): string {
  const url = withCompanionVersion(rawUrl);
  return blobCache.get(url) ?? url;
}

export function warmCompanionUrl(rawUrl: string): Promise<string | null> {
  const url = withCompanionVersion(rawUrl);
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
        ];

  const runQueue = async () => {
    for (const name of clips.slice(0, 3)) {
      const img = new Image();
      img.src = withCompanionVersion(`/companions/${gender}/${name}-poster.webp`);
    }
    await Promise.all(
      clips
        .slice(0, 3)
        .map((name) => warmCompanionUrl(`/companions/${gender}/${name}.${ext}`))
    );
    for (const name of clips.slice(3)) {
      const img = new Image();
      img.src = withCompanionVersion(`/companions/${gender}/${name}-poster.webp`);
      await warmCompanionUrl(`/companions/${gender}/${name}.${ext}`);
      await new Promise((r) => setTimeout(r, 200));
    }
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
