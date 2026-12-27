import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fetchRankingsCoalesced } from "../src/lib/cloudClient";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("V50 de-cliché & anti-vibe-code regression suite", () => {
  it("removes Sparkles icons and decorative dot-grid backdrops across frontend", () => {
    const files = [
      ...walkTsFiles(path.join(WEB_ROOT, "src", "app")),
      ...walkTsFiles(path.join(WEB_ROOT, "src", "components")),
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(WEB_ROOT, file);
      expect(content, `Sparkles still used in ${rel}`).not.toMatch(/\bSparkles\b/);
      expect(content, `vey-dot-field still used in ${rel}`).not.toContain("vey-dot-field");
      expect(content, `vey-auth-dot-grid still used in ${rel}`).not.toContain("vey-auth-dot-grid");
    }
    const globalsCss = fs.readFileSync(path.join(WEB_ROOT, "src", "app", "globals.css"), "utf8");
    expect(globalsCss).not.toContain(".vey-dot-field");
    expect(globalsCss).not.toContain(".vey-auth-dot-grid");
  });

  it("removes vibe-coded hype labels and internal EduGate jargon from UI components", () => {
    const uiFiles = [
      path.join(WEB_ROOT, "src", "components", "CreateCourseClient.tsx"),
      path.join(WEB_ROOT, "src", "components", "ExploreClient.tsx"),
      path.join(WEB_ROOT, "src", "components", "AuthProvider.tsx"),
      path.join(WEB_ROOT, "src", "components", "AutoDetectedMetaStrip.tsx"),
      path.join(WEB_ROOT, "src", "components", "AutonomousBuildPipeline.tsx"),
      path.join(WEB_ROOT, "src", "components", "CreatorShareKit.tsx"),
      path.join(WEB_ROOT, "src", "components", "TopRankingsPodium.tsx"),
      path.join(WEB_ROOT, "src", "components", "HomeClient.tsx"),
      path.join(WEB_ROOT, "src", "app", "create", "page.tsx"),
    ];
    const forbidden = [
      "Zero-Click Course Studio",
      "zero typing required",
      "Veyskill Identity",
      "Quick Setup",
      "EduGate",
      "Auto-Advanced Seamlessly",
      "Curated Course Library",
      "Live Leaderboard Orbit",
    ];
    for (const file of uiFiles) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(WEB_ROOT, file);
      for (const phrase of forbidden) {
        expect(content, `"${phrase}" still present in ${rel}`).not.toContain(phrase);
      }
    }
  });

  it("enforces zero direct client Firestore writes across components and cloudClient", () => {
    const files = [
      ...walkTsFiles(path.join(WEB_ROOT, "src", "components")),
      path.join(WEB_ROOT, "src", "lib", "cloudClient.ts"),
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(WEB_ROOT, file);
      expect(content, `direct Firestore write in ${rel}`).not.toMatch(
        /\b(setDoc|updateDoc|addDoc|deleteDoc)\s*\(/
      );
    }
  });

  it("enforces validateSameOrigin on every mutating API handler", () => {
    const apiFiles = walkTsFiles(path.join(WEB_ROOT, "src", "app", "api")).filter((f) =>
      f.endsWith("route.ts")
    );
    expect(apiFiles.length).toBeGreaterThanOrEqual(40);
    for (const file of apiFiles) {
      const content = fs.readFileSync(file, "utf8");
      const isMutating = /export\s+async\s+function\s+(POST|PATCH|PUT|DELETE)\b/.test(content);
      if (isMutating) {
        const rel = path.relative(WEB_ROOT, file);
        expect(content, `Missing validateSameOrigin in ${rel}`).toContain("validateSameOrigin");
      }
    }
  });

  it("coalesces simultaneous fetchRankingsCoalesced calls into one network request", async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    const origFetch = globalThis.fetch;
    (globalThis as Record<string, unknown>).window = {};
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        leaderboard: [],
        totalLearners: 0,
        myRank: null,
        myEntry: null,
        percentile: null,
        xpToNextRank: null,
        updatedAt: "2026-12-27T14:00:00.000Z",
      }),
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      const [a, b, c] = await Promise.all([
        fetchRankingsCoalesced(true),
        fetchRankingsCoalesced(true),
        fetchRankingsCoalesced(true),
      ]);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(a?.totalLearners).toBe(0);
      expect(b?.updatedAt).toBe("2026-12-27T14:00:00.000Z");
      expect(c?.myRank).toBeNull();
    } finally {
      globalThis.fetch = origFetch;
      if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window;
      else (globalThis as Record<string, unknown>).window = origWindow;
    }
  });
});
