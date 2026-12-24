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
  getCompanionSoundEnabled,
  getUserGenderProfile,
  resolveSameGenderCompanion,
  setCompanionSoundEnabled,
  snoozeCompanionForMinutes,
} from "@/lib/activity";
import { useVeyskillAuth } from "@/lib/authContext";
import { preloadCompanionPack } from "@/lib/companionPreload";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import { useStorageRevision } from "@/lib/useStorage";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const SESSION_WELCOME_KEY = "veyskill_buddy_welcomed_session";

// Sweet, playful, lovely flirting welcome hellos (matched 1:1 for Girl & Boy)
const GIRL_WELCOME_LINES = [
  (name?: string) =>
    name
      ? `Hey hi, ${name}! Honestly my favorite part of the day is when you open this tab.`
      : "Hey hi, cutie! Honestly my favorite part of the day is studying beside you.",
  (name?: string) =>
    name
      ? `Hi ${name}! I saved the best seat right beside me—ready to steal the spotlight today?`
      : "Hi you! I saved the best seat right beside me—ready to shine together?",
];

const BOY_WELCOME_LINES = [
  (name?: string) =>
    name
      ? `Hey hi, ${name}! Honestly my favorite part of the day is when you open this tab.`
      : "Hey hi, gorgeous mind! Honestly my favorite part of the day is studying beside you.",
  (name?: string) =>
    name
      ? `Hi ${name}! I saved the best seat right beside me—ready to make studying look effortless?`
      : "Hi you! I saved the best seat right beside me—let us shine together.",
];

// Playful, warm, lovely flirting check-ins while studying (5-minute mark)
const GIRL_WORK_FLIRT_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "coffee", msg: "Still working hard, totally not smiling at you right now." },
  { action: "reading", msg: "Hard at work on notes, okay mostly smiling at you right now." },
  { action: "create", msg: "Just me, my laptop, and my favorite human." },
  { action: "focus", msg: "Hey you, deep focus looks genuinely adorable on you." },
];

const BOY_WORK_FLIRT_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "reading", msg: "Hard at work on notes, okay mostly smiling at you right now." },
  { action: "create", msg: "Just me, my laptop, and my favorite person to cheer for." },
  { action: "focus", msg: "Hey you, that kind of focus looks genuinely irresistible." },
  { action: "heart-hands", msg: "Not to distract you, I just really like watching you win." },
];

// Recurring 15-minute lovely flirting check-ins
const GIRL_15M_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "kiss", msg: "15 minutes already? You are seriously keeping me smiling." },
  { action: "celebrate", msg: "Little spark break! I really love learning right beside you." },
  { action: "thumbsup", msg: "Still right here, still crushing on how dedicated you are." },
  { action: "thinking", msg: "Thinking about how unstoppable you are going to be after this." },
];

const BOY_15M_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "heart-hands", msg: "15 minutes already? You are seriously keeping me smiling." },
  { action: "cheer", msg: "Sending a warm smile—you are honestly captivating when you focus." },
  { action: "celebrate", msg: "Quick check-in: you make studying way too charming to leave." },
  { action: "thinking", msg: "Thinking about how proud of yourself you are about to be." },
];

/**
 * Water-ripple same-gender 3D companion anchored bottom-LEFT.
 * - Strictly ONE doll, ONE time: ignores overlapping button triggers while a clip is playing.
 * - Default "charming" schedule:
 *   - 5 min: playfully charming hello while still doing work
 *   - 7 min: sweet hydration / water reminder
 *   - 15 min: recurring lovely check-in
 * - Soft Web Audio water entrance/exit sound with instant On/Off toggle.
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
  const isActiveRef = useRef<boolean>(false);
  const lastEventAtRef = useRef<number>(0);

  const profileGender = hydrated && rev >= 0 ? getUserGenderProfile() : null;
  const resolvedCompanion = resolveSameGenderCompanion(profileGender);
  const isTurnedOff = profileGender === "unspecified";
  const displayGender = overrideGender ?? resolvedCompanion;
  const autoEnabled = hydrated && rev >= 0 ? getCompanionAutoEnabled() : false;
  const cadence = hydrated && rev >= 0 ? getCompanionCadence() : "charming";
  const soundEnabled = hydrated && rev >= 0 ? getCompanionSoundEnabled() : true;

  const triggerExit = useCallback(() => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    setExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setVisible(false);
      setExiting(false);
      setOverrideGender(null);
      isActiveRef.current = false;
    }, 340);
  }, []);

  const showCompanion = useCallback(
    (
      nextAction: CompanionAction,
      customMessage?: string,
      genderOverride?: "boy" | "girl",
      allowReplace = false,
      onceKey?: string
    ) => {
      const gender = getUserGenderProfile();
      if (!genderOverride && (gender === "unspecified" || !gender)) return;
      if (!genderOverride && !getConsentSnapshot().decided) return;
      const target = genderOverride ?? resolveSameGenderCompanion(gender);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;

      // STRICT one-doll-one-time guard: never repeat or stack if already playing!
      if (isActiveRef.current && !allowReplace) return;

      // Commit session onceKey ONLY once actually accepted & displayed
      if (onceKey) {
        const storageKey = `veyskill_buddy_once_${onceKey}`;
        try {
          if (window.sessionStorage.getItem(storageKey) === "1") return;
          window.sessionStorage.setItem(storageKey, "1");
        } catch {
          // Ignore sessionStorage restrictions
        }
      }

      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      isActiveRef.current = true;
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
        isActiveRef.current = false;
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
          onceKey?: string;
        }>
      ).detail;
      if (!detail?.action) return;
      // Only explicit Studio clip previews replace the active clip
      showCompanion(
        detail.action,
        detail.message,
        detail.genderOverride,
        Boolean(detail.genderOverride),
        detail.onceKey
      );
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

  // Strictly ONCE per browser session welcome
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
      const cleanName =
        firstName && firstName.length >= 2 && !firstName.includes("@")
          ? firstName
          : undefined;
      const pool = resolvedCompanion === "girl" ? GIRL_WELCOME_LINES : BOY_WELCOME_LINES;
      const msg = pool[Math.floor(Math.random() * pool.length)](cleanName);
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

  // Automatic timing scheduler:
  // - charming (default): 5m playful working hello · 7m water · recurring 15m lovely check-in
  // - active: 10m smile · 25m water
  // - calm: 20m smile · 45m water
  // - milestones: zero automatic timers
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (cadence === "milestones") return;

    const timers: ReturnType<typeof setTimeout>[] = [];
    const intervals: ReturnType<typeof setInterval>[] = [];

    if (cadence === "charming") {
      // 5 minutes: charming working hello while still doing work
      timers.push(
        setTimeout(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          const pool =
            resolvedCompanion === "girl" ? GIRL_WORK_FLIRT_LINES : BOY_WORK_FLIRT_LINES;
          const pick = pool[Math.floor(Math.random() * pool.length)];
          showCompanion(pick.action, pick.msg);
        }, 5 * 60 * 1000)
      );

      // 7 minutes: sweet hydration reminder
      timers.push(
        setTimeout(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (isActiveRef.current) return;
          const msg =
            resolvedCompanion === "girl"
              ? "7-minute check: take a sip of water for me, superstar."
              : "7-minute check: grab a quick sip of water and stay glowing.";
          showCompanion("water", msg);
        }, 7 * 60 * 1000)
      );

      // Every 15 minutes: lovely recurring check-in
      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 90_000) return;
          const pool = resolvedCompanion === "girl" ? GIRL_15M_LINES : BOY_15M_LINES;
          const pick = pool[Math.floor(Date.now() / (15 * 60 * 1000)) % pool.length];
          showCompanion(pick.action, pick.msg);
        }, 15 * 60 * 1000)
      );
    } else {
      const smileIntervalMs = cadence === "active" ? 10 * 60 * 1000 : 20 * 60 * 1000;
      const waterIntervalMs = cadence === "active" ? 25 * 60 * 1000 : 45 * 60 * 1000;

      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 8 * 60 * 1000) return;
          const pool = resolvedCompanion === "girl" ? GIRL_15M_LINES : BOY_15M_LINES;
          const pick = pool[Math.floor(Date.now() / smileIntervalMs) % pool.length];
          showCompanion(pick.action, pick.msg);
        }, smileIntervalMs)
      );

      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 8 * 60 * 1000) return;
          showCompanion("water", "Time for a quick sip of water");
        }, waterIntervalMs)
      );
    }

    return () => {
      for (const id of timers) clearTimeout(id);
      for (const id of intervals) clearInterval(id);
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
      data-companion-sound={soundEnabled ? "on" : "off"}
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
        soundEnabled={soundEnabled}
        onToggleSound={() => setCompanionSoundEnabled(!soundEnabled)}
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
