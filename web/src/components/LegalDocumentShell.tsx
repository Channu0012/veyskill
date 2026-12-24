"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  FileText,
  Printer,
  Scale,
  ShieldCheck,
  Cookie as CookieIcon,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ReadingProgressRail } from "@/components/MotionPrimitives";

export interface LegalTocItem {
  id: string;
  label: string;
}

export interface LegalMetaField {
  label: string;
  value: string;
}

const LEGAL_TABS = [
  { href: "/terms", label: "Terms of Service", icon: FileText },
  { href: "/privacy", label: "Privacy Policy", icon: ShieldCheck },
  { href: "/cookies", label: "Cookie Policy", icon: CookieIcon },
  { href: "/copyright", label: "Creator Rights & DMCA", icon: Scale },
];

interface LegalDocumentShellProps {
  title: string;
  summary: string;
  meta: LegalMetaField[];
  toc: LegalTocItem[];
  children: ReactNode;
}

/**
 * Shared Google Policies / Apple Legal caliber document layout.
 * Includes reading progress rail, policy switcher tabs, metadata strip,
 * sticky Contents rail with real IntersectionObserver scroll-spy, and print button.
 */
export function LegalDocumentShell({
  title,
  summary,
  meta,
  toc,
  children,
}: LegalDocumentShellProps) {
  const pathname = usePathname();
  const [activeId, setActiveId] = useState<string>(toc[0]?.id ?? "");

  useEffect(() => {
    if (toc.length === 0 || typeof IntersectionObserver === "undefined") return;
    const elements = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-18% 0px -65% 0px", threshold: 0 }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [toc]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />
      <ReadingProgressRail />

      <main className="flex-1">
        {/* Clean Editorial Header */}
        <section className="vey-hero-canvas border-b border-slate-200/75">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-8 sm:pt-14 sm:pb-10 space-y-6">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-slate-500"
            >
              <Link href="/" className="hover:text-[#0B1220] transition-colors">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="text-slate-500">Legal</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="font-medium text-[#0B1220]">{title}</span>
            </nav>

            <div className="max-w-3xl space-y-3 animate-legal-reveal">
              <h1 className="font-display font-extrabold text-3xl sm:text-[2.75rem] leading-[1.08] tracking-[-0.03em] text-[#0B1220]">
                {title}
              </h1>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                {summary}
              </p>
            </div>

            {/* Structured Document Metadata Strip */}
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {meta.map((field) => (
                <div
                  key={field.label}
                  className="rounded-2xl bg-white border border-slate-200/85 px-4 py-3 space-y-0.5"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {field.label}
                  </dt>
                  <dd className="text-xs sm:text-[13px] font-semibold text-[#0B1220] truncate">
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Policy Switcher Tabs */}
            <div
              role="tablist"
              aria-label="Veyskill legal documents"
              className="no-print flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1"
            >
              {LEGAL_TABS.map((tab) => {
                const active = pathname === tab.href;
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    role="tab"
                    aria-selected={active}
                    className={`btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? "bg-[#0B1220] border-[#0B1220] text-white"
                        : "bg-white border-slate-200/90 text-slate-600 hover:text-[#0B1220] hover:border-slate-300"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2-Column Sticky TOC + Legal Content */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Sticky Table of Contents */}
          <aside className="no-print lg:col-span-3 lg:sticky lg:top-24 space-y-5">
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAFBFD] p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 px-2">
                On this page
              </p>
              <nav aria-label="Document sections" className="space-y-0.5">
                {toc.map((item) => {
                  const isActive = activeId === item.id;
                  return (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => setActiveId(item.id)}
                      className={`block px-2.5 py-1.5 rounded-lg text-xs leading-snug transition-colors ${
                        isActive
                          ? "bg-white text-[#4F46E5] font-semibold shadow-2xs border border-slate-200/70"
                          : "text-slate-600 hover:text-[#0B1220] hover:bg-white/70"
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
              </nav>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-press w-full h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print or save as PDF</span>
            </button>
          </aside>

          {/* Right Primary Document Body */}
          <article className="lg:col-span-9 min-w-0 space-y-10">{children}</article>
        </div>
      </main>

      <Footer />
    </div>
  );
}