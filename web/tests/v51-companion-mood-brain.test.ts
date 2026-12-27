import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMPANION_TIMING_MS,
  createEmptyBrainState,
  evaluateCompanionMoment,
  recordCompanionDismissState,
  recordCompanionShownState,
} from "../src/lib/companionBrain";
import {
  genderToDefaultCompanionChoice,
  getCompanionSoundEnabled,
} from "../src/lib/activity";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

describe("V51 silent mood-aware companion brain", () => {
  const baseNow = Date.parse("2026-12-27T15:00:00Z");

  it("never replays on refresh or shows sad/angry on normal opens", () => {
    const fresh = createEmptyBrainState(baseNow);
    const firstVisit = evaluateCompanionMoment({
      state: fresh,
      assetGender: "girl",
      kind: "load",
      nowMs: baseNow,
    });
    expect(firstVisit).toEqual({
      allow: true,
      action: "welcome",
      reason: "fresh_visit_welcome",
    });

    const afterWelcome = recordCompanionShownState(fresh, "welcome", true, baseNow);
    const refresh2MinLater = evaluateCompanionMoment({
      state: afterWelcome,
      assetGender: "girl",
      kind: "load",
      nowMs: baseNow + 2 * COMPANION_TIMING_MS.MINUTE,
    });
    expect(refresh2MinLater.allow).toBe(false);
    expect(refresh2MinLater.reason).toBe("refresh_cooldown");

    const reload1HourLater = evaluateCompanionMoment({
      state: afterWelcome,
      assetGender: "girl",
      kind: "load",
      awayMs: 1 * COMPANION_TIMING_MS.HOUR,
      nowMs: baseNow + 1 * COMPANION_TIMING_MS.HOUR,
    });
    expect(reload1HourLater.allow).toBe(false);
  });

  it("never fires missyou or angry on short tab switches; reserves missyou for long absences max once/day", () => {
    const shown = recordCompanionShownState(
      createEmptyBrainState(baseNow),
      "welcome",
      true,
      baseNow
    );
    const shortSwitch = evaluateCompanionMoment({
      state: shown,
      assetGender: "boy",
      kind: "tab_return",
      awayMs: 90_000,
      nowMs: baseNow + 30 * COMPANION_TIMING_MS.MINUTE,
    });
    expect(shortSwitch.allow).toBe(false);

    const mediumSwitch = evaluateCompanionMoment({
      state: shown,
      assetGender: "boy",
      kind: "tab_return",
      awayMs: 30 * COMPANION_TIMING_MS.MINUTE,
      nowMs: baseNow + 45 * COMPANION_TIMING_MS.MINUTE,
    });
    expect(mediumSwitch.allow).toBe(true);
    expect(mediumSwitch.action).toBe("welcome");

    const longReturn = evaluateCompanionMoment({
      state: shown,
      assetGender: "boy",
      kind: "tab_return",
      awayMs: 8 * COMPANION_TIMING_MS.HOUR,
      nowMs: baseNow + 8 * COMPANION_TIMING_MS.HOUR,
    });
    expect(longReturn.allow).toBe(true);
    expect(longReturn.action).toBe("missyou");

    const afterMiss = recordCompanionShownState(
      shown,
      "missyou",
      true,
      baseNow + 8 * COMPANION_TIMING_MS.HOUR
    );
    const secondLongReturn = evaluateCompanionMoment({
      state: afterMiss,
      assetGender: "boy",
      kind: "tab_return",
      awayMs: 9 * COMPANION_TIMING_MS.HOUR,
      nowMs: baseNow + 17 * COMPANION_TIMING_MS.HOUR,
    });
    expect(secondLongReturn.action).not.toBe("missyou");
  });

  it("keeps early, mid, and long study pacing positive and never injects angry or missyou", () => {
    const state = recordCompanionShownState(
      createEmptyBrainState(baseNow),
      "welcome",
      true,
      baseNow
    );
    for (const kind of ["study_early", "study_mid", "study_long"] as const) {
      for (const gender of ["girl", "boy"] as const) {
        const res = evaluateCompanionMoment({
          state,
          assetGender: gender,
          kind,
          nowMs: baseNow + 30 * COMPANION_TIMING_MS.MINUTE,
          rng: () => 0.4,
        });
        expect(res.allow).toBe(true);
        expect(res.action).not.toBe("angry");
        expect(res.action).not.toBe("missyou");
      }
    }

    const createMili = evaluateCompanionMoment({
      state,
      assetGender: "girl",
      kind: "course_create",
      nowMs: baseNow + 1000,
    });
    expect(createMili).toEqual({ allow: true, action: "kiss", reason: "course_create" });
  });

  it("automatically pauses auto pop-ins after repeated dismissals and pairs gender secretly", () => {
    const s1 = recordCompanionDismissState(createEmptyBrainState(baseNow), baseNow);
    expect(s1.quietUntilAt).toBe(0);
    const s2 = recordCompanionDismissState(s1, baseNow + 10_000);
    expect(s2.quietUntilAt).toBeGreaterThan(baseNow);

    const suppressed = evaluateCompanionMoment({
      state: s2,
      assetGender: "girl",
      kind: "study_mid",
      nowMs: baseNow + 10 * COMPANION_TIMING_MS.MINUTE,
    });
    expect(suppressed.allow).toBe(false);
    expect(suppressed.reason).toBe("quiet_after_dismiss");

    expect(genderToDefaultCompanionChoice("male")).toBe("mili");
    expect(genderToDefaultCompanionChoice("female")).toBe("momo");
    expect(getCompanionSoundEnabled()).toBe(false);
  });

  it("keeps doll silent, hides internal motions/settings, asks Male/Female on sign-in, and removes forced nav kiss", () => {
    const stageSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "DollCompanionStage.tsx"),
      "utf8"
    );
    expect(stageSrc).not.toContain("playWaterEnterSound");
    expect(stageSrc).not.toContain("playWaterExitSound");

    const settingsSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "DashboardSettingsPanel.tsx"),
      "utf8"
    );
    expect(settingsSrc).not.toContain("preview-action-");
    expect(settingsSrc).not.toContain("buddy-cadence-");
    expect(settingsSrc).not.toContain("buddy-sound-toggle");
    expect(settingsSrc).not.toContain("buddy-address-");
    expect(settingsSrc).not.toContain("Cute Angry");
    expect(settingsSrc).not.toContain("Miss You");
    expect(settingsSrc).not.toContain("Flying Kiss");
    expect(settingsSrc).toContain("account-gender-${opt.legacyId}");
    expect(settingsSrc).toContain('legacyId: "boy"');
    expect(settingsSrc).toContain('legacyId: "girl"');
    expect(settingsSrc).toContain('legacyId: "unspecified"');

    const authSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "AuthProvider.tsx"),
      "utf8"
    );
    expect(authSrc).toContain("onboarding-gender-${opt.id}");
    expect(authSrc).toContain('id: "male"');
    expect(authSrc).toContain('id: "female"');
    expect(authSrc).not.toContain("onboarding-address-neutral");
    expect(authSrc).not.toContain("Select Your Buddy");
    expect(authSrc).not.toContain("13 clips");
    expect(authSrc).not.toContain("flirt with you");

    const navSrc = fs.readFileSync(
      path.join(WEB_ROOT, "src", "components", "Navbar.tsx"),
      "utf8"
    );
    expect(navSrc).not.toContain('triggerCompanionEvent("kiss"');
  });
});
