import Link from "next/link";
import { Compass, Home, PlusCircle } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBFD] text-[#0B1220]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-[0_24px_60px_-24px_rgba(11,18,32,0.12)] space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 border border-indigo-200/80 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
            404 · Page not found
          </div>

          <div className="space-y-2">
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight text-[#0B1220]">
              We couldn&apos;t find that page
            </h1>
            <p className="text-sm text-[#526071] leading-relaxed">
              The link may have moved or expired. Explore structured courses or build a new course
              from any educational YouTube playlist.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/"
              className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span>Go home</span>
            </Link>
            <Link
              href="/explore"
              className="btn-press h-10 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Explore courses</span>
            </Link>
            <Link
              href="/create"
              className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>Create course</span>
            </Link>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
