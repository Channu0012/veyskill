"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillCredentialCrestIcon, VeyskillFlowLensIcon } from "@/components/VeyskillIcons";
import {
  acceptAllCookies,
  getConsentSnapshot,
  getLiveDocumentCookieSnapshot,
  getServerConsentSnapshot,
  getServerDocumentCookieSnapshot,
  openCookieSettingsModal,
  rejectOptionalCookies,
  saveCookiePreferences,
  subscribeConsent,
} from "@/lib/consent";

const COOKIE_INVENTORY = [
  {
    name: "veyskill_consent",
    type: "First-Party Cookie (HTTP Path /)",
    category: "Strictly Essential",
    retention: "365 days",
    purpose: "Stores your exact 2027 cookie preference selection (Essential, Progress, Personalization) with SameSite=Lax.",
  },
  {
    name: "veyskill_prefs",
    type: "First-Party Cookie (HTTP Path /)",
    category: "Personalization (Optional)",
    retention: "365 days (deleted if Essential Only)",
    purpose: "Remembers studio UI layout and continuous auto-advance preference across visits.",
  },
  {
    name: "veyskill_progress_v1",
    type: "Browser LocalStorage",
    category: "Learning Progress (User Initiated)",
    retention: "Until cleared by learner",
    purpose: "Persists module completion states, timestamps, quiz scores, and private study notes.",
  },
  {
    name: "veyskill_certificates_v1",
    type: "Browser LocalStorage",
    category: "Learning Progress (User Initiated)",
    retention: "Until cleared by learner",
    purpose: "Maintains minted SHA-256 credentials earned inside the browser assessment vault.",
  },
  {
    name: "veyskill_custom_courses_v1",
    type: "Browser LocalStorage",
    category: "Learning Progress (User Initiated)",
    retention: "Until cleared by learner",
    purpose: "Stores structured playlists and segmented long-form courses you created via Create Course.",
  },
];

export default function CookiesGovernancePage() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const [draftLearningProgress, setDraftLearningProgress] = useState<boolean | null>(null);
  const [draftPersonalization, setDraftPersonalization] = useState<boolean | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const learningProgress = draftLearningProgress ?? consent.learningProgress;
  const personalization = draftPersonalization ?? consent.personalization;

  const liveCookieString = useSyncExternalStore(
    subscribeConsent,
    getLiveDocumentCookieSnapshot,
    getServerDocumentCookieSnapshot
  );

  const handleSave = () => {
    saveCookiePreferences({ learningProgress, personalization });
    setDraftLearningProgress(null);
    setDraftPersonalization(null);
    setSavedNotice("Preferences updated and written cleanly to browser cookies.");
  };

  const handleAcceptAll = () => {
    acceptAllCookies();
    setDraftLearningProgress(null);
    setDraftPersonalization(null);
    setSavedNotice("All first-party preference categories enabled.");
  };

  const handleEssentialOnly = () => {
    rejectOptionalCookies();
    setDraftLearningProgress(null);
    setDraftPersonalization(null);
    setSavedNotice("Optional cookies disabled and expired cleanly (Essential Only active).");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-x-0 top-0 h-72" />
        <div className="relative max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 space-y-8">
        <header className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-7 sm:p-9 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-[#4F46E5]">
              <VeyskillFlowLensIcon className="w-4 h-4" />
              Cookie &amp; Storage Policy · 2027
            </span>
            <span className="text-xs font-mono-code font-semibold text-slate-500">
              Effective: January 2027
            </span>
          </div>

          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
            Cookie Governance &amp; Live Controls
          </h1>
          <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
            Inspect every browser cookie and storage record used by Veyskill in 2027 and modify your
            active preferences in real time below.
          </p>
        </header>

        {/* Live Preference Control Card */}
        <section
          aria-label="Live cookie consent controls"
          className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display font-bold text-lg text-[#0B1220]">
                Active Browser Consent State
              </h2>
              <p className="text-xs text-[#526071] mt-0.5">
                Status:{" "}
                <strong className="text-[#0B1220]">
                  {consent.decided
                    ? "Consent Recorded (2027 Policy Active)"
                    : "Awaiting Initial Choice"}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={openCookieSettingsModal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Modal Preferences</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Strictly Essential Cookies
                </p>
                <p className="text-xs text-[#526071]">
                  Required for storing your consent choice (
                  <code className="font-mono-code text-[#0B1220] bg-slate-100 px-1.5 py-0.5 rounded">
                    veyskill_consent
                  </code>
                  ) and site navigation.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#0D9488] text-xs font-bold shrink-0">
                Always Active
              </span>
            </div>

            <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Learning Progress &amp; Credential Storage
                </p>
                <p className="text-xs text-[#526071]">
                  Keeps completed lectures, graded quizzes, notes, and minted certificates synced.
                </p>
              </div>
              <input
                type="checkbox"
                checked={learningProgress}
                onChange={(e) => setDraftLearningProgress(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>

            <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Workspace Personalization Cookie
                </p>
                <p className="text-xs text-[#526071]">
                  Maintains{" "}
                  <code className="font-mono-code text-[#0B1220] bg-slate-100 px-1.5 py-0.5 rounded">
                    veyskill_prefs
                  </code>{" "}
                  for seamless studio layout and auto-advance preferences.
                </p>
              </div>
              <input
                type="checkbox"
                checked={personalization}
                onChange={(e) => setDraftPersonalization(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleSave}
              className="btn-press h-10 px-5 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Save Cookie Preferences
            </button>
            <button
              type="button"
              onClick={handleAcceptAll}
              className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={handleEssentialOnly}
              className="btn-press h-10 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Essential Only
            </button>
          </div>

          {savedNotice && (
            <p
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-900 inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{savedNotice}</span>
            </p>
          )}

          <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200 p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Live Document Cookie Snapshot
            </p>
            <p className="text-xs font-mono-code text-[#0B1220] break-all">{liveCookieString}</p>
          </div>
        </section>

        {/* Full Audit Table */}
        <section className="rounded-3xl bg-white border border-slate-200/90 overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#0B1220]">
              2027 Complete Cookie &amp; Storage Audit Table
            </h2>
            <VeyskillCredentialCrestIcon className="w-5 h-5" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#F9FAFB] border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-5 font-semibold">Key / Name</th>
                  <th className="py-3 px-5 font-semibold">Category</th>
                  <th className="py-3 px-5 font-semibold">Retention</th>
                  <th className="py-3 px-5 font-semibold">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COOKIE_INVENTORY.map((row) => (
                  <tr key={row.name} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono-code font-bold text-[#0B1220]">
                      {row.name}
                      <span className="block text-[11px] font-sans font-normal text-slate-500">
                        {row.type}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#4F46E5]">{row.category}</td>
                    <td className="py-3.5 px-5 text-slate-600 whitespace-nowrap">{row.retention}</td>
                    <td className="py-3.5 px-5 text-[#526071] leading-relaxed">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="text-xs text-slate-500 text-center">
          Need full data erasure on this browser? Visit our{" "}
          <Link href="/privacy" className="text-[#4F46E5] font-semibold hover:underline">
            Privacy Policy Controls
          </Link>
          .
        </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
