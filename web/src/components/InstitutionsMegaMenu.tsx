"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Briefcase, GraduationCap, Landmark, Link2, Users } from "lucide-react";
import { useVeyskillAuth } from "@/lib/authContext";

interface InstitutionsMegaMenuProps {
  open: boolean;
  onClose: () => void;
}

const ITEMS = [
  {
    href: "/institutions/onboarding?type=college",
    title: "Colleges",
    badge: "1–3 Courses",
    desc: "Pick 1–3 verified courses with thumbnails & ticks, then track cohorts via one join link.",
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
  const router = useRouter();
  const { activeAffiliations } = useVeyskillAuth();
  const [joinCodeInput, setJoinCodeInput] = useState("");

  if (!open) return null;

  const handleJoinJump = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (cleaned.length < 4) return;
    setJoinCodeInput("");
    onClose();
    router.push(`/join/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div
      role="menu"
      aria-label="Institutional programs"
      data-testid="institutions-mega-menu"
      className="animate-menu-in absolute inset-x-0 top-16 bg-white border-b border-slate-200/90 shadow-[0_24px_60px_-20px_rgba(11,18,32,0.16)] z-50"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={onClose}
                className="btn-press group rounded-2xl border border-slate-200/80 hover:border-[#4F46E5]/50 bg-[#F8FAFC] hover:bg-indigo-50/40 p-4 flex flex-col gap-2.5 transition-colors"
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
                    <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform]" />
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Bottom Utility Strip: Active Workspaces + Instant Join-Code Jump */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {activeAffiliations.length > 0 ? (
              <>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Your Workspaces
                </span>
                {activeAffiliations.slice(0, 3).map((aff) => (
                  <Link
                    key={aff.id}
                    href={aff.dashboardHref}
                    onClick={onClose}
                    className="btn-press inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-200/80 text-xs font-semibold text-[#4F46E5]"
                  >
                    {aff.type === "university" ? (
                      <Landmark className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <GraduationCap className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span className="max-w-[160px] truncate">{aff.name}</span>
                  </Link>
                ))}
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Use an official domain for <strong className="text-[#0B1220]">Domain Verified</strong>{" "}
                or any verified Gmail/business email for <strong className="text-[#0B1220]">Verified Email</strong>.
              </p>
            )}
          </div>

          <form onSubmit={handleJoinJump} className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <Link2
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                data-testid="mega-join-code-input"
                placeholder="Join code (VEY-...)"
                aria-label="Enter institution join code"
                className="h-8 w-44 pl-8 pr-2.5 rounded-full border border-slate-200 bg-[#F8FAFC] text-[11px] font-mono-code text-[#0B1220] focus:bg-white focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={joinCodeInput.trim().length < 4}
              className="btn-press h-8 px-3 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-45 text-white text-[11px] font-semibold cursor-pointer"
            >
              Join
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
