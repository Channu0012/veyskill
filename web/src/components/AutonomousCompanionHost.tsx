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

// Sweet, lovely flirting welcome hellos (matched 1:1 for Mili & Momo)
const MILI_WELCOME_LINES = [
  (name?: string) =>
    name
      ? `Hey hi, ${name}! Honestly my favorite part of the day is when you open this tab.`
      : "Hey hi, cutie! Honestly my favorite part of the day is studying beside you.",
  (name?: string) =>
    name
      ? `Hi ${name}! Saved the best seat right beside me—ready to steal my whole attention?`
      : "Hi you! Saved the best seat right beside me—ready to shine together?",
];

const MOMO_WELCOME_LINES = [
  (name?: string) =>
    name
      ? `Hey hi, ${name}! Honestly my favorite part of the day is when you open this tab.`
      : "Hey hi, gorgeous mind! Honestly my favorite part of the day is studying beside you.",
  (name?: string) =>
    name
      ? `Hi ${name}! Saved the best seat right beside me—ready to make studying look effortless?`
      : "Hi you! Saved the best seat right beside me—let us shine together.",
];

// Playful 5-minute working flirt check-ins (identical timing for Mili & Momo)
const MILI_WORK_FLIRT_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "coffee", msg: "Sipping coffee over here, totally not smiling at you right now." },
  { action: "reading", msg: "Hard at work on notes, okay mostly admiring you right now." },
  { action: "create", msg: "Just me, my laptop, and my favorite human in the world." },
  { action: "focus", msg: "Hey you, deep focus looks genuinely adorable on you." },
];

const MOMO_WORK_FLIRT_LINES: { action: CompanionAction; msg: string }[] = [
  { action: "reading", msg: "Hard at work on notes, okay mostly admiring you right now." },
  { action: "create", msg: "Just me, my laptop, and my favorite person to cheer for." },
  { action: "focus", msg: "Hey you, that kind of focus looks genuinely irresistible." },
  { action: "heart-hands", msg: "Not to distract you, I just really love watching you win." },
];

// Complete 10-minute rotation covering EVERY single motion clip for Mili (12) & Momo (13)
const MILI_10M_ROTATION: { action: CompanionAction; msg: string }[] = [
  { action: "kiss", msg: "Quick spark break—blowing a tiny kiss so you keep smiling at me." },
  { action: "focus", msg: "You are dangerously good at staying locked in. I am obsessed." },
  { action: "coffee", msg: "If you were right here, I would definitely save the warm mug for you." },
  { action: "search", msg: "Looking around for anyone more dedicated than you—zero matches found." },
  { action: "reading", msg: "Pretending to read my notes while secretly cheering for you." },
  { action: "thinking", msg: "Got a bright idea: keep glowing like this and steal the spotlight." },
  { action: "thumbsup", msg: "Ten out of ten progress, ten out of ten charm—keep going!" },
  { action: "celebrate", msg: "Heart cheer! Honestly I love learning right beside you." },
  { action: "create", msg: "Still building magic over here—you make every minute feel lighter." },
  { action: "certificate", msg: "Already picturing your name gleaming on that gold diploma!" },
  { action: "water", msg: "Tiny hydration check—one sip of water for me, superstar." },
  { action: "welcome", msg: "Just popped back to wave because I missed your smile." },
];

const MOMO_10M_ROTATION: { action: CompanionAction; msg: string }[] = [
  { action: "heart-hands", msg: "Quick spark break—making a little heart just so you keep smiling." },
  { action: "focus", msg: "You are dangerously good at staying locked in. I am obsessed." },
  { action: "cheer", msg: "Cheering way too loud over here—you make effort look charming." },
  { action: "search", msg: "Searching the whole web for anyone more impressive—zero matches found." },
  { action: "reading", msg: "Pretending to read my notes while secretly rooting for you." },
  { action: "thinking", msg: "Got a bright idea: keep glowing like this and own the room." },
  { action: "quiz", msg: "Jump-for-joy check-in—your mind is seriously captivating." },
  { action: "celebrate", msg: "Sending a wink and a spark—you make every study block sweet." },
  { action: "create", msg: "Still building magic over here—you make every minute fly by." },
  { action: "certificate", msg: "Already picturing your name gleaming on that gold diploma!" },
  { action: "checkin", msg: "Checked my watch and yep, still thinking about how unstoppable you are." },
  { action: "water", msg: "Tiny hydration check—grab one quick sip of water and stay radiant." },
  { action: "welcome", msg: "Just popped back to wave because I missed your smile." },
];

/**
 * Clean 3D Momo & Mili corner companion anchored bottom-LEFT.
 * - Strictly ONE doll, ONE time: never stacks or restarts on repeated clicks.
 * - Default "charming" schedule (identical timing for Momo & Mili):
 *   - 1.1s welcome (once per session): lovely flirting hello
 *   - 5 min: sweet working flirt
 *   - 7 min: sweet hydration check
 *   - Every 10 min: cycles cleanly through ALL real 3D motions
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
  const rotationIndexRef = useRef<number>(0);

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
      const pool = resolvedCompanion === "girl" ? MILI_WELCOME_LINES : MOMO_WELCOME_LINES;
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
  // - charming (default): 5m playful working flirt · 7m water · every 10m full motion rotation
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
      // 5 minutes: sweet working flirt
      timers.push(
        setTimeout(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          const pool =
            resolvedCompanion === "girl" ? MILI_WORK_FLIRT_LINES : MOMO_WORK_FLIRT_LINES;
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

      // Every 10 minutes: cycle cleanly through ALL real 3D motions for Momo & Mili
      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 90_000) return;
          const pool =
            resolvedCompanion === "girl" ? MILI_10M_ROTATION : MOMO_10M_ROTATION;
          const idx = rotationIndexRef.current % pool.length;
          rotationIndexRef.current = (idx + 1) % pool.length;
          const pick = pool[idx];
          showCompanion(pick.action, pick.msg);
        }, 10 * 60 * 1000)
      );
    } else {
      const smileIntervalMs = cadence === "active" ? 10 * 60 * 1000 : 20 * 60 * 1000;
      const waterIntervalMs = cadence === "active" ? 25 * 60 * 1000 : 45 * 60 * 1000;

      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 8 * 60 * 1000) return;
          const pool =
            resolvedCompanion === "girl" ? MILI_10M_ROTATION : MOMO_10M_ROTATION;
          const idx = rotationIndexRef.current % pool.length;
          rotationIndexRef.current = (idx + 1) % pool.length;
          const pick = pool[idx];
          showCompanion(pick.action, pick.msg);
        }, smileIntervalMs)
      );

      intervals.push(
        setInterval(() => {
          if (document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (isActiveRef.current) return;
          if (Date.now() - lastEventAtRef.current < 8 * 60 * 1000) return;
          showCompanion("water", "Time for a quick sip of water for me.");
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
      aria-label="Momo and Mili study companion"
      data-testid="companion-host"
      data-companion-side="left"
      data-companion-cadence={cadence}
      data-companion-cycle-minutes={cadence === "charming" ? "10" : cadence === "active" ? "10" : cadence === "calm" ? "20" : "0"}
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
