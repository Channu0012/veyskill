"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void error;
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAFBFD] px-4 py-12 text-[#0B1220]">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 text-center shadow-[0_24px_60px_-24px_rgba(11,18,32,0.14)] space-y-5">
        <div className="h-12 w-12 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-600 inline-flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
            Veyskill Workspace
          </p>
          <h1 className="font-display font-extrabold text-2xl tracking-tight text-[#0B1220]">
            Something went wrong
          </h1>
          <p className="text-sm text-[#526071] leading-relaxed">
            This view ran into an unexpected interruption. Your saved progress is safe—try
            reloading this screen or returning home.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Try again</span>
          </button>
          <Link
            href="/"
            className="btn-press h-10 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Go home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
