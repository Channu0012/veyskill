"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  DollCompanionStage,
  type CompanionAction,
} from "@/components/DollCompanionStage";
import {
  COMPANION_EVENT_NAME,
  getCompanionAutoEnabled,
  getCompanionCadence,
  getCompanionSnoozeUntilMs,
  getUserGenderProfile,
  resolveSameGenderCompanion,
  snoozeCompanionForMinutes,
} from "@/lib/activity";
import { useVeyskillAuth } from "@/lib/authContext";
import { preloadCompanionPack } from "@/lib/companionPreload";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import { useStorageRevision } from "@/lib/useStorage";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const SESSION_WELCOME_KEY = "veyskill_buddy_welcomed_session";
const MIN_AUTO_GAP_MS = 8 * 60 * 1000; // Minimum 8 minutes between any automatic pop-ins

const BOY_CALM_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "heart-hands", msg: "20-min check: rest your eyes for 20s!" },
  { action: "celebrate", msg: "Steady focus — you're doing great." },
  { action: "cheer", msg: "Quick posture check & smile!" },
];

const GIRL_CALM_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "kiss", msg: "20-min check: rest your eyes for 20s!" },
  { action: "celebrate", msg: "Loving your steady momentum." },
  { action: "thumbsup", msg: "Quick stretch & keep glowing!" },
];

/**
 * Calm, milestone-first same-gender 3D companion anchored bottom-LEFT.
 * - Welcome plays strictly ONCE per browser session (never spams refreshes or clicks).
 * - Respects user pacing: Milestones only | Calm (20m/45m) | Active (10m/25m) | Off.
 * - Plays every clip full length strictly once (`loop={false}`), then gently fades out.
 */
export function AutonomousCompanionHost() {
  const pathname = usePathname() || "/";
  const rev = useStorageRevision();
  const { user } = useVeyskillAuth();

  const [hydrated, setHydrated] = useState(false);
  const [cookieDecided, setCookieDecided] = useState(true);
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [action, setAction] = useState<CompanionAction | null>(null);
  const [reactionKey, setReactionKey] = useState(0);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [overrideGender, setOverrideGender] = useState<"boy" | "girl" | null>(null);

  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastEventAtRef = useRef<number>(0);

  const profileGender = hydrated && rev >= 0 ? getUserGenderProfile() : null;
  const resolvedCompanion = resolveSameGenderCompanion(profileGender);
  const isTurnedOff = profileGender === "unspecified";
  const displayGender = overrideGender ?? resolvedCompanion;
  const autoEnabled = hydrated && rev >= 0 ? getCompanionAutoEnabled() : false;
  const cadence = hydrated && rev >= 0 ? getCompanionCadence() : "calm";

  const triggerExit = useCallback(() => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    setExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setVisible(false);
      setExiting(false);
      setOverrideGender(null);
    }, 260);
  }, []);

  const showCompanion = useCallback(
    (nextAction: CompanionAction, customMessage?: string, genderOverride?: "boy" | "girl") => {
      const gender = getUserGenderProfile();
      // Respect the Off button strictly for all auto & milestone triggers (manual Studio preview still works)
      if (!genderOverride && (gender === "unspecified" || !gender)) return;
      const target = genderOverride ?? resolveSameGenderCompanion(gender);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      lastEventAtRef.current = Date.now();
      setExiting(false);
      setOverrideGender(genderOverride ?? null);
      setAction(nextAction);
      setReactionKey((k) => k + 1);
      setMessage(customMessage);
      setVisible(true);
    },
    []
  );

  // Immediately hide any playing buddy when switched Off
  useEffect(() => {
    if (isTurnedOff && visible) {
      const t = setTimeout(() => {
        setVisible(false);
        setExiting(false);
        setOverrideGender(null);
      }, 0);
      return () => clearTimeout(t);
    }
  }, [isTurnedOff, visible]);

  useEffect(() => {
    const t = setTimeout(() => {
      setCookieDecided(getConsentSnapshot().decided);
      setHydrated(true);
    }, 0);
    const unsub = subscribeConsent(() => {
      setCookieDecided(getConsentSnapshot().decided);
    });
    return () => {
      clearTimeout(t);
      unsub();
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          action?: CompanionAction;
          message?: string;
          genderOverride?: "boy" | "girl";
        }>
      ).detail;
      if (!detail?.action) return;
      showCompanion(detail.action, detail.message, detail.genderOverride);
    };
    window.addEventListener(COMPANION_EVENT_NAME, handler);
    return () => window.removeEventListener(COMPANION_EVENT_NAME, handler);
  }, [showCompanion]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const insideLearningVideo = pathname.startsWith("/learn/");

  useEffect(() => {
    if (!hydrated || hiddenByRoute || resolvedCompanion === "hidden") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ua = navigator.userAgent || "";
    const isSafariOnly =
      /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    preloadCompanionPack(resolvedCompanion, !isSafariOnly);
  }, [hydrated, hiddenByRoute, resolvedCompanion]);

  // Strictly ONCE per browser session welcome (zero spam on refreshes or route changes)
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (cadence === "milestones") return;
    if (getCompanionSnoozeUntilMs() > 0) return;

    try {
      if (window.sessionStorage.getItem(SESSION_WELCOME_KEY) === "1") return;
    } catch {
      return;
    }

    const t = setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SESSION_WELCOME_KEY) === "1") return;
        window.sessionStorage.setItem(SESSION_WELCOME_KEY, "1");
      } catch {
        return;
      }
      const firstName = user?.displayName?.split(" ")[0];
      const msg =
        firstName && firstName.length >= 2 && !firstName.includes("@")
          ? `Hey hi, ${firstName}!`
          : "Hey hi! Ready for a calm session?";
      showCompanion("welcome", msg);
    }, 1100);
    return () => clearTimeout(t);
  }, [
    hydrated,
    hiddenByRoute,
    cookieDecided,
    resolvedCompanion,
    autoEnabled,
    cadence,
    user?.displayName,
    showCompanion,
  ]);

  // Calm research-backed cadence: Calm (20m/45m) or Active (10m/25m); zero timers on "milestones"
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (cadence === "milestones") return;

    const smileIntervalMs = cadence === "active" ? 10 * 60 * 1000 : 20 * 60 * 1000;
    const waterIntervalMs = cadence === "active" ? 25 * 60 * 1000 : 45 * 60 * 1000;

    const smileId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (insideLearningVideo) return; // Don't interrupt active lecture video
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastEventAtRef.current < MIN_AUTO_GAP_MS) return;
      const list = resolvedCompanion === "girl" ? GIRL_CALM_LINES : BOY_CALM_LINES;
      const pick = list[Math.floor(Date.now() / smileIntervalMs) % list.length];
      showCompanion(pick.action, pick.msg);
    }, smileIntervalMs);

    const waterId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastEventAtRef.current < MIN_AUTO_GAP_MS) return;
      showCompanion("water", "Time for a quick sip of water");
    }, waterIntervalMs);

    return () => {
      clearInterval(smileId);
      clearInterval(waterId);
    };
  }, [
    hydrated,
    hiddenByRoute,
    insideLearningVideo,
    cookieDecided,
    resolvedCompanion,
    autoEnabled,
    cadence,
    showCompanion,
  ]);

  if (!hydrated || hiddenByRoute || displayGender === "hidden") {
    return null;
  }

  return (
    <aside
      aria-label="Study buddy corner companion"
      data-testid="companion-host"
      data-companion-side="left"
      data-companion-cadence={cadence}
      className="no-print fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-30 pointer-events-none flex flex-col items-start"
    >
      <DollCompanionStage
        gender={displayGender}
        action={action}
        reactionKey={reactionKey}
        message={message}
        visible={visible}
        exiting={exiting}
        align="left"
        onPlaybackComplete={triggerExit}
        onDismiss={triggerExit}
        onSnooze={() => {
          snoozeCompanionForMinutes(60);
          triggerExit();
        }}
      />
    </aside>
  );
}