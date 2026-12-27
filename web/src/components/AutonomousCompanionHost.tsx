"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  DollCompanionStage,
  type CompanionAction,
} from "@/components/DollCompanionStage";
import {
  COMPANION_EVENT_NAME,
  companionChoiceToAsset,
  getCompanionAutoEnabled,
  getCompanionCadence,
  getCompanionChoice,
  getCompanionSnoozeUntilMs,
  getCompanionSoundEnabled,
  getLearnerGender,
} from "@/lib/activity";
import {
  pickFreshCompanionLine,
  randomRangeMs,
} from "@/lib/companionLines";
import { useVeyskillAuth } from "@/lib/authContext";
import { preloadCompanionPack } from "@/lib/companionPreload";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import { useStorageRevision } from "@/lib/useStorage";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];
const SESSION_WELCOME_KEY = "veyskill_buddy_welcomed_session";

const MILI_ACTIONS: CompanionAction[] = [
  "kiss",
  "angry",
  "focus",
  "coffee",
  "missyou",
  "search",
  "reading",
  "thinking",
  "thumbsup",
  "celebrate",
  "create",
  "certificate",
  "water",
  "welcome",
];

const MOMO_ACTIONS: CompanionAction[] = [
  "heart-hands",
  "angry",
  "focus",
  "cheer",
  "missyou",
  "search",
  "reading",
  "thinking",
  "quiz",
  "celebrate",
  "create",
  "certificate",
  "checkin",
  "water",
  "welcome",
];

const MILI_WORK_ACTIONS: CompanionAction[] = ["coffee", "reading", "create", "focus"];
const MOMO_WORK_ACTIONS: CompanionAction[] = ["reading", "create", "focus", "heart-hands"];

/**
 * Clean 720p Retina Momo & Mili companion host (bottom-LEFT).
 * - Strictly ONE doll, ONE time.
 * - Organic varied timing (never robotic clockwork) & non-repeating short flirting lines.
 * - Sound toggle & snooze live cleanly inside Dashboard -> Settings -> Momo & Mili.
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
  const lastActionRef = useRef<CompanionAction | null>(null);
  const bagIndexRef = useRef<number>(0);
  const hiddenAtRef = useRef<number>(0);
  const lastReturnGreetingAtRef = useRef<number>(0);

  const chosenBuddy = hydrated && rev >= 0 ? getCompanionChoice() : null;
  const learnerGender = hydrated && rev >= 0 ? getLearnerGender() : "neutral";
  const resolvedCompanion = companionChoiceToAsset(chosenBuddy);
  const isTurnedOff = chosenBuddy === "off";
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
      const choice = getCompanionChoice();
      if (!genderOverride && (choice === "off" || !choice)) return;
      if (!genderOverride && !getConsentSnapshot().decided) return;
      const target = genderOverride ?? companionChoiceToAsset(choice);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;

      // STRICT one-doll-one-time guard
      if (isActiveRef.current && !allowReplace) return;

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
      lastActionRef.current = nextAction;
      setExiting(false);
      setOverrideGender(genderOverride ?? null);
      setAction(nextAction);
      setReactionKey((k) => k + 1);
      const firstName = user?.displayName?.split(" ")[0];
      setMessage(
        customMessage ||
          pickFreshCompanionLine(
            target,
            nextAction,
            firstName,
            undefined,
            getLearnerGender()
          )
      );
      setVisible(true);
    },
    [user?.displayName]
  );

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
    // Never eagerly fetch companion video bytes on public SEO/landing pages or mobile/save-data connections.
    const isWorkspaceRoute =
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/learn/") ||
      pathname.startsWith("/create");
    if (!isWorkspaceRoute || window.innerWidth < 768) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || conn?.effectiveType === "2g" || conn?.effectiveType === "slow-2g") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ua = navigator.userAgent || "";
    const isSafariOnly =
      /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Android/i.test(ua);
    preloadCompanionPack(resolvedCompanion, !isSafariOnly);
  }, [hydrated, hiddenByRoute, pathname, resolvedCompanion]);

  // Welcome once per session with organic 0.9s - 1.8s delay & time-of-day flirting line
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

    const delayMs = 900 + Math.floor(Math.random() * 900);
    const t = setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(SESSION_WELCOME_KEY) === "1") return;
        window.sessionStorage.setItem(SESSION_WELCOME_KEY, "1");
      } catch {
        return;
      }
      const firstName = user?.displayName?.split(" ")[0];
      showCompanion(
        "welcome",
        pickFreshCompanionLine(
          resolvedCompanion,
          "welcome",
          firstName,
          undefined,
          getLearnerGender()
        )
      );
    }, delayMs);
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

  // Organic varied timing scheduler (recursive randomized setTimeout — never robotic!)
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (cadence === "milestones") return;

    let cancelled = false;
    const activeTimers: ReturnType<typeof setTimeout>[] = [];
    const track = (id: ReturnType<typeof setTimeout>) => {
      activeTimers.push(id);
      return id;
    };

    const pickNextAction = (): CompanionAction => {
      const pool = resolvedCompanion === "girl" ? MILI_ACTIONS : MOMO_ACTIONS;
      const offset = bagIndexRef.current % pool.length;
      bagIndexRef.current = (offset + 1) % pool.length;
      let candidate = pool[offset];
      if (candidate === lastActionRef.current) {
        candidate = pool[(offset + 1) % pool.length];
      }
      return candidate;
    };

    if (cadence === "charming") {
      // 1st playful working flirt: random 3-5 min
      track(
        setTimeout(() => {
          if (cancelled || document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          const workPool = resolvedCompanion === "girl" ? MILI_WORK_ACTIONS : MOMO_WORK_ACTIONS;
          const pick = workPool[Math.floor(Math.random() * workPool.length)];
          showCompanion(pick);
        }, randomRangeMs(3, 5))
      );

      // Hydration nudge: random 6-9 min
      track(
        setTimeout(() => {
          if (cancelled || document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (isActiveRef.current) return;
          showCompanion("water");
        }, randomRangeMs(6, 9))
      );

      // Mid-session cute angry / miss-you check-in: random 10-13 min
      track(
        setTimeout(() => {
          if (cancelled || document.visibilityState === "hidden" || getCompanionSnoozeUntilMs() > 0) return;
          if (insideLearningVideo || isActiveRef.current) return;
          const mood: CompanionAction = Math.random() < 0.55 ? "angry" : "missyou";
          showCompanion(mood);
        }, randomRangeMs(10, 13))
      );

      // Recurring varied flirting rotation: fresh random 8-13 min each cycle
      const scheduleNextCycle = () => {
        if (cancelled) return;
        track(
          setTimeout(() => {
            if (cancelled) return;
            if (
              document.visibilityState !== "hidden" &&
              getCompanionSnoozeUntilMs() === 0 &&
              !insideLearningVideo &&
              !isActiveRef.current &&
              Date.now() - lastEventAtRef.current >= 90_000
            ) {
              showCompanion(pickNextAction());
            }
            scheduleNextCycle();
          }, randomRangeMs(8, 13))
        );
      };
      scheduleNextCycle();
    } else {
      const [minS, maxS] = cadence === "active" ? [8, 12] : [16, 24];
      const [minW, maxW] = cadence === "active" ? [20, 28] : [38, 50];

      const scheduleSmile = () => {
        if (cancelled) return;
        track(
          setTimeout(() => {
            if (cancelled) return;
            if (
              document.visibilityState !== "hidden" &&
              getCompanionSnoozeUntilMs() === 0 &&
              !insideLearningVideo &&
              !isActiveRef.current &&
              Date.now() - lastEventAtRef.current >= 6 * 60 * 1000
            ) {
              showCompanion(pickNextAction());
            }
            scheduleSmile();
          }, randomRangeMs(minS, maxS))
        );
      };
      const scheduleWater = () => {
        if (cancelled) return;
        track(
          setTimeout(() => {
            if (cancelled) return;
            if (
              document.visibilityState !== "hidden" &&
              getCompanionSnoozeUntilMs() === 0 &&
              !isActiveRef.current
            ) {
              showCompanion("water");
            }
            scheduleWater();
          }, randomRangeMs(minW, maxW))
        );
      };
      scheduleSmile();
      scheduleWater();
    }

    return () => {
      cancelled = true;
      for (const id of activeTimers) clearTimeout(id);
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

  // Welcome-back "I miss you" / cute angry pout when returning after being away >= 60s
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (cadence === "milestones") return;

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = 0;
      if (!hiddenAt) return;
      const awayMs = Date.now() - hiddenAt;
      if (awayMs < 60_000) return;
      if (getCompanionSnoozeUntilMs() > 0 || isActiveRef.current || insideLearningVideo) return;
      if (Date.now() - lastReturnGreetingAtRef.current < 120_000) return;

      lastReturnGreetingAtRef.current = Date.now();
      const mood: CompanionAction =
        awayMs >= 180_000
          ? Math.random() < 0.65
            ? "missyou"
            : "angry"
          : "missyou";
      setTimeout(() => {
        if (document.visibilityState === "visible" && !isActiveRef.current) {
          showCompanion(mood);
        }
      }, 650);
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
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
      data-companion-sound={soundEnabled ? "on" : "off"}
      className="no-print fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-30 pointer-events-none flex flex-col items-start"
    >
      <DollCompanionStage
        gender={displayGender}
        userGender={learnerGender}
        action={action}
        reactionKey={reactionKey}
        message={message}
        visible={visible}
        exiting={exiting}
        align="left"
        soundEnabled={soundEnabled}
        onPlaybackComplete={triggerExit}
        onDismiss={triggerExit}
      />
    </aside>
  );
}
