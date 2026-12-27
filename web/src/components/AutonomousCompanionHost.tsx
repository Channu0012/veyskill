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
  getCompanionChoice,
  getCompanionSnoozeUntilMs,
  getLearnerGender,
} from "@/lib/activity";
import {
  evaluateCompanionMoment,
  readCompanionBrain,
  recordCompanionDismissState,
  recordCompanionShownState,
  touchCompanionLastSeen,
  writeCompanionBrain,
  type CompanionTriggerKind,
} from "@/lib/companionBrain";
import {
  pickFreshCompanionLine,
  randomRangeMs,
} from "@/lib/companionLines";
import { useVeyskillAuth } from "@/lib/authContext";
import { preloadCompanionPack } from "@/lib/companionPreload";
import { getConsentSnapshot, subscribeConsent } from "@/lib/consent";
import { useStorageRevision } from "@/lib/useStorage";

const HIDDEN_ROUTE_PREFIXES = ["/login", "/signup", "/c/", "/verify/"];

/**
 * Silent, mood-aware Momo & Mili companion host (bottom-LEFT).
 * - Never replays on refresh / new tabs and never flashes sad/angry on opens.
 * - Ties happy, kiss, heart, focus, water, and rare miss-you/angry reactions to
 *   genuine moments and sustained study blocks via companionBrain.
 * - Always silent on entrance and exit.
 */
export function AutonomousCompanionHost() {
  const pathname = usePathname() || "/";
  const rev = useStorageRevision();
  const { user, serverCompanionPrefs } = useVeyskillAuth();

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
  const hiddenAtRef = useRef<number>(0);

  const localChoice = hydrated && rev >= 0 ? getCompanionChoice() : null;
  const chosenBuddy =
    serverCompanionPrefs?.companionChoice ?? user?.companionChoice ?? localChoice;
  const serverGender =
    serverCompanionPrefs?.userGender === "male" || serverCompanionPrefs?.userGender === "female"
      ? serverCompanionPrefs.userGender
      : user?.userGender === "male" || user?.userGender === "female"
      ? user.userGender
      : null;
  const learnerGender =
    serverGender ?? (hydrated && rev >= 0 ? getLearnerGender() : "neutral");
  const resolvedCompanion = companionChoiceToAsset(chosenBuddy);
  const isTurnedOff = chosenBuddy === "off";
  const displayGender = overrideGender ?? resolvedCompanion;
  const autoEnabled = isTurnedOff
    ? false
    : serverCompanionPrefs?.companionChoice === "momo" ||
      serverCompanionPrefs?.companionChoice === "mili"
    ? true
    : hydrated && rev >= 0
    ? getCompanionAutoEnabled()
    : false;

  const triggerExit = useCallback((isManualDismiss = false) => {
    if (isManualDismiss) {
      const next = recordCompanionDismissState(readCompanionBrain());
      writeCompanionBrain(next);
    }
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    setExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setVisible(false);
      setExiting(false);
      setOverrideGender(null);
      isActiveRef.current = false;
    }, 340);
  }, []);

  const handleComplete = useCallback(() => triggerExit(false), [triggerExit]);
  const handleDismiss = useCallback(() => triggerExit(true), [triggerExit]);

  const showMoment = useCallback(
    (opts: {
      kind: CompanionTriggerKind;
      requestedAction?: CompanionAction;
      customMessage?: string;
      genderOverride?: "boy" | "girl";
      allowReplace?: boolean;
      onceKey?: string;
      awayMs?: number;
      isAutonomous?: boolean;
    }) => {
      const choice =
        serverCompanionPrefs?.companionChoice ?? user?.companionChoice ?? getCompanionChoice();
      if (!opts.genderOverride && (choice === "off" || !choice)) return;
      if (!opts.genderOverride && !getConsentSnapshot().decided) return;
      const target = opts.genderOverride ?? companionChoiceToAsset(choice);
      if (target === "hidden") return;
      if (document.visibilityState === "hidden") return;

      // STRICT one-doll-one-time guard unless manually replacing
      if (isActiveRef.current && !opts.allowReplace) return;

      const brain = readCompanionBrain();
      const decision = evaluateCompanionMoment({
        state: brain,
        assetGender: target,
        kind: opts.kind,
        requestedAction: opts.requestedAction,
        awayMs: opts.awayMs,
      });
      if (!decision.allow || !decision.action) return;

      if (opts.onceKey) {
        const storageKey = `veyskill_buddy_once_${opts.onceKey}`;
        try {
          if (window.sessionStorage.getItem(storageKey) === "1") return;
          window.sessionStorage.setItem(storageKey, "1");
        } catch {
          // Ignore sessionStorage restrictions
        }
      }

      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      isActiveRef.current = true;
      writeCompanionBrain(
        recordCompanionShownState(brain, decision.action, Boolean(opts.isAutonomous))
      );

      setExiting(false);
      setOverrideGender(opts.genderOverride ?? null);
      setAction(decision.action);
      setReactionKey((k) => k + 1);
      const firstName = user?.displayName?.split(" ")[0];
      setMessage(
        opts.customMessage ||
          pickFreshCompanionLine(
            target,
            decision.action,
            firstName,
            undefined,
            learnerGender
          )
      );
      setVisible(true);
    },
    [user?.displayName, user?.companionChoice, serverCompanionPrefs?.companionChoice, learnerGender]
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

  // Keep lastSeenAt current while actively using Veyskill (never touches lastShownAt)
  useEffect(() => {
    if (!hydrated || !cookieDecided) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        touchCompanionLastSeen();
      }
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [hydrated, cookieDecided]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          action?: CompanionAction;
          message?: string;
          genderOverride?: "boy" | "girl";
          onceKey?: string;
          kind?: CompanionTriggerKind;
        }>
      ).detail;
      if (!detail?.action) return;
      const inferredKind: CompanionTriggerKind =
        detail.kind ??
        (detail.onceKey?.startsWith("nav-")
          ? "nav"
          : detail.action === "certificate" || detail.action === "celebrate"
          ? "achievement"
          : detail.action === "kiss"
          ? "course_create"
          : detail.action === "focus"
          ? "focus_start"
          : "achievement");
      showMoment({
        kind: inferredKind,
        requestedAction: detail.action,
        customMessage: detail.message,
        genderOverride: detail.genderOverride,
        allowReplace: inferredKind === "manual" || Boolean(detail.genderOverride),
        onceKey: detail.onceKey,
        isAutonomous: false,
      });
    };
    window.addEventListener(COMPANION_EVENT_NAME, handler);
    return () => window.removeEventListener(COMPANION_EVENT_NAME, handler);
  }, [showMoment]);

  const hiddenByRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const insideLearningVideo = pathname.startsWith("/learn/");

  useEffect(() => {
    if (!hydrated || hiddenByRoute || resolvedCompanion === "hidden") return;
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

  // Mood-aware initial arrival: NEVER replays on refresh, NEVER flashes sad on normal opens
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;
    if (getCompanionSnoozeUntilMs() > 0) return;

    const initialBrain = readCompanionBrain();
    const awayMs = initialBrain.lastSeenAt > 0 ? Date.now() - initialBrain.lastSeenAt : 0;
    const delayMs = 1400 + Math.floor(Math.random() * 1200);
    const t = setTimeout(() => {
      showMoment({
        kind: "load",
        awayMs,
        isAutonomous: true,
      });
      touchCompanionLastSeen();
    }, delayMs);
    return () => clearTimeout(t);
  }, [
    hydrated,
    hiddenByRoute,
    cookieDecided,
    resolvedCompanion,
    autoEnabled,
    showMoment,
  ]);

  // Organic sustained-study pacing: positive work/happy/kiss/water moments earned over time
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;

    let cancelled = false;
    const activeTimers: ReturnType<typeof setTimeout>[] = [];
    const track = (id: ReturnType<typeof setTimeout>) => {
      activeTimers.push(id);
      return id;
    };

    const canFireQuietly = () =>
      !cancelled &&
      document.visibilityState === "visible" &&
      getCompanionSnoozeUntilMs() === 0 &&
      !insideLearningVideo &&
      !isActiveRef.current;

    // Cozy work check-in after settling in (4–6 min)
    track(
      setTimeout(() => {
        if (canFireQuietly()) showMoment({ kind: "study_early", isAutonomous: true });
      }, randomRangeMs(4, 6))
    );

    // Mid-session warm/happy mood boost (10–14 min)
    track(
      setTimeout(() => {
        if (canFireQuietly()) showMoment({ kind: "study_mid", isAutonomous: true });
      }, randomRangeMs(10, 14))
    );

    // Gentle hydration check (17–22 min)
    track(
      setTimeout(() => {
        if (!cancelled && document.visibilityState === "visible" && getCompanionSnoozeUntilMs() === 0 && !isActiveRef.current) {
          showMoment({ kind: "study_water", isAutonomous: true });
        }
      }, randomRangeMs(17, 22))
    );

    // Sustained deep-focus reward: kiss / heart-hands / celebrate (26–34 min)
    const scheduleLongCycle = (delayMin: number, delayMax: number) => {
      track(
        setTimeout(() => {
          if (canFireQuietly()) {
            showMoment({ kind: "study_long", isAutonomous: true });
          }
          if (!cancelled) {
            scheduleLongCycle(18, 25);
          }
        }, randomRangeMs(delayMin, delayMax))
      );
    };
    scheduleLongCycle(26, 34);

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
    showMoment,
  ]);

  // Genuine tab-return awareness — ignores short switches (< 20 min); missyou only after 6h+
  useEffect(() => {
    if (!hydrated || hiddenByRoute || !cookieDecided) return;
    if (resolvedCompanion === "hidden" || !autoEnabled) return;

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = 0;
      if (!hiddenAt) return;
      const awayMs = Date.now() - hiddenAt;
      if (awayMs < 20 * 60_000) return;
      if (getCompanionSnoozeUntilMs() > 0 || isActiveRef.current || insideLearningVideo) return;

      setTimeout(() => {
        if (document.visibilityState === "visible" && !isActiveRef.current) {
          showMoment({
            kind: "tab_return",
            awayMs,
            isAutonomous: true,
          });
        }
      }, 900);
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
    showMoment,
  ]);

  if (!hydrated || hiddenByRoute || displayGender === "hidden") {
    return null;
  }

  return (
    <aside
      aria-label="Study companion"
      data-testid="companion-host"
      data-companion-side="left"
      data-companion-sound="off"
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
        onPlaybackComplete={handleComplete}
        onDismiss={handleDismiss}
      />
    </aside>
  );
}
