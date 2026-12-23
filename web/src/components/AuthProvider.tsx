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
  getLocalActivityCountsByDay,
  getLocalFocusMinutesByDay,
  getUserGenderProfile,
  setUserGenderProfile,
  type UserGenderProfile,
} from "@/lib/activity";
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
  const [namePromptValue, setNamePromptValue] = useState("");
  const [namePromptGender, setNamePromptGender] = useState<UserGenderProfile>("unspecified");
  const [namePromptSaving, setNamePromptSaving] = useState(false);
  const [namePromptError, setNamePromptError] = useState<string | null>(null);
  const [dismissedUid, setDismissedUid] = useState<string | null>(null);

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Ask every signed-in user once to confirm/customize the exact name they want on certificates
  const isDismissedInSession = Boolean(
    user &&
      (dismissedUid === user.uid ||
        (typeof window !== "undefined" &&
          window.sessionStorage?.getItem(`veyskill_name_prompt_dismissed_${user.uid}`) === "1"))
  );

  const needsNamePrompt = Boolean(
    user &&
      !isDismissedInSession &&
      (!user.certNameConfirmed ||
        user.needsNameConfirmation ||
        isInvalidCertificateName(user.displayName, user.email))
  );

  const handleDismissNamePrompt = () => {
    if (!user) return;
    try {
      window.sessionStorage?.setItem(`veyskill_name_prompt_dismissed_${user.uid}`, "1");
    } catch {
      // Ignore storage quota errors
    }
    setDismissedUid(user.uid);
  };

  const handleSaveConfirmedName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || namePromptSaving) return;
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
      setUserGenderProfile(namePromptGender);
      setUser({ ...data.user, needsNameConfirmation: false, certNameConfirmed: true });
      setNamePromptValue("");
      try {
        window.sessionStorage?.removeItem(`veyskill_name_prompt_dismissed_${user.uid}`);
      } catch {
        // Ignore
      }
    } catch {
      setNamePromptError("Network error while saving your name. Please try again.");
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
      if (existingGender) setNamePromptGender(existingGender);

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

      {needsNamePrompt && user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="veyskill-name-prompt-title"
          data-testid="certificate-name-prompt"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleSaveConfirmedName}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_32px_90px_-24px_rgba(11,18,32,0.28)] space-y-4"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0D9488]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Certificate Name
            </div>
            <div className="space-y-1">
              <h2
                id="veyskill-name-prompt-title"
                className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1220]"
              >
                Choose your certificate name
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Enter the exact name you want printed on future Veyskill certificates after you
                complete a course. You can edit it anytime in Account Settings.
              </p>
            </div>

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
              {namePromptError && (
                <p role="alert" className="text-xs font-semibold text-rose-600">
                  {namePromptError}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-1">
              <span className="block text-xs font-semibold text-slate-700">
                Your Profile (Optional Study Buddy)
              </span>
              <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                {(
                  [
                    { id: "boy" as const, label: "Boy" },
                    { id: "girl" as const, label: "Girl" },
                    { id: "unspecified" as const, label: "Off" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNamePromptGender(opt.id)}
                    data-testid={`login-gender-${opt.id}`}
                    className={`h-9 rounded-xl border cursor-pointer transition-colors ${
                      namePromptGender === opt.id
                        ? "bg-[#0B1220] border-[#0B1220] text-white"
                        : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Shows the opposite animated buddy bottom-left (Boy → Girl, Girl → Boy) with calm
                2-min greetings &amp; 5-min water reminders.
              </p>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={namePromptSaving}
                data-testid="save-confirmed-name-btn"
                className="btn-press flex-1 h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {namePromptSaving ? "Saving..." : "Save Certificate Name"}
              </button>
              <button
                type="button"
                onClick={handleDismissNamePrompt}
                className="h-11 px-4 rounded-full border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Later
              </button>
            </div>
          </form>
        </div>
      )}
    </AuthContext.Provider>
  );
}
