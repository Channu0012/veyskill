"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  HelpCircle,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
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

function computePasswordStrength(pw: string): {
  score: number;
  label: string;
  colorClass: string;
} {
  if (!pw) return { score: 0, label: "Use 8+ characters", colorClass: "bg-slate-200" };
  let pts = 0;
  if (pw.length >= 8) pts += 1;
  if (pw.length >= 12) pts += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) pts += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) pts += 1;

  if (pts <= 1) return { score: 1, label: "Needs 8+ chars", colorClass: "bg-amber-500" };
  if (pts === 2) return { score: 2, label: "Good baseline", colorClass: "bg-indigo-500" };
  if (pts === 3) return { score: 3, label: "Strong password", colorClass: "bg-teal-500" };
  return { score: 4, label: "Very strong", colorClass: "bg-emerald-600" };
}

const PREVIEW_HEAT_CELLS = [
  0, 1, 2, 1, 3, 2, 0,
  1, 2, 3, 4, 2, 1, 2,
  2, 3, 4, 3, 4, 2, 1,
  1, 2, 2, 3, 4, 4, 3,
];

export function AuthPageClient({ initialMode }: AuthPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signInWithGoogle, applyAuthenticatedUser } = useVeyskillAuth();

  const nextPath = useMemo(() => getSafeNextPath(searchParams.get("next")), [searchParams]);
  const urlResetToken = (searchParams.get("resetToken") || "").trim();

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
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  const strength = useMemo(() => computePasswordStrength(password), [password]);

  const handleGoogleContinue = () => {
    setErrorMsg(null);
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

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="flex-1 flex items-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8 vey-hero-canvas relative overflow-hidden">
        <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />

        <div className="relative w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 rounded-4xl overflow-hidden border border-slate-200/90 shadow-[0_32px_90px_-28px_rgba(11,18,32,0.18)] bg-white">
          {/* LEFT: CLEAN APPLE / LINEAR SIGN-IN FORM */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <VeyskillLogo size="sm" />
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="inline-flex rounded-full bg-slate-100 p-1 text-xs font-semibold"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  onClick={() => {
                    setMode("signin");
                    setErrorMsg(null);
                    setRecoveryInfo(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-full transition-colors cursor-pointer ${
                    mode === "signin"
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  onClick={() => {
                    setMode("signup");
                    setErrorMsg(null);
                    setRecoveryInfo(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-full transition-colors cursor-pointer ${
                    mode === "signup"
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  Create account
                </button>
              </div>
            </div>

            {user ? (
              <div className="rounded-3xl border border-teal-200 bg-teal-50/70 p-6 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                  Signed in as {user.displayName}
                </p>
                <p className="text-sm text-[#0B1220]">
                  Active session for <strong>{user.email}</strong>.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <Link
                    href="/dashboard"
                    className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Open Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/explore"
                    className="h-10 px-4 rounded-full border border-slate-300 bg-white text-xs font-semibold text-[#0B1220] inline-flex items-center"
                  >
                    Browse Courses
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="font-display font-extrabold text-2xl sm:text-[2rem] leading-[1.1] tracking-[-0.03em] text-[#0B1220]">
                    {mode === "signup"
                      ? "Start learning with focus"
                      : mode === "recovery"
                      ? "Reset your password"
                      : mode === "reset"
                      ? "Choose a new password"
                      : "Welcome back"}
                  </h1>
                  <p className="text-sm text-[#526071]">
                    {mode === "signup"
                      ? "Keep your courses, daily streak, notes, and verified certificates together."
                      : mode === "recovery"
                      ? "Enter your account email and we will send a secure 30-minute reset link."
                      : mode === "reset"
                      ? "Set a strong new password of at least 8 characters for your account."
                      : "Pick up right where you left off across every screen."}
                  </p>
                </div>

                {/* Primary Google Sign-In Button */}
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={handleGoogleContinue}
                  data-testid="auth-page-google-btn"
                  className="btn-press w-full h-11 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-[#0B1220] text-sm font-semibold flex items-center justify-center gap-2.5 shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>
                    {googleLoading ? "Continuing with Google..." : "Continue with Google"}
                  </span>
                </button>

                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">
                    or continue with email
                  </span>
                  <div className="border-t border-slate-200 w-full" />
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    data-testid="auth-error-alert"
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {recoveryInfo && (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 flex items-start gap-2.5 text-xs text-indigo-950 leading-relaxed">
                    <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#4F46E5]" />
                    <span>{recoveryInfo}</span>
                  </div>
                )}

                <form onSubmit={handleFormSubmit} className="space-y-3.5">
                  {mode === "signup" && (
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Full name
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-fullname"
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full h-11 pl-10 pr-4 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5] transition-colors"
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
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 pl-10 pr-4 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm placeholder:text-slate-500 focus:bg-white focus:outline-none focus:border-[#4F46E5] transition-colors"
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
                            onClick={() => {
                              setMode("recovery");
                              setErrorMsg(null);
                              setRecoveryInfo(null);
                            }}
                            className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                          >
                            Forgot?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                              ? "8+ characters"
                              : "Enter your password"
                          }
                          className="w-full h-11 pl-10 pr-11 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm placeholder:text-slate-500 focus:bg-white focus:outline-none focus:border-[#4F46E5] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>

                      {(mode === "signup" || mode === "reset") && (
                        <div className="mt-2 space-y-1">
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((step) => (
                              <span
                                key={step}
                                className={`h-1 rounded-full transition-colors ${
                                  strength.score >= step
                                    ? strength.colorClass
                                    : "bg-slate-200"
                                }`}
                              />
                            ))}
                          </div>
                          <p className="text-[11px] font-medium text-slate-500">
                            Strength: <span className="text-slate-700">{strength.label}</span>
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    data-testid="auth-submit-button"
                    className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {submitting
                        ? mode === "signup"
                          ? "Creating account..."
                          : mode === "recovery"
                          ? "Sending reset link..."
                          : mode === "reset"
                          ? "Updating password..."
                          : "Signing in..."
                        : mode === "signup"
                        ? "Create account"
                        : mode === "recovery"
                        ? "Send password reset link"
                        : mode === "reset"
                        ? "Save new password"
                        : "Sign in"}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {(mode === "recovery" || mode === "reset") && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("signin");
                        setRecoveryInfo(null);
                        setErrorMsg(null);
                      }}
                      className="w-full text-xs font-semibold text-slate-600 hover:text-[#0B1220] cursor-pointer"
                    >
                      ← Back to sign in
                    </button>
                  )}
                </form>

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {mode === "signup" ? "Already have an account?" : "New here?"}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setMode(mode === "signup" ? "signin" : "signup");
                        setErrorMsg(null);
                        setRecoveryInfo(null);
                      }}
                      className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                    >
                      {mode === "signup" ? "Sign in" : "Create account"}
                    </button>
                  </span>
                  <span>
                    <Link href="/terms" className="hover:text-[#0B1220]">
                      Terms
                    </Link>{" "}
                    ·{" "}
                    <Link href="/privacy" className="hover:text-[#0B1220]">
                      Privacy
                    </Link>
                  </span>
                </div>
              </>
            )}
          </div>

          {/* RIGHT: OBSIDIAN PRODUCT STAGE (ZERO VENDOR OR STACK NAMES) */}
          <div className="lg:col-span-6 relative bg-[#0B1220] text-white p-8 sm:p-10 lg:p-12 flex flex-col justify-between gap-8 overflow-hidden">
            {/* Subtle Architectural Radial Sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-teal-500/20 blur-3xl"
            />

            <div className="relative space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-200">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Private Learning Workspace</span>
              </span>
              <h2 className="font-display font-extrabold text-2xl sm:text-[2rem] leading-[1.12] tracking-[-0.025em]">
                Turn daily watching into{" "}
                <span className="bg-linear-to-r from-indigo-300 via-teal-300 to-orange-300 bg-clip-text text-transparent">
                  measurable mastery.
                </span>
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                Every course, note, streak square, and verified certificate stays organized in
                one calm space across your devices.
              </p>
            </div>

            {/* Minimal Coded Product Preview Card */}
            <div className="relative rounded-3xl bg-white/6 border border-white/12 backdrop-blur-md p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Flame className="w-4 h-4 fill-orange-400 text-orange-400" aria-hidden="true" />
                  <span>Daily Momentum</span>
                </span>
                <span className="text-[11px] font-semibold text-teal-300">
                  Live Workspace
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
                {PREVIEW_HEAT_CELLS.map((lvl, idx) => (
                  <span
                    key={idx}
                    className={`aspect-square rounded-[5px] ${
                      lvl === 0
                        ? "bg-white/10"
                        : lvl === 1
                        ? "bg-orange-200/45"
                        : lvl === 2
                        ? "bg-orange-300/70"
                        : lvl === 3
                        ? "bg-orange-500/85"
                        : "bg-orange-500"
                    }`}
                  />
                ))}
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2 text-xs text-slate-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />
                  <span>Resume any module right where you stopped</span>
                </div>
                <div className="flex items-center gap-2">
                  <Award className="w-3.5 h-3.5 text-indigo-300 shrink-0" aria-hidden="true" />
                  <span>Unlock QR-verified certificates after passing checks</span>
                </div>
              </div>
            </div>

            {/* Neutral, Non-Technical Trust Strip */}
            <div className="relative grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-white/6 border border-white/10 py-2.5 px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Sync
                </p>
                <p className="text-xs font-bold text-white mt-0.5">Instant</p>
              </div>
              <div className="rounded-2xl bg-white/6 border border-white/10 py-2.5 px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Access
                </p>
                <p className="text-xs font-bold text-white mt-0.5">Protected</p>
              </div>
              <div className="rounded-2xl bg-white/6 border border-white/10 py-2.5 px-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Privacy
                </p>
                <p className="text-xs font-bold text-teal-300 mt-0.5">No Ad Track</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}