import Link from "next/link";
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
      { label: "Settings & Companions", href: "/dashboard?tab=settings" },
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
      {
        label: "Platform Comparison",
        href: "/compare/veyskill-vs-youtube-playlists-vs-coursera",
      },
    ],
  },
  {
    heading: "Organizations",
    links: [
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

/**
 * Calm, button-free editorial footer inspired by Apple & Google standards:
 * crisp typographic hierarchy, balanced columns, flat inline legal links, zero clutter.
 */
export function Footer() {
  return (
    <footer className="no-print bg-[#F5F5F7] text-[#526071] border-t border-slate-200/80 mt-auto">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Quiet Editorial Brand Summary — Zero Buttons */}
        <div className="pt-10 pb-8 border-b border-slate-300/50 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-xl">
            <Link
              href="/"
              className="inline-flex items-center rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <VeyskillLogo size="sm" />
            </Link>
            <p className="text-[13px] leading-relaxed text-[#526071]">
              Structured courses, focused study sessions, module checks, and verifiable
              certificates built around public YouTube educators.
            </p>
          </div>
          <p className="text-[11.5px] text-slate-500 shrink-0">
            Zero ad trackers · Official YouTube embeds
          </p>
        </div>

        {/* Balanced 5-Column Directory */}
        <nav
          aria-label="Footer directory"
          className="py-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-8"
        >
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-3">
              <h2 className="font-sans font-semibold text-[12px] tracking-[0.01em] text-[#0B1220]">
                {col.heading}
              </h2>
              <ul className="space-y-2 text-[12.5px] leading-5">
                {col.links.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-[#526071] hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Minimal Single-Row Legal & Copyright Rail */}
        <div className="py-5 md:pr-32 border-t border-slate-300/50 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[11.5px] text-[#526071]">
          <p>Copyright © 2026 Veyskill. All rights reserved.</p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <a
              href="https://www.linkedin.com/company/veyskill/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors"
            >
              LinkedIn
            </a>
            <span className="text-slate-300 select-none" aria-hidden="true">
              |
            </span>
            <Link
              href="/privacy"
              className="hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors"
            >
              Privacy Policy
            </Link>
            <span className="text-slate-300 select-none" aria-hidden="true">
              |
            </span>
            <Link
              href="/terms"
              className="hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors"
            >
              Terms of Use
            </Link>
            <span className="text-slate-300 select-none" aria-hidden="true">
              |
            </span>
            <Link
              href="/copyright"
              className="hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors"
            >
              Copyright
            </Link>
            <span className="text-slate-300 select-none" aria-hidden="true">
              |
            </span>
            <CookieSettingsButton className="hover:text-[#0B1220] hover:underline underline-offset-4 decoration-slate-400 transition-colors cursor-pointer" />
          </div>
        </div>
      </div>
    </footer>
  );
}
