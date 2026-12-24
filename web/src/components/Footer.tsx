import Link from "next/link";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { CookieSettingsButton } from "@/components/CookieConsentBanner";

export function Footer() {
  return (
    <footer className="no-print bg-[#F8FAFD] text-slate-600 border-t border-slate-200/75 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div className="space-y-3">
          <VeyskillLogo size="sm" />
          <p className="text-sm text-slate-600 leading-relaxed">
            Turn public YouTube playlists and lectures into structured courses with AI help,
            real-time student rankings, daily streaks, and verifiable certificates.
          </p>
        </div>

        <div>
          <h3 className="font-display font-semibold text-[#0B1220] text-sm mb-3">Explore</h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/explore" className="hover:text-[#4F46E5] transition-colors">
                Course Catalog
              </Link>
            </li>
            <li>
              <Link href="/dashboard" className="hover:text-[#4F46E5] transition-colors">
                Activity Dashboard
              </Link>
            </li>
            <li>
              <Link href="/categories/ai-ml" className="hover:text-[#4F46E5] transition-colors">
                AI &amp; Deep Learning
              </Link>
            </li>
            <li>
              <Link
                href="/categories/software-dev"
                className="hover:text-[#4F46E5] transition-colors"
              >
                Software Engineering
              </Link>
            </li>
            <li>
              <Link
                href="/categories/devops-cloud"
                className="hover:text-[#4F46E5] transition-colors"
              >
                Cloud &amp; DevOps
              </Link>
            </li>
            <li>
              <Link
                href="/categories/business-marketing"
                className="hover:text-[#4F46E5] transition-colors"
              >
                Digital Marketing
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display font-semibold text-[#0B1220] text-sm mb-3">
            Course Builders
          </h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/create" className="hover:text-[#0D9488] transition-colors">
                Playlist → Structured Course
              </Link>
            </li>
            <li>
              <Link href="/create" className="hover:text-[#0D9488] transition-colors">
                Long Video → Auto-Split Chapters
              </Link>
            </li>
            <li>
              <Link href="/certificates" className="hover:text-[#4F46E5] transition-colors">
                Learner Credentials
              </Link>
            </li>
            <li>
              <Link href="/guides" className="hover:text-[#4F46E5] transition-colors">
                Learning Guides
              </Link>
            </li>
            <li>
              <Link
                href="/compare/veyskill-vs-youtube-playlists-vs-coursera"
                className="hover:text-[#4F46E5] transition-colors"
              >
                Platform Comparison
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display font-semibold text-[#0B1220] text-sm mb-3">
            Organization &amp; Legal
          </h3>
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/business" className="hover:text-[#4F46E5] transition-colors">
                Veyskill for Teams
              </Link>
            </li>
            <li>
              <Link href="/creators" className="hover:text-[#4F46E5] transition-colors">
                Creator Partner Portal
              </Link>
            </li>
            <li>
              <Link
                href="/certificates"
                className="hover:text-[#4F46E5] transition-colors"
              >
                Credential Verification
              </Link>
            </li>
            <li>
              <Link href="/copyright" className="hover:text-[#4F46E5] transition-colors">
                Creator Rights &amp; DMCA
              </Link>
            </li>
            <li>
              <Link href="/terms" className="hover:text-[#4F46E5] transition-colors">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-[#4F46E5] transition-colors">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/cookies" className="hover:text-[#4F46E5] transition-colors">
                Cookie Policy
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 py-5 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© 2027 Veyskill. All rights reserved. Official YouTube embeds keep creators credited.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/terms" className="hover:text-[#4F46E5] transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#4F46E5] transition-colors">
              Privacy
            </Link>
            <Link href="/copyright" className="hover:text-[#4F46E5] transition-colors">
              Copyright
            </Link>
            <CookieSettingsButton className="font-medium text-slate-700 hover:text-[#4F46E5] underline underline-offset-4 cursor-pointer" />
          </div>
        </div>
      </div>
    </footer>
  );
}
