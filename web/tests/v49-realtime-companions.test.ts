import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeStudyGapStats } from "../src/lib/studyGapStats";
import {
  pickFreshCompanionLine,
  pickReactionComeback,
} from "../src/lib/companionLines";
import { sanitizeCompanionPrefs } from "../src/lib/realtimeSync";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

describe("V49 study-gap heatmap intelligence", () => {
  it("computes longest gap, current gap, consistency, and streaks accurately", () => {
    const counts = {
      "2026-12-10": 2,
      "2026-12-11": 3,
      "2026-12-12": 1, // 3-day streak
      // 13, 14, 15, 16 -> 4-day gap
      "2026-12-17": 2,
      "2026-12-18": 1, // 2-day streak
      // 19, 20 -> 2-day trailing gap
    };
    const focus = {
      "2026-12-17": 25,
      "2026-12-20": 0,
    };

    const stats = computeStudyGapStats(counts, focus, 14, "2026-12-20");
    expect(stats.activeDays).toBe(5);
    expect(stats.gapDays).toBe(9);
    expect(stats.longestStreak).toBe(3);
    expect(stats.longestGap).toBe(4);
    expect(stats.currentGapDays).toBe(2);
    expect(stats.currentStreak).toBe(0);
    expect(stats.totalFocusMinutes).toBe(25);
    expect(stats.consistencyPercent).toBe(Math.round((5 / 14) * 100));
  });

  it("treats focus-only days as active and handles empty history cleanly", () => {
    const empty = computeStudyGapStats({}, {}, 90, "2026-12-27");
    expect(empty.activeDays).toBe(0);
    expect(empty.currentGapDays).toBeNull();
    expect(empty.longestGap).toBe(0);
    expect(empty.consistencyPercent).toBe(0);

    const focusOnly = computeStudyGapStats({}, { "2026-12-27": 30 }, 7, "2026-12-27");
    expect(focusOnly.activeDays).toBe(1);
    expect(focusOnly.currentGapDays).toBe(0);
    expect(focusOnly.currentStreak).toBe(1);
  });
});

describe("V49 gender-independent Momo & Mili companions", () => {
  it("supports Momo or Mili with any learner gender without mismatched lines", () => {
    for (let i = 0; i < 40; i += 1) {
      const momoForFemale = pickFreshCompanionLine("boy", "welcome", "Asha", 14, "female");
      expect(momoForFemale.toLowerCase()).not.toContain("favorite guy");
      expect(momoForFemale.toLowerCase()).not.toContain("handsome");

      const miliForMale = pickFreshCompanionLine("girl", "welcome", "Rohan", 14, "male");
      expect(miliForMale.toLowerCase()).not.toContain("favorite girl");
      expect(miliForMale.toLowerCase()).not.toContain("gorgeous");

      const comebackNeutral = pickReactionComeback("boy", undefined, "angry", "neutral");
      expect(comebackNeutral.length).toBeGreaterThan(2);
      expect(comebackNeutral.toLowerCase()).not.toContain("handsome");
      expect(comebackNeutral.toLowerCase()).not.toContain("gorgeous");
    }
  });

  it("validates companion preferences safely", () => {
    expect(sanitizeCompanionPrefs(null)).toBeNull();
    expect(sanitizeCompanionPrefs({ companionChoice: "invalid" })).toBeNull();
    const ok = sanitizeCompanionPrefs({
      companionChoice: "mili",
      userGender: "male",
      cadence: "charming",
      soundEnabled: false,
    });
    expect(ok?.companionChoice).toBe("mili");
    expect(ok?.userGender).toBe("male");
    expect(ok?.soundEnabled).toBe(false);
  });
});

describe("V49 footer placement, editorial footer & RTDB rules", () => {
  it("places Footer strictly after the How It Works guide in /create", () => {
    const createClient = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "CreateCourseClient.tsx"),
      "utf8"
    );
    const createPage = fs.readFileSync(
      path.join(WEB_ROOT, "src", "app", "create", "page.tsx"),
      "utf8"
    );
    expect(createClient).not.toContain("<Footer");
    expect(createPage).toContain("<Footer />");
    expect(createPage.lastIndexOf("<Footer />")).toBeGreaterThan(
      createPage.indexOf("How It Works")
    );
  });

  it("keeps Footer.tsx button-free and free of /about links", () => {
    const footer = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "Footer.tsx"),
      "utf8"
    );
    expect(footer).not.toContain("rounded-full");
    expect(footer).not.toMatch(/href=["']\/about["']/);
    expect(footer).toContain("CookieSettingsButton");
  });

  it("allows read-only timestamp pings on leaderboard_live with zero writes", () => {
    const rules = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "database.rules.hardened.json"), "utf8")
    ) as { rules?: { leaderboard_live?: { ".read"?: boolean; ".write"?: boolean } } };
    expect(rules.rules?.leaderboard_live?.[".read"]).toBe(true);
    expect(rules.rules?.leaderboard_live?.[".write"]).toBe(false);
  });
});
