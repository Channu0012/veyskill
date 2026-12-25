"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useVeyskillAuth } from "@/lib/authContext";

interface Props {
  verifId: string;
  token: string;
}

/**
 * Safe-Links-immune verification page.
 * NEVER auto-consumes the token on GET / mount — activation requires explicit POST button click.
 */
export function InstitutionVerifyClient({ verifId, token }: Props) {
  const router = useRouter();
  const { refreshAccountSync } = useVeyskillAuth();
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activated, setActivated] = useState<{
    name: string;
    dashboardHref: string;
    requiresSignInForDashboard: boolean;
  } | null>(null);

  const handleConfirm = async () => {
    if (busy || !verifId || !token) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/institutions/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verifId, token }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        institution?: { name: string };
        dashboardHref?: string;
        requiresSignInForDashboard?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.dashboardHref) {
        setErrorMsg(data.error || "Could not verify this link.");
        return;
      }
      await refreshAccountSync();
      if (data.requiresSignInForDashboard) {
        setActivated({
          name: data.institution?.name || "Your institution",
          dashboardHref: data.dashboardHref,
          requiresSignInForDashboard: true,
        });
        return;
      }
      router.push(data.dashboardHref);
    } catch {
      setErrorMsg("Network error while activating. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 shadow-[0_24px_70px_-24px_rgba(11,18,32,0.14)] text-center space-y-5">
          {activated ? (
            <>
              <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-extrabold">
                {activated.name} is verified!
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your workspace and student join link are live. Sign in with the coordinator
                account to open the dashboard on this device.
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(activated.dashboardHref)}`}
                className="btn-press inline-flex items-center justify-center w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
              >
                Sign in to open dashboard
              </Link>
            </>
          ) : !verifId || !token ? (
            <>
              <h1 className="font-display text-xl font-bold">Invalid verification link</h1>
              <p className="text-sm text-slate-600">
                Please open the full link from your email or request a fresh code from onboarding.
              </p>
              <Link
                href="/institutions/onboarding"
                className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#0B1220] text-white text-xs font-semibold"
              >
                Return to onboarding
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-50 border border-indigo-200 text-[#4F46E5] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-extrabold">
                  Confirm institution activation
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Click below to verify your email address and immediately activate your
                  Veyskill institutional dashboard and student join link.
                </p>
              </div>
              {errorMsg && (
                <p role="alert" className="text-xs font-semibold text-rose-600">
                  {errorMsg}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirm}
                data-testid="confirm-verify-institution-btn"
                className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busy ? "Activating..." : "Verify & Activate Institution"}</span>
              </button>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
