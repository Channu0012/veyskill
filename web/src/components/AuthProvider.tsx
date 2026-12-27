"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X, ShieldCheck, Cloud, Sparkles, CheckCircle2, AlertCircle, Mail } from "lucide-react";
import { AuthContext, type StandingsSummary } from "@/lib/authContext";
import {
  fetchUserBundleFromCloud,
  syncUserBundleToCloud,
} from "@/lib/cloudClient";
import {
  applyCloudCompanionPrefs,
  getCompanionChoice,
  getCompanionPrefs,
  getLearnerGender,
  getLocalActivityCountsByDay,
  getLocalFocusMinutesByDay,
  setCompanionAutoEnabled,
  setCompanionChoice,
  setLearnerGender,
  triggerCompanionEvent,
} from "@/lib/activity";
import { withCompanionVersion } from "@/lib/companionPreload";
import { useStorageRevision } from "@/lib/useStorage";
import {
  getAllProgressMap,
  getCustomCourses,
  getEarnedCertificates,
  getLearnerName,
  importCloudCourses,
  mergeCloudProgressMap,
  setLearnerName,
  subscribeStorage,
} from "@/lib/storage";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import type {
  ActiveAffiliationSummary,
  CompanionChoice,
  LearnerGender,
  StreakState,
  VeyskillUser,
} from "@/lib/types";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<VeyskillUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [streakState, setStreakState] = useState<StreakState | null>(null);
  const [standings, setStandings] = useState<StandingsSummary | null>(null);
  const [activeAffiliations, setActiveAffiliations] = useState<ActiveAffiliationSummary[]>([]);
  const [anonymousRank, setAnonymousRank] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const rev = useStorageRevision();
  const [namePromptValue, setNamePromptValue] = useState("");
  const [namePromptChoice, setNamePromptChoice] = useState<CompanionChoice | null>(null);
  const [namePromptLearnerGender, setNamePromptLearnerGender] =
    useState<LearnerGender>("neutral");
  const [namePromptSaving, setNamePromptSaving] = useState(false);
  const [namePromptError, setNamePromptError] = useState<string | null>(null);
  const [hydratedClient, setHydratedClient] = useState(false);

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authModalRef = useRef<HTMLDivElement | null>(null);
  const onboardingModalRef = useRef<HTMLFormElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setHydratedClient(true), 0);
    return () => clearTimeout(t);
  }, []);

  // Signed-in users pick certificate name (if missing) + Momo / Mili / Off once (anyone can pick either buddy)
  const storedChoice = hydratedClient && rev >= 0 ? getCompanionChoice() : null;
  const hasBuddyDecision =
    storedChoice === "momo" || storedChoice === "mili" || storedChoice === "off";
  const needsCertName = Boolean(
    user &&
      (!user.certNameConfirmed ||
        user.needsNameConfirmation ||
        isInvalidCertificateName(user.displayName, user.email))
  );
  const needsOnboardingPrompt = Boolean(
    user && hydratedClient && (needsCertName || !hasBuddyDecision)
  );

  const handleSaveConfirmedName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || namePromptSaving) return;

    const chosenBuddy: CompanionChoice | null =
      namePromptChoice ??
      (storedChoice === "momo" || storedChoice === "mili" || storedChoice === "off"
        ? storedChoice
        : null);
    if (!chosenBuddy) {
      setNamePromptError("Please select Momo, Mili, or Off to continue.");
      return;
    }

    if (!needsCertName) {
      setCompanionChoice(chosenBuddy);
      setLearnerGender(namePromptLearnerGender);
      if (chosenBuddy === "off") {
        setCompanionAutoEnabled(false);
      } else {
        setCompanionAutoEnabled(true);
        const firstName = user.displayName?.split(" ")[0];
        const msg =
          firstName && firstName.length >= 2 && !firstName.includes("@")
            ? `Hey hi, ${firstName}!`
            : "Hey hi! Let's learn";
        setTimeout(() => triggerCompanionEvent("welcome", msg, { force: true }), 140);
      }
      setNamePromptError(null);
      return;
    }

    const clean = namePromptValue.trim().replace(/\s+/g, " ");
    if (isInvalidCertificateName(clean, user.email)) {
      setNamePromptError("Enter your real full name (not an email address or username).");
      return;
    }
    setNamePromptSaving(true);
    setNamePromptError(null);
    try {
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: clean }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: VeyskillUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setNamePromptError(data.error || "Could not save your name right now.");
        return;
      }
      setLearnerName(data.user.displayName);
      setCompanionChoice(chosenBuddy);
      setLearnerGender(namePromptLearnerGender);
      if (chosenBuddy === "off") {
        setCompanionAutoEnabled(false);
      } else {
        setCompanionAutoEnabled(true);
      }
      setUser({ ...data.user, needsNameConfirmation: false, certNameConfirmed: true });
      setNamePromptValue("");
      if (chosenBuddy !== "off") {
        const firstName = data.user.displayName.split(" ")[0];
        setTimeout(
          () =>
            triggerCompanionEvent(
              "welcome",
              firstName && firstName.length >= 2 ? `Hey hi, ${firstName}!` : "Hey hi! Let's learn",
              { force: true }
            ),
          160
        );
      }
    } catch {
      setNamePromptError("Network error while saving your details. Please try again.");
    } finally {
      setNamePromptSaving(false);
    }
  };

  const refreshAffiliations = useCallback(async () => {
    try {
      const res = await fetch("/api/institutions?mine=1", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        affiliations?: ActiveAffiliationSummary[];
      };
      if (data.authenticated && Array.isArray(data.affiliations)) {
        setActiveAffiliations(data.affiliations);
      } else {
        setActiveAffiliations([]);
      }
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const hydrateCloudForUser = useCallback(async (signedUser: VeyskillUser) => {
    setCloudSyncing(true);
    try {
      void refreshAffiliations();
      const currentName = getLearnerName();
      if (
        currentName === "Open Scholar" &&
        signedUser.displayName &&
        !isInvalidCertificateName(signedUser.displayName, signedUser.email)
      ) {
        setLearnerName(signedUser.displayName);
      }

      if (
        signedUser.displayName &&
        !isInvalidCertificateName(signedUser.displayName, signedUser.email)
      ) {
        setNamePromptValue((prev) => prev || signedUser.displayName);
      }
      const existingChoice = getCompanionChoice();
      if (existingChoice === "momo" || existingChoice === "mili") {
        setNamePromptChoice(existingChoice);
      }
      setNamePromptLearnerGender(getLearnerGender());

      const bundle = await fetchUserBundleFromCloud();
      applyCloudCompanionPrefs(bundle.companionPrefs);
      const mergedProgress = mergeCloudProgressMap(bundle.progressMap);
      importCloudCourses(bundle.customCourses);
      setAnonymousRank(bundle.anonymousRank);

      const customCourses = getCustomCourses();
      const certCount = getEarnedCertificates().length;
      const syncRes = await syncUserBundleToCloud(mergedProgress, customCourses, certCount, {
        focusMinutesByDay: getLocalFocusMinutesByDay(),
        activityCountsByDay: getLocalActivityCountsByDay(),
        companionPrefs: getCompanionPrefs(),
      });
      if (syncRes.streakState) setStreakState(syncRes.streakState);
      else if (bundle.streakState) setStreakState(bundle.streakState);

      if (syncRes.standings) {
        setStandings({
          ...syncRes.standings,
          myEntry: syncRes.ranking ?? bundle.standings?.myEntry ?? null,
        });
      } else if (bundle.standings) {
        setStandings(bundle.standings);
      }
    } finally {
      setCloudSyncing(false);
    }
  }, [refreshAffiliations]);

  const applyAuthenticatedUser = useCallback(
    async (signedUser: VeyskillUser) => {
      setUser(signedUser);
      setAuthError(null);
      setAuthModalOpen(false);
      await hydrateCloudForUser(signedUser);
    },
    [hydrateCloudForUser]
  );

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const oauthErr = url.searchParams.get("auth_error");

      if (oauthErr) {
        setAuthError(
          oauthErr === "access_denied"
            ? "Google sign-in was cancelled."
            : "Google sign-in could not be completed. Please try again."
        );
        url.searchParams.delete("auth_error");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }

      if (code && state) {
        try {
          const callbackRes = await fetch("/api/auth/google/callback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, state }),
          });
          const data = (await callbackRes.json()) as {
            ok?: boolean;
            user?: VeyskillUser;
            returnTo?: string;
            error?: string;
          };
          url.searchParams.delete("code");
          url.searchParams.delete("state");
          url.searchParams.delete("scope");
          url.searchParams.delete("authuser");
          url.searchParams.delete("prompt");
          window.history.replaceState({}, "", data.returnTo || url.pathname);

          if (active && data.ok && data.user) {
            setUser(data.user);
            await hydrateCloudForUser(data.user);
            setAuthLoading(false);
            return;
          }
          if (active && data.error) {
            setAuthError(data.error);
          }
        } catch {
          // Continue to session check
        }
      }

      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const data = (await res.json()) as { ok?: boolean; user?: VeyskillUser | null };
        if (active && data.user) {
          setUser(data.user);
          await hydrateCloudForUser(data.user);
        }
      } catch {
        // Offline / local mode continues cleanly
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    bootstrapSession();
    return () => {
      active = false;
    };
  }, [hydrateCloudForUser]);

  // Real-time background Firestore, streak & ranking sync (same tab + cross-tab + focus)
  useEffect(() => {
    if (!user) return;
    let lastFocusSyncAt = Date.now();

    const runSync = async () => {
      const res = await syncUserBundleToCloud(
        getAllProgressMap(),
        getCustomCourses(),
        getEarnedCertificates().length,
        {
          focusMinutesByDay: getLocalFocusMinutesByDay(),
          activityCountsByDay: getLocalActivityCountsByDay(),
          companionPrefs: getCompanionPrefs(),
        }
      );
      if (res.streakState) setStreakState(res.streakState);
      if (res.standings) {
        setStandings({
          ...res.standings,
          myEntry: res.ranking ?? null,
        });
      }
    };

    const scheduleSync = () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      // Coalesced 5s sync for streak/notes metadata; lesson completions go directly via /api/progress/lesson
      syncTimerRef.current = setTimeout(() => {
        void runSync();
      }, 5000);
    };

    const unsubscribe = subscribeStorage(scheduleSync);

    const onCrossTabStorage = () => scheduleSync();
    const onFocusOrVisible = () => {
      if (document.visibilityState === "hidden") return;
      if (Date.now() - lastFocusSyncAt < 15000) return;
      lastFocusSyncAt = Date.now();
      void runSync();
    };

    window.addEventListener("storage", onCrossTabStorage);
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      unsubscribe();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      window.removeEventListener("storage", onCrossTabStorage);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [user]);

  const refreshAccountSync = useCallback(async () => {
    if (!user) return;
    await hydrateCloudForUser(user);
  }, [user, hydrateCloudForUser]);

  const toggleAnonymousRank = useCallback(async (nextAnonymous: boolean) => {
    setAnonymousRank(nextAnonymous);
    try {
      const res = await fetch("/api/rankings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ anonymousRank: nextAnonymous }),
      });
      if (res.ok && user) {
        await hydrateCloudForUser(user);
      }
    } catch {
      // Revert only if needed on next sync
    }
  }, [user, hydrateCloudForUser]);

  const signInWithGoogle = useCallback((customReturnTo?: string) => {
    if (typeof window === "undefined") return;
    setAuthError(null);
    setRedirecting(true);
    const returnTo =
      customReturnTo && customReturnTo.startsWith("/") && !customReturnTo.startsWith("//")
        ? customReturnTo
        : window.location.pathname || "/dashboard";
    const oauthEndpoint = new URL("/api/auth/google", window.location.origin);
    oauthEndpoint.searchParams.set("returnTo", returnTo);
    window.location.assign(oauthEndpoint.toString());
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    setUser(null);
    setStreakState(null);
    setStandings(null);
    setActiveAffiliations([]);
    setAnonymousRank(false);
    if (typeof window !== "undefined") {
      const p = window.location.pathname || "/";
      if (
        p === "/dashboard" ||
        p.startsWith("/dashboard/") ||
        p === "/create" ||
        p.startsWith("/create/") ||
        p.startsWith("/learn/") ||
        p.startsWith("/institution/") ||
        p.startsWith("/university/")
      ) {
        router.push("/login");
        router.refresh();
      }
    }
  }, [router]);

  const openAuthModal = useCallback(() => {
    if (typeof document !== "undefined") {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
    }
    setAuthError(null);
    setRedirecting(false);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && typeof prev.focus === "function") {
      setTimeout(() => prev.focus(), 0);
    }
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const container = authModalRef.current;
    const focusFirst = () => {
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      focusables[0]?.focus();
    };
    const focusTimer = setTimeout(focusFirst, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAuthModal();
        return;
      }
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (!needsOnboardingPrompt) return;
    const container = onboardingModalRef.current;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [needsOnboardingPrompt]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        cloudSyncing,
        streakState,
        standings,
        activeAffiliations,
        anonymousRank,
        authModalOpen,
        authError,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        applyAuthenticatedUser,
        refreshAccountSync,
        refreshAffiliations,
        toggleAnonymousRank,
        signOut,
      }}
    >
      {children}

      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="veyskill-auth-title"
          data-testid="auth-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAuthModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-sm p-4"
        >
          <div
            ref={authModalRef}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_32px_90px_-24px_rgba(11,18,32,0.28)] relative"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close sign in dialog"
              className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#0B1220] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 border border-indigo-200/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5] mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              Veyskill Identity
            </div>

            <h2
              id="veyskill-auth-title"
              className="text-2xl font-extrabold text-[#0B1220] tracking-tight"
            >
              Sign in or create an account
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Sync courses, timestamped notes, streaks, and verified certificates safely
              across all your devices.
            </p>

            <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#4F46E5] shrink-0" />
                <span>Automatic progress sync when you sign in</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span>Verified certificates &amp; shareable team pathways</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Encrypted, protected sign-in sessions</span>
              </div>
            </div>

            {authError && (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{authError}</span>
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={redirecting}
                onClick={() => signInWithGoogle()}
                data-testid="google-oauth-signin"
                className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.3-2.04 3.01l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.47 0-.72-.06-1.41-.19-2.08H12z"
                  />
                  <path
                    fill="#4285F4"
                    d="M12 22c2.7 0 4.96-.9 6.61-2.43l-3.3-2.56c-.91.61-2.08.98-3.31.98-2.54 0-4.7-1.72-5.47-4.03H3.12v2.64C4.76 19.86 8.12 22 12 22z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M6.53 13.96A5.9 5.9 0 0 1 6.2 12c0-.68.12-1.34.33-1.96V7.4H3.12A9.96 9.96 0 0 0 2 12c0 1.61.39 3.13 1.12 4.6l3.41-2.64z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 6.01c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3.02 14.7 2 12 2 8.12 2 4.76 4.14 3.12 7.4l3.41 2.64c.77-2.31 2.93-4.03 5.47-4.03z"
                  />
                </svg>
                {redirecting ? "Redirecting to Google..." : "Continue with Google"}
              </button>

              <Link
                href="/login"
                onClick={closeAuthModal}
                className="w-full h-10 rounded-full border border-slate-200 hover:bg-slate-50 text-[#0B1220] text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Mail className="w-3.5 h-3.5 text-[#4F46E5]" />
                <span>Sign in with Email or Create Account</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {needsOnboardingPrompt && user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="veyskill-name-prompt-title"
          data-testid="certificate-name-prompt"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4"
        >
          <form
            ref={onboardingModalRef}
            onSubmit={handleSaveConfirmedName}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_32px_90px_-24px_rgba(11,18,32,0.28)] space-y-4 animate-companion-pop"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-700">
              <Sparkles className="w-3.5 h-3.5" />
              Quick Setup
            </div>

            <div className="space-y-1">
              <h2
                id="veyskill-name-prompt-title"
                className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1220]"
              >
                {needsCertName ? "Personalize your account" : "Meet Momo & Mili"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {needsCertName
                  ? "Confirm your certificate name and choose Momo or Mili — anyone can pick either friendly study buddy."
                  : "Pick Momo or Mili as your friendly 3D study buddy. Anyone can pick either character."}
              </p>
            </div>

            {needsCertName && (
              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-cert-name-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name for Certificates
                </label>
                <input
                  id="confirm-cert-name-input"
                  type="text"
                  autoFocus
                  required
                  minLength={2}
                  maxLength={80}
                  value={namePromptValue}
                  onChange={(e) => setNamePromptValue(e.target.value)}
                  placeholder="e.g. Channu Patil"
                  className="w-full h-11 px-4 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
            )}

            <div className="space-y-2 pt-0.5">
              <span className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Select Your Buddy</span>
                <span className="text-[10.5px] font-semibold text-slate-500">
                  Or choose Off anytime
                </span>
              </span>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    {
                      id: "momo" as const,
                      legacyTestId: "boy",
                      label: "Momo",
                      sub: "Playful charm · 13 clips",
                      img: withCompanionVersion("/companions/boy/poster.webp"),
                    },
                    {
                      id: "mili" as const,
                      legacyTestId: "girl",
                      label: "Mili",
                      sub: "Sweet energy · 12 clips",
                      img: withCompanionVersion("/companions/girl/poster.webp"),
                    },
                  ] as const
                ).map((opt) => {
                  const selected =
                    (namePromptChoice ??
                      (storedChoice === "momo" ||
                      storedChoice === "mili" ||
                      storedChoice === "off"
                        ? storedChoice
                        : null)) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setNamePromptChoice(opt.id);
                        setNamePromptError(null);
                      }}
                      data-testid={`login-gender-${opt.legacyTestId}`}
                      aria-pressed={selected}
                      className={`btn-press relative rounded-2xl border-2 p-3 flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                        selected
                          ? "bg-orange-50/70 border-orange-500 ring-2 ring-orange-200"
                          : "bg-[#F9FAFB] border-slate-200 hover:border-orange-300"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={opt.img}
                        alt={`${opt.label} study buddy preview`}
                        className="h-24 w-auto object-contain"
                      />
                      <span className="text-sm font-extrabold text-[#0B1220]">
                        {opt.label}
                      </span>
                      <span className="text-[10.5px] font-semibold text-slate-500">
                        {opt.sub}
                      </span>
                      {selected && (
                        <CheckCircle2
                          className="w-4 h-4 text-orange-500 absolute top-2.5 right-2.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="block text-[11px] font-semibold text-slate-500">
                  How should they cheer &amp; flirt with you? (optional)
                </span>
                <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: "neutral" as const, label: "Neutral" },
                      { id: "female" as const, label: "She / Her" },
                      { id: "male" as const, label: "He / Him" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-testid={`onboarding-address-${g.id}`}
                      onClick={() => setNamePromptLearnerGender(g.id)}
                      className={`btn-press h-8 rounded-xl border cursor-pointer transition-colors ${
                        namePromptLearnerGender === g.id
                          ? "bg-[#0B1220] border-[#0B1220] text-white"
                          : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setNamePromptChoice("off");
                  setNamePromptError(null);
                }}
                data-testid="login-gender-unspecified"
                aria-pressed={
                  (namePromptChoice ??
                    (storedChoice === "momo" ||
                    storedChoice === "mili" ||
                    storedChoice === "off"
                      ? storedChoice
                      : null)) === "off"
                }
                className={`btn-press w-full h-9 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  (namePromptChoice ??
                    (storedChoice === "momo" ||
                    storedChoice === "mili" ||
                    storedChoice === "off"
                      ? storedChoice
                      : null)) === "off"
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                Off — Study without a companion
              </button>
            </div>

            {namePromptError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 text-center">
                {namePromptError}
              </p>
            )}

            <button
              type="submit"
              disabled={namePromptSaving}
              data-testid="save-confirmed-name-btn"
              className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {namePromptSaving ? "Saving..." : "Start With My Buddy"}
            </button>
          </form>
        </div>
      )}
    </AuthContext.Provider>
  );
}
