import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldAlert, ShieldCheck } from "lucide-react";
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

const TITLE = "How Verifiable YouTube Course Certificates Work";
const DESCRIPTION =
  "Understand how Veyskill generates QR-linked SHA-256 certificates after module completion and graded checks — and how they differ from accredited degrees.";
const PATH = "/guides/verifiable-learning-certificates";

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

export default function VerifiableCertificatesGuidePage() {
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
            { name: "Verifiable Certificates", path: PATH },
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
              <span className="text-slate-500">Credentials</span>
            </nav>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#0B1220]">
              How Verifiable YouTube Course Certificates Work
            </h1>

            <p className="text-base sm:text-lg text-[#334155] leading-relaxed font-medium">
              <strong>Short answer:</strong> a Veyskill certificate unlocks only after you complete
              every lesson in an education-screened course and pass its graded module checks with
              70% or higher. Every issued certificate carries a unique QR code and SHA-256
              verification hash that anyone can check online.
            </p>
          </header>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="vey-card rounded-2xl p-6 space-y-2.5">
              <QrCode className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
              <h2 className="font-display font-bold text-base text-[#0B1220]">
                What employers can verify
              </h2>
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                Scanning the QR code opens a short verification URL showing the learner&apos;s
                confirmed full name, course title, completion date, graded score average, and
                SHA-256 integrity digest.
              </p>
            </div>
            <div className="vey-card rounded-2xl p-6 space-y-2.5">
              <ShieldCheck className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
              <h2 className="font-display font-bold text-base text-[#0B1220]">
                Why entertainment videos are blocked
              </h2>
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                Automated content screening checks titles, metadata, and YouTube categories before publishing courses
                so certificates cannot be generated from songs, movies, vlogs, or comedy clips.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              Why certificates are never shown before completion
            </h2>
            <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
              Veyskill does not display blank sample certificates or preview mockups before you
              finish a course. When you sign in, we confirm the real name you want printed on future
              credentials, and issue the downloadable PNG/PDF plus LinkedIn share link only once
              every lesson and graded checkpoint is completed.
            </p>
          </section>

          <section className="rounded-2xl bg-amber-50/70 border border-amber-200 p-5 sm:p-6 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5 text-xs sm:text-sm text-amber-950 leading-relaxed">
              <p className="font-bold">Clear credential scope (no misleading claims)</p>
              <p>
                Veyskill certificates are non-academic skill completion records verifying study
                activity and quiz results on Veyskill. They are not accredited university degrees or
                government licenses, and work best alongside tangible projects and portfolios.
              </p>
            </div>
          </section>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/certificates"
              className="btn-press inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
            >
              <span>Verify an Issued Certificate</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/explore"
              className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
            >
              <span>Browse Courses</span>
            </Link>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
