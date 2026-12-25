"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  GraduationCap,
  Landmark,
  Loader2,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useVeyskillAuth } from "@/lib/authContext";
import { CURATED_COURSES } from "@/data/courses";
import type { Course, InstitutionType } from "@/lib/types";

const DRAFT_KEY = "veyskill_inst_onboarding_draft_v1";
const CLIENT_FREE_WEBMAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "yahoo.co.in",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "tutanota.com",
  "rediffmail.com",
  "zoho.com",
  "yandex.com",
  "gmx.com",
]);

interface Props {
  initialType: InstitutionType;
}

const TYPE_META: Record<
  InstitutionType,
  {
    label: string;
    short: string;
    headline: string;
    subtitle: string;
    emailPlaceholder: string;
    emailHint: string;
    icon: typeof Building2;
    badge: string;
  }
> = {
  college: {
    label: "College",
    short: "College",
    headline: "Launch your College skill cohort",
    subtitle:
      "Select 1 to 3 verified courses, confirm your email, and get an instant coordinator dashboard plus a single join link for all students.",
    emailPlaceholder: "placement@yourcollege.edu.in",
    emailHint:
      "Use an official college domain for a Domain Verified badge, or your Gmail/business email (Verified Email badge).",
    icon: GraduationCap,
    badge: "1–3 Courses · Instant Activation",
  },
  coaching: {
    label: "Coaching Institute",
    short: "Coaching",
    headline: "Track every batch between classes",
    subtitle:
      "Run the exact same 1–3 course dashboard and shareable student join link used by top colleges — built for test prep, coding bootcamps, and career centers.",
    emailPlaceholder: "director@yourinstitute.in",
    emailHint:
      "Use a custom institute domain for a Domain Verified badge, or verify your Gmail/business email.",
    icon: Users,
    badge: "1–3 Courses · Instant Activation",
  },
  university: {
    label: "University",
    short: "University",
    headline: "Manage affiliated colleges from one hub",
    subtitle:
      "Register your university once, provision or link constituent colleges underneath, and view live completion and certification rollups across every campus.",
    emailPlaceholder: "dean@youruniversity.ac.in",
    emailHint:
      "Use an official university domain for a Domain Verified badge, or your Gmail/business email (Verified Email badge).",
    icon: Landmark,
    badge: "Multi-College Rollup · Instant Activation",
  },
};

export function InstitutionOnboardingClient({ initialType }: Props) {
  const router = useRouter();
  const { user, openAuthModal, refreshAccountSync } = useVeyskillAuth();

  const [type, setType] = useState<InstitutionType>(initialType);
  const [name, setName] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [coordinatorName, setCoordinatorName] = useState("");
  const [coordinatorRole, setCoordinatorRole] = useState(
    initialType === "university"
      ? "Dean / Skill Cell Lead"
      : initialType === "coaching"
      ? "Founder / Center Head"
      : "Placement Coordinator / HOD"
  );
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [estimatedStudents, setEstimatedStudents] = useState("");
  const [requireDomainMatch, setRequireDomainMatch] = useState(false);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [courseSearch, setCourseSearch] = useState("");
  const [cloudCourses, setCloudCourses] = useState<Course[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Verification OTP step
  const [pendingVerif, setPendingVerif] = useState<{
    verifId: string;
    institutionId: string;
    officialEmail: string;
    verificationBadge: string;
    deliveryMode: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [verifying, setVerifying] = useState(false);

  // Load draft + catalog courses
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<{
            name: string;
            officialEmail: string;
            coordinatorName: string;
            coordinatorRole: string;
            city: string;
            state: string;
            websiteUrl: string;
            estimatedStudents: string;
            selectedSlugs: string[];
          }>;
          if (parsed.name) setName(parsed.name);
          if (parsed.officialEmail) setOfficialEmail(parsed.officialEmail);
          if (parsed.coordinatorName) setCoordinatorName(parsed.coordinatorName);
          if (parsed.coordinatorRole) setCoordinatorRole(parsed.coordinatorRole);
          if (parsed.city) setCity(parsed.city);
          if (parsed.state) setState(parsed.state);
          if (parsed.websiteUrl) setWebsiteUrl(parsed.websiteUrl);
          if (parsed.estimatedStudents) setEstimatedStudents(parsed.estimatedStudents);
          if (Array.isArray(parsed.selectedSlugs)) {
            setSelectedSlugs(parsed.selectedSlugs.slice(0, 3));
          }
        }
      } catch {
        // Ignore storage access errors
      }
    }, 0);

    fetch("/api/courses")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { courses?: Course[] } | null) => {
        if (Array.isArray(data?.courses)) {
          setCloudCourses(data.courses);
        }
      })
      .catch(() => {});

    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!user?.displayName || coordinatorName) return;
    const t = setTimeout(() => {
      setCoordinatorName(user.displayName);
    }, 0);
    return () => clearTimeout(t);
  }, [user, coordinatorName]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          name,
          officialEmail,
          coordinatorName,
          coordinatorRole,
          city,
          state,
          websiteUrl,
          estimatedStudents,
          selectedSlugs,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    name,
    officialEmail,
    coordinatorName,
    coordinatorRole,
    city,
    state,
    websiteUrl,
    estimatedStudents,
    selectedSlugs,
  ]);

  const catalog = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of [...CURATED_COURSES, ...cloudCourses]) {
      if (c?.slug && c.status !== "deleted" && !map.has(c.slug)) {
        map.set(c.slug, c);
      }
    }
    return Array.from(map.values());
  }, [cloudCourses]);

  const filteredCatalog = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return catalog.slice(0, 18);
    return catalog
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.categoryLabel.toLowerCase().includes(q) ||
          c.instructor.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [catalog, courseSearch]);

  const toggleCourse = (slug: string) => {
    setErrorMsg(null);
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 3) {
        setErrorMsg("Maximum 3 courses allowed per college or coaching workspace.");
        return prev;
      }
      return [...prev, slug];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setErrorMsg(null);

    if (type !== "university" && selectedSlugs.length === 0) {
      setErrorMsg("Select at least 1 verified course (up to 3 maximum).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/institutions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          name,
          officialEmail,
          coordinatorName,
          coordinatorRole,
          city,
          state,
          country: "India",
          websiteUrl: websiteUrl || undefined,
          estimatedStudents: estimatedStudents ? Number(estimatedStudents) : undefined,
          courseSlugs: type === "university" ? [] : selectedSlugs,
          requireDomainMatchForStudents: requireDomainMatch,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        instantActivated?: boolean;
        status?: string;
        dashboardHref?: string;
        verifId?: string;
        institutionId?: string;
        officialEmail?: string;
        verificationBadge?: string;
        deliveryMode?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Could not start verification. Please review your details.");
        return;
      }

      if (data.instantActivated && data.dashboardHref) {
        try {
          sessionStorage.removeItem(DRAFT_KEY);
        } catch {
          // ignore
        }
        await refreshAccountSync();
        router.push(data.dashboardHref);
        return;
      }

      if (!data.verifId) {
        setErrorMsg(data.error || "Could not start verification. Please review your details.");
        return;
      }

      setPendingVerif({
        verifId: data.verifId,
        institutionId: data.institutionId || "",
        officialEmail: data.officialEmail || officialEmail,
        verificationBadge: data.verificationBadge || "email-verified",
        deliveryMode: data.deliveryMode || "sent",
      });
    } catch {
      setErrorMsg("Network error while registering. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingVerif || verifying) return;
    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/institutions/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verifId: pendingVerif.verifId,
          otpCode: otpInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        dashboardHref?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Verification failed. Please check the 6-digit code.");
        return;
      }
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      await refreshAccountSync();
      router.push(data.dashboardHref || `/institution/${pendingVerif.institutionId}`);
    } catch {
      setErrorMsg("Network error while verifying code.");
    } finally {
      setVerifying(false);
    }
  };

  const meta = TYPE_META[type];
  const MetaIcon = meta.icon;
  const emailDomain = officialEmail.trim().toLowerCase().split("@")[1] || "";
  const isFreeWebmail = emailDomain.length > 0 && CLIENT_FREE_WEBMAIL.has(emailDomain);
  const matchesVerifiedEmail =
    Boolean(user?.emailVerified) &&
    officialEmail.trim().length > 0 &&
    officialEmail.trim().toLowerCase() === (user?.email || "").trim().toLowerCase();

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Segment Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="inline-flex items-center p-1 rounded-full bg-white border border-slate-200/90 shadow-xs">
            {(["college", "coaching", "university"] as const).map((t) => {
              const active = type === t;
              const ItemIcon = TYPE_META[t].icon;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setErrorMsg(null);
                    setPendingVerif(null);
                    setCoordinatorRole(
                      t === "university"
                        ? "Dean / Skill Cell Lead"
                        : t === "coaching"
                        ? "Founder / Center Head"
                        : "Placement Coordinator / HOD"
                    );
                  }}
                  data-testid={`onboard-type-${t}`}
                  className={`h-9 px-3.5 sm:px-4 rounded-full text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#0B1220] text-white"
                      : "text-slate-600 hover:text-[#0B1220]"
                  }`}
                >
                  <ItemIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{TYPE_META[t].short}</span>
                </button>
              );
            })}
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200/70 text-[11px] font-bold text-[#4F46E5]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {meta.badge}
          </span>
        </div>

        {/* Hero Heading */}
        <div className="max-w-2xl mb-8">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#4F46E5] mb-2">
            <MetaIcon className="w-4 h-4" aria-hidden="true" />
            <span>Veyskill for {meta.label}s</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0B1220]">
            {meta.headline}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
            {meta.subtitle}
          </p>
        </div>

        {!user && (
          <div className="mb-6 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-indigo-950">
              <strong className="font-bold">Sign in first</strong> to tie your coordinator
              workspace securely to your Veyskill account.
            </div>
            <button
              type="button"
              onClick={openAuthModal}
              className="btn-press h-9 px-4 rounded-full bg-[#4F46E5] text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Sign in to continue
            </button>
          </div>
        )}

        {pendingVerif ? (
          <form
            onSubmit={handleVerifyOtp}
            data-testid="institution-otp-form"
            className="max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-[0_24px_70px_-24px_rgba(11,18,32,0.14)] space-y-5"
          >
            <div className="h-11 w-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center">
              <Mail className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#0B1220]">
                Verify your official email
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                We sent a 6-digit code and confirmation link to{" "}
                <strong className="text-[#0B1220]">{pendingVerif.officialEmail}</strong>.
                Enter the code below to activate your dashboard immediately.
              </p>
              {pendingVerif.deliveryMode === "local-dev" && (
                <p className="mt-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Local development mode: verification payload captured in the local test inbox.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inst-otp-input"
                className="block text-xs font-semibold text-slate-700"
              >
                6-Digit Verification Code
              </label>
              <input
                id="inst-otp-input"
                data-testid="institution-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                className="w-full h-12 px-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] text-center text-xl font-mono-code font-bold tracking-[0.35em] text-[#0B1220] focus:bg-white focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={verifying || otpInput.length !== 6}
              data-testid="institution-verify-submit"
              className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {verifying ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{verifying ? "Activating..." : "Verify & Activate Dashboard"}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Form Details */}
            <div className="min-w-0 lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 shadow-[0_18px_50px_-24px_rgba(11,18,32,0.1)] space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="inst-name" className="text-xs font-semibold text-slate-700">
                    {meta.label} Name *
                  </label>
                  <input
                    id="inst-name"
                    required
                    minLength={3}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      type === "university"
                        ? "e.g. Karnataka Digital University"
                        : type === "coaching"
                        ? "e.g. Apex Coding Academy"
                        : "e.g. RV Institute of Technology"
                    }
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="inst-email" className="text-xs font-semibold text-slate-700">
                    Official Email *
                  </label>
                  <input
                    id="inst-email"
                    type="email"
                    required
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    placeholder={meta.emailPlaceholder}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500">{meta.emailHint}</p>
                  {matchesVerifiedEmail && (
                    <p
                      data-testid="verified-email-instant-hint"
                      className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Matches your verified sign-in email — activates instantly with no code needed.
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-coord-name" className="text-xs font-semibold text-slate-700">
                    Coordinator Full Name *
                  </label>
                  <input
                    id="inst-coord-name"
                    required
                    minLength={2}
                    maxLength={80}
                    value={coordinatorName}
                    onChange={(e) => setCoordinatorName(e.target.value)}
                    placeholder="Full name"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-coord-role" className="text-xs font-semibold text-slate-700">
                    Role / Designation
                  </label>
                  <input
                    id="inst-coord-role"
                    maxLength={80}
                    value={coordinatorRole}
                    onChange={(e) => setCoordinatorRole(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-city" className="text-xs font-semibold text-slate-700">
                    City *
                  </label>
                  <input
                    id="inst-city"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bengaluru"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-state" className="text-xs font-semibold text-slate-700">
                    State *
                  </label>
                  <input
                    id="inst-state"
                    required
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="Karnataka"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-web" className="text-xs font-semibold text-slate-700">
                    Website (optional)
                  </label>
                  <input
                    id="inst-web"
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourcollege.edu.in"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="inst-size" className="text-xs font-semibold text-slate-700">
                    Estimated Students (optional)
                  </label>
                  <input
                    id="inst-size"
                    type="number"
                    min={1}
                    max={100000}
                    value={estimatedStudents}
                    onChange={(e) => setEstimatedStudents(e.target.value)}
                    placeholder="e.g. 240"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>
              </div>

              {type !== "university" && (
                <label
                  className={`flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 ${
                    isFreeWebmail ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={isFreeWebmail}
                    checked={!isFreeWebmail && requireDomainMatch}
                    onChange={(e) => setRequireDomainMatch(e.target.checked)}
                    className="mt-0.5 accent-[#4F46E5]"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    <strong className="text-[#0B1220] block">
                      Restrict student join link to my official domain
                    </strong>
                    {isFreeWebmail
                      ? "Available when registering with a custom institutional domain (not personal webmail)."
                      : "Only learners who verify an email on your domain can enroll."}
                  </span>
                </label>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                >
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                data-testid="institution-onboard-submit"
                className="btn-press w-full h-12 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? matchesVerifiedEmail
                      ? "Activating Dashboard..."
                      : "Sending Verification Email..."
                    : matchesVerifiedEmail
                    ? "Create & Activate Dashboard"
                    : "Send Verification Email & Activate"}
                </span>
              </button>
            </div>

            {/* Right Column: 1-3 Course Selector (Colleges & Coaching) or University Info */}
            <div className="min-w-0 lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-[0_18px_50px_-24px_rgba(11,18,32,0.1)] space-y-4">
              {type === "university" ? (
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Multi-College Architecture
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#0B1220]">
                    How your University Hub works
                  </h2>
                  <ul className="space-y-3 text-xs sm:text-sm text-slate-600">
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Verify your university email to activate your central rollup hub immediately.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Add new constituent colleges or send 1-time affiliation codes to link existing colleges.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Each college selects 1–3 verified courses and gets its own dashboard and student join link.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Track campus-wise completion, quiz scores, and QR-verified certificates in real time.</span>
                    </li>
                  </ul>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0B1220]">
                        Select 1–3 Courses
                      </h2>
                      <p className="text-xs text-slate-500">
                        Only verified educational tracks appear here.
                      </p>
                    </div>
                    <span
                      data-testid="course-cap-badge"
                      className={`px-2.5 py-1 rounded-full text-xs font-mono-code font-bold ${
                        selectedSlugs.length >= 3
                          ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "bg-indigo-50 text-[#4F46E5] border border-indigo-200"
                      }`}
                    >
                      {selectedSlugs.length}/3
                    </span>
                  </div>

                  {selectedSlugs.length > 0 && (
                    <div className="space-y-1.5">
                      {selectedSlugs.map((slug) => {
                        const c = catalog.find((x) => x.slug === slug);
                        return (
                          <div
                            key={slug}
                            className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-[#0B1220] truncate">
                              {c?.title || slug}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleCourse(slug)}
                              aria-label={`Remove ${c?.title || slug}`}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="Filter courses by title or topic..."
                      className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                    />
                  </div>

                  <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                    {filteredCatalog.map((c) => {
                      const picked = selectedSlugs.includes(c.slug);
                      const disabled = !picked && selectedSlugs.length >= 3;
                      return (
                        <button
                          key={c.slug}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleCourse(c.slug)}
                          data-testid={`pick-course-${c.slug}`}
                          className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            picked
                              ? "border-[#4F46E5] bg-indigo-50/60"
                              : "border-slate-200 hover:border-slate-300 bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#0B1220] line-clamp-1">
                                {c.title}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {c.instructor} · {c.categoryLabel} · {c.durationHours}h
                              </p>
                            </div>
                            <span
                              className={`h-5 w-5 rounded-full shrink-0 inline-flex items-center justify-center border ${
                                picked
                                  ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                                  : "border-slate-300 text-slate-400"
                              }`}
                            >
                              {picked ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Plus className="w-3 h-3" />
                              )}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-emerald-600" />
                      All eligible for QR certificates
                    </span>
                    <Link
                      href="/create"
                      className="font-semibold text-[#4F46E5] hover:underline"
                    >
                      Import new course →
                    </Link>
                  </div>
                </>
              )}
            </div>
          </form>
        )}
      </main>

      <Footer />
    </div>
  );
}
