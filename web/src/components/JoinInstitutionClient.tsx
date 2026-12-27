"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  GraduationCap,
  Landmark,
  Loader2,
  LogIn,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useVeyskillAuth } from "@/lib/authContext";
import type { InstitutionCourseSummary, InstitutionType, InstitutionVerificationBadge } from "@/lib/types";

interface JoinData {
  institution: {
    institutionId: string;
    type: InstitutionType;
    name: string;
    city: string;
    state: string;
    verificationBadge: InstitutionVerificationBadge;
    officialDomain?: string;
    requireDomainMatchForStudents: boolean;
    parentUniversityName?: string;
    joinCode: string;
  };
  courses: InstitutionCourseSummary[];
}

function JoinCourseThumb({ src, title }: { src?: string; title: string }) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const activeSrc = !failed ? src || "" : "";

  useEffect(() => {
    const el = imgRef.current;
    if (!el || !activeSrc) return;
    if (el.complete) {
      if (el.naturalWidth === 0) setFailed(true);
      else setLoaded(true);
    }
  }, [activeSrc]);

  return (
    <div className="relative w-full h-full bg-gradient-to-br from-indigo-100 via-slate-50 to-teal-100 flex items-center justify-center overflow-hidden">
      <span aria-hidden="true" className="text-[#4F46E5] font-display font-extrabold text-sm select-none">
        {title.slice(0, 1).toUpperCase()}
      </span>
      {activeSrc && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={imgRef}
          src={activeSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

export function JoinInstitutionClient({
  joinCode,
  initialData,
}: {
  joinCode: string;
  initialData: JoinData | null;
}) {
  const { user, authLoading, refreshAccountSync } = useVeyskillAuth();
  const [joining, setJoining] = useState(false);
  const [joinedInfo, setJoinedInfo] = useState<{
    alreadyEnrolled: boolean;
    dashboardHref: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpState, setOtpState] = useState<{
    otpId: string;
    sentTo: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);

  const handleJoin = async () => {
    if (!user || joining) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/institutions/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode, action: "join" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        alreadyEnrolled?: boolean;
        institution?: { dashboardHref: string };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.code === "EMAIL_OTP_REQUIRED") {
          setErrorMsg(data.error || "Verify your institutional email to finish joining.");
          await handleSendOtp();
          return;
        }
        setErrorMsg(data.error || "Could not join this cohort right now.");
        return;
      }
      await refreshAccountSync();
      setJoinedInfo({
        alreadyEnrolled: Boolean(data.alreadyEnrolled),
        dashboardHref: data.institution?.dashboardHref || "/dashboard",
      });
    } catch {
      setErrorMsg("Network error while joining. Please try again.");
    } finally {
      setJoining(false);
    }
  };

  const handleSendOtp = async () => {
    if (sendingOtp) return;
    setSendingOtp(true);
    try {
      const res = await fetch("/api/institutions/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode, action: "send-otp" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        otpId?: string;
        sentTo?: string;
        error?: string;
      };
      if (res.ok && data.otpId) {
        setOtpState({ otpId: data.otpId, sentTo: data.sentTo || user?.email || "" });
      } else {
        setErrorMsg(data.error || "Could not send email verification code.");
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyStudentOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!otpState || joining) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/institutions/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          joinCode,
          action: "verify-otp",
          otpId: otpState.otpId,
          otpCode: otpInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        alreadyEnrolled?: boolean;
        institution?: { dashboardHref: string };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Invalid verification code.");
        return;
      }
      await refreshAccountSync();
      setOtpState(null);
      setJoinedInfo({
        alreadyEnrolled: Boolean(data.alreadyEnrolled),
        dashboardHref: data.institution?.dashboardHref || "/dashboard",
      });
    } finally {
      setJoining(false);
    }
  };

  // Smooth auto-join notice avoided if OTP is required; clear one-click action for transparency
  useEffect(() => {
    if (!initialData || !user || authLoading || joinedInfo || errorMsg) return;
  }, [initialData, user, authLoading, joinedInfo, errorMsg]);

  if (!initialData) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-20">
          <div className="max-w-md w-full rounded-3xl border border-slate-200 bg-white p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-extrabold">Join link not found</h1>
            <p className="text-sm text-slate-600">
              This invite code may have expired or been rotated by your coordinator.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#0B1220] text-white text-xs font-semibold"
            >
              Browse Veyskill Courses
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { institution, courses } = initialData;
  const TypeIcon =
    institution.type === "university"
      ? Landmark
      : institution.type === "coaching"
      ? Users
      : GraduationCap;
  const returnTo = `/join/${encodeURIComponent(joinCode)}`;
  const userEmailDomain = (user?.email || "").trim().toLowerCase().split("@")[1] || "";
  const requiredDomain = (institution.officialDomain || "").trim().toLowerCase();
  const domainMismatch = Boolean(
    user &&
      institution.requireDomainMatchForStudents &&
      requiredDomain &&
      userEmailDomain !== requiredDomain
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-[0_24px_70px_-24px_rgba(11,18,32,0.14)] space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
              <TypeIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{institution.type}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {institution.verificationBadge === "domain-verified"
                  ? "Domain Verified"
                  : "Verified Email"}
              </span>
            </span>
            {institution.parentUniversityName && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                Affiliated with {institution.parentUniversityName}
              </span>
            )}
          </div>

          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1220]">
              Join {institution.name}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
              {institution.city}, {institution.state} · Enroll once to access your assigned
              courses, automatic lecture tracking, and QR-verified completion certificates.
            </p>
            {institution.requireDomainMatchForStudents && institution.officialDomain && (
              <p className="mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 inline-block">
                Requires a verified @{institution.officialDomain} student email
              </p>
            )}
          </div>

          {/* Assigned 1-3 Courses with Rich Thumbnails */}
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Assigned Verified Courses ({courses.length})
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {courses.map((course, idx) => (
                <div
                  key={course.slug}
                  className="group flex items-center justify-between gap-3.5 rounded-2xl border border-slate-200 hover:border-[#4F46E5]/45 bg-[#F8FAFC] p-3 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-24 sm:w-28 aspect-video rounded-xl overflow-hidden shrink-0 border border-slate-200/80">
                      <JoinCourseThumb src={course.thumbnailUrl} title={course.title} />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-[#0B1220]/75 text-white text-[9px] font-mono-code font-bold leading-none">
                        #{idx + 1}
                      </span>
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#0B1220]/75 text-white text-[9px] font-mono-code font-bold leading-none">
                        {course.durationHours}h
                      </span>
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-[#0B1220] line-clamp-2 leading-snug">
                        {course.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {course.instructor} · {course.totalLessons}{" "}
                        {course.totalLessons === 1 ? "lesson" : "lessons"}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 pt-0.5">
                        <Award className="w-3 h-3 shrink-0" aria-hidden="true" />
                        QR-Verified Certificate
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {joinedInfo ? (
            <div
              data-testid="join-success-card"
              className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-4"
            >
              <div className="flex items-center gap-2.5 text-emerald-800">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <p className="text-sm font-bold">
                  {joinedInfo.alreadyEnrolled
                    ? `You're already enrolled in ${institution.name}.`
                    : `Welcome! You've joined ${institution.name}.`}
                </p>
              </div>
              <p className="text-xs text-emerald-900/80">
                Your active institution pill now appears in the header, and every completed
                lecture syncs automatically to your dashboard and coordinator tracker.
              </p>
              <div className="flex flex-wrap gap-2.5">
                {courses[0] && (
                  <Link
                    href={`/learn/${courses[0].slug}`}
                    className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Start First Course</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
                <Link
                  href="/dashboard"
                  className="btn-press h-10 px-5 rounded-full border border-emerald-300 bg-white text-emerald-900 text-xs font-semibold inline-flex items-center"
                >
                  Open Student Dashboard
                </Link>
              </div>
            </div>
          ) : otpState ? (
            <form onSubmit={handleVerifyStudentOtp} className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 space-y-3">
              <p className="text-xs font-semibold text-indigo-950">
                Enter the 6-digit code sent to <strong>{otpState.sentTo}</strong>
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="flex-1 h-11 px-4 rounded-xl border border-indigo-200 bg-white text-center font-mono-code font-bold tracking-[0.28em]"
                />
                <button
                  type="submit"
                  disabled={joining || otpInput.length !== 6}
                  className="btn-press h-11 px-6 rounded-full bg-[#0B1220] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {joining ? "Verifying..." : "Verify & Enroll"}
                </button>
              </div>
              {errorMsg && <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>}
            </form>
          ) : (
            <div className="space-y-3 pt-2">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                >
                  {errorMsg}
                </div>
              )}

              {authLoading ? (
                <div className="h-11 rounded-full bg-slate-100 animate-pulse" />
              ) : user ? (
                <div className="space-y-2.5">
                  {domainMismatch && (
                    <div
                      role="alert"
                      data-testid="join-domain-mismatch"
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 space-y-1.5"
                    >
                      <p className="font-semibold">
                        You are signed in with <strong>{user.email}</strong>, but this cohort
                        requires an <strong>@{institution.officialDomain}</strong> email.
                      </p>
                      <Link
                        href={`/login?next=${encodeURIComponent(returnTo)}`}
                        className="inline-flex items-center font-bold text-[#4F46E5] hover:underline"
                      >
                        Switch to an @{institution.officialDomain} account →
                      </Link>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500 text-center">
                    Joining shares your name, email, course progress, quiz scores, and earned
                    certificates with {institution.name} coordinators.
                  </p>

                  <button
                    type="button"
                    disabled={joining || domainMismatch}
                    onClick={handleJoin}
                    data-testid="join-institution-btn"
                    className="btn-press w-full h-12 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {joining ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {joining
                        ? "Enrolling..."
                        : `Join ${institution.name} as ${user.displayName || user.email}`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3">
                  <Link
                    href={`/login?next=${encodeURIComponent(returnTo)}`}
                    data-testid="join-signin-link"
                    className="btn-press h-12 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign in to Join</span>
                  </Link>
                  <Link
                    href={`/signup?next=${encodeURIComponent(returnTo)}`}
                    className="btn-press h-12 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center justify-center"
                  >
                    Create Free Student Account
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
