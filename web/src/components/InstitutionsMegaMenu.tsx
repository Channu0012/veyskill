"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, GraduationCap, Landmark, Users } from "lucide-react";

interface InstitutionsMegaMenuProps {
  open: boolean;
  onClose: () => void;
}

const ITEMS = [
  {
    href: "/institutions/onboarding?type=college",
    title: "Colleges",
    badge: "1–3 Courses",
    desc: "Verify your college domain, pick 1–3 courses, and track placement cohorts via one join link.",
    icon: GraduationCap,
  },
  {
    href: "/institutions/onboarding?type=university",
    title: "Universities",
    badge: "Multi-College",
    desc: "Link affiliated colleges under one rollup hub for live campus-wide completion and certificates.",
    icon: Landmark,
  },
  {
    href: "/institutions/onboarding?type=coaching",
    title: "Coaching Institutes",
    badge: "Instant Setup",
    desc: "Same 1–3 course dashboard, batch tracking, and QR-verified certificates for centers & academies.",
    icon: Users,
  },
  {
    href: "/business",
    title: "Teams & Enterprise",
    badge: "Corporate",
    desc: "Curated skill tracks, deadlines, and readiness tracking for engineering and company teams.",
    icon: Briefcase,
  },
];

export function InstitutionsMegaMenu({ open, onClose }: InstitutionsMegaMenuProps) {
  if (!open) return null;
  return (
    <div
      role="menu"
      aria-label="Institutional programs"
      data-testid="institutions-mega-menu"
      className="animate-menu-in absolute inset-x-0 top-16 bg-white border-b border-slate-200/90 shadow-[0_24px_60px_-20px_rgba(11,18,32,0.16)] z-50"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={onClose}
                className="group rounded-2xl border border-slate-200/80 hover:border-[#4F46E5]/50 bg-[#F8FAFC] hover:bg-indigo-50/40 p-4 flex flex-col gap-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="h-9 w-9 rounded-xl bg-white border border-slate-200/90 text-[#4F46E5] inline-flex items-center justify-center shadow-xs">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    {item.badge}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0B1220] group-hover:text-[#4F46E5] inline-flex items-center gap-1">
                    <span>{item.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
