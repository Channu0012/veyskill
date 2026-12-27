"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Database, Trash2 } from "lucide-react";
import {
  LegalDocumentShell,
  type LegalTocItem,
} from "@/components/LegalDocumentShell";
import {
  eraseAllLocalVeyskillData,
  getConsentSnapshot,
  getServerConsentSnapshot,
  openCookieSettingsModal,
  subscribeConsent,
} from "@/lib/consent";

const TOC: LegalTocItem[] = [
  { id: "overview", label: "1. Overview" },
  { id: "data-we-handle", label: "2. What data we handle" },
  { id: "how-we-use", label: "3. How data is used" },
  { id: "third-parties", label: "4. External services" },
  { id: "minors-institutions", label: "5. Minors & institutions" },
  { id: "rights", label: "6. Your privacy rights" },
  { id: "controls", label: "7. Live controls & erasure" },
  { id: "contact", label: "8. Retention & contact" },
];

const DATA_MATRIX = [
  {
    context: "Guest browsing (signed out)",
    data: "Lesson progress, quiz scores, notes, focus timer state, companion choice, cookie consent",
    storage: "Your browser only (localStorage + first-party cookies)",
    retention: "Until you clear browser data or click Erase",
  },
  {
    context: "Signed-in account",
    data: "Name, email, profile photo (Google), hashed password (email accounts), synced progress, streaks & rank XP",
    storage: "Protected session cookie + encrypted hosted cloud storage",
    retention: "While account remains active or until deletion request",
  },
  {
    context: "Issued certificates",
    data: "Confirmed learner name, course title, score average, issuance timestamp, SHA-256 hash",
    storage: "Public verification record (no password or private email exposed)",
    retention: "Retained so employers can verify issued links",
  },
  {
    context: "AI tutor prompts",
    data: "Your typed question plus active lesson title and syllabus context",
    storage: "Processed transiently to generate the study answer",
    retention: "Not sold or used for behavioral ad profiling",
  },
];

export default function PrivacyPolicyPage() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const [eraseReport, setEraseReport] = useState<{
    clearedStorageKeys: number;
    clearedCookies: number;
  } | null>(null);

  const handleEraseAll = () => {
    setEraseReport(eraseAllLocalVeyskillData());
  };

  return (
    <LegalDocumentShell
      title="Privacy Policy"
      summary="A clear, accurate breakdown of what stays on your device, what syncs when you sign in, how external services like YouTube and Google Sign-In behave, and how to control or erase your data."
      meta={[
        { label: "Effective date", value: "December 26, 2026" },
        { label: "Version", value: "2.1" },
        { label: "Frameworks", value: "DPDP 2023 · GDPR · CCPA" },
        { label: "Contact", value: "privacy@veyskill.in" },
      ]}
      toc={TOC}
    >
      <section id="overview" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">1. Overview</h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Veyskill is designed around data minimization. We do not sell personal information, we
            do not run third-party advertising trackers, and you can explore courses without
            creating an account.
          </p>
          <p>
            When you do choose to sign in, create courses, join a team cohort, or issue a public
            verification certificate, this policy explains exactly what is stored in your browser
            versus on our cloud infrastructure.
          </p>
        </div>
      </section>

      <section
        id="data-we-handle"
        className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          2. What data we handle (local vs. cloud)
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[620px]">
            <thead>
              <tr className="bg-[#F8FAFD] border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Context</th>
                <th className="py-3 px-4 font-semibold">Data processed</th>
                <th className="py-3 px-4 font-semibold">Where it lives</th>
                <th className="py-3 px-4 font-semibold">Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DATA_MATRIX.map((row) => (
                <tr key={row.context} className="align-top">
                  <td className="py-3.5 px-4 font-semibold text-[#0B1220] whitespace-nowrap">
                    {row.context}
                  </td>
                  <td className="py-3.5 px-4 text-[#526071] leading-relaxed">{row.data}</td>
                  <td className="py-3.5 px-4 text-[#526071] leading-relaxed">{row.storage}</td>
                  <td className="py-3.5 px-4 text-[#526071] leading-relaxed">{row.retention}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="how-we-use" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          3. How we use information
        </h2>
        <div className="vey-legal-prose space-y-2.5 text-sm sm:text-[15px]">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Authenticate your session securely using an HttpOnly signed cookie (<code>veyskill_session</code>).</li>
            <li>Sync course progress, notes, streaks, and optional leaderboard rankings across devices.</li>
            <li>Screen submitted URLs with EduGate so courses remain educational and safe for certificates.</li>
            <li>Issue publicly verifiable certificates only after all module checks pass at 70% or higher.</li>
            <li>Process team workspace invites, creator attribution requests, and compliance notices.</li>
          </ul>
          <p>
            Passwords for email accounts are stored exclusively as salted one-way cryptographic
            hashes and are never stored or logged in plain text.
          </p>
        </div>
      </section>

      <section
        id="third-parties"
        className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          4. External services we rely on
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            <strong>YouTube (Google LLC):</strong> Video lessons load inside privacy-enhanced
            official embeds (<code>youtube-nocookie.com</code>). When you play a video, YouTube
            may process standard technical connection data under Google&apos;s Privacy Policy and
            YouTube Terms of Service.
          </p>
          <p>
            <strong>Google sign-in &amp; cloud infrastructure:</strong> Account sign-in, cross-device
            progress sync, team records, certificates, and live study counters run on encrypted
            hosted cloud infrastructure configured with strict access controls.
          </p>
          <p>
            <strong>Web hosting:</strong> Standard server request logs are processed solely for
            reliability, abuse prevention, and security monitoring.
          </p>
        </div>
      </section>

      <section
        id="minors-institutions"
        className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          5. Minimum age (DPDP Act Sec. 9) &amp; institutional visibility
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            <strong>Minimum age &amp; verifiable consent (DPDP Act 2023 Sec. 9):</strong> Veyskill
            is intended for learners aged 18 or older, or younger learners accessing the platform
            with verifiable parental/guardian consent or through an authorized school, college, or
            coaching institution. In strict compliance with Section 9 of India&apos;s Digital
            Personal Data Protection Act, 2023, Veyskill never performs behavioral monitoring,
            profiling, or targeted advertising directed at children.
          </p>
          <p>
            <strong>Institutional &amp; university data visibility:</strong> When you join a
            verified College, University, Coaching Institute, or Team workspace using an invite
            code or domain verification link, your display name, enrolled pathway completion,
            module quiz scores, active streak days, and (for direct institutional administration)
            your verified email address are visible to that organization&apos;s authorized
            coordinators and may be included in institutional readiness CSV exports. University
            parent portals only receive student contact emails when your college explicitly enables
            contact sharing.
          </p>
        </div>
      </section>

      <section id="rights" className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          6. Your privacy rights
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
          <div className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-5 space-y-2">
            <p className="font-display font-bold text-[#0B1220]">India (DPDP Act 2023)</p>
            <p className="text-[#526071] leading-relaxed">
              Right to access, correct, and erase personal data, withdraw optional consent, and
              raise grievances via <strong>privacy@veyskill.in</strong>.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-5 space-y-2">
            <p className="font-display font-bold text-[#0B1220]">EU / UK (GDPR)</p>
            <p className="text-[#526071] leading-relaxed">
              Rights of access, rectification, erasure, restriction, data portability, and objection
              to processing, plus adjusting cookie preferences anytime.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#FAFBFD] p-5 space-y-2">
            <p className="font-display font-bold text-[#0B1220]">California (CCPA / CPRA)</p>
            <p className="text-[#526071] leading-relaxed">
              Right to know, delete, and correct personal information. Veyskill does not sell or
              share personal data for cross-context behavioral advertising.
            </p>
          </div>
        </div>
      </section>

      <section id="controls" className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          7. Live browser privacy controls &amp; local erasure
        </h2>
        <div className="rounded-3xl bg-[#FAFBFD] border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5] inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                This browser
              </p>
              <p className="text-sm text-[#0B1220]">
                Consent status:{" "}
                <strong>
                  {consent.decided
                    ? `Saved (Progress: ${consent.learningProgress ? "On" : "Off"}, Personalization: ${
                        consent.personalization ? "On" : "Off"
                      })`
                    : "Not chosen yet"}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={openCookieSettingsModal}
                className="btn-press h-9 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] cursor-pointer"
              >
                Cookie settings
              </button>
              <button
                type="button"
                onClick={handleEraseAll}
                className="btn-press h-9 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Erase local data</span>
              </button>
            </div>
          </div>

          {eraseReport && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2 text-xs sm:text-sm text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                Cleared <strong>{eraseReport.clearedStorageKeys}</strong> local storage records and{" "}
                <strong>{eraseReport.clearedCookies}</strong> Veyskill cookies on this browser.
              </span>
            </div>
          )}
        </div>
      </section>

      <section id="contact" className="scroll-mt-24 space-y-3">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          8. Self-serve export, account deletion &amp; contact
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Signed-in users can download a complete JSON copy of their account data or permanently
            delete their cloud account directly inside{" "}
            <Link href="/dashboard?tab=settings">Dashboard Settings</Link>, or hide their name
            from public rankings using anonymous ranking mode. You may also email{" "}
            <strong>privacy@veyskill.in</strong> from your registered address; we respond to
            verified privacy requests within 30 days.
          </p>
          <p>
            See our <Link href="/cookies">Cookie Policy</Link> for the exact list of HTTP cookies
            and browser storage keys used by Veyskill.
          </p>
        </div>
      </section>
    </LegalDocumentShell>
  );
}