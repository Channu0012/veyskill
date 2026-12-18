"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { signInWithPopup, signOut as firebaseSignOut } from "firebase/auth";
import { X, ShieldCheck, Cloud, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";
import { getFirebaseAuth, getGoogleAuthProvider, initFirebaseAnalytics } from "@/lib/firebase";
import {
  fetchUserCoursesFromCloud,
  fetchUserProgressFromCloud,
  syncUserCourseToCloud,
  syncUserProgressToCloud,
} from "@/lib/cloudClient";
import {
  getAllProgressMap,
  getCustomCourses,
  getLearnerName,
  importCloudCourses,
  mergeCloudProgressMap,
  setLearnerName,
  subscribeStorage,
} from "@/lib/storage";
import type { VeyskillUser } from "@/lib/types";

interface AuthContextValue {
  user: VeyskillUser | null;
  authLoading: boolean;
  cloudSyncing: boolean;
  authModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  startGoogleOAuthRedirect: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useVeyskillAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      authLoading: false,
      cloudSyncing: false,
      authModalOpen: false,
      authError: null,
      openAuthModal: () => {},
      closeAuthModal: () => {},
      signInWithGoogle: async () => {},
      startGoogleOAuthRedirect: () => {},
      signOut: async () => {},
    };
  }
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<VeyskillUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hydrateCloudForUser = useCallback(async (signedUser: VeyskillUser) => {
    setCloudSyncing(true);
    try {
      const currentName = getLearnerName();
      if (currentName === "Open Scholar" && signedUser.displayName) {
        setLearnerName(signedUser.displayName);
      }

      const [cloudProgress, cloudCourses] = await Promise.all([
        fetchUserProgressFromCloud(signedUser.uid),
        fetchUserCoursesFromCloud(signedUser.uid),
      ]);

      const mergedProgress = mergeCloudProgressMap(cloudProgress);
      importCloudCourses(cloudCourses);

      // Push any local-only progress/custom courses up to Firestore cleanly
      const customCourses = getCustomCourses();
      await Promise.allSettled([
        ...Object.entries(mergedProgress).map(([slug, prog]) =>
          syncUserProgressToCloud(signedUser.uid, slug, prog)
        ),
        ...customCourses.map((course) => syncUserCourseToCloud(signedUser.uid, course)),
      ]);
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      initFirebaseAnalytics().catch(() => {});

      // Handle Google OAuth code if redirected to registered root redirect URI (e.g. https://www.veyskill.in/)
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const oauthErr = url.searchParams.get("auth_error");

      if (oauthErr) {
        setAuthError(
          oauthErr === "access_denied"
            ? "Google sign-in was cancelled."
            : "Google OAuth callback requires the active redirect URI to be authorized for this host."
        );
        url.searchParams.delete("auth_error");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }

      if (code && state) {
        try {
          const callbackRes = await fetch("/api/auth/google/callback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code,
              state,
              redirectUri: `${window.location.origin}/`,
            }),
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
          // Continue to standard session check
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
        // Offline / local mode continues smoothly
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    bootstrapSession();
    return () => {
      active = false;
    };
  }, [hydrateCloudForUser]);

  // Real-time background Firestore push whenever learner progress or created courses change
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    return subscribeStorage(() => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        const progressMap = getAllProgressMap();
        const customCourses = getCustomCourses();
        void Promise.allSettled([
          ...Object.entries(progressMap).map(([slug, prog]) =>
            syncUserProgressToCloud(uid, slug, prog)
          ),
          ...customCourses.map((course) => syncUserCourseToCloud(uid, course)),
        ]);
      }, 650);
    });
  }, [user]);

  const startGoogleOAuthRedirect = useCallback(() => {
    if (typeof window === "undefined") return;
    const returnTo = window.location.pathname || "/";
    const oauthEndpoint = new URL("/api/auth/google", window.location.origin);
    oauthEndpoint.searchParams.set("returnTo", returnTo);
    window.location.assign(oauthEndpoint.toString());
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    const auth = getFirebaseAuth();

    if (!auth) {
      startGoogleOAuthRedirect();
      return;
    }

    try {
      const cred = await signInWithPopup(auth, getGoogleAuthProvider());
      const idToken = await cred.user.getIdToken();
      const sessionRes = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const data = (await sessionRes.json()) as {
        ok?: boolean;
        user?: VeyskillUser;
        error?: string;
      };
      if (!sessionRes.ok || !data.user) {
        throw new Error(data.error || "Session verification failed.");
      }

      setUser(data.user);
      setAuthModalOpen(false);
      await hydrateCloudForUser(data.user);
    } catch (err) {
      const code = (err as { code?: string })?.code || "";
      const message = err instanceof Error ? err.message : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError("Google sign-in popup was closed before completing.");
      } else if (
        code === "auth/configuration-not-found" ||
        code === "auth/operation-not-allowed"
      ) {
        if (
          typeof window !== "undefined" &&
          (window.location.hostname === "www.veyskill.in" ||
            window.location.hostname === "veyskill.in")
        ) {
          startGoogleOAuthRedirect();
          return;
        }
        setAuthError(
          "Firebase Google sign-in requires Google provider activation on veyskill-app, or Continue with direct Google OAuth on www.veyskill.in."
        );
      } else {
        setAuthError(
          message || "Could not complete Google authentication. Please try again."
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, [hydrateCloudForUser, startGoogleOAuthRedirect]);

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    try {
      if (auth) await firebaseSignOut(auth);
    } catch {
      // Ignore Firebase signOut error
    }
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    setUser(null);
  }, []);

  const openAuthModal = useCallback(() => {
    setAuthError(null);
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
        authModalOpen,
        authError,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        startGoogleOAuthRedirect,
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
              Sync your mastery across devices
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Sign in with Google to persist courses, timestamped notes, concept defenses, and
              global SHA-256 credentials inside Cloud Firestore.
            </p>

            <div className="mt-4 space-y-2 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#4F46E5] shrink-0" />
                <span>Automatic local-to-cloud progress merge on first login</span>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0D9488] shrink-0" />
                <span>Global verifiable credentials & shareable team pathways</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>HttpOnly signed session cookie with CSRF state validation</span>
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
                disabled={signingIn}
                onClick={signInWithGoogle}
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
                {signingIn ? "Connecting Google Account..." : "Continue with Google"}
              </button>

              <button
                type="button"
                onClick={startGoogleOAuthRedirect}
                className="w-full h-10 rounded-full border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Use Direct Google OAuth Redirect
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}
