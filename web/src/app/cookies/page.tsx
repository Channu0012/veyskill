"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, RotateCcw } from "lucide-react";
import {
  LegalDocumentShell,
  type LegalTocItem,
} from "@/components/LegalDocumentShell";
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

const TOC: LegalTocItem[] = [
  { id: "summary", label: "1. How we use cookies" },
  { id: "manage", label: "2. Manage preferences" },
  { id: "http-cookies", label: "3. HTTP cookies table" },
  { id: "local-storage", label: "4. Local storage keys" },
  { id: "browser-controls", label: "5. Browser controls" },
];

const HTTP_COOKIES = [
  {
    name: "veyskill_session",
    category: "Strictly essential",
    attributes: "HttpOnly · SameSite=Lax · Secure (HTTPS)",
    duration: "14 days",
    purpose: "Maintains your signed-in Google or email session securely on the server.",
  },
  {
    name: "veyskill_oauth_state",
    category: "Strictly essential",
    attributes: "HttpOnly · SameSite=Lax · Secure (HTTPS)",
    duration: "10 minutes (transient)",
    purpose: "Protects Google Sign-In callbacks against cross-site request forgery (CSRF).",
  },
  {
    name: "veyskill_owner_key",
    category: "Strictly essential",
    attributes: "HttpOnly · SameSite=Lax · Secure (HTTPS)",
    duration: "1 year",
    purpose: "Lets course creators delete or manage custom courses they created without exposing private identifiers.",
  },
  {
    name: "veyskill_consent",
    category: "Strictly essential",
    attributes: "First-party · SameSite=Lax · Secure (HTTPS)",
    duration: "365 days",
    purpose: "Remembers your exact cookie preference decision so you are not asked on every page load.",
  },
  {
    name: "veyskill_prefs",
    category: "Personalization (optional)",
    attributes: "First-party · SameSite=Lax · Secure (HTTPS)",
    duration: "365 days (removed when declined)",
    purpose: "Stores studio layout and auto-advance preferences only when personalization is enabled.",
  },
];

const LOCAL_STORAGE_KEYS = [
  {
    name: "veyskill_progress_v1",
    category: "Learning progress",
    purpose: "Completed lessons, module quiz scores, concept defenses, and private lesson notes.",
  },
  {
    name: "veyskill_certificates_v1",
    category: "Learning progress",
    purpose: "Local cache of earned certificate records and verification links.",
  },
  {
    name: "veyskill_custom_courses_v1",
    category: "Learning progress",
    purpose: "Structured playlists, long-video splits, and batches created in Course Studio.",
  },
  {
    name: "veyskill_learner_name_v1",
    category: "Learning progress",
    purpose: "Confirmed learner display name used for local certificate previews.",
  },
  {
    name: "veyskill_activity_counts_v1 & veyskill_focus_minutes_v1",
    category: "Learning progress",
    purpose: "Daily study counts and completed focus minutes that power the 365-day activity heatmap.",
  },
  {
    name: "veyskill_focus_timer_v1",
    category: "Learning progress",
    purpose: "Active Focus/Break timer minutes, chime toggle, and daily session count.",
  },
  {
    name: "veyskill_timer_theme_v1, veyskill_timer_ambient_v1 & veyskill_timer_pos_v1",
    category: "Personalization",
    purpose: "Selected Focus Timer background scene, ambient sound volume, and floating dock coordinates.",
  },
  {
    name: "veyskill_companion_pref_v1, veyskill_user_gender_v1 & veyskill_companion_*",
    category: "Personalization",
    purpose: "Study buddy selection (Momo, Mili, or Off), cadence, sound toggle, and snooze state.",
  },
  {
    name: "veyskill_study_prefs_v1",
    category: "Personalization",
    purpose: "Optional study goal, companion vibe, and daily minute target preferences.",
  },
  {
    name: "veyskill_recent_searches_v1",
    category: "Study utility",
    purpose: "Recent catalog search queries shown inside the quick search bar.",
  },
  {
    name: "veyskill_inst_onboarding_draft_v1 (sessionStorage)",
    category: "Strictly transient",
    purpose: "Temporary form draft during institutional onboarding; cleared when your tab closes.",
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
    setSavedNotice("Your cookie preferences have been updated on this browser.");
  };

  const handleAcceptAll = () => {
    acceptAllCookies();
    setDraftLearningProgress(null);
    setDraftPersonalization(null);
    setSavedNotice("All first-party cookie categories enabled.");
  };

  const handleEssentialOnly = () => {
    rejectOptionalCookies();
    setDraftLearningProgress(null);
    setDraftPersonalization(null);
    setSavedNotice("Optional cookies disabled. Essential cookies remain active.");
  };

  return (
    <LegalDocumentShell
      title="Cookie Policy"
      summary="A complete inventory of every HTTP cookie and local browser storage key used on Veyskill, with live controls you can change at any time."
      meta={[
        { label: "Effective date", value: "December 26, 2026" },
        { label: "Version", value: "2.1" },
        { label: "Ad trackers", value: "None (0)" },
        { label: "Contact", value: "privacy@veyskill.in" },
      ]}
      toc={TOC}
    >
      <section id="summary" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          1. How Veyskill uses cookies
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Cookies are small text files saved by your browser to keep websites functioning reliably.
            Veyskill uses only <strong>first-party cookies</strong> required for sign-in security,
            consent tracking, and optional workspace preferences.
          </p>
          <p>
            We do not place third-party advertising pixels, retargeting tags, or cross-site
            analytics cookies. Note that embedded YouTube lessons load via{" "}
            <code>youtube-nocookie.com</code> and are governed by Google&apos;s cookie terms once you
            start playback.
          </p>
        </div>
      </section>

      <section id="manage" className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-xl text-[#0B1220]">
            2. Manage preferences on this browser
          </h2>
          <button
            type="button"
            onClick={openCookieSettingsModal}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open quick dialog</span>
          </button>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-[#526071]">
            Status:{" "}
            <strong className="text-[#0B1220]">
              {consent.decided ? "Preference saved" : "Waiting for your first choice"}
            </strong>
          </p>

          <div className="space-y-2.5">
            <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Strictly essential cookies
                </p>
                <p className="text-xs text-[#526071]">
                  Sign-in session security, CSRF protection, and saving this preference choice.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#0D9488] text-xs font-bold shrink-0">
                Always on
              </span>
            </div>

            <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50 transition-colors">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Learning progress &amp; study storage
                </p>
                <p className="text-xs text-[#526071]">
                  Stores lesson completion, quiz attempts, study notes, and heatmap activity.
                </p>
              </div>
              <input
                type="checkbox"
                checked={learningProgress}
                onChange={(e) => setDraftLearningProgress(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5] cursor-pointer shrink-0"
              />
            </label>

            <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50 transition-colors">
              <div>
                <p className="font-display font-bold text-sm text-[#0B1220]">
                  Workspace personalization
                </p>
                <p className="text-xs text-[#526071]">
                  Writes <code>veyskill_prefs</code> to remember layout and auto-advance choices.
                </p>
              </div>
              <input
                type="checkbox"
                checked={personalization}
                onChange={(e) => setDraftPersonalization(e.target.checked)}
                className="h-4 w-4 accent-[#4F46E5] cursor-pointer shrink-0"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleEssentialOnly}
              className="btn-press h-9 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold cursor-pointer"
            >
              Essential only
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="btn-press h-9 px-4 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold cursor-pointer"
            >
              Save choices
            </button>
            <button
              type="button"
              onClick={handleAcceptAll}
              className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Accept all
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

          <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200 p-4 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Readable client cookies right now
            </p>
            <p className="text-xs font-mono-code text-[#0B1220] break-all">{liveCookieString}</p>
            <p className="text-[11px] text-slate-500 pt-1">
              Note: <code>HttpOnly</code> security cookies (such as <code>veyskill_session</code>)
              are intentionally hidden from browser scripts for your protection.
            </p>
          </div>
        </div>
      </section>

      <section
        id="http-cookies"
        className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">3. HTTP cookies inventory</h2>
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[660px]">
            <thead>
              <tr className="bg-[#F8FAFD] border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Cookie name</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Duration</th>
                <th className="py-3 px-4 font-semibold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {HTTP_COOKIES.map((row) => (
                <tr key={row.name} className="align-top">
                  <td className="py-3.5 px-4 font-mono-code font-bold text-[#0B1220] whitespace-nowrap">
                    {row.name}
                    <span className="block font-sans font-normal text-[11px] text-slate-500 mt-0.5">
                      {row.attributes}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-[#4F46E5] font-medium whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{row.duration}</td>
                  <td className="py-3.5 px-4 text-[#526071] leading-relaxed">{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section
        id="local-storage"
        className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          4. Browser local storage keys
        </h2>
        <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
          When optional <strong>Learning progress</strong> or <strong>Personalization</strong>{" "}
          storage is switched off in your cookie preferences, Veyskill keeps values strictly in
          temporary tab memory and does not persist those keys to browser{" "}
          <code>localStorage</code>.
        </p>
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[540px]">
            <thead>
              <tr className="bg-[#F8FAFD] border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Storage key</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {LOCAL_STORAGE_KEYS.map((row) => (
                <tr key={row.name} className="align-top">
                  <td className="py-3.5 px-4 font-mono-code font-semibold text-[#0B1220]">
                    {row.name}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">{row.category}</td>
                  <td className="py-3.5 px-4 text-[#526071] leading-relaxed">{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="browser-controls" className="scroll-mt-24 space-y-3">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          5. Clearing cookies in your browser
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            You can clear or block cookies anytime inside Chrome, Safari, Edge, or Firefox privacy
            settings. Blocking strictly essential cookies may prevent Google or email sign-in from
            persisting across page reloads.
          </p>
          <p>
            To remove all Veyskill local storage and preference cookies in one step, use the{" "}
            <Link href="/privacy#controls">Erase local data control</Link> on our Privacy Policy.
          </p>
        </div>
      </section>
    </LegalDocumentShell>
  );
}