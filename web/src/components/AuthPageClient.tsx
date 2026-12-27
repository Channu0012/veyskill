"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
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

function getGateContext(nextPath: string, hasExplicitNext: boolean): string | null {
  if (!hasExplicitNext) return null;
  if (nextPath.startsWith("/create")) return "Sign in to open Course Studio";
  if (nextPath.startsWith("/learn/")) return "Sign in to enter this lesson";
  if (nextPath.startsWith("/dashboard")) return "Sign in to open your dashboard";
  if (nextPath.startsWith("/institution/") || nextPath.startsWith("/university/")) {
    return "Sign in to open your institution workspace";
  }
  return "Sign in required to continue";
}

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

function computePasswordStrength(pw: string): {
  score: number;
  label: string;
  barClass: string;
  textClass: string;
} {
  if (!pw) {
    return {
      score: 0,
      label: "8+ characters",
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

export function AuthPageClient({ initialMode }: AuthPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, authError, signInWithGoogle, applyAuthenticatedUser } = useVeyskillAuth();

  const rawNext = searchParams.get("next");
  const hasExplicitNext = Boolean(rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//"));
  const nextPath = useMemo(() => getSafeNextPath(rawNext), [rawNext]);
  const gateLabel = useMemo(
    () => getGateContext(nextPath, hasExplicitNext),
    [nextPath, hasExplicitNext]
  );
  const urlResetToken = (searchParams.get("resetToken") || "").trim();
  const urlAuthError = mapOAuthError(searchParams.get("auth_error"));

  const [mode, setMode] = useState<"signin" | "signup" | "recovery" | "reset">(
    urlResetToken ? "reset" : initialMode
  );
  const [flipTick, setFlipTick] = useState(0);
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

  // Subtle GPU 3D tilt (desktop pointer only, disabled on touch & reduced motion)
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; active: boolean }>({
    rx: 0,
    ry: 0,
    active: false,
  });

  const visibleErrorMsg =
    errorMsg || (!dismissedExternalError ? urlAuthError || authError : null);

  useEffect(() => {
    const resetSpin = () => setGoogleLoading(false);
    window.addEventListener("pageshow", resetSpin);
    return () => window.removeEventListener("pageshow", resetSpin);
  }, []);

  const strength = useMemo(() => computePasswordStrength(password), [password]);

  const switchMode = (nextMode: "signin" | "signup" | "recovery") => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setFlipTick((t) => t + 1);
    setErrorMsg(null);
    setDismissedExternalError(true);
    setRecoveryInfo(null);
  };

  const handleCardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({
      rx: Number((-py * 4.2).toFixed(2)),
      ry: Number((px * 4.2).toFixed(2)),
      active: true,
    });
  };

  const handleCardPointerLeave = () => {
    setTilt({ rx: 0, ry: 0, active: false });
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
    setDismissedExternalError(true);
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
    <div className="min-h-screen flex flex-col justify-between relative overflow-hidden bg-linear-to-b from-slate-50 via-white to-slate-50 text-[#0B1220]">
      {/* Subtle 3D Studio Backdrop — Zero Extra Cards or Text Clutter */}
      <div
        aria-hidden="true"
        className="vey-auth-dot-grid pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        style={{
          width: 480,
          height: 480,
          top: "-180px",
          left: "-120px",
          filter: "blur(95px)",
        }}
        className="vey-auth-aurora pointer-events-none absolute rounded-full bg-indigo-400/20"
      />
      <div
        aria-hidden="true"
        style={{
          width: 440,
          height: 440,
          bottom: "-160px",
          right: "-100px",
          filter: "blur(95px)",
        }}
        className="vey-auth-aurora pointer-events-none absolute rounded-full bg-teal-400/20"
      />

      {/* Sculpted Minimal 3D Orbiting Rings & Floating Glass Cube */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:flex absolute inset-0 items-center justify-center overflow-hidden"
      >
        <div
          style={{ width: 610, height: 610 }}
          className="vey-auth-orbit-a absolute rounded-full border border-indigo-400/20"
        >
          <span
            style={{ top: -5, left: "50%", boxShadow: "0 0 18px 2px rgba(79,70,229,0.45)" }}
            className="absolute w-2.5 h-2.5 -translate-x-1/2 rounded-full bg-[#4F46E5]"
          />
        </div>
        <div
          style={{ width: 520, height: 520 }}
          className="vey-auth-orbit-b absolute rounded-full border border-dashed border-teal-500/25"
        >
          <span
            style={{ bottom: -5, left: "50%", boxShadow: "0 0 18px 2px rgba(13,148,136,0.45)" }}
            className="absolute w-2.5 h-2.5 -translate-x-1/2 rounded-full bg-[#0D9488]"
          />
        </div>
        <div
          style={{
            top: "18%",
            right: "14%",
            width: 44,
            height: 44,
            boxShadow:
              "0 20px 36px -12px rgba(79,70,229,0.22), inset 0 1px 1px rgba(255,255,255,0.9)",
          }}
          className="vey-auth-cube-float absolute rounded-xl bg-linear-to-br from-white/90 to-indigo-100/70 border border-indigo-200/70 backdrop-blur-md"
        />
        <div
          style={{
            bottom: "20%",
            left: "13%",
            width: 34,
            height: 34,
            boxShadow:
              "0 18px 30px -10px rgba(13,148,136,0.22), inset 0 1px 1px rgba(255,255,255,0.9)",
          }}
          className="vey-auth-cube-float absolute rounded-full bg-linear-to-br from-white/90 to-teal-100/75 border border-teal-200/75 backdrop-blur-md"
        />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
        >
          <VeyskillLogo size="sm" />
        </Link>
        <Link
          href="/explore"
          className="btn-press h-9 px-3.5 rounded-full border border-slate-200/90 hover:border-slate-300 bg-white/90 backdrop-blur-md text-xs font-semibold text-slate-600 hover:text-[#0B1220] inline-flex items-center gap-1.5 shadow-2xs transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Explore</span>
        </Link>
      </header>

      {/* Pure Centered 3D Floating Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div
          ref={cardRef}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={handleCardPointerLeave}
          style={{
            transform: tilt.active
              ? `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0)`
              : "perspective(1200px) rotateX(0deg) rotateY(0deg) translateZ(0)",
            transition: tilt.active
              ? "transform 90ms ease-out"
              : "transform 420ms cubic-bezier(0.23, 1, 0.32, 1)",
            transformStyle: "preserve-3d",
          }}
          className="w-full max-w-108 rounded-3xl bg-white/92 backdrop-blur-xl vey-auth-3d-card p-6 sm:p-8"
        >
          <div key={flipTick} className={flipTick > 0 ? "vey-auth-card-settle space-y-5" : "space-y-5"}>
            {gateLabel && !user && (
              <div
                data-testid="auth-gate-banner"
                className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3 py-1.5 text-xs font-semibold text-[#4F46E5]"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{gateLabel}</span>
              </div>
            )}

            {user ? (
              <div className="space-y-4 py-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#0D9488]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Signed in</span>
                </div>
                <div className="space-y-1">
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B1220]">
                    Welcome back, {user.displayName.split(" ")[0]}
                  </h1>
                  <p className="text-sm text-slate-600">
                    Signed in as <strong className="text-[#0B1220]">{user.email}</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Link
                    href={nextPath}
                    className="btn-press h-11 px-5 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/explore"
                    className="btn-press h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0B1220] inline-flex items-center transition-colors"
                  >
                    Explore
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="font-display font-extrabold text-3xl leading-tight tracking-tight text-[#0B1220]">
                    {mode === "signup"
                      ? "Create account"
                      : mode === "recovery"
                      ? "Reset password"
                      : mode === "reset"
                      ? "New password"
                      : "Welcome back"}
                  </h1>
                  <p className="text-sm text-[#526071] leading-relaxed">
                    {mode === "signup"
                      ? "Start learning with structured courses and verified certificates."
                      : mode === "recovery"
                      ? "Enter your email to receive a 30-minute reset link."
                      : mode === "reset"
                      ? "Choose a strong new password of at least 8 characters."
                      : "Sign in to access your courses, dashboard, and certificates."}
                  </p>
                </div>

                {/* Sliding Segmented Pill Toggle */}
                {isAuthTabMode && (
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="relative grid grid-cols-2 rounded-xl bg-slate-100/95 p-1 text-xs font-semibold"
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: "calc(50% - 4px)",
                        transform:
                          mode === "signup"
                            ? "translate3d(100%, 0, 0)"
                            : "translate3d(0, 0, 0)",
                        transition: "transform 240ms cubic-bezier(0.23, 1, 0.32, 1)",
                        boxShadow:
                          "0 2px 6px rgba(11,18,32,0.09), 0 1px 1px rgba(11,18,32,0.04)",
                      }}
                      className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === "signin"}
                      onClick={() => switchMode("signin")}
                      className={`relative z-10 h-9 rounded-lg transition-colors cursor-pointer ${
                        mode === "signin"
                          ? "text-[#0B1220]"
                          : "text-slate-600 hover:text-[#0B1220]"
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
                        mode === "signup"
                          ? "text-[#0B1220]"
                          : "text-slate-600 hover:text-[#0B1220]"
                      }`}
                    >
                      Create account
                    </button>
                  </div>
                )}

                {/* Continue with Google Button */}
                {isAuthTabMode && (
                  <>
                    <button
                      type="button"
                      disabled={googleLoading}
                      onClick={handleGoogleContinue}
                      data-testid="auth-page-google-btn"
                      style={{
                        boxShadow:
                          "0 1px 2px rgba(11,18,32,0.04), 0 4px 12px -6px rgba(11,18,32,0.08)",
                      }}
                      className="btn-press w-full h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/95 hover:border-slate-300 text-[#0B1220] text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {googleLoading ? (
                        <Loader2
                          className="w-4 h-4 animate-spin text-[#4F46E5]"
                          aria-hidden="true"
                        />
                      ) : (
                        <svg
                          className="w-4.5 h-4.5 shrink-0"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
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
                      <span className="bg-white/90 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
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
                    <AlertCircle
                      className="w-4 h-4 shrink-0 mt-0.5 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{visibleErrorMsg}</span>
                  </div>
                )}

                {recoveryInfo && (
                  <div
                    role="status"
                    className="rounded-xl border border-indigo-200 bg-indigo-50/75 px-3.5 py-3 flex items-start gap-2.5 text-xs font-medium text-indigo-950 leading-relaxed"
                  >
                    <HelpCircle
                      className="w-4 h-4 shrink-0 mt-0.5 text-[#4F46E5]"
                      aria-hidden="true"
                    />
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
                        <User
                          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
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
                        <Mail
                          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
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
                        <Lock
                          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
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
                    style={{
                      boxShadow:
                        "0 10px 24px -10px rgba(11,18,32,0.5), inset 0 1px 0 rgba(255,255,255,0.18)",
                    }}
                    className="group btn-press w-full h-12 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {submitting && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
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
              </>
            )}
          </div>
        </div>
      </main>

      {/* Minimal Single-Row Legal Strip */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pb-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-medium text-slate-500">
        <span>© 2026 Veyskill</span>
        <Link href="/terms" className="hover:text-[#0B1220] transition-colors">
          Terms
        </Link>
        <Link href="/privacy" className="hover:text-[#0B1220] transition-colors">
          Privacy
        </Link>
        <Link href="/cookies" className="hover:text-[#0B1220] transition-colors">
          Cookies
        </Link>
      </footer>
    </div>
  );
}
