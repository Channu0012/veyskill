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
  resolveOppositeCompanion,
  snoozeCompanionForMinutes,
  type CompanionTriggerAction,
} from "@/lib/activity";
import { useVeyskillAuth } from "@/lib/authContext";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import { useStorageRevision } from "@/lib/useStorage";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const CHECKIN_INTERVAL_MS = 2 * 60 * 1000; // Every 2 minutes: "Hey hi!"
const WATER_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes: drink water reminder

/**
 * Autonomous opposite-gender study companion anchored bottom-left
 * (opposite side of the compact Focus Timer pill).
 * - Never requires clicking the timer.
 * - Never pops suddenly into the middle over videos.
 * - Runs calm corner schedule: Welcome on arrival, "Hey hi!" every 2m, Water every 5m.
 */
export function AutonomousCompanionHost() {
  const pathname = usePathname() || "/";
  const rev = useStorageRevision();
  const { user } = useVeyskillAuth();

  const [hydrated, setHydrated] = useState(false);
  const [cookieDecided, setCookieDecided] = useState(true);
  const [visible, setVisible] = useState(false);
  const [action, setAction] = useState<CompanionAction | null>(null);
  const [message, setMessage] = useState<string | undefined>(undefined);

  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomedRef = useRef(false);
  const lastWaterAtRef = useRef<number>(0);

  const profileGender = hydrated && rev >= 0 ? getUserGenderProfile() : null;
  // Strictly opposite mapping: boy -> girl, girl -> boy; unspecified/unset -> hidden
  const resolvedCompanion = resolveOppositeCompanion(profileGender);
  const autoEnabled = hydrated && rev >= 0 ? getCompanionAutoEnabled() : false;

  const showCompanion = useCallback(
    (nextAction: CompanionTriggerAction, durationMs = 5600, customMessage?: string) => {
      const gender = getUserGenderProfile();
      const target = resolveOppositeCompanion(gender);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setAction(nextAction);
      setMessage(customMessage);
      setVisible(true);
      hideTimerRef.current = setTimeout(() => {
        setVisible(false);
      }, durationMs);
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
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  // Listen to explicit celebrations / manual greetings
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: CompanionTriggerAction; message?: string }>)
        .detail;
      if (!detail?.action) return;
      showCompanion(detail.action, detail.action === "water" ? 6500 : 5800, detail.message);
    };
    window.addEventListener(COMPANION_EVENT_NAME, handler);
    return () => window.removeEventListener(COMPANION_EVENT_NAME, handler);
  }, [showCompanion]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Welcome greeting once when user opens site (signed-in or profile selected)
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
      showCompanion("welcome", 5800, msg);
    }, 1100);
    return () => clearTimeout(t);
  }, [hydrated, hiddenByRoute, cookieDecided, resolvedCompanion, autoEnabled, user?.displayName, showCompanion]);

  // Automated 2-minute "Hey hi" + 5-minute "Drink water" calm corner schedule
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;

    const checkinId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      // Skip 2m check-in if a 5m water reminder just fired within 25s
      if (Date.now() - lastWaterAtRef.current < 25_000) return;
      const lines = [
        "Hey hi! Going great",
        "Hey hi! Stay focused",
        "Nice pace, keep going!",
      ];
      const pick = lines[Math.floor(Date.now() / CHECKIN_INTERVAL_MS) % lines.length];
      showCompanion(
        Math.floor(Date.now() / CHECKIN_INTERVAL_MS) % 2 === 0 ? "checkin" : "focus",
        5200,
        pick
      );
    }, CHECKIN_INTERVAL_MS);

    const waterId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      lastWaterAtRef.current = Date.now();
      showCompanion("water", 6400, "5-min check: drink water");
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
      className="no-print fixed bottom-3 left-3 sm:bottom-4 sm:left-5 z-30 pointer-events-none"
    >
      <DollCompanionStage
        gender={resolvedCompanion}
        action={action}
        message={message}
        visible={visible}
        onDismiss={() => setVisible(false)}
        onSnooze={() => {
          snoozeCompanionForMinutes(30);
          setVisible(false);
        }}
      />
    </aside>
  );
}
