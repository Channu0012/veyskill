"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Cookie, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import {
  acceptAllCookies,
  getConsentSnapshot,
  getServerConsentSnapshot,
  OPEN_COOKIE_SETTINGS_EVENT,
  openCookieSettingsModal,
  rejectOptionalCookies,
  saveCookiePreferences,
  subscribeConsent,
} from "@/lib/consent";

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={openCookieSettingsModal}
      className={
        className ??
        "hover:text-[#4F46E5] transition-colors cursor-pointer text-left"
      }
    >
      Cookie Settings
    </button>
  );
}

export function CookieConsentBanner() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [draftLearningProgress, setDraftLearningProgress] = useState(true);
  const [draftPersonalization, setDraftPersonalization] = useState(false);

  useEffect(() => {
    const handleOpen = () => {
      const current = getConsentSnapshot();
      setDraftLearningProgress(current.decided ? current.learningProgress : true);
      setDraftPersonalization(current.decided ? current.personalization : false);
      setModalOpen(true);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
    return () => {
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpen);
    };
  }, []);

  const handleAcceptAll = () => {
    acceptAllCookies();
    setModalOpen(false);
  };

  const handleEssentialOnly = () => {
    rejectOptionalCookies();
    setModalOpen(false);
  };

  const handleSaveCustom = () => {
    saveCookiePreferences({
      learningProgress: draftLearningProgress,
      personalization: draftPersonalization,
    });
    setModalOpen(false);
  };

  return (
    <>
      {/* Non-blocking Floating Privacy Banner (shown until user makes a real choice) */}
      {!consent.decided && !modalOpen && (
        <aside
          role="dialog"
          aria-label="Cookie and privacy preferences"
          className="no-print fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:max-w-md z-50 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-[0_24px_48px_-12px_rgba(11,18,32,0.18)] p-5 space-y-4 animate-fade-up"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-indigo-50 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                <Cookie className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display font-bold text-sm text-[#0B1220]">
                  Cookie &amp; Storage Transparency
                </h2>
                <p className="text-[11px] font-medium text-[#0D9488]">
                  Zero third-party ad trackers
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleEssentialOnly}
              aria-label="Use essential cookies only"
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-xs text-[#526071] leading-relaxed">
            Veyskill uses essential cookies to keep security &amp; workspace routing intact, plus
            optional preferences to remember your quiz progress and studio layout across sessions.
            Read our{" "}
            <Link href="/cookies" className="text-[#4F46E5] font-semibold hover:underline">
              2027 Cookie Policy
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[#4F46E5] font-semibold hover:underline">
              Privacy Policy
            </Link>
            .
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleAcceptAll}
              className="btn-press flex-1 min-w-[120px] h-9 px-3.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={handleEssentialOnly}
              className="btn-press flex-1 min-w-[115px] h-9 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftLearningProgress(consent.learningProgress);
                setDraftPersonalization(consent.personalization);
                setModalOpen(true);
              }}
              aria-label="Customize cookie preferences"
              className="btn-press h-9 px-3 rounded-full text-slate-600 hover:text-[#4F46E5] hover:bg-indigo-50/70 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Customize</span>
            </button>
          </div>
        </aside>
      )}

      {/* Detailed Cookie Settings Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Veyskill Cookie Preferences"
          className="no-print fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-fade-up">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  Privacy &amp; Cookie Preferences (2027)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close cookie preferences"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs sm:text-sm">
              <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-display font-bold text-[#0B1220]">
                    1. Strictly Essential Cookies
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Stores your cryptographic consent stamp (<code>veyskill_consent</code>) and
                    keeps core page navigation and CSRF boundaries secure. Always enabled.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#0D9488] text-[11px] font-bold shrink-0">
                  Always On
                </span>
              </div>

              <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50">
                <div className="space-y-1">
                  <p className="font-display font-bold text-[#0B1220]">
                    2. Learning Progress &amp; Quiz Storage
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Remembers completed lessons, study notes, and SHA-256 credentials inside your
                    browser across study visits.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftLearningProgress}
                  onChange={(e) => setDraftLearningProgress(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#4F46E5] shrink-0"
                />
              </label>

              <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50">
                <div className="space-y-1">
                  <p className="font-display font-bold text-[#0B1220]">
                    3. Workspace Personalization Cookie
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Maintains your preferred studio layout, auto-advance state, and ambient theme
                    via <code>veyskill_prefs</code>.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftPersonalization}
                  onChange={(e) => setDraftPersonalization(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#4F46E5] shrink-0"
                />
              </label>
            </div>

            <div className="px-6 py-4 bg-[#F9FAFB] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <Link
                href="/cookies"
                onClick={() => setModalOpen(false)}
                className="text-xs font-semibold text-[#4F46E5] hover:underline"
              >
                Inspect Cookie Inventory →
              </Link>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleEssentialOnly}
                  className="btn-press h-9 px-4 rounded-full border border-slate-200 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="btn-press h-9 px-4 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Preferences
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
