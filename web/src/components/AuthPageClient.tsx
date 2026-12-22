"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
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
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/account";
  return raw;
}

function computePasswordStrength(pw: string): {
  score: number;
  label: string;
  colorClass: string;
} {
  if (!pw) return { score: 0, label: "Enter 8+ characters", colorClass: "bg-slate-200" };
  let pts = 0;
  if (pw.length >= 8) pts += 1;
  if (pw.length >= 12) pts += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) pts += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) pts += 1;

  if (pts <= 1) return { score: 1, label: "Needs 8+ chars", colorClass: "bg-amber-500" };
  if (pts === 2) return { score: 2, label: "Good baseline", colorClass: "bg-indigo-500" };
  if (pts === 3) return { score: 3, label: "Strong password", colorClass: "bg-teal-500" };
  return { score: 4, label: "Excellent security", colorClass: "bg-emerald-600" };
}

export function AuthPageClient({ initialMode }: AuthPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, signInWithGoogle, applyAuthenticatedUser } = useVeyskillAuth();

  const nextPath = useMemo(() => getSafeNextPath(searchParams.get("next")), [searchParams]);

  const [mode, setMode] = useState<"signin" | "signup" | "recovery">(initialMode);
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
      setRecoveryInfo(
        `If "${cleanEmail}" was registered with Google Sign-In, click "Continue with Google" above. If registered with Email & Password, sign in to update or rotate your password anytime inside My Learning Hub.`
      );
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
      setErrorMsg("Network error connecting to Veyskill authentication service.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col vey-hero-canvas text-[#0B1220] relative overflow-x-clip">
      <Navbar />
      <div aria-hidden="true" className="vey-dot-field pointer-events-none fixed inset-x-0 top-16 h-[32rem] z-0" />

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* LEFT: CLEAN APPLE / LINEAR AUTH SURFACE */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_24px_70px_-28px_rgba(11,18,32,0.14)] space-y-6">
              {/* Top Brand & Mode Switcher */}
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
                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                    Signed in as {user.displayName}
                  </p>
                  <p className="text-sm text-[#0B1220]">
                    Active Google / Email session (<strong>{user.email}</strong>).
                  </p>
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    <Link
                      href="/account"
                      className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Open My Learning Hub</span>
                      <ArrowRight className="w-3.5 h-3.5" />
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
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B1220]">
                      {mode === "signup"
                        ? "Create your account"
                        : mode === "recovery"
                        ? "Reset or find sign-in access"
                        : "Sign in to Veyskill"}
                    </h1>
                    <p className="text-sm text-slate-600">
                      {mode === "signup"
                        ? "Keep your courses, study streak, rank, and certificates together across all devices."
                        : mode === "recovery"
                        ? "See which sign-in method your email uses or jump back in with Google."
                        : "Continue your courses, keep your streak going, and track your live rank."}
                    </p>
                  </div>

                  {/* Primary Google Cloud OAuth 2.0 Button */}
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={handleGoogleContinue}
                    data-testid="auth-page-google-btn"
                    className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-xs cursor-pointer disabled:opacity-60"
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
                      {googleLoading ? "Connecting to Google Cloud..." : "Continue with Google"}
                    </span>
                  </button>

                  <div className="relative flex items-center justify-center py-0.5">
                    <div className="border-t border-slate-200 w-full" />
                    <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                      or with email &amp; password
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
                          Full Name (Appears on Verified Credentials)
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
                            placeholder="Jordan Chen"
                            className="w-full h-11 pl-10 pr-4 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="auth-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="w-full h-11 pl-10 pr-4 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                        />
                      </div>
                    </div>

                    {mode !== "recovery" && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="auth-password"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Password
                          </label>
                          {mode === "signin" && (
                            <button
                              type="button"
                              onClick={() => {
                                setMode("recovery");
                                setErrorMsg(null);
                              }}
                              className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="auth-password"
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={mode === "signup" ? 8 : 1}
                            autoComplete={
                              mode === "signup" ? "new-password" : "current-password"
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={
                              mode === "signup"
                                ? "At least 8 characters"
                                : "Enter your password"
                            }
                            className="w-full h-11 pl-10 pr-11 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {mode === "signup" && (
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
                              Password strength: <span className="text-slate-700">{strength.label}</span>
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="auth-submit-button"
                      className="btn-press w-full h-11 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>
                        {submitting
                          ? mode === "signup"
                            ? "Creating account..."
                            : "Signing in..."
                          : mode === "signup"
                          ? "Create Veyskill Account"
                          : mode === "recovery"
                          ? "Check Account Sign-In Method"
                          : "Sign in with Email"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {mode === "recovery" && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode("signin");
                          setRecoveryInfo(null);
                          setErrorMsg(null);
                        }}
                        className="w-full text-xs font-semibold text-slate-500 hover:text-[#0B1220] cursor-pointer"
                      >
                        ← Back to Sign in
                      </button>
                    )}
                  </form>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {mode === "signup" ? "Already have an account?" : "New to Veyskill?"}{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setMode(mode === "signup" ? "signin" : "signup");
                          setErrorMsg(null);
                          setRecoveryInfo(null);
                        }}
                        className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                      >
                        {mode === "signup" ? "Sign in" : "Create an account"}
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
          </div>

          {/* RIGHT: LUMINOUS LIVE CREDENTIAL & SYNC PREVIEW */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/70 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
              <Sparkles className="w-3.5 h-3.5" />
              One Account Across Every Screen
            </div>

            <h2 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#0B1220]">
              Your learning progress,{" "}
              <span className="bg-gradient-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                synced and verified.
              </span>
            </h2>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Your lessons, notes, daily streak, student rank, and certificates stay updated in
              real time across desktop and mobile.
            </p>

            {/* Clean Sync & Verification Highlights (No pre-completion certificate preview) */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0B1220]">
                    Your Account Includes
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-[#4F46E5]">
                  Real-Time Sync
                </span>
              </div>

              <div className="space-y-3 text-sm text-slate-600">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
                  <span>
                    Set the exact <strong className="text-[#0B1220]">full name</strong> you want
                    printed on future certificates right after signing in.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                  <span>
                    Track daily study streaks, global rankings, and module assessments across all
                    devices.
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Certificates unlock only after completing every lesson and scoring &gt;= 70% on
                    assessments.
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1 text-center">
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Sync</p>
                  <p className="text-xs font-bold text-[#0B1220] mt-0.5">Firestore Live</p>
                </div>
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Auth</p>
                  <p className="text-xs font-bold text-[#0B1220] mt-0.5">OAuth + Scrypt</p>
                </div>
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/70 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">Verify</p>
                  <p className="text-xs font-bold text-[#0D9488] mt-0.5">QR + SHA-256</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
                <CheckCircle2 className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" />
                <span>Resume YouTube chapters smoothly across desktop &amp; mobile</span>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
                <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                <span>Zero ad tracking cookies — essential session tokens only</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
