"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
      Cookie settings
    </button>
  );
}

/**
 * First-open cookie & storage notice styled to Apple / Google standards:
 * - Centered bottom frosted bar so it never collides with the left 3D buddy
 *   or right 3D jelly Genie Water timer.
 * - Balanced choice parity: Essential only, Manage preferences, and Accept all.
 * - Closes preferences modal cleanly on Escape without silently accepting optional cookies.
 */
export function CookieConsentBanner() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [draftLearningProgress, setDraftLearningProgress] = useState(true);
  const [draftPersonalization, setDraftPersonalization] = useState(false);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const closeModal = () => {
    setModalOpen(false);
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && typeof prev.focus === "function") {
      setTimeout(() => prev.focus(), 0);
    }
  };

  useEffect(() => {
    const handleOpen = () => {
      if (typeof document !== "undefined") {
        previousFocusRef.current = document.activeElement as HTMLElement | null;
      }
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

  useEffect(() => {
    if (!modalOpen) return;
    const container = modalCardRef.current;
    const focusTimer = setTimeout(() => {
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      focusables[0]?.focus();
    }, 0);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [modalOpen]);

  const handleAcceptAll = () => {
    acceptAllCookies();
    closeModal();
  };

  const handleEssentialOnly = () => {
    rejectOptionalCookies();
    closeModal();
  };

  const handleSaveCustom = () => {
    saveCookiePreferences({
      learningProgress: draftLearningProgress,
      personalization: draftPersonalization,
    });
    closeModal();
  };

  return (
    <>
      {/* First-Open Compact Bottom-Center Frosted Privacy Bar */}
      {!consent.decided && !modalOpen && (
        <aside
          role="dialog"
          aria-label="Cookie and privacy choices"
          data-testid="cookie-consent-banner"
          className="no-print fixed bottom-4 inset-x-4 mx-auto max-w-4xl z-50 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-[0_24px_60px_-18px_rgba(11,18,32,0.22),0_2px_8px_rgba(11,18,32,0.05)] p-4 sm:px-5 sm:py-4 animate-cookie-dock-in"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-slate-100 border border-slate-200/80 text-[#0B1220] inline-flex items-center justify-center shrink-0 mt-0.5">
                <Cookie className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h2 className="font-display font-bold text-sm text-[#0B1220]">
                  Your privacy choices on Veyskill
                </h2>
                <p className="text-xs text-[#526071] leading-relaxed">
                  We use essential cookies to keep sign-in and site security working. With your
                  permission, we also remember study progress and workspace preferences. We do not
                  sell personal data or run third-party advertising trackers.{" "}
                  <Link href="/cookies" className="text-[#4F46E5] font-medium hover:underline">
                    Cookie Policy
                  </Link>{" "}
                  ·{" "}
                  <Link href="/privacy" className="text-[#4F46E5] font-medium hover:underline">
                    Privacy Policy
                  </Link>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="cookie-manage-btn"
                onClick={() => {
                  if (typeof document !== "undefined") {
                    previousFocusRef.current = document.activeElement as HTMLElement | null;
                  }
                  setDraftLearningProgress(consent.learningProgress);
                  setDraftPersonalization(consent.personalization);
                  setModalOpen(true);
                }}
                className="btn-press h-9 px-3.5 rounded-full text-slate-700 hover:text-[#0B1220] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage</span>
              </button>
              <button
                type="button"
                data-testid="cookie-essential-btn"
                onClick={handleEssentialOnly}
                className="btn-press h-9 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Essential only
              </button>
              <button
                type="button"
                data-testid="cookie-accept-btn"
                onClick={handleAcceptAll}
                className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Accept all
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Detailed Preferences Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage cookie preferences"
          data-testid="cookie-settings-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          className="no-print fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            ref={modalCardRef}
            className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-cookie-dock-in"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  Cookie &amp; storage preferences
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close cookie preferences"
                className="p-1.5 rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-3.5 text-xs sm:text-sm max-h-[68vh] overflow-y-auto">
              <p className="text-xs text-[#526071] leading-relaxed">
                Choose which optional browser storage categories Veyskill may use on this device.
                Changes apply immediately and can be updated anytime from the footer.
              </p>

              <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-display font-bold text-sm text-[#0B1220]">
                    Strictly essential cookies
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Keeps your session secure when signed in, protects Google sign-in redirects,
                    and records your privacy choice (<code>veyskill_consent</code>).
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-[#0D9488] text-[11px] font-bold shrink-0">
                  Always on
                </span>
              </div>

              <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50 transition-colors">
                <div className="space-y-1">
                  <p className="font-display font-bold text-sm text-[#0B1220]">
                    Learning progress &amp; study history
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Saves completed lessons, quiz scores, private notes, focus timer state, and
                    local certificates in your browser between visits.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftLearningProgress}
                  onChange={(e) => setDraftLearningProgress(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#4F46E5] shrink-0 cursor-pointer"
                />
              </label>

              <label className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start justify-between gap-4 cursor-pointer hover:border-[#4F46E5]/50 transition-colors">
                <div className="space-y-1">
                  <p className="font-display font-bold text-sm text-[#0B1220]">
                    Workspace personalization
                  </p>
                  <p className="text-xs text-[#526071] leading-relaxed">
                    Remembers studio layout preferences and auto-advance settings via{" "}
                    <code>veyskill_prefs</code>. Disabled immediately if switched off.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draftPersonalization}
                  onChange={(e) => setDraftPersonalization(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#4F46E5] shrink-0 cursor-pointer"
                />
              </label>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFD] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <Link
                href="/cookies"
                onClick={closeModal}
                className="text-xs font-semibold text-[#4F46E5] hover:underline"
              >
                Full cookie inventory →
              </Link>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleEssentialOnly}
                  className="btn-press h-9 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold cursor-pointer"
                >
                  Essential only
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer"
                >
                  Save choices
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}