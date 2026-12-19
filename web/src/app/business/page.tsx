"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Layers, Users } from "lucide-react";
import { CURATED_COURSES } from "@/data/courses";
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
  VeyskillSparkIcon,
} from "@/components/VeyskillIcons";

const REVENUE_PILLARS = [
  {
    title: "1. Zero-Barrier Acquisition Wedge",
    metric: "Zero-Barrier Consumer Access",
    kind: "engine" as const,
    summary:
      "Learners adopt Veyskill for contextual AI Tutor support, quizzes, and verified certificates around top open YouTube lectures—driving organic credential sharing across engineering networks.",
  },
  {
    title: "2. Veyskill for Teams (B2B SaaS)",
    metric: "$18 / seat / mo",
    kind: "enterprise" as const,
    summary:
      "Engineering and operations leaders turn curated lectures and internal videos into structured pathways with SSO, mastery verification, and HRIS progress reporting.",
  },
  {
    title: "3. Recruiter Verified Hiring Feed",
    metric: "15% Success or $490/role",
    kind: "credential" as const,
    summary:
      "Organizations source talent who passed deterministic assessments on Deep Learning, Distributed Systems, or Cloud tracks rather than unverified keyword resumes.",
  },
  {
    title: "4. YouTube Educator Revenue Share",
    metric: "20% Creator Rev-Pool",
    kind: "flow" as const,
    summary:
      "Unlike re-hosting platforms, Veyskill routes every playback through official YouTube embeds and directs 20% of B2B curriculum revenue cleanly to original creators.",
  },
];

function renderPillarIcon(kind: (typeof REVENUE_PILLARS)[number]["kind"]) {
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
  const [seats, setSeats] = useState<number>(50);
  const [companyEmail, setCompanyEmail] = useState("");
  const [teamNote, setTeamNote] = useState("");
  const [pilotRequested, setPilotRequested] = useState(false);

  const [teamName, setTeamName] = useState("");
  const [leadName, setLeadName] = useState("");
  const [orgDomain, setOrgDomain] = useState("");
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    CURATED_COURSES[0]?.slug ?? "deep-learning-llms-zero-to-hero",
    CURATED_COURSES[1]?.slug ?? "system-design-distributed",
  ]);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [teamError, setTeamError] = useState<string | null>(null);

  const legacyCostPerYear = seats * 399;
  const veyskillCostPerYear = seats * 18 * 12;
  const annualSavings = Math.max(0, legacyCostPerYear - veyskillCostPerYear);
  const creatorRevSharePool = Math.round(veyskillCostPerYear * 0.2);

  const handleRequestPilot = (e: FormEvent) => {
    e.preventDefault();
    if (!companyEmail.trim()) return;
    setPilotRequested(true);
  };

  const toggleCourseSlug = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug].slice(0, 6)
    );
  };

  const handlePublishTeamWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!teamName.trim() || creatingTeam) return;
    setCreatingTeam(true);
    setTeamError(null);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamName: teamName.trim(),
          leadName: leadName.trim() || "Engineering Lead",
          organizationDomain: orgDomain.trim(),
          courseSlugs: selectedSlugs,
          targetScore: 80,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        team?: { teamId: string; [key: string]: unknown };
        initialMember?: { [key: string]: unknown };
        workspaceUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.team || !data.workspaceUrl) {
        setTeamError(data.error || "Unable to create shareable workspace.");
        return;
      }
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem("veyskill_teams_v1");
          const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
          map[data.team.teamId] = {
            team: data.team,
            members: data.initialMember ? [data.initialMember] : [],
          };
          window.localStorage.setItem("veyskill_teams_v1", JSON.stringify(map));
        } catch {
          // Ignore storage error
        }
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
        {/* Luminous Apple/Linear Enterprise Hero */}
        <section className="relative overflow-hidden bg-white py-12 sm:py-16 border-b border-slate-100">
          <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
          <div
            aria-hidden="true"
            className="animate-aurora pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-indigo-400/12 blur-3xl"
          />

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200 text-xs font-semibold text-[#4F46E5]">
                <VeyskillEnterpriseIcon className="w-4 h-4" />
                <span>Veyskill Enterprise Blueprint · 2027</span>
              </div>

              <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.06] tracking-tight text-[#0B1220]">
                Open For Individuals.{" "}
                <span className="block bg-gradient-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent mt-1">
                  Scalable Upskilling For Teams.
                </span>
              </h1>

              <p className="text-[#526071] text-sm sm:text-base max-w-2xl leading-relaxed">
                Engineering teams already learn cutting-edge AI, Docker, React, and Kubernetes on
                open video long before legacy course catalogs record a syllabus. Veyskill delivers
                verified organizational mastery while routing attribution and rev-share directly to
                original educators.
              </p>

              <div className="max-w-xl">
                <TeamAnalyticsVisual />
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#roi"
                  className="btn-press px-6 py-3 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
                >
                  <span>Calculate Team ROI</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <Link
                  href="/explore"
                  className="btn-press px-5 py-3 rounded-full bg-[#F9FAFB] hover:bg-white text-[#0B1220] text-sm font-semibold border border-slate-200"
                >
                  Browse Verified Curriculum
                </Link>
              </div>
            </div>

            {/* Interactive Team ROI & Creator Share Card */}
            <div id="roi" className="lg:col-span-5">
              <SpotlightTiltCard
                maxTiltDeg={3}
                className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-6 sm:p-8 shadow-xl space-y-6"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                      Interactive L&amp;D Estimator
                    </p>
                    <h2 className="font-display font-bold text-xl text-[#0B1220]">
                      Team ROI &amp; Creator Share
                    </h2>
                  </div>
                  <VeyskillSparkIcon className="w-6 h-6" />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <label
                      htmlFor="seat-slider"
                      className="font-semibold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Users className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                      Engineering Seats:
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
                    <p className="text-xs text-slate-500">Legacy MOOC ($399/yr est.)</p>
                    <p className="font-display font-bold text-lg text-slate-500 line-through tabular-nums">
                      ${legacyCostPerYear.toLocaleString()}/yr
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                    <p className="text-xs font-semibold text-[#4F46E5]">VEYSKILL ($18/mo)</p>
                    <p className="font-display font-extrabold text-lg text-[#0B1220] tabular-nums">
                      ${veyskillCostPerYear.toLocaleString()}/yr
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                      Annual L&amp;D Budget Saved
                    </span>
                    <span className="font-display font-extrabold text-xl text-[#0B1220] tabular-nums">
                      ${annualSavings.toLocaleString()}/yr
                    </span>
                  </div>
                  <p className="text-xs text-teal-900">
                    Includes <strong>${creatorRevSharePool.toLocaleString()}/yr</strong> shared
                    directly with YouTube educators viewed by your team.
                  </p>
                </div>
              </SpotlightTiltCard>
            </div>
          </div>
        </section>

        {/* 4 MONETIZATION FLYWHEELS */}
        <section id="monetization" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
          <ScrollReveal>
            <div className="max-w-3xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                Zero Video Production Overhead
              </span>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                How Veyskill Sustains Creators &amp; Teams
              </h2>
              <p className="text-sm text-[#526071]">
                Legacy marketplaces burn 40–60% of revenue filming proprietary courses and buying ads.
                Veyskill invests purely in structuring software, AI evaluation, and creator
                attribution.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {REVENUE_PILLARS.map((pillar, idx) => (
              <ScrollReveal key={pillar.title} delayMs={idx * 70}>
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

        {/* TRANSPARENT PLANS + PILOT ESTIMATE */}
        <section id="creators" className="bg-[#F9FAFB] border-t border-slate-200/70 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                Built With Creators — Transparent 2027 Tiers
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-3xl border border-teal-200 bg-white p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                    Individual Scholars
                  </p>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220]">
                    Open Access
                  </p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      All curated &amp; imported tracks
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      AI Study Tutor &amp; quizzes
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      SHA-256 credentials
                    </li>
                  </ul>
                </div>

                <div className="prism-ring-border rounded-3xl border border-[#4F46E5]/50 bg-white p-5 space-y-3 shadow-md">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                    Teams B2B
                  </p>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220]">
                    $18<span className="text-xs font-normal text-slate-500">/seat/mo</span>
                  </p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                      Private company pathways
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                      Quiz verification &amp; SSO
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" />
                      20% Creator Rev-Share
                    </li>
                  </ul>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0B1220]">
                    Enterprise &amp; Hiring
                  </p>
                  <p className="font-display font-extrabold text-2xl text-[#0B1220]">Custom</p>
                  <ul className="space-y-2 text-xs text-[#526071]">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0B1220] shrink-0" />
                      Verification API access
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0B1220] shrink-0" />
                      Verified candidate shortlists
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0B1220] shrink-0" />
                      Dedicated SLA &amp; SCORM sync
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-xs space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                <VeyskillAiPrismIcon className="w-4 h-4" />
                <span>Launch A 14-Day Team Pilot</span>
              </div>

              {pilotRequested ? (
                <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 space-y-2">
                  <p className="font-display font-bold text-base text-[#0B1220]">
                    Pilot Workspace Plan Prepared ({seats} Seats)
                  </p>
                  <p className="text-xs text-teal-900 leading-relaxed">
                    Recorded configuration preview for <strong>{companyEmail}</strong> at{" "}
                    <strong>${veyskillCostPerYear.toLocaleString()}/yr</strong> (estimated{" "}
                    <strong>${annualSavings.toLocaleString()}/yr saved</strong> vs legacy MOOC
                    licensing).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPilotRequested(false);
                      setCompanyEmail("");
                      setTeamNote("");
                    }}
                    className="text-xs font-bold text-[#0D9488] underline cursor-pointer"
                  >
                    Configure another team quote
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRequestPilot} className="space-y-3">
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
                  <button
                    type="submit"
                    className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold cursor-pointer"
                  >
                    Generate {seats}-Seat Pilot Estimate
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Interactive Assignable Team Pathway Workspace Builder */}
        <section id="workspace-builder" className="py-14 bg-white border-t border-slate-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <Layers className="w-4 h-4" />
                Live Assignable Workspaces
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                Launch A Shareable Team Onboarding Pathway
              </h2>
              <p className="text-sm text-[#526071] leading-relaxed">
                Bundle curated engineering and design tracks into a single live team URL stored in
                Cloud Firestore. Share the link with engineers so everyone syncs assessment
                scores and verified completion badges on one board.
              </p>
              <p className="text-xs text-slate-500">
                Includes automated 20% YouTube Educator attribution split across assigned tracks.
              </p>
            </div>

            <form
              onSubmit={handlePublishTeamWorkspace}
              data-testid="team-workspace-builder"
              className="lg:col-span-7 rounded-3xl border border-slate-200 bg-[#F9FAFB] p-6 sm:p-7 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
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
                    placeholder="Alex Rivera"
                    className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="org-domain-input"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Company Domain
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

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Assign Verified Courses ({selectedSlugs.length} selected)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CURATED_COURSES.slice(0, 6).map((course) => {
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
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {teamError && (
                <p className="text-xs font-semibold text-rose-600">{teamError}</p>
              )}

              <button
                type="submit"
                disabled={creatingTeam || !teamName.trim()}
                data-testid="publish-team-workspace"
                className="btn-press w-full h-11 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {creatingTeam
                  ? "Publishing Live Team Workspace..."
                  : "Publish Shareable Team Pathway →"}
              </button>
            </form>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
