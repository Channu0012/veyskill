"use client";

import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#FAFBFD] px-4 py-12 text-[#0B1220] antialiased">
        <main className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 sm:p-8 text-center shadow-[0_24px_60px_-24px_rgba(11,18,32,0.14)] space-y-5">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
              Veyskill
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1220]">
              Unable to load this page
            </h1>
            <p className="text-sm text-[#526071] leading-relaxed">
              Please retry loading the application or return to the Veyskill homepage.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
            <Link
              href="/"
              className="h-10 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-2"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Home</span>
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
