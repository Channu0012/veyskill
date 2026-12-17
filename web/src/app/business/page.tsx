"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  DollarSign,
  Globe,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const REVENUE_PILLARS = [
  {
    title: "1. Zero-Cost Acquisition Wedge",
    metric: "Zero-Barrier Consumer Access",
    summary:
      "Learners adopt Veyskill for contextual AI Tutor support, quizzes, and verified certificates around top open YouTube lectures — cutting CAC near zero via organic sharing on LinkedIn.",
  },
  {
    title: "2. VEYSKILL for Teams (B2B SaaS)",
    metric: "$18 / seat / mo",
    summary:
      "Engineering and ops leaders turn curated YouTube talks into compliance-tracked private skill paths with SSO, AI guardrails, and Slack/HRIS progress digests.",
  },
  {
    title: "3. Recruiter Verified Hiring Feed",
    metric: "15% Success or $490/role",
    summary:
      "Companies source candidates who proved real mastery on Karpathy GPT or Kubernetes exams rather than trusting unverified keyword resumes.",
  },
  {
    title: "4. YouTube Educator Revenue Share",
    metric: "20% Creator Rev-Pool",
    summary:
      "Unlike piracy sites, VEYSKILL drives official YouTube embeds + shares 20% of B2B curriculum revenue cleanly back with original creators.",
  },
];

export default function BusinessMonetizationPage() {
  const [seats, setSeats] = useState<number>(50);
  const [companyEmail, setCompanyEmail] = useState("");
  const [teamNote, setTeamNote] = useState("");
  const [pilotRequested, setPilotRequested] = useState(false);

  const legacyCostPerYear = seats * 399;
  const veyskillCostPerYear = seats * 18 * 12;
  const annualSavings = Math.max(0, legacyCostPerYear - veyskillCostPerYear);
  const creatorRevSharePool = Math.round(veyskillCostPerYear * 0.2);

  const handleRequestPilot = (e: FormEvent) => {
    e.preventDefault();
    if (!companyEmail.trim()) return;
    setPilotRequested(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      <main className="flex-1">
        {/* Enterprise Hero */}
        <section className="bg-[#0A2540] text-white py-14 border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-sky-300">
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>VEYSKILL Scalable Monetization Blueprint</span>
              </div>
              <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-tight">
                Open For Individuals. A Billion-Dollar Upskilling &amp; Verification Engine For Teams.
              </h1>
              <p className="text-slate-300 text-base max-w-2xl leading-relaxed">
                Your engineers already learn the newest AI, Docker, React, and Kubernetes tools on
                YouTube before legacy course libraries even record a syllabus. VEYSKILL gives teams
                structured verification while keeping consumer access universally open.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#roi"
                  className="btn-press px-5 py-3 rounded-xl bg-[#0056D2] hover:bg-[#00419E] text-white text-sm font-semibold"
                >
                  Calculate Team ROI
                </a>
                <Link
                  href="/explore"
                  className="btn-press px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold border border-white/15"
                >
                  Browse Verified Curriculum
                </Link>
              </div>
            </div>

            {/* Interactive Team ROI & Creator Share Card */}
            <div id="roi" className="lg:col-span-5 rounded-2xl bg-white text-slate-900 p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0056D2]">
                    Interactive L&amp;D Estimator
                  </p>
                  <h2 className="font-display font-bold text-xl text-slate-900">
                    Enterprise Team ROI Calculator
                  </h2>
                </div>
                <Building2 className="w-6 h-6 text-[#0056D2]" aria-hidden="true" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="seat-slider" className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    Team Engineering Seats:
                  </label>
                  <span className="font-display font-extrabold text-lg text-[#0056D2] tabular-nums">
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
                  className="w-full accent-[#0056D2] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>5 seats</span>
                  <span>250 seats</span>
                  <span>500 seats</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Legacy MOOC ($399/yr est.)</p>
                  <p className="font-display font-bold text-lg text-slate-700 line-through tabular-nums">
                    ${legacyCostPerYear.toLocaleString()}/yr
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F0F6FF] border border-blue-200">
                  <p className="text-xs font-semibold text-[#0056D2]">VEYSKILL ($18/mo)</p>
                  <p className="font-display font-extrabold text-lg text-[#0A2540] tabular-nums">
                    ${veyskillCostPerYear.toLocaleString()}/yr
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Annual L&amp;D Budget Saved
                  </span>
                  <span className="font-display font-extrabold text-xl text-emerald-900 tabular-nums">
                    ${annualSavings.toLocaleString()}/yr
                  </span>
                </div>
                <p className="text-xs text-emerald-800">
                  Includes <strong>${creatorRevSharePool.toLocaleString()}/yr</strong> shared
                  directly with YouTube educators viewed by your team.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4 MONETIZATION FLYWHEELS */}
        <section id="monetization" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-8">
          <div className="max-w-3xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0056D2]">
              Why VEYSKILL Scales With Zero Video Production Burn
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
              Four-Layer Monetization Architecture
            </h2>
            <p className="text-sm text-slate-600">
              Every traditional course marketplace spends 40–60% of revenue filming courses and paying
              Google/Meta ads. VEYSKILL flips the unit economics upside down.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {REVENUE_PILLARS.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-lg text-slate-900">
                    {pillar.title}
                  </h3>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#F0F6FF] text-[#0056D2] shrink-0">
                    {pillar.metric}
                  </span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{pillar.summary}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CREATOR SYMBIOSIS + TEAM TIERS */}
        <section id="creators" className="bg-white border-y border-slate-200 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
                Built With Creators — Transparent Pricing Tiers
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Learners
                  </p>
                  <p className="font-display font-extrabold text-2xl text-slate-900">$0 Forever</p>
                  <ul className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      All curated &amp; imported tracks
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      AI Study Tutor &amp; quizzes
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      SHA-256 certificates
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border-2 border-[#0056D2] bg-white p-5 space-y-3 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#0056D2]">
                    Teams B2B
                  </p>
                  <p className="font-display font-extrabold text-2xl text-slate-900">
                    $18<span className="text-xs font-normal text-slate-500">/seat/mo</span>
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0056D2]" />
                      Private company pathways
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0056D2]" />
                      Quiz verification &amp; SSO
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0056D2]" />
                      20% Creator Rev-Share
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Enterprise &amp; Hiring
                  </p>
                  <p className="font-display font-extrabold text-2xl text-slate-900">Custom</p>
                  <ul className="space-y-2 text-xs text-slate-700">
                    <li className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
                      Credential Verification API
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-slate-700" />
                      Verified Candidate Shortlists
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-700" />
                      Dedicated SLA &amp; SCORM sync
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Interactive Pilot Inquiry Card */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0056D2]">
                <DollarSign className="w-4 h-4" aria-hidden="true" />
                <span>Launch A 14-Day Team Pilot</span>
              </div>

              {pilotRequested ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <p className="font-display font-bold text-base text-emerald-950">
                    Pilot Workspace Plan Prepared ({seats} Seats)
                  </p>
                  <p className="text-xs text-emerald-800 leading-relaxed">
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
                    className="text-xs font-bold text-emerald-900 underline cursor-pointer"
                  >
                    Configure another team quote
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRequestPilot} className="space-y-3">
                  <div>
                    <label htmlFor="work-email" className="block text-xs font-semibold text-slate-700 mb-1">
                      Work Email
                    </label>
                    <input
                      id="work-email"
                      type="email"
                      required
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      placeholder="vp-eng@company.com"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0056D2]"
                    />
                  </div>
                  <div>
                    <label htmlFor="team-skills" className="block text-xs font-semibold text-slate-700 mb-1">
                      Priority Skills Track
                    </label>
                    <input
                      id="team-skills"
                      type="text"
                      value={teamNote}
                      onChange={(e) => setTeamNote(e.target.value)}
                      placeholder="e.g. LLM Systems, Kubernetes, SQL"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:border-[#0056D2]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-press w-full h-11 rounded-xl bg-[#0056D2] hover:bg-[#00419E] text-white text-sm font-semibold cursor-pointer"
                  >
                    Generate {seats}-Seat Pilot Estimate
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
