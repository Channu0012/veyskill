import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { CookieSettingsButton } from "@/components/CookieConsentBanner";

const FOOTER_COLUMNS = [
  {
    heading: "Learn",
    links: [
      { label: "Explore Catalog", href: "/explore" },
      { label: "AI & Deep Learning", href: "/categories/ai-ml" },
      { label: "Software Engineering", href: "/categories/software-dev" },
      { label: "Computer Science", href: "/categories/computer-science" },
      { label: "Cloud & DevOps", href: "/categories/devops-cloud" },
      { label: "Data Science & SQL", href: "/categories/data-science" },
      { label: "UI/UX & Product Design", href: "/categories/design-ux" },
      { label: "Digital Marketing", href: "/categories/business-marketing" },
    ],
  },
  {
    heading: "Workspace",
    links: [
      { label: "Activity Dashboard", href: "/dashboard" },
      { label: "Rankings & Courses", href: "/dashboard?tab=rankings" },
      { label: "Settings & Momo/Mili", href: "/dashboard?tab=settings" },
      { label: "Earned Certificates", href: "/certificates" },
    ],
  },
  {
    heading: "Studio",
    links: [
      { label: "Playlist to Course", href: "/create" },
      { label: "Long Video Splitter", href: "/create" },
      { label: "Multi-Creator Batch", href: "/create" },
      { label: "Learning Guides", href: "/guides" },
      { label: "Platform Comparison", href: "/compare/veyskill-vs-youtube-playlists-vs-coursera" },
    ],
  },
  {
    heading: "Teams & Creators",
    links: [
      { label: "About Veyskill", href: "/about" },
      { label: "Veyskill for Teams", href: "/business" },
      { label: "Colleges & Universities", href: "/institutions/onboarding" },
      { label: "Creator Partner Portal", href: "/creators" },
      { label: "Credential Verification", href: "/certificates" },
      { label: "Creator Rights & DMCA", href: "/copyright" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Terms of Service", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Cookie Policy", href: "/cookies" },
      { label: "Copyright & Opt-Out", href: "/copyright" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="no-print bg-[#FAFBFD] text-slate-600 border-t border-slate-200/80 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Composed Top Identity & Quick Action Band */}
        <div className="py-10 sm:py-12 border-b border-slate-200/75 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-md space-y-3">
            <VeyskillLogo size="md" />
            <p className="text-sm text-[#526071] leading-relaxed">
              Structured courses, focused study sessions, module checks, and verifiable
              certificates built around public YouTube educators.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/explore"
              className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>Explore courses</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/create"
              className="btn-press h-10 px-5 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-slate-300 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center"
            >
              Create from YouTube
            </Link>
            <Link
              href="/dashboard"
              className="btn-press h-10 px-4 rounded-full bg-white hover:bg-indigo-50/70 border border-slate-200/90 hover:border-indigo-200 text-[#0B1220] hover:text-[#4F46E5] text-xs sm:text-sm font-semibold inline-flex items-center"
            >
              Dashboard
            </Link>
          </div>
        </div>

        {/* Balanced 5-Column Enterprise Sitemap */}
        <div className="py-10 sm:py-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-3.5">
              <h3 className="font-display font-bold text-xs uppercase tracking-[0.12em] text-[#0B1220]">
                {col.heading}
              </h3>
              <ul className="space-y-2.5 text-[13px]">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-slate-600 hover:text-[#0B1220] transition-colors inline-block"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Trust & Compliance Rail */}
        <div className="py-6 md:pr-32 border-t border-slate-200/75 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="font-medium text-slate-600">© 2027 Veyskill. All rights reserved.</p>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              |
            </span>
            <Link
              href="/about"
              className="text-slate-600 hover:text-[#4F46E5] transition-colors"
            >
              Founded by Channu Patil · Bengaluru, India
            </Link>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>Zero ad trackers · Official YouTube embeds</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/terms" className="hover:text-[#0B1220] transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#0B1220] transition-colors">
              Privacy
            </Link>
            <Link href="/copyright" className="hover:text-[#0B1220] transition-colors">
              Copyright
            </Link>
            <CookieSettingsButton className="font-semibold text-[#0B1220] hover:text-[#4F46E5] transition-colors cursor-pointer" />
          </div>
        </div>
      </div>
    </footer>
  );
}