import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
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

const TITLE = "How to Learn From YouTube Like Coursera";
const DESCRIPTION =
  "Turn scattered YouTube playlists and long lectures into structured courses with active recall, timestamped notes, module quizzes, and calm focus.";
const PATH = "/guides/learn-from-youtube-like-coursera";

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

export default function LearnFromYoutubeGuidePage() {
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
            { name: "Learn From YouTube Like Coursera", path: PATH },
          ]),
        ]}
      />

      <Navbar />
      <ReadingProgressRail />

      <main className="flex-1">
        <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
          <header className="space-y-4">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <Link href="/guides" className="hover:text-[#4F46E5] font-medium">
                Guides
              </Link>
              <span>/</span>
              <span className="text-slate-500">Study Workflow</span>
            </nav>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#0B1220]">
              How to Learn From YouTube Like Coursera
            </h1>

            <p className="text-base sm:text-lg text-[#334155] leading-relaxed font-medium">
              <strong>Short answer:</strong> pick one vetted educational playlist or syllabus,
              watch inside a distraction-reduced workspace instead of the algorithmic feed, pause
              every section to answer active-recall questions, and keep timestamped notes tied to
              what you build.
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              Why do most self-learners stall in &quot;tutorial hell&quot; on YouTube?
            </h2>
            <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
              YouTube has world-class lectures on computer science, AI, software engineering,
              DevOps, and marketing — often published directly by practicing engineers and
              university professors. What YouTube lacks is a <em>study loop</em>. Its interface is
              designed to keep you watching the next suggested video rather than checking whether
              you understood the last one.
            </p>
            <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
              Passive watching feels productive in the moment, which is why learners finish
              multi-hour tutorials yet freeze when asked to write a query, build an API, or explain
              backpropagation from scratch.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              A 5-step workflow that turns any playlist into a real course
            </h2>
            <ol className="space-y-3.5 text-sm sm:text-base text-[#526071] leading-relaxed">
              <li className="vey-card rounded-2xl p-5 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-[#0B1220]">1. Lock a clear syllabus before hitting play.</strong>{" "}
                  Choose one public playlist, one marathon lecture split into timed chapters, or a
                  curated batch covering one outcome (for example, Docker basics or SQL joins). Avoid
                  mixing five beginner playlists in the same week.
                </div>
              </li>
              <li className="vey-card rounded-2xl p-5 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-[#0B1220]">2. Strip away recommendation sidebars.</strong>{" "}
                  Watch via an official embedded classroom player so related entertainment clips and
                  comment threads do not hijack your study session. Every view still credits the
                  original YouTube educator.
                </div>
              </li>
              <li className="vey-card rounded-2xl p-5 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-[#0B1220]">3. Take timestamped notes in your own words.</strong>{" "}
                  Write concise takeaways linked to the minute mark where a formula or pattern was
                  introduced. Re-reading your own three-line summary beats scrubbing blindly through
                  a two-hour timeline later.
                </div>
              </li>
              <li className="vey-card rounded-2xl p-5 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-[#0B1220]">4. Test yourself at the end of every module.</strong>{" "}
                  Before advancing to the next section, pass a quick graded quiz (70% or higher on
                  Veyskill) and retry missed questions until the underlying idea clicks.
                </div>
              </li>
              <li className="vey-card rounded-2xl p-5 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="text-[#0B1220]">5. Build one small artifact per track.</strong>{" "}
                  Pair completed modules with real proof — a GitHub repository, SQL notebook, Figma
                  prototype, or marketing audit — alongside your verifiable completion record.
                </div>
              </li>
            </ol>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              When should you still choose an accredited university program instead?
            </h2>
            <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
              Structured YouTube courses work best for skill mastery, interview prep, rapid tool
              onboarding, and self-directed career transitions. If a regulated profession, visa
              application, or graduate school explicitly requires accredited university credit,
              choose an accredited institution or degree program.
            </p>
          </section>

          <section className="vey-section-band rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display font-bold text-xl text-[#0B1220]">
              Try this workflow with your own YouTube link
            </h2>
            <p className="text-sm text-[#526071]">
              Paste any public educational playlist, long lecture, or batch of up to 30 videos into
              Create Course Studio. EduGate automatically screens out songs, movies, and
              non-educational clips.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/create"
                className="btn-press inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
              >
                <span>Open Create Course Studio</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/compare/veyskill-vs-youtube-playlists-vs-coursera"
                className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
              >
                <span>Compare Platforms</span>
              </Link>
            </div>
          </section>
        </article>
      </main>

      <Footer />
    </div>
  );
}
