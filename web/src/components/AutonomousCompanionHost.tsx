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
const CHECKIN_INTERVAL_MS = 2 * 60 * 1000; // Every 2 minutes: "Hey hi!"
const WATER_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes: drink water reminder

/**
 * Autonomous same-gender study companion anchored bottom-left
 * (opposite side of the compact Focus Timer pill).
 * - Plays every clip FULL LENGTH ONCE (no loop, no fixed cut-off timer!).
 * - Fades gently away after `onEnded` and stays tucked until the next click or reminder.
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

  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomedRef = useRef(false);
  const lastWaterAtRef = useRef<number>(0);

  const profileGender = hydrated && rev >= 0 ? getUserGenderProfile() : null;
  const resolvedCompanion = resolveSameGenderCompanion(profileGender);
  const autoEnabled = hydrated && rev >= 0 ? getCompanionAutoEnabled() : false;

  const triggerExit = useCallback(() => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    setExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setVisible(false);
      setExiting(false);
    }, 300);
  }, []);

  const showCompanion = useCallback(
    (nextAction: CompanionAction, customMessage?: string) => {
      const gender = getUserGenderProfile();
      const target = resolveSameGenderCompanion(gender);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      setExiting(false);
      setAction(nextAction);
      setReactionKey((k) => k + 1);
      setMessage(customMessage);
      setVisible(true);
    },
    []
  );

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

  // Listen to explicit per-feature reactions & clicks — plays each clip ONCE cleanly
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: CompanionAction; message?: string }>)
        .detail;
      if (!detail?.action) return;
      showCompanion(detail.action, detail.message);
    };
    window.addEventListener(COMPANION_EVENT_NAME, handler);
    return () => window.removeEventListener(COMPANION_EVENT_NAME, handler);
  }, [showCompanion]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Silently warm active gender's videos in RAM so live clicks start in 0ms (no late load!)
  useEffect(() => {
    if (!hydrated || hiddenByRoute || resolvedCompanion === "hidden") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ua = navigator.userAgent || "";
    const isSafariOnly =
      /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    preloadCompanionPack(resolvedCompanion, !isSafariOnly);
  }, [hydrated, hiddenByRoute, resolvedCompanion]);

  // Welcome greeting once on arrival (plays full 6s clip once, then gently tucks)
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (getCompanionSnoozeUntilMs() > 0) return;
    if (welcomedRef.current) return;

    welcomedRef.current = true;
    const t = setTimeout(() => {
      const firstName = user?.displayName?.split(" ")[0];
      const msg =
        firstName && firstName.length >= 2 && !firstName.includes("@")
          ? `Hey hi, ${firstName}!`
          : "Hey hi! Welcome back";
      showCompanion("welcome", msg);
    }, 800);
    return () => clearTimeout(t);
  }, [hydrated, hiddenByRoute, cookieDecided, resolvedCompanion, autoEnabled, user?.displayName, showCompanion]);

  // Automated 2-minute "Hey hi" + 5-minute "Drink water" calm corner schedule
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;

    const checkinId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastWaterAtRef.current < 25_000) return;
      const tick = Math.floor(Date.now() / CHECKIN_INTERVAL_MS);
      const lines = [
        "Hey hi! Going great",
        "Hey hi! Stay focused",
        "Nice pace, keep going!",
      ];
      showCompanion(
        tick % 3 === 0 ? "checkin" : tick % 3 === 1 ? "focus" : "coffee",
        lines[tick % lines.length]
      );
    }, CHECKIN_INTERVAL_MS);

    const waterId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      lastWaterAtRef.current = Date.now();
      showCompanion("water", "5-min check: drink water");
    }, WATER_INTERVAL_MS);

    return () => {
      clearInterval(checkinId);
      clearInterval(waterId);
    };
  }, [hydrated, hiddenByRoute, cookieDecided, resolvedCompanion, autoEnabled, showCompanion]);

  if (!hydrated || hiddenByRoute || resolvedCompanion === "hidden") {
    return null;
  }

  return (
    <aside
      aria-label="Study buddy corner companion"
      className="no-print fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-30 pointer-events-none"
    >
      <DollCompanionStage
        gender={resolvedCompanion}
        action={action}
        reactionKey={reactionKey}
        message={message}
        visible={visible}
        exiting={exiting}
        onPlaybackComplete={triggerExit}
        onDismiss={triggerExit}
        onSnooze={() => {
          snoozeCompanionForMinutes(30);
          triggerExit();
        }}
      />
    </aside>
  );
}
