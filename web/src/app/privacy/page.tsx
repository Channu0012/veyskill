"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Database, ShieldCheck, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";
import {
  eraseAllLocalVeyskillData,
  getConsentSnapshot,
  getServerConsentSnapshot,
  openCookieSettingsModal,
  subscribeConsent,
} from "@/lib/consent";

const DATA_PRINCIPLES = [
  {
    title: "Local-First Study Architecture",
    detail:
      "Course progress, quiz attempt scores, personal notes, and custom imported playlists are stored locally inside your own browser storage rather than sold or profiled across ad networks.",
  },
  {
    title: "Minimal First-Party Cookies Only",
    detail:
      "Veyskill uses zero third-party behavioral ad cookies or cross-site pixels. First-party cookies record only your privacy preference stamp and optional studio display preferences.",
  },
  {
    title: "Official YouTube IFrame Player Boundaries",
    detail:
      "When you click Play on a lecture, the embedded frame communicates directly with YouTube (Google LLC) subject to Google's privacy and embed policies. Veyskill does not inject tracking scripts inside video streams.",
  },
  {
    title: "Contextual AI Tutor Handling",
    detail:
      "Questions submitted in Ask AI Tutor include only the active lesson outline and your immediate prompt so responses remain accurate. Prompts are never sold to third-party data brokers.",
  },
  {
    title: "2027 Global Rights (GDPR, CCPA/CPRA & DPDP Compliant)",
    detail:
      "You have the immediate right to inspect, export (via certificate PDF/verification links), restrict optional cookies, or permanently erase all local study data on this device.",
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
    const result = eraseAllLocalVeyskillData();
    setEraseReport(result);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-x-0 top-0 h-72" />
        <div className="relative max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 space-y-8">
        <header className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-7 sm:p-9 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-xs font-bold text-[#0D9488]">
              <VeyskillCredentialCrestIcon className="w-4 h-4" />
              Privacy Governance · 2027
            </span>
            <span className="text-xs font-mono-code font-semibold text-slate-500">
              Updated: January 2027
            </span>
          </div>

          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
            Privacy Policy
          </h1>
          <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
            How Veyskill handles learner progress, first-party cookies, creator embeds, and your
            immediate data-erasure rights under 2027 global privacy standards.
          </p>
        </header>

        {/* Live Data Control & Right-to-Erasure Panel */}
        <section
          aria-label="Live privacy controls and data erasure"
          className="rounded-3xl bg-white border border-indigo-200/80 shadow-xs p-6 sm:p-7 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5] inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                Live Browser Privacy Controls
              </p>
              <h2 className="font-display font-bold text-lg text-[#0B1220]">
                Exercise Right to Restrict or Erase Local Data
              </h2>
              <p className="text-xs sm:text-sm text-[#526071]">
                Current Cookie Consent:{" "}
                <strong className="text-[#0B1220]">
                  {consent.decided
                    ? `Active (Progress: ${consent.learningProgress ? "On" : "Off"}, Personalization: ${
                        consent.personalization ? "On" : "Off"
                      })`
                    : "Pending Decision"}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openCookieSettingsModal}
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] cursor-pointer"
              >
                Cookie Settings
              </button>
              <button
                type="button"
                onClick={handleEraseAll}
                className="btn-press h-10 px-4 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Erase My Local Data</span>
              </button>
            </div>
          </div>

          {eraseReport && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                Completed local erasure: removed{" "}
                <strong>{eraseReport.clearedStorageKeys}</strong> browser storage records and expired{" "}
                <strong>{eraseReport.clearedCookies}</strong> Veyskill cookies.
              </span>
            </div>
          )}
        </section>

        {/* Detailed Policy Sections */}
        <section className="rounded-3xl bg-white border border-slate-200/90 divide-y divide-slate-100">
          {DATA_PRINCIPLES.map((item) => (
            <article key={item.title} className="p-6 sm:p-8 space-y-2.5">
              <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
                <span>{item.title}</span>
              </h2>
              <p className="text-sm text-[#526071] leading-relaxed">{item.detail}</p>
            </article>
          ))}

          <article className="p-6 sm:p-8 space-y-2.5">
            <h2 className="font-display font-bold text-lg text-[#0B1220]">
              Data Protection &amp; Regulatory Contact (2027)
            </h2>
            <p className="text-sm text-[#526071] leading-relaxed">
              For enterprise DPA documentation, regulatory audit inquiries, or formal data
              requests, contact Veyskill&apos;s Data Protection Office at{" "}
              <strong className="text-[#0B1220]">privacy@veyskill.org</strong> or review our{" "}
              <Link href="/cookies" className="text-[#4F46E5] font-semibold hover:underline">
                live Cookie Governance table
              </Link>
              .
            </p>
          </article>
        </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
