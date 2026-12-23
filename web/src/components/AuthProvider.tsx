"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { X, ShieldCheck, Cloud, Sparkles, CheckCircle2, AlertCircle, Mail } from "lucide-react";
import { AuthContext, type StandingsSummary } from "@/lib/authContext";
import {
  fetchUserBundleFromCloud,
  syncUserBundleToCloud,
} from "@/lib/cloudClient";
import {
  BUDDY_VIBE_OPTIONS,
  getLocalActivityCountsByDay,
  getLocalFocusMinutesByDay,
  getUserGenderProfile,
  getUserStudyPreferences,
  setUserGenderProfile,
  setUserStudyPreferences,
  STUDY_GOAL_OPTIONS,
  triggerCompanionEvent,
  type BuddyVibeId,
  type StudyGoalId,
} from "@/lib/activity";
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
import type { StreakState, VeyskillUser } from "@/lib/types";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<VeyskillUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [streakState, setStreakState] = useState<StreakState | null>(null);
  const [standings, setStandings] = useState<StandingsSummary | null>(null);
  const [anonymousRank, setAnonymousRank] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const rev = useStorageRevision();
  const [namePromptValue, setNamePromptValue] = useState("");
  const [namePromptGender, setNamePromptGender] = useState<"boy" | "girl" | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2>(1);
  const [goalChoice, setGoalChoice] = useState<StudyGoalId>("ai-ml");
  const [vibeChoice, setVibeChoice] = useState<BuddyVibeId>("playful");
  const [dailyMinsChoice, setDailyMinsChoice] = useState<15 | 30 | 60>(30);
  const [namePromptSaving, setNamePromptSaving] = useState(false);
  const [namePromptError, setNamePromptError] = useState<string | null>(null);
  const [hydratedClient, setHydratedClient] = useState(false);

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const savedPrefs = getUserStudyPreferences();
      if (savedPrefs) {
        setGoalChoice(savedPrefs.goal);
        setVibeChoice(savedPrefs.vibe);
        setDailyMinsChoice(savedPrefs.dailyMinutes);
      }
      setHydratedClient(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // Signed-in users must pick their certificate name (if missing) AND compulsory Boy/Girl buddy profile once
  const storedGender = hydratedClient && rev >= 0 ? getUserGenderProfile() : null;
  const hasCompulsoryGender = storedGender === "boy" || storedGender === "girl";
  const needsCertName = Boolean(
    user &&
      (!user.certNameConfirmed ||
        user.needsNameConfirmation ||
        isInvalidCertificateName(user.displayName, user.email))
  );
  const needsOnboardingPrompt = Boolean(
    user && hydratedClient && (needsCertName || !hasCompulsoryGender)
  );

  const handleSaveConfirmedName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || namePromptSaving) return;

    const chosenGender =
      namePromptGender ?? (storedGender === "boy" || storedGender === "girl" ? storedGender : null);
    if (!chosenGender) {
      setNamePromptError("Please select Boy or Girl to activate your study buddy.");
      return;
    }

    if (needsCertName) {
      const cleanCheck = namePromptValue.trim().replace(/\s+/g, " ");
      if (isInvalidCertificateName(cleanCheck, user.email)) {
        setNamePromptError("Enter your real full name (not an email address or username).");
        return;
      }
    }

    // Advance from Step 1 (Buddy + Name) to Step 2 (Study Goal & Vibe) before launching!
    if (wizardStep === 1) {
      setNamePromptError(null);
      setWizardStep(2);
      return;
    }

    const goalLabel =
      STUDY_GOAL_OPTIONS.find((g) => g.id === goalChoice)?.label ?? "learning";

    // If certificate name is already confirmed on the server, save buddy + preferences instantly
    if (!needsCertName) {
      setUserStudyPreferences({
        goal: goalChoice,
        vibe: vibeChoice,
        dailyMinutes: dailyMinsChoice,
      });
      setUserGenderProfile(chosenGender);
      setNamePromptError(null);
      setWizardStep(1);
      const firstName = user.displayName?.split(" ")[0];
      const msg =
        firstName && firstName.length >= 2 && !firstName.includes("@")
          ? `Hey hi, ${firstName}! Ready for ${goalLabel}?`
          : `Hey hi! Ready for ${goalLabel}?`;
      setTimeout(() => triggerCompanionEvent("welcome", msg, { force: true }), 140);
      return;
    }

    const clean = namePromptValue.trim().replace(/\s+/g, " ");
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
      setUserStudyPreferences({
        goal: goalChoice,
        vibe: vibeChoice,
        dailyMinutes: dailyMinsChoice,
      });
      setUserGenderProfile(chosenGender);
      setUser({ ...data.user, needsNameConfirmation: false, certNameConfirmed: true });
      setNamePromptValue("");
      setWizardStep(1);
      const firstName = data.user.displayName.split(" ")[0];
      setTimeout(
        () =>
          triggerCompanionEvent(
            "welcome",
            firstName && firstName.length >= 2
              ? `Hey hi, ${firstName}! Ready for ${goalLabel}?`
              : `Hey hi! Ready for ${goalLabel}?`,
            { force: true }
          ),
        160
      );
    } catch {
      setNamePromptError("Network error while saving your details. Please try again.");
    } finally {
      setNamePromptSaving(false);
    }
  };

  const hydrateCloudForUser = useCallback(async (signedUser: VeyskillUser) => {
    setCloudSyncing(true);
    try {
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
      const existingGender = getUserGenderProfile();
      if (existingGender === "boy" || existingGender === "girl") {
        setNamePromptGender(existingGender);
      }

      const bundle = await fetchUserBundleFromCloud();
      const mergedProgress = mergeCloudProgressMap(bundle.progressMap);
      importCloudCourses(bundle.customCourses);
      setAnonymousRank(bundle.anonymousRank);

      const customCourses = getCustomCourses();
      const certCount = getEarnedCertificates().length;
      const syncRes = await syncUserBundleToCloud(mergedProgress, customCourses, certCount, {
        focusMinutesByDay: getLocalFocusMinutesByDay(),
        activityCountsByDay: getLocalActivityCountsByDay(),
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
  }, []);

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
      import("@/lib/firebase")
        .then(({ initFirebaseAnalytics }) => initFirebaseAnalytics())
        .catch(() => {});

      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const oauthErr = url.searchParams.get("auth_error");

      if (oauthErr) {
        setAuthError(
          oauthErr === "access_denied"
            ? "Google sign-in was cancelled."
            : "Google Cloud OAuth could not complete. Verify your authorized redirect URI."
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
      syncTimerRef.current = setTimeout(() => {
        void runSync();
      }, 450);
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
        : window.location.pathname || "/account";
    const oauthEndpoint = new URL("/api/auth/google", window.location.origin);
    oauthEndpoint.searchParams.set("returnTo", returnTo);
    window.location.assign(oauthEndpoint.toString());
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    setUser(null);
    setStreakState(null);
    setStandings(null);
    setAnonymousRank(false);
  }, []);

  const openAuthModal = useCallback(() => {
    setAuthError(null);
    setRedirecting(false);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        cloudSyncing,
        streakState,
        standings,
        anonymousRank,
        authModalOpen,
        authError,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        applyAuthenticatedUser,
        refreshAccountSync,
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_32px_90px_-24px_rgba(11,18,32,0.28)] relative">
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
              Sync courses, timestamped notes, concept defenses, and global SHA-256
              credentials inside Firebase Cloud storage.
            </p>

            <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#4F46E5] shrink-0" />
                <span>Automatic local-to-Firestore progress merge on login</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span>Global verifiable credentials &amp; shareable team pathways</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Signed HttpOnly sessions via Google Cloud OAuth &amp; scrypt</span>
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
            onSubmit={handleSaveConfirmedName}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_32px_90px_-24px_rgba(11,18,32,0.28)] space-y-4 animate-companion-pop"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-orange-700">
                <Sparkles className="w-3.5 h-3.5" />
                Step {wizardStep} of 2
              </div>
              <div className="flex items-center gap-1" aria-hidden="true">
                <span className={`h-1.5 rounded-full transition-all ${wizardStep === 1 ? "w-6 bg-orange-500" : "w-2 bg-slate-200"}`} />
                <span className={`h-1.5 rounded-full transition-all ${wizardStep === 2 ? "w-6 bg-orange-500" : "w-2 bg-slate-200"}`} />
              </div>
            </div>

            {wizardStep === 1 ? (
              <>
                <div className="space-y-1">
                  <h2
                    id="veyskill-name-prompt-title"
                    className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1220]"
                  >
                    {needsCertName ? "Personalize your account" : "Choose your study buddy"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {needsCertName
                      ? "Confirm your certificate name and pick Boy or Girl (required) so your animated buddy welcomes you automatically."
                      : "Pick Boy or Girl (required) to launch your matching animated study buddy on every feature."}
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
                    <span>Select Your Profile</span>
                    <span className="text-[10.5px] font-bold text-orange-600">Required</span>
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        {
                          id: "boy" as const,
                          label: "Boy",
                          sub: "15 animated clips",
                          img: "/companions/boy/poster.webp",
                        },
                        {
                          id: "girl" as const,
                          label: "Girl",
                          sub: "15 animated clips",
                          img: "/companions/girl/poster.webp",
                        },
                      ] as const
                    ).map((opt) => {
                      const selected =
                        (namePromptGender ??
                          (storedGender === "boy" || storedGender === "girl"
                            ? storedGender
                            : null)) === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setNamePromptGender(opt.id);
                            setNamePromptError(null);
                          }}
                          data-testid={`login-gender-${opt.id}`}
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
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1">
                  <h2
                    id="veyskill-name-prompt-title"
                    className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1220]"
                  >
                    Tailor your study rhythm
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Tell us what you want to learn and how lively your buddy should feel. You can
                    change this anytime in Account Settings.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">Main Goal</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STUDY_GOAL_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGoalChoice(g.id)}
                        data-testid={`wizard-goal-${g.id}`}
                        className={`btn-press px-3 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
                          goalChoice === g.id
                            ? "bg-[#0B1220] border-[#0B1220] text-white"
                            : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">Buddy Vibe</span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {BUDDY_VIBE_OPTIONS.map((vb) => (
                      <button
                        key={vb.id}
                        type="button"
                        onClick={() => setVibeChoice(vb.id)}
                        data-testid={`wizard-vibe-${vb.id}`}
                        className={`btn-press px-3.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                          vibeChoice === vb.id
                            ? "bg-orange-50/80 border-orange-500 text-[#0B1220]"
                            : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                        }`}
                      >
                        <span className="text-xs font-bold">{vb.label}</span>
                        <span className="text-[11px] text-slate-500">{vb.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700">Daily Target</span>
                  <div className="grid grid-cols-3 gap-2">
                    {([15, 30, 60] as const).map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDailyMinsChoice(mins)}
                        className={`btn-press h-9 rounded-xl border text-xs font-bold cursor-pointer ${
                          dailyMinsChoice === mins
                            ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                            : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-indigo-300"
                        }`}
                      >
                        {mins} min/day
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {namePromptError && (
              <p role="alert" className="text-xs font-semibold text-rose-600 text-center">
                {namePromptError}
              </p>
            )}

            <div className="flex items-center gap-2">
              {wizardStep === 2 && (
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="btn-press h-11 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  Back
                </button>
              )}
              <button
                type="submit"
                disabled={namePromptSaving}
                data-testid="save-confirmed-name-btn"
                className="btn-press flex-1 h-11 rounded-full bg-[#0B1220] hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {namePromptSaving
                  ? "Saving..."
                  : wizardStep === 1
                  ? "Next: Study Goal →"
                  : "Start With My Buddy"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AuthContext.Provider>
  );
}
