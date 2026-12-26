"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  GraduationCap,
  Layers,
  Lock,
  LogIn,
  ShieldCheck,
  Users,
} from "lucide-react";
import { CURATED_COURSES } from "@/data/courses";
import { useVeyskillAuth } from "@/lib/authContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ScrollReveal, SpotlightTiltCard } from "@/components/MotionPrimitives";
import { TeamAnalyticsVisual } from "@/components/ShowcaseVisuals";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillEngineIcon,
  VeyskillEnterpriseIcon,
  VeyskillFlowLensIcon,
} from "@/components/VeyskillIcons";
import type { Course } from "@/lib/types";

interface MyTeamSummary {
  teamId: string;
  teamName: string;
  role: "owner" | "member";
  plan: string;
  seatLimit: number;
  memberCount: number;
  courseCount: number;
  dueDate?: string;
  inviteCode?: string;
}

const VALUE_PILLARS = [
  {
    title: "1. Official YouTube Embeds",
    metric: "Creator-First",
    kind: "engine" as const,
    summary:
      "Public YouTube lectures already move faster than static filmed catalogs. Veyskill adds focused playback, chapter structuring, AI Q&A, and assessment verification while keeping every view and channel credit with original educators.",
  },
  {
    title: "2. Cohort Readiness Boards",
    metric: "Live Today",
    kind: "enterprise" as const,
    summary:
      "Bundle curated and EduGate-verified courses into one invite-only URL with seat caps, optional email-domain lock, target passing scores, deadlines, and owner-only CSV compliance reports.",
  },
  {
    title: "3. Server-Verified Mastery Proof",
    metric: "Anti-Spoof Scoring",
    kind: "credential" as const,
    summary:
      "Quiz averages and certificate eligibility are computed on the server from each signed-in learner's real progress records — never trusted from client-side forms.",
  },
  {
    title: "4. 20% Creator Revenue Pool",
    metric: "Collected Net Share",
    kind: "flow" as const,
    summary:
      "Every playback runs through official YouTube embeds with creator attribution intact. When paid seats settle, 20% of net subscription revenue is allocated across assigned educators.",
  },
];

function renderPillarIcon(kind: (typeof VALUE_PILLARS)[number]["kind"]) {
  switch (kind) {
    case "engine":
      return <VeyskillEngineIcon className="w-5 h-5" />;
    case "enterprise":
      return <VeyskillEnterpriseIcon className="w-5 h-5" />;
    case "credential":
      return <VeyskillCredentialCrestIcon className="w-5 h-5" />;
    case "flow":
      return <VeyskillFlowLensIcon className="w-5 h-5" />;
  }
}

export default function BusinessMonetizationPage() {
  const router = useRouter();
  const { user } = useVeyskillAuth();

  const [currency, setCurrency] = useState<"USD" | "INR">("USD");
  const [seats, setSeats] = useState<number>(50);

  // Persisted pilot quote request state
  const [companyEmail, setCompanyEmail] = useState("");
  const [orgName, setOrgName] = useState("");
  const [teamNote, setTeamNote] = useState("");
  const [submittingLead, setSubmittingLead] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadReceipt, setLeadReceipt] = useState<{
    ticketId: string;
    workEmail: string;
    seats: number;
    currency: "USD" | "INR";
    estimatedAnnualValue: number;
    creatorPoolEstimate: number;
  } | null>(null);

  // Cloud + Curated course options for pathway builder
  const [cloudCourses, setCloudCourses] = useState<Course[]>([]);
  const [myTeams, setMyTeams] = useState<MyTeamSummary[]>([]);

  // Pathway Builder state
  const [teamName, setTeamName] = useState("");
  const [leadName, setLeadName] = useState("");
  const [orgDomain, setOrgDomain] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [targetScore, setTargetScore] = useState<number>(80);
  const [showPeerScores, setShowPeerScores] = useState<boolean>(false);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(() =>
    CURATED_COURSES.slice(0, 2).map((c) => c.slug)
  );
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/courses")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; courses?: Course[] } | null) => {
        if (active && Array.isArray(data?.courses)) {
          setCloudCourses(data.courses);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/teams")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; teams?: MyTeamSummary[] } | null) => {
        if (active && Array.isArray(data?.teams)) {
          setMyTeams(data.teams);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const visibleMyTeams = user ? myTeams : [];

  const selectableCourses = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of CURATED_COURSES) map.set(c.slug, c);
    for (const c of cloudCourses) {
      if (
        c?.slug &&
        !map.has(c.slug) &&
        c.status !== "deleted" &&
        c.eduGate?.verdict !== "blocked" &&
        c.certEligible !== false
      ) {
        map.set(c.slug, c);
      }
    }
    return Array.from(map.values()).slice(0, 12);
  }, [cloudCourses]);

  // Transparent pricing & savings calculation
  const isINR = currency === "INR";
  const legacySeatYear = isINR ? 33000 : 399;
  const veyskillSeatMonth = isINR ? 499 : 18;
  const legacyCostPerYear = seats * legacySeatYear;
  const veyskillCostPerYear = seats * veyskillSeatMonth * 12;
  const annualSavings = Math.max(0, legacyCostPerYear - veyskillCostPerYear);
  const creatorRevSharePool = Math.round(veyskillCostPerYear * 0.2);

  const fmtMoney = (amount: number) =>
    isINR
      ? `₹${amount.toLocaleString("en-IN")}`
      : `$${amount.toLocaleString("en-US")}`;

  const handleRequestPilot = async (e: FormEvent) => {
    e.preventDefault();
    if (!companyEmail.trim() || submittingLead) return;
    setSubmittingLead(true);
    setLeadError(null);
    try {
      const res = await fetch("/api/team-leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workEmail: companyEmail.trim(),
          organizationName: orgName.trim() || undefined,
          seats,
          currency,
          priorityTrack: teamNote.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        lead?: {
          ticketId: string;
          workEmail: string;
          seats: number;
          currency: "USD" | "INR";
          estimatedAnnualValue: number;
          creatorPoolEstimate: number;
        };
      };
      if (!res.ok || !data.ok || !data.lead) {
        setLeadError(data.error || "Unable to save your pilot request right now.");
        return;
      }
      setLeadReceipt(data.lead);
      setCompanyEmail("");
      setOrgName("");
      setTeamNote("");
    } catch {
      setLeadError("Network error while saving pilot request. Please retry.");
    } finally {
      setSubmittingLead(false);
    }
  };

  const toggleCourseSlug = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug].slice(0, 8)
    );
  };

  const handlePublishTeamWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push("/login?next=/business");
      return;
    }
    if (!teamName.trim() || selectedSlugs.length === 0 || creatingTeam) return;
    setCreatingTeam(true);
    setTeamError(null);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamName: teamName.trim(),
          leadName: leadName.trim() || user.displayName || "Team Lead",
          organizationDomain: orgDomain.trim(),
          courseSlugs: selectedSlugs,
          targetScore,
          dueDate: dueDate || undefined,
          showPeerScores,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        existingTeamId?: string;
        workspaceUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.workspaceUrl) {
        setTeamError(data.error || "Unable to publish team workspace.");
        return;
      }
      router.push(data.workspaceUrl);
    } catch {
      setTeamError("Network error while creating workspace.");
    } finally {
      setCreatingTeam(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="vey-hero-canvas relative overflow-hidden py-12 sm:py-16 border-b border-slate-200/60">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200 text-xs font-semibold text-[#4F46E5]">
                <VeyskillEnterpriseIcon className="w-4 h-4" />
                <span>Veyskill for Teams &amp; Cohorts · 2027</span>
              </div>

              <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.06] tracking-tight text-[#0B1220]">
                Open For Learners.{" "}
                <span className="block bg-linear-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent mt-1">
                  Accountable Mastery For Teams.
                </span>
              </h1>

              <p className="text-[#526071] text-sm sm:text-base max-w-2xl leading-relaxed">
                Teams already learn AI, Docker, Python, and cloud engineering from public educators.
                Veyskill turns those lectures into invite-only pathways with server-verified quizzes,
                deadlines, CSV readiness reports, and a 20% creator revenue pool.
              </p>

              <div className="max-w-xl">
                <TeamAnalyticsVisual />
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#workspace-builder"
                  className="btn-press px-6 py-3 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                >
                  <span>Start 5-Seat Starter Pathway</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a
                  href="#roi"
                  className="btn-press px-5 py-3 rounded-full bg-[#F9FAFB] hover:bg-white text-[#0B1220] text-sm font-semibold border border-slate-200"
                >
                  Calculate Team ROI
                </a>
              </div>
            </div>

            {/* Interactive Team ROI & Creator Share Card */}
            <div id="roi" className="lg:col-span-5">
              <SpotlightTiltCard
                maxTiltDeg={3}
                className="vey-elevated-frame rounded-[1.75rem] bg-white border p-6 sm:p-8 space-y-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                      L&amp;D Budget Estimator
                    </p>
                    <h2 className="font-display font-bold text-xl text-[#0B1220]">
                      Team ROI &amp; Creator Pool
                    </h2>
                  </div>

                  {/* USD / INR Toggle */}
                  <div
                    role="group"
                    aria-label="Pricing currency"
                    className="inline-flex rounded-full border border-slate-200 bg-slate-100/80 p-0.5 shrink-0"
                  >
                    {(["USD", "INR"] as const).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setCurrency(cur)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-[background-color,color] duration-150 ${
                          currency === cur
                            ? "bg-white text-[#0B1220] shadow-xs"
                            : "text-slate-500 hover:text-[#0B1220]"
                        }`}
                      >
                        {cur === "USD" ? "$ USD" : "₹ INR"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label
                      htmlFor="seat-slider"
                      className="font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Users className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                      Team Seats:
                    </label>
                    <span className="font-display font-extrabold text-lg text-[#4F46E5] tabular-nums">
                      {seats} seats
                    </span>
                  </div>
                  <input
                    id="seat-slider"
                    type="range"
                    min={5}
                    max={500}
                    step={5}
                    value={seats}
                    onChange={(e) => setSeats(Number(e.target.value))}
                    className="w-full accent-[#4F46E5] cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>5 seats</span>
                    <span>250 seats</span>
                    <span>500 seats</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3.5 rounded-2xl bg-[#F9FAFB] border border-slate-200">
                    <p className="text-xs text-slate-500">
                      Legacy LMS ({fmtMoney(legacySeatYear)}/yr est.)
                    </p>
                    <p className="font-display font-bold text-lg text-slate-500 line-through tabular-nums">
                      {fmtMoney(legacyCostPerYear)}/yr
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                    <p className="text-xs font-semibold text-[#4F46E5]">
                      Veyskill ({fmtMoney(veyskillSeatMonth)}/mo)
                    </p>
                    <p className="font-display font-extrabold text-lg text-[#0B1220] tabular-nums">
                      {fmtMoney(veyskillCostPerYear)}/yr
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                      Estimated Annual Savings
                    </span>
                    <span className="font-display font-extrabold text-xl text-[#0B1220] tabular-nums">
                      {fmtMoney(annualSavings)}/yr
                    </span>
                  </div>
                  <p className="text-xs text-teal-900">
                    Reserves <strong>{fmtMoney(creatorRevSharePool)}/yr</strong> (20% of net
                    collected seats) for credited YouTube educators assigned to your team.
                  </p>
                </div>
              </SpotlightTiltCard>
            </div>
          </div>
        </section>

        {/* Your Active Teams Strip (when signed in) */}
        {visibleMyTeams.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10">
            <div className="rounded-3xl border border-indigo-200/80 bg-indigo-50/40 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  Your Active Team Pathways ({visibleMyTeams.length})
                </h2>
                <Link
                  href="/dashboard?tab=rankings"
                  className="text-xs font-semibold text-[#4F46E5] hover:underline"
                >
                  Manage in Dashboard →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleMyTeams.map((t) => (
                  <Link
                    key={t.teamId}
                    href={
                      t.inviteCode
                        ? `/team/${t.teamId}?invite=${encodeURIComponent(t.inviteCode)}`
                        : `/team/${t.teamId}`
                    }
                    className="btn-press rounded-2xl border border-slate-200 bg-white p-4 hover:border-[#4F46E5]/50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#0B1220] truncate">{t.teamName}</p>
                      <p className="text-xs text-slate-500">
                        {t.memberCount}/{t.seatLimit} seats · {t.courseCount} courses ·{" "}
                        {t.role === "owner" ? "Owner" : "Member"}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#4F46E5] shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4 Business Pillars */}
        <section id="monetization" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <ScrollReveal>
            <div className="max-w-3xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                How The Model Works
              </span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                Built For Scale, Trust &amp; Creator Alignment
              </h2>
              <p className="text-sm text-[#526071]">
                Companies do not pay for video hosting — they pay for verified skill proof,
                structured cohort management, and up-to-date curricula without multi-year contracts.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {VALUE_PILLARS.map((pillar, idx) => (
              <ScrollReveal key={pillar.title} delayMs={idx * 60}>
                <SpotlightTiltCard
                  maxTiltDeg={3}
                  className="h-full rounded-3xl bg-[#F9FAFB]/80 hover:bg-white border border-slate-200/90 p-6 sm:p-7 space-y-3 hover:border-[#4F46E5]/40 hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="h-10 w-10 rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center shrink-0">
                        {renderPillarIcon(pillar.kind)}
                      </span>
                      <h3 className="font-display font-bold text-base sm:text-lg text-[#0B1220]">
                        {pillar.title}
                      </h3>
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-[#4F46E5] shrink-0">
                      {pillar.metric}
                    </span>
                  </div>
                  <p className="text-sm text-[#526071] leading-relaxed">{pillar.summary}</p>
                </SpotlightTiltCard>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Honest Plans (Live Today vs Enterprise Roadmap) + Persisted Lead Form */}
        <section id="plans" className="bg-[#F9FAFB] border-t border-slate-200/70 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                  Transparent 2027 Team Tiers
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] bg-teal-50 border border-teal-200 px-3 py-1 rounded-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Clear Live vs Roadmap
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Starter */}
                <div className="rounded-3xl border border-teal-200 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                      Starter Cohort
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-teal-50 text-[10px] font-bold text-[#0D9488]">
                      Live Now
                    </span>
                  </div>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220]">
                    5 Seats
                  </p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      1 active assignable pathway
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      Invite link &amp; email domain check
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      Server-verified quiz &amp; cert sync
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0 mt-0.5" />
                      Owner CSV compliance export
                    </li>
                  </ul>
                </div>

                {/* Teams Pro */}
                <div className="vey-elevated-frame rounded-3xl border border-[#4F46E5]/35 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                      Teams Pro
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-[10px] font-bold text-[#4F46E5]">
                      Pilot Quote
                    </span>
                  </div>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220] tabular-nums">
                    {fmtMoney(veyskillSeatMonth)}
                    <span className="text-xs font-normal text-slate-500">/seat/mo</span>
                  </p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0 mt-0.5" />
                      Unlimited pathways &amp; seats
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0 mt-0.5" />
                      Automated organization billing
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0 mt-0.5" />
                      20% creator rev-share pool
                    </li>
                    <li className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0 mt-0.5" />
                      GST / corporate invoicing
                    </li>
                  </ul>
                </div>

                {/* Enterprise */}
                <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0B1220]">
                      Enterprise
                    </p>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                      Roadmap
                    </span>
                  </div>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220]">Custom</p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      SAML SSO &amp; SCIM provisioning
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      HRIS / SCORM webhooks
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      Co-branded org certificates
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      Verification API &amp; SLA
                    </li>
                  </ul>
                </div>
              </div>

              {/* Campus & Bootcamp Cohort Strip */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="h-9 w-9 rounded-xl bg-indigo-50 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#0B1220]">
                      Colleges, Bootcamps &amp; Placement Cells
                    </p>
                    <p className="text-xs text-[#526071]">
                      Semester cohorts available from <strong>₹199/student</strong> with verified
                      quiz integrity reports and shareable placement links.
                    </p>
                  </div>
                </div>
                <a
                  href="#pilot-form"
                  className="text-xs font-bold text-[#4F46E5] hover:underline shrink-0"
                >
                  Request Cohort →
                </a>
              </div>
            </div>

            {/* Real Firestore-Persisted Pilot Inquiry Form */}
            <div
              id="pilot-form"
              className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-xs space-y-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                <VeyskillAiPrismIcon className="w-4 h-4" />
                <span>Request Teams Pro Pilot</span>
              </div>

              {leadReceipt ? (
                <div
                  data-testid="pilot-lead-confirmation"
                  className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display font-bold text-base text-[#0B1220]">
                      Inquiry Saved
                    </p>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-teal-200 text-[11px] font-mono-code font-bold text-[#0D9488]">
                      {leadReceipt.ticketId}
                    </span>
                  </div>
                  <p className="text-xs text-teal-900 leading-relaxed">
                    Logged for <strong>{leadReceipt.workEmail}</strong> ({leadReceipt.seats} seats ·{" "}
                    <strong>
                      {leadReceipt.currency === "INR"
                        ? `₹${leadReceipt.estimatedAnnualValue.toLocaleString("en-IN")}`
                        : `$${leadReceipt.estimatedAnnualValue.toLocaleString("en-US")}`}
                      /yr
                    </strong>{" "}
                    estimate). Need to test right now? Launch a 5-seat starter pathway below.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href="#workspace-builder"
                      className="text-xs font-bold text-[#0B1220] underline"
                    >
                      Launch 5-seat starter →
                    </a>
                    <button
                      type="button"
                      onClick={() => setLeadReceipt(null)}
                      className="text-xs font-bold text-[#0D9488] underline cursor-pointer"
                    >
                      Submit another inquiry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleRequestPilot} className="space-y-3">
                  <div>
                    <label
                      htmlFor="org-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Company or College Name
                    </label>
                    <input
                      id="org-name"
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Acme Labs"
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="work-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Work Email
                    </label>
                    <input
                      id="work-email"
                      type="email"
                      required
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      placeholder="vp-eng@company.com"
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="team-skills"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Priority Skills Track
                    </label>
                    <input
                      id="team-skills"
                      type="text"
                      value={teamNote}
                      onChange={(e) => setTeamNote(e.target.value)}
                      placeholder="e.g. LLM Systems, Kubernetes, SQL"
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>
                  {leadError && (
                    <p role="alert" className="text-xs font-semibold text-rose-600">
                      {leadError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submittingLead}
                    data-testid="submit-pilot-lead"
                    className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {submittingLead
                      ? "Saving Pilot Request..."
                      : `Save ${seats}-Seat Pilot Request (${fmtMoney(veyskillCostPerYear)}/yr)`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Live Assignable Team Pathway Builder */}
        <section id="workspace-builder" className="py-14 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <Layers className="w-4 h-4" />
                Live Starter Cohort · 5 Seats
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                Launch A Verified Team Onboarding Pathway
              </h2>
              <p className="text-sm text-[#526071] leading-relaxed">
                Pick from curated tracks or any EduGate-verified course created on Veyskill.
                Members join with your private invite link, progress verifies server-side, and
                only the owner sees emails or exports CSV compliance reports.
              </p>

              <ul className="space-y-2 text-xs text-[#526071]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                  Optional company domain restriction (e.g. <code>@acme.dev</code>)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                  Rotates invite code anytime if a link leaks externally
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                  Live cohort progress updates
                </li>
              </ul>

              {!user && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-[#0B1220]">
                    Sign in to own and manage your private team pathway.
                  </p>
                  <Link
                    href="/login?next=/business"
                    className="btn-press shrink-0 h-9 px-4 rounded-full bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign in</span>
                  </Link>
                </div>
              )}
            </div>

            <form
              onSubmit={handlePublishTeamWorkspace}
              data-testid="team-workspace-builder"
              className="lg:col-span-7 rounded-3xl border border-slate-200 bg-[#F9FAFB] p-6 sm:p-7 space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="team-name-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Team Name
                  </label>
                  <input
                    id="team-name-input"
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Core AI Platform"
                    className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lead-name-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Team Lead
                  </label>
                  <input
                    id="lead-name-input"
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder={user?.displayName || "Alex Rivera"}
                    className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="org-domain-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Domain Lock <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="org-domain-input"
                    type="text"
                    value={orgDomain}
                    onChange={(e) => setOrgDomain(e.target.value)}
                    placeholder="acme.dev"
                    className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label
                    htmlFor="due-date-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    <Calendar className="w-3 h-3 inline mr-1 text-[#4F46E5]" />
                    Target Deadline <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="due-date-input"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="target-score-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Target Mastery Score ({targetScore}%)
                  </label>
                  <input
                    id="target-score-input"
                    type="range"
                    min={70}
                    max={100}
                    step={5}
                    value={targetScore}
                    onChange={(e) => setTargetScore(Number(e.target.value))}
                    className="w-full accent-[#4F46E5] h-10 cursor-pointer"
                  />
                </div>
                <label className="flex items-center gap-2 h-10 px-3.5 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPeerScores}
                    onChange={(e) => setShowPeerScores(e.target.checked)}
                    className="accent-[#4F46E5] h-3.5 w-3.5"
                  />
                  <span>Peers can see quiz %</span>
                </label>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Assign Verified Courses ({selectedSlugs.length}/8 selected · curated &amp; cloud)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                  {selectableCourses.map((course) => {
                    const picked = selectedSlugs.includes(course.slug);
                    return (
                      <button
                        key={course.slug}
                        type="button"
                        onClick={() => toggleCourseSlug(course.slug)}
                        className={`text-left px-3.5 py-2.5 rounded-2xl border text-xs transition-colors cursor-pointer ${
                          picked
                            ? "border-[#4F46E5] bg-indigo-50/70 text-[#0B1220] font-semibold"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        <p className="truncate">{course.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {course.instructor} · {course.durationHours}h
                          {course.isCustomImported ? " · Community Edu" : ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {teamError && (
                <p role="alert" className="text-xs font-semibold text-rose-600">
                  {teamError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingTeam || (Boolean(user) && (!teamName.trim() || selectedSlugs.length === 0))}
                data-testid="publish-team-workspace"
                className="btn-press w-full h-11 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {!user
                  ? "Sign In to Launch Starter Pathway →"
                  : creatingTeam
                  ? "Publishing Verified Team Pathway..."
                  : "Publish 5-Seat Team Pathway →"}
              </button>
            </form>
          </div>
        </section>

        <section className="border-t border-slate-200/70 bg-[#FAFBFD] py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[#526071]">
            <p>
              Veyskill is founded and led by{" "}
              <strong className="text-[#0B1220]">Channu Patil (Channabasav)</strong>, Founder &amp;
              CEO, based in Bengaluru, Karnataka, India.
            </p>
            <div className="flex flex-wrap items-center gap-4 shrink-0 font-semibold">
              <Link href="/about" className="text-[#4F46E5] hover:underline">
                About &amp; Leadership
              </Link>
              <a
                href="https://www.linkedin.com/in/channu-patil-a61526371/"
                target="_blank"
                rel="me noopener noreferrer"
                className="text-slate-700 hover:text-[#0B1220]"
              >
                LinkedIn
              </a>
              <a
                href="https://x.com/ChannuPati6409"
                target="_blank"
                rel="me noopener noreferrer"
                className="text-slate-700 hover:text-[#0B1220]"
              >
                X
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
