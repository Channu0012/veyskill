import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { ReadingProgressRail } from "@/components/MotionPrimitives";
import {
  absoluteUrl,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  DEFAULT_OG_IMAGE,
} from "@/lib/seo";

const TITLE = "Veyskill vs YouTube Playlists vs Coursera";
const DESCRIPTION =
  "An honest side-by-side comparison of raw YouTube playlists, Veyskill structured courses, and Coursera across focus, creator credit, quizzes, and certificates.";
const PATH = "/compare/veyskill-vs-youtube-playlists-vs-coursera";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    type: "article",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    url: absoluteUrl(PATH),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const ROWS = [
  {
    feature: "Video source & freshness",
    youtube: "Direct public uploads across every subject",
    veyskill: "Official embeds of public YouTube educational playlists & lectures",
    coursera: "Partner-filmed university & company courses",
  },
  {
    feature: "Structured modules & chapters",
    youtube: "Manual playlist list; no long-video auto-splitting",
    veyskill: "Playlists, long-video chapter split, and multi-creator batches (up to 30 videos)",
    coursera: "Structured multi-week modules designed by partners",
  },
  {
    feature: "Distraction control",
    youtube: "Related entertainment sidebar, Shorts, and comments",
    veyskill: "Calm study theater with 3-second blur auto-advance",
    coursera: "Dedicated course interface without entertainment feeds",
  },
  {
    feature: "Timestamped AI Q&A",
    youtube: "Limited to comments or external tools",
    veyskill: "Built-in Q&A tied directly to lecture timestamps",
    coursera: "Platform assistant varies by partner program",
  },
  {
    feature: "Graded module checks",
    youtube: "None built in",
    veyskill: "Module checks (70%+ pass threshold) before unlocking certificates",
    coursera: "Graded quizzes & peer/auto-graded assignments (usually paid track)",
  },
  {
    feature: "Creator views & attribution",
    youtube: "Native YouTube views and subscriptions",
    veyskill: "Official youtube-nocookie embeds + real creator photos & channel credit",
    coursera: "Revenue handled via Coursera partner agreements",
  },
  {
    feature: "Credential type",
    youtube: "None",
    veyskill: "QR & SHA-256 verifiable non-academic completion certificate",
    coursera: "Partner-issued certificates; selected accredited degree programs",
  },
  {
    feature: "Team cohort tracking",
    youtube: "None",
    veyskill: "Invite-only team pathways with readiness tracking & CSV exports",
    coursera: "Enterprise L&D seats via Coursera for Business",
  },
];

export default function ComparePlatformsPage() {
  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          buildArticleJsonLd({
            headline: TITLE,
            description: DESCRIPTION,
            path: PATH,
            datePublished: "2026-12-20",
            dateModified: "2026-12-26",
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Learning Guides", path: "/guides" },
            { name: "Veyskill vs YouTube vs Coursera", path: PATH },
          ]),
        ]}
      />

      <Navbar />
      <ReadingProgressRail />

      <main className="flex-1">
        <article className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
          <header className="max-w-3xl space-y-4">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <Link href="/guides" className="hover:text-[#4F46E5] font-medium">
                Guides
              </Link>
              <span>/</span>
              <span className="text-slate-500">Comparison</span>
            </nav>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#0B1220]">
              Veyskill vs YouTube Playlists vs Coursera
            </h1>

            <p className="text-base text-[#334155] leading-relaxed font-medium">
              <strong>Bottom line:</strong> use <strong>raw YouTube</strong> for quick one-off
              lookups, <strong>Veyskill</strong> when you want structured modules, quizzes, AI Q&amp;A,
              and QR-verified completion records around public YouTube educators, and{" "}
              <strong>Coursera</strong> when you specifically need a named university partner
              certificate or an accredited degree.
            </p>
          </header>

          <section className="vey-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFD]">
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-slate-500 w-1/4">
                      Dimension
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-slate-500 w-1/4">
                      YouTube Playlists
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#4F46E5] bg-indigo-50/50 w-1/4">
                      Veyskill
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-slate-500 w-1/4">
                      Coursera
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {ROWS.map((row) => (
                    <tr key={row.feature}>
                      <th className="py-4 px-5 font-semibold text-[#0B1220] align-top">
                        {row.feature}
                      </th>
                      <td className="py-4 px-5 text-[#526071] align-top">{row.youtube}</td>
                      <td className="py-4 px-5 text-[#0B1220] bg-indigo-50/25 font-medium align-top">
                        {row.veyskill}
                      </td>
                      <td className="py-4 px-5 text-[#526071] align-top">{row.coursera}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
            <div className="vey-card rounded-2xl p-5 space-y-2">
              <h2 className="font-display font-bold text-base text-[#0B1220]">
                Pick raw YouTube if…
              </h2>
              <p className="text-[#526071] leading-relaxed">
                You only need one 5-minute syntax reminder, bug fix, or quick explanation and do not
                care about progress tracking or checks.
              </p>
            </div>
            <div className="vey-card rounded-2xl p-5 space-y-2 border-[#4F46E5]/30">
              <h2 className="font-display font-bold text-base text-[#4F46E5]">
                Pick Veyskill if…
              </h2>
              <p className="text-[#526071] leading-relaxed">
                You already trust independent YouTube teachers and want Coursera-style structure,
                timestamped notes, AI Q&amp;A, quizzes, streaks, and creator-credited courses.
              </p>
            </div>
            <div className="vey-card rounded-2xl p-5 space-y-2">
              <h2 className="font-display font-bold text-base text-[#0B1220]">
                Pick Coursera if…
              </h2>
              <p className="text-[#526071] leading-relaxed">
                Your employer or university strictly mandates a named academic partner badge or an
                accredited online degree credential.
              </p>
            </div>
          </section>

          <section className="text-xs text-slate-500 border-t border-slate-200 pt-5 space-y-2">
            <p>
              <strong>Transparency note:</strong> Veyskill does not fabricate competitor pricing or
              review counts. Because Coursera pricing and audit access vary by program and region,
              check Coursera directly for current terms.
            </p>
          </section>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/create"
              className="btn-press inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
            >
              <span>Convert a YouTube Playlist</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/explore"
              className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
            >
              <span>Browse Structured Catalog</span>
            </Link>
            <Link
              href="/guides/verifiable-learning-certificates"
              className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
            >
              <span>How Certificates Work</span>
            </Link>
            <Link
              href="/institutions/onboarding"
              className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
            >
              <span>Colleges &amp; Universities</span>
            </Link>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
