import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, Code2, Scale, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  DEFAULT_OG_IMAGE,
} from "@/lib/seo";

const DESCRIPTION =
  "Practical guides and factual comparisons on turning public YouTube playlists into structured courses, avoiding tutorial hell, and understanding verifiable learning certificates.";

export const metadata: Metadata = {
  title: "Learning Guides & Platform Comparisons",
  description: DESCRIPTION,
  alternates: { canonical: "/guides" },
  openGraph: {
    title: "Learning Guides & Platform Comparisons | Veyskill",
    description: DESCRIPTION,
    url: absoluteUrl("/guides"),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Learning Guides & Platform Comparisons | Veyskill",
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const GUIDES = [
  {
    href: "/guides/learn-from-youtube-like-coursera",
    eyebrow: "Study Workflow Guide",
    title: "How to Learn From YouTube Like Coursera (Step-by-Step)",
    description:
      "A practical system for turning scattered YouTube playlists and marathon lectures into sequential modules, active-recall checkpoints, timestamped notes, and steady study habits.",
    icon: BookOpenCheck,
  },
  {
    href: "/compare/veyskill-vs-youtube-playlists-vs-coursera",
    eyebrow: "Honest Comparison",
    title: "Veyskill vs YouTube Playlists vs Coursera",
    description:
      "Side-by-side comparison of structure, creator attribution, recommendation noise, quizzes, AI support, QR verification, and when accredited university programs make more sense.",
    icon: Scale,
  },
  {
    href: "/guides/free-dsa-course-cpp-python-roadmap",
    eyebrow: "CS Interview Roadmap",
    title: "Free DSA Course Roadmap in C++ & Python (With Certificate)",
    description:
      "Structured 10-week C++ vs Python data structures & algorithms plan using public YouTube lectures, module quizzes, interview checkpoints, and QR-verified certificates.",
    icon: Code2,
  },
  {
    href: "/guides/verifiable-learning-certificates",
    eyebrow: "Credential Trust Guide",
    title: "How Verifiable YouTube Course Certificates Work",
    description:
      "How QR scan links and SHA-256 verification digests confirm module completion and quiz scores — plus clear boundaries between skill records and accredited academic degrees.",
    icon: ShieldCheck,
  },
];

export default function GuidesIndexPage() {
  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          buildCollectionPageJsonLd({
            name: "Veyskill Learning Guides & Comparisons",
            description: DESCRIPTION,
            path: "/guides",
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Learning Guides", path: "/guides" },
          ]),
        ]}
      />

      <Navbar />

      <main className="flex-1">
        <section className="vey-hero-canvas relative overflow-hidden border-b border-slate-200/60 py-12 sm:py-16">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 space-y-4">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <span className="font-semibold text-[#4F46E5]">Guides</span>
            </nav>
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-[#0B1220]">
              Learning Guides &amp; Honest Comparisons
            </h1>
            <p className="text-sm sm:text-base text-[#526071] max-w-2xl leading-relaxed">
              Clear, jargon-light references written for self-learners, students, and team leads
              building structured skill pathways from public YouTube educators.
            </p>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 md:grid-cols-2 gap-6">
          {GUIDES.map((g) => {
            const Icon = g.icon;
            return (
              <Link
                key={g.href}
                href={g.href}
                className="vey-card group rounded-3xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <span className="h-11 w-11 rounded-2xl bg-[#F4F6FA] border border-slate-200/80 inline-flex items-center justify-center text-[#4F46E5]">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                    {g.eyebrow}
                  </p>
                  <h2 className="font-display font-bold text-lg leading-snug text-[#0B1220] group-hover:text-[#4F46E5] transition-colors">
                    {g.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                    {g.description}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5]">
                  <span>Read guide</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </section>
      </main>

      <Footer />
    </div>
  );
}
