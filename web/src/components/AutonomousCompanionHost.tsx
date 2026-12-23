"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  DollCompanionStage,
  type CompanionAction,
} from "@/components/DollCompanionStage";
import {
  TIMER_LAYOUT_EVENT,
  type TimerLayoutDetail,
} from "@/components/FocusGenieDock";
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
const CHARM_INTERVAL_MS = 3.5 * 60 * 1000; // Every 3.5 minutes: wholesome smile break!
const WATER_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes: drink water reminder

const BOY_CHARM_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "heart-hands", msg: "Hey champ, proud of that focus!" },
  { action: "celebrate", msg: "Good vibes your way — keep shining!" },
  { action: "cheer", msg: "Quick smile check — crushing it!" },
];

const GIRL_CHARM_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "kiss", msg: "Quick smile check — you're glowing!" },
  { action: "celebrate", msg: "Sending a tiny spark your way!" },
  { action: "thumbsup", msg: "Hey superstar, loving your energy!" },
];

/**
 * Autonomous same-gender 3D video companion perched directly on top of the bottom-right Focus Timer.
 * - Glides smoothly upward whenever the Genie timer card expands (compact height on open).
 * - Clicking "Off" immediately hides & disables ALL auto pop-ins AND feature reactions.
 * - Plays every clip full length once (zero loops, zero synthetic image stickers).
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
  const [timerLayout, setTimerLayout] = useState<TimerLayoutDetail>({
    visible: true,
    open: false,
    topOffsetPx: 56,
  });

  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const welcomedRef = useRef(false);
  const lastEventAtRef = useRef<number>(0);

  const profileGender = hydrated && rev >= 0 ? getUserGenderProfile() : null;
  const resolvedCompanion = resolveSameGenderCompanion(profileGender);
  const isTurnedOff = profileGender === "unspecified";
  const displayGender = overrideGender ?? resolvedCompanion;
  const autoEnabled = hydrated && rev >= 0 ? getCompanionAutoEnabled() : false;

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
      // Respect the Off button strictly for all feature/auto triggers (manual Studio preview still works)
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

  // Sync live geometry directly above the bottom-right Focus Timer pill / open Genie panel
  useEffect(() => {
    const onTimerLayout = (ev: Event) => {
      const detail = (ev as CustomEvent<TimerLayoutDetail>).detail;
      if (!detail) return;
      setTimerLayout(detail);
    };
    window.addEventListener(TIMER_LAYOUT_EVENT, onTimerLayout);
    return () => window.removeEventListener(TIMER_LAYOUT_EVENT, onTimerLayout);
  }, []);

  // When user clicks "Off", hide ANY currently playing buddy immediately (even a preview clip)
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

  useEffect(() => {
    if (!hydrated || hiddenByRoute || resolvedCompanion === "hidden") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ua = navigator.userAgent || "";
    const isSafariOnly =
      /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    preloadCompanionPack(resolvedCompanion, !isSafariOnly);
  }, [hydrated, hiddenByRoute, resolvedCompanion]);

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
    }, 650);
    return () => clearTimeout(t);
  }, [hydrated, hiddenByRoute, cookieDecided, resolvedCompanion, autoEnabled, user?.displayName, showCompanion]);

  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;

    const checkinId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastEventAtRef.current < 28_000) return;
      const tick = Math.floor(Date.now() / CHECKIN_INTERVAL_MS);
      const lines = ["Hey hi! Going great", "Hey hi! Stay focused", "Nice pace, keep going!"];
      showCompanion(tick % 2 === 0 ? "checkin" : "focus", lines[tick % lines.length]);
    }, CHECKIN_INTERVAL_MS);

    const charmId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastEventAtRef.current < 28_000) return;
      const list = resolvedCompanion === "girl" ? GIRL_CHARM_LINES : BOY_CHARM_LINES;
      const pick = list[Math.floor(Date.now() / CHARM_INTERVAL_MS) % list.length];
      showCompanion(pick.action, pick.msg);
    }, CHARM_INTERVAL_MS);

    const waterId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (getCompanionSnoozeUntilMs() > 0) return;
      if (Date.now() - lastEventAtRef.current < 15_000) return;
      showCompanion("water", "5-min check: drink water");
    }, WATER_INTERVAL_MS);

    return () => {
      clearInterval(checkinId);
      clearInterval(charmId);
      clearInterval(waterId);
    };
  }, [hydrated, hiddenByRoute, cookieDecided, resolvedCompanion, autoEnabled, showCompanion]);

  if (!hydrated || hiddenByRoute || displayGender === "hidden") {
    return null;
  }

  // Stand snugly right above the Focus Timer pill (or right on top of the open Genie panel)
  const bottomPx = timerLayout.visible
    ? timerLayout.open
      ? timerLayout.topOffsetPx - 2
      : timerLayout.topOffsetPx + 2
    : 16;

  return (
    <aside
      aria-label="Study buddy perched above focus timer"
      data-testid="companion-host"
      data-timer-open={timerLayout.open ? "true" : "false"}
      style={{ bottom: `${bottomPx}px` }}
      className="no-print fixed right-4 sm:right-5 z-30 pointer-events-none flex flex-col items-end transition-[bottom,transform] duration-250 ease-(--ease-out)"
    >
      <DollCompanionStage
        gender={displayGender}
        action={action}
        reactionKey={reactionKey}
        message={message}
        visible={visible}
        exiting={exiting}
        align="right"
        compact={timerLayout.open}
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