"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { useVeyskillAuth } from "@/lib/authContext";
import type { VeyskillUser } from "@/lib/types";

interface AuthPageClientProps {
  initialMode: "signin" | "signup";
}

function getSafeNextPath(raw?: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  if (raw === "/account") return "/dashboard?tab=settings";
  return raw;
}

function getGateContext(nextPath: string, hasExplicitNext: boolean): {
  eyebrow: string;
  subline: string;
} | null {
  if (!hasExplicitNext) return null;
  if (nextPath.startsWith("/create")) {
    return {
      eyebrow: "Course Studio locked",
      subline: "Sign in to turn any YouTube link into a structured course.",
    };
  }
  if (nextPath.startsWith("/learn/")) {
    return {
      eyebrow: "Lesson Studio locked",
      subline: "Sign in to watch lessons, pass quizzes, and save progress.",
    };
  }
  if (nextPath.startsWith("/dashboard")) {
    return {
      eyebrow: "Personal Dashboard",
      subline: "Sign in to view your streak heatmap, rankings, and certificates.",
    };
  }
  if (nextPath.startsWith("/institution/") || nextPath.startsWith("/university/")) {
    return {
      eyebrow: "Institution workspace",
      subline: "Sign in with your coordinator account to manage cohorts.",
    };
  }
  return {
    eyebrow: "Sign in required",
    subline: "Continue with Google or Email to unlock this page.",
  };
}

function computePasswordStrength(pw: string): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!pw) {
    return {
      score: 0,
      label: "8+ characters required",
      barClass: "bg-slate-200",
      textClass: "text-slate-500",
    };
  }
  let pts = 0;
  if (pw.length >= 8) pts += 1;
  if (pw.length >= 12) pts += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) pts += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) pts += 1;

  if (pts <= 1) {
    return { score: 1, label: "Weak", barClass: "bg-amber-500", textClass: "text-amber-700" };
  }
  if (pts === 2) {
    return { score: 2, label: "Fair", barClass: "bg-indigo-500", textClass: "text-indigo-700" };
  }
  if (pts === 3) {
    return { score: 3, label: "Strong", barClass: "bg-teal-500", textClass: "text-teal-700" };
  }
  return {
    score: 4,
    label: "Very strong",
    barClass: "bg-emerald-600",
    textClass: "text-emerald-700",
  };
}

const HEATMAP_PREVIEW = [
  0, 1, 2, 1, 3, 2, 1,
  1, 2, 3, 4, 2, 3, 2,
  2, 3, 4, 3, 4, 2, 1,
  1, 3, 2, 4, 4, 3, 4,
  2, 3, 4, 3, 2, 4, 3,
];

function mapOAuthError(code?: string | null): string | null {
  if (!code) return null;
  switch (code) {
    case "access_denied":
      return "Google sign-in was cancelled.";
    case "oauth_state_mismatch":
      return "Your sign-in session expired or switched local addresses. Please click Continue with Google again.";
    case "oauth_exchange_failed":
      return "Google sign-in could not be verified. Please try again or continue with email.";
    case "account_save_failed":
      return "Could not save your account right now. Please try again in a moment.";
    case "missing_oauth_client":
      return "Google sign-in is temporarily unavailable. Please continue with email.";
    default:
      return "Sign-in could not be completed. Please try again.";
  }
}

export function AuthPageClient({ initialMode }: AuthPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authError, signInWithGoogle, applyAuthenticatedUser } = useVeyskillAuth();

  const rawNext = searchParams.get("next");
  const hasExplicitNext = Boolean(rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//"));
  const nextPath = useMemo(() => getSafeNextPath(rawNext), [rawNext]);
  const gateContext = useMemo(
    () => getGateContext(nextPath, hasExplicitNext),
    [nextPath, hasExplicitNext]
  );
  const urlResetToken = (searchParams.get("resetToken") || "").trim();
  const urlAuthError = mapOAuthError(searchParams.get("auth_error"));

  const [mode, setMode] = useState<"signin" | "signup" | "recovery" | "reset">(
    urlResetToken ? "reset" : initialMode
  );
  const [resetToken, setResetToken] = useState(urlResetToken);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dismissedExternalError, setDismissedExternalError] = useState(false);
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  const visibleErrorMsg =
    errorMsg || (!dismissedExternalError ? urlAuthError || authError : null);

  useEffect(() => {
    const resetSpin = () => setGoogleLoading(false);
    window.addEventListener("pageshow", resetSpin);
    return () => window.removeEventListener("pageshow", resetSpin);
  }, []);

  const strength = useMemo(() => computePasswordStrength(password), [password]);

  const switchMode = (nextMode: "signin" | "signup" | "recovery") => {
    setMode(nextMode);
    setErrorMsg(null);
    setDismissedExternalError(true);
    setRecoveryInfo(null);
  };

  const handleGoogleContinue = () => {
    if (googleLoading) return;
    setErrorMsg(null);
    setDismissedExternalError(true);
    setGoogleLoading(true);
    signInWithGoogle(nextPath);
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setRecoveryInfo(null);

    if (mode === "recovery") {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) {
        setErrorMsg("Enter the email address connected to your account.");
        return;
      }
      setSubmitting(true);
      try {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          setErrorMsg(data.error || "Unable to send reset link right now. Please try again.");
          return;
        }
        setRecoveryInfo(
          data.message ||
            "If an account exists for that email, a password reset link has been sent."
        );
      } catch {
        setErrorMsg("Could not reach Veyskill right now. Please try again.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "reset") {
      if (!resetToken) {
        setErrorMsg("Password reset link is missing or invalid. Please request a new one.");
        return;
      }
      if (password.length < 8) {
        setErrorMsg("New password must be at least 8 characters long.");
        return;
      }
      setSubmitting(true);
      try {
        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: resetToken,
            password,
            newPassword: password,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          user?: VeyskillUser;
          message?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setErrorMsg(
            data.error || "This reset link is invalid or expired. Please request a new reset email."
          );
          return;
        }
        setPassword("");
        setResetToken("");
        if (data.user) {
          await applyAuthenticatedUser(data.user);
          router.push(nextPath);
          return;
        }
        setMode("signin");
        setRecoveryInfo(
          data.message || "Your password has been updated. Sign in with your new password."
        );
        router.replace("/login");
      } catch {
        setErrorMsg("Could not reach Veyskill right now. Please try again.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "signup"
          ? { displayName: displayName.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: VeyskillUser;
        error?: string;
      };

      if (!res.ok || !data.user) {
        setErrorMsg(data.error || "Unable to complete request. Check your details.");
        return;
      }

      await applyAuthenticatedUser(data.user);
      router.push(nextPath);
    } catch {
      setErrorMsg("Could not reach Veyskill right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const isAuthTabMode = mode === "signin" || mode === "signup";

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white text-[#0B1220] overflow-x-clip">
      {/* LEFT: DISTRACTION-FREE PORCELAIN AUTH COLUMN */}
      <div className="lg:col-span-5 xl:col-span-5 min-h-screen lg:min-h-0 flex flex-col justify-between px-5 sm:px-10 lg:px-12 py-5 sm:py-6 relative bg-white">
        {/* Minimal Brand Header */}
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]">
            <VeyskillLogo size="sm" />
          </Link>
          <Link
            href="/explore"
            className="btn-press h-8 px-3 rounded-full border border-slate-200 hover:border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:text-[#0B1220] inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Explore</span>
          </Link>
        </header>

        {/* Centered Focused Form Card */}
        <main className="w-full max-w-98 mx-auto my-5 sm:my-6 space-y-5">
          {gateContext && !user && (
            <div
              data-testid="auth-gate-banner"
              className="rounded-2xl border border-indigo-200/80 bg-linear-to-r from-indigo-50/90 to-teal-50/60 px-3.5 py-2.5 flex items-start gap-2.5"
            >
              <span className="mt-0.5 w-6 h-6 rounded-lg bg-[#4F46E5] text-white inline-flex items-center justify-center shrink-0 shadow-xs">
                <Lock className="w-3 h-3" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                  {gateContext.eyebrow}
                </p>
                <p className="text-xs text-slate-700 leading-snug mt-0.5">
                  {gateContext.subline}
                </p>
              </div>
            </div>
          )}

          {user ? (
            <div className="rounded-3xl border border-teal-200 bg-teal-50/70 p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0D9488]">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>Signed in</span>
              </div>
              <div className="space-y-1">
                <h1 className="font-display font-extrabold text-2xl tracking-tight text-[#0B1220]">
                  Welcome back, {user.displayName.split(" ")[0]}
                </h1>
                <p className="text-sm text-slate-600">
                  Active session for <strong className="text-[#0B1220]">{user.email}</strong>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  href={nextPath}
                  className="btn-press h-11 px-5 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href="/explore"
                  className="btn-press h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center"
                >
                  Browse Courses
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-tight tracking-tight text-[#0B1220]">
                  {mode === "signup"
                    ? "Create your workspace"
                    : mode === "recovery"
                    ? "Reset your password"
                    : mode === "reset"
                    ? "Set a new password"
                    : "Welcome back"}
                </h1>
                <p className="text-sm text-[#526071] leading-relaxed">
                  {mode === "signup"
                    ? "Build structured courses, keep your streak alive, and earn QR-verified certificates."
                    : mode === "recovery"
                    ? "Enter your account email to receive a secure 30-minute reset link."
                    : mode === "reset"
                    ? "Choose a strong new password of at least 8 characters."
                    : "Sign in to access your courses, dashboard, and certificates."}
                </p>
              </div>

              {/* Sliding Segmented Toggle (GPU transform) */}
              {isAuthTabMode && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="relative grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold"
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: "calc(50% - 4px)",
                      transform: mode === "signup" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
                      transition: "transform 240ms cubic-bezier(0.23, 1, 0.32, 1)",
                      boxShadow: "0 1px 3px rgba(11,18,32,0.1), 0 1px 1px rgba(11,18,32,0.04)",
                    }}
                    className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "signin"}
                    onClick={() => switchMode("signin")}
                    className={`relative z-10 h-9 rounded-lg transition-colors cursor-pointer ${
                      mode === "signin" ? "text-[#0B1220]" : "text-slate-600 hover:text-[#0B1220]"
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "signup"}
                    onClick={() => switchMode("signup")}
                    className={`relative z-10 h-9 rounded-lg transition-colors cursor-pointer ${
                      mode === "signup" ? "text-[#0B1220]" : "text-slate-600 hover:text-[#0B1220]"
                    }`}
                  >
                    Create account
                  </button>
                </div>
              )}

              {/* Primary Google OAuth Button */}
              {isAuthTabMode && (
                <>
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={handleGoogleContinue}
                    data-testid="auth-page-google-btn"
                    className="btn-press w-full h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-300/90 hover:border-slate-400 text-[#0B1220] text-sm font-semibold flex items-center justify-center gap-2.5 shadow-2xs cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {googleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#4F46E5]" aria-hidden="true" />
                    ) : (
                      <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                    )}
                    <span>
                      {googleLoading ? "Connecting to Google..." : "Continue with Google"}
                    </span>
                  </button>

                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-slate-200/90 w-full" />
                    <span className="bg-white px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                      or with email
                    </span>
                    <div className="border-t border-slate-200/90 w-full" />
                  </div>
                </>
              )}

              {visibleErrorMsg && (
                <div
                  role="alert"
                  data-testid="auth-error-alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                  <span>{visibleErrorMsg}</span>
                </div>
              )}

              {recoveryInfo && (
                <div
                  role="status"
                  className="rounded-xl border border-indigo-200 bg-indigo-50/75 px-3.5 py-3 flex items-start gap-2.5 text-xs font-medium text-indigo-950 leading-relaxed"
                >
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#4F46E5]" aria-hidden="true" />
                  <span>{recoveryInfo}</span>
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Full name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Name printed on certificates"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#0B1220] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#4F46E5] focus:ring-4 focus:ring-indigo-500/10 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {mode !== "reset" && (
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Email address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#0B1220] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#4F46E5] focus:ring-4 focus:ring-indigo-500/10 transition-colors"
                      />
                    </div>
                  </div>
                )}

                {mode !== "recovery" && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        {mode === "reset" ? "New password" : "Password"}
                      </label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          data-testid="auth-forgot-password-btn"
                          onClick={() => switchMode("recovery")}
                          className="text-xs font-semibold text-[#4F46E5] hover:text-indigo-700 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={mode === "signup" || mode === "reset" ? 8 : 1}
                        autoComplete={
                          mode === "signup" || mode === "reset"
                            ? "new-password"
                            : "current-password"
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === "signup" || mode === "reset"
                            ? "At least 8 characters"
                            : "Enter your password"
                        }
                        className="w-full h-12 pl-10 pr-11 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#0B1220] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#4F46E5] focus:ring-4 focus:ring-indigo-500/10 transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {(mode === "signup" || mode === "reset") && (
                      <div className="mt-2.5 space-y-1.5">
                        <div className="grid grid-cols-4 gap-1.5">
                          {[1, 2, 3, 4].map((step) => (
                            <span
                              key={step}
                              className={`h-1 rounded-full transition-colors duration-200 ${
                                strength.score >= step ? strength.barClass : "bg-slate-200"
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span className="text-slate-500">Password strength</span>
                          <span className={strength.textClass}>{strength.label}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="auth-submit-button"
                  className="group btn-press w-full h-12 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {submitting
                      ? mode === "signup"
                        ? "Creating workspace..."
                        : mode === "recovery"
                        ? "Sending reset link..."
                        : mode === "reset"
                        ? "Updating password..."
                        : "Signing in..."
                      : mode === "signup"
                      ? "Create account"
                      : mode === "recovery"
                      ? "Send reset link"
                      : mode === "reset"
                      ? "Save new password"
                      : "Sign in"}
                  </span>
                  {!submitting && (
                    <ArrowRight
                      className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {(mode === "recovery" || mode === "reset") && (
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className="w-full h-9 text-xs font-semibold text-slate-600 hover:text-[#0B1220] cursor-pointer"
                  >
                    ← Back to sign in
                  </button>
                )}
              </form>

              {/* Mobile Compact Trust Ribbon (< lg only) */}
              <div className="lg:hidden grid grid-cols-3 gap-2 pt-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 text-center">
                  <Flame className="w-3.5 h-3.5 text-orange-500 mx-auto" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#0B1220] mt-1">Streaks</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 text-center">
                  <Sparkles className="w-3.5 h-3.5 text-[#4F46E5] mx-auto" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#0B1220] mt-1">Studio</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 text-center">
                  <QrCode className="w-3.5 h-3.5 text-[#0D9488] mx-auto" aria-hidden="true" />
                  <p className="text-xs font-bold text-[#0B1220] mt-1">QR Certs</p>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Minimal Single-Row Legal Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 border-t border-slate-100 pt-4">
          <span>© 2026 Veyskill</span>
          <nav aria-label="Legal links" className="flex items-center gap-3.5">
            <Link href="/terms" className="hover:text-[#0B1220] transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#0B1220] transition-colors">
              Privacy
            </Link>
            <Link href="/cookies" className="hover:text-[#0B1220] transition-colors">
              Cookies
            </Link>
          </nav>
        </footer>
      </div>

      {/* RIGHT: DEEP OBSIDIAN LIVING WORKSPACE STAGE (DESKTOP >= lg) */}
      <aside
        aria-label="Veyskill workspace preview"
        className="hidden lg:flex lg:col-span-7 relative flex-col justify-between px-10 xl:px-14 py-8 xl:py-10 bg-[#070B14] text-white overflow-hidden border-l border-white/10"
      >
        {/* Subtle Architectural Dot Grid & Animated Aurora */}
        <div aria-hidden="true" className="vey-auth-dot-grid pointer-events-none absolute inset-0 opacity-70" />
        <div
          aria-hidden="true"
          style={{ width: 460, height: 460, filter: "blur(90px)" }}
          className="vey-auth-aurora pointer-events-none absolute -top-32 -right-28 rounded-full bg-indigo-500/30"
        />
        <div
          aria-hidden="true"
          style={{ width: 420, height: 420, filter: "blur(90px)" }}
          className="vey-auth-aurora pointer-events-none absolute -bottom-36 -left-24 rounded-full bg-teal-400/20"
        />
        <div
          aria-hidden="true"
          style={{ top: "45%", left: "38%", filter: "blur(80px)" }}
          className="pointer-events-none absolute h-56 w-56 rounded-full bg-orange-400/15"
        />

        {/* Top Headline */}
        <div className="relative max-w-xl space-y-3.5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/8 border border-white/12 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-indigo-200 backdrop-blur-md">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
            <span>Structured Learning Workspace</span>
          </span>

          <h2 className="font-display font-extrabold text-3xl xl:text-4xl leading-tight tracking-tight text-white">
            Stop passively watching.{" "}
            <span className="bg-linear-to-r from-indigo-300 via-teal-300 to-orange-300 bg-clip-text text-transparent">
              Build proof that compounds.
            </span>
          </h2>

          <p className="text-sm text-slate-300 leading-relaxed max-w-lg">
            One account unlocks the Course Studio, timestamped lessons, orange streak tracking,
            and QR-verified certificates across every device.
          </p>
        </div>

        {/* Bento Product Preview Collage (Clearly Labeled Preview Tiles — Zero Fake People) */}
        <div className="relative grid grid-cols-12 gap-3.5 my-5 max-w-2xl">
          {/* Card 1: Daily Orange Momentum */}
          <div className="vey-auth-float-a col-span-7 rounded-3xl bg-white/6 border border-white/12 backdrop-blur-xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                <Flame className="w-4 h-4 fill-orange-400 text-orange-400" aria-hidden="true" />
                <span>Consistency Heatmap</span>
              </span>
              <span className="rounded-full bg-orange-500/20 border border-orange-400/25 px-2 py-0.5 text-xs font-bold text-orange-200">
                Preview
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
              {HEATMAP_PREVIEW.map((lvl, idx) => (
                <span
                  key={idx}
                  style={
                    lvl === 4
                      ? { boxShadow: "0 0 12px -2px rgba(249,115,22,0.7)" }
                      : undefined
                  }
                  className={`aspect-square rounded-md ${
                    lvl === 0
                      ? "bg-white/10"
                      : lvl === 1
                      ? "bg-orange-200/40"
                      : lvl === 2
                      ? "bg-orange-300/65"
                      : lvl === 3
                      ? "bg-orange-400/85"
                      : "bg-orange-500"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-300 pt-1 border-t border-white/10">
              <span>Orange intensity tracks real study days</span>
              <span className="font-semibold text-teal-300">Daily</span>
            </div>
          </div>

          {/* Card 2: QR Credential Seal Preview */}
          <div className="vey-auth-float-b col-span-5 rounded-3xl bg-linear-to-br from-indigo-500/20 via-white/6 to-teal-500/15 border border-white/14 backdrop-blur-xl p-5 shadow-2xl flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-2xl bg-white/10 border border-white/15 inline-flex items-center justify-center">
                <Award className="w-4.5 h-4.5 text-teal-300" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-teal-400/15 border border-teal-300/30 px-2.5 py-0.5 text-xs font-bold text-teal-200">
                Sample
              </span>
            </div>

            {/* Miniature Apple-Wallet-style Credential Card */}
            <div className="rounded-2xl bg-white/7 border border-white/15 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-1.5 flex-1">
                  <span className="block h-1.5 w-16 rounded-full bg-teal-300/60" />
                  <span className="block h-2 w-full rounded-full bg-white/25" />
                  <span className="block h-1.5 w-2/3 rounded-full bg-white/15" />
                </div>
                <span className="w-10 h-10 rounded-lg bg-white/95 p-1 inline-flex items-center justify-center shrink-0">
                  <QrCode className="w-7 h-7 text-[#0B1220]" aria-hidden="true" />
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs font-semibold">
                <span className="text-slate-300">Pass 70%+</span>
                <span className="text-teal-300">SHA-256</span>
              </div>
            </div>

            <div className="space-y-1">
              <p className="font-display font-bold text-sm leading-snug text-white">
                QR-Verified Certificate
              </p>
              <p className="text-xs text-slate-300 leading-relaxed">
                Public scannable link ready for LinkedIn and resumes.
              </p>
            </div>
          </div>

          {/* Card 3: Structured Syllabus Flow Bar */}
          <div className="col-span-12 rounded-2xl bg-white/5 border border-white/11 backdrop-blur-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-teal-400/20 border border-teal-300/25 inline-flex items-center justify-center shrink-0">
                <Play className="w-4 h-4 fill-teal-300 text-teal-300" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  Playlist → Modules → Checks → Certificate
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Distraction-free studio with notes and AI study Q&amp;A
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 text-xs font-semibold">
              <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
                Notes
              </span>
              <span className="px-2.5 py-1 rounded-full bg-indigo-500/25 border border-indigo-400/30 text-indigo-100">
                Quizzes
              </span>
              <span className="px-2.5 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-100">
                Verified
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Minimal Trust Strip (Zero Technical / Vendor Names) */}
        <div className="relative grid grid-cols-3 gap-3 max-w-2xl">
          <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Sync
            </p>
            <p className="text-xs font-bold text-white mt-0.5">Cross-Device</p>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Security
            </p>
            <p className="text-xs font-bold text-white mt-0.5">Protected Sessions</p>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Privacy
            </p>
            <p className="text-xs font-bold text-teal-300 mt-0.5">No Ad Tracking</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
