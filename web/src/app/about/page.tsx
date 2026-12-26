import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ExternalLink,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildFounderPersonJsonLd,
  buildOrganizationJsonLd,
  DEFAULT_OG_IMAGE,
  FOUNDER_BIO,
  FOUNDER_NAME,
  FOUNDER_SAME_AS,
  ORG_SAME_AS,
  SITE_URL,
} from "@/lib/seo";

const TITLE = "About Veyskill — Leadership & Mission";
const DESCRIPTION =
  "Veyskill, founded by Channu Patil (Channabasav), Founder & CEO, in Bengaluru, India, turns public YouTube lectures into structured courses.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: {
    type: "website",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    url: absoluteUrl("/about"),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const PILLARS = [
  {
    title: "Official YouTube Embeds",
    body: "Every lesson plays directly inside YouTube's official youtube-nocookie.com embed. Veyskill never downloads, re-uploads, or mirrors creator videos — views and channel credit stay with original educators.",
  },
  {
    title: "Automated Education Screening",
    body: "EduGate evaluates metadata and categories to keep songs, movies, memes, and unrelated entertainment out of structured courses so completion records reflect real study.",
  },
  {
    title: "Server-Graded Mastery Checks",
    body: "Module checkpoint quizzes are scored server-side with a 70% passing threshold, timestamped AI Q&A, study notes, and retake shuffling.",
  },
  {
    title: "QR & SHA-256 Verification",
    body: "Finished learners unlock clean completion certificates containing a scannable QR verification code and cryptographic digest that employers and colleges can check instantly.",
  },
];

const FAQS = [
  {
    question: "Who is the founder and CEO of Veyskill?",
    answer:
      "Veyskill was founded in 2026 by Channu Patil (also known as Channabasav), who serves as Founder & CEO. He is based in Bengaluru (Bangalore), Karnataka, India.",
  },
  {
    question: "Where is Veyskill based?",
    answer:
      "Veyskill is based in Bengaluru (Bangalore), Karnataka, India, and serves self-learners, teams, colleges, and universities worldwide.",
  },
  {
    question: "Does Veyskill host or re-upload YouTube videos?",
    answer:
      "No. Every course lesson streams strictly through official public YouTube embeds (youtube-nocookie.com), preserving creator ownership, views, and attribution.",
  },
  {
    question: "Are Veyskill certificates accredited university degrees?",
    answer:
      "No. Veyskill certificates are verifiable non-academic skill-completion records confirming completed modules and graded quiz scores (>= 70%), not accredited university degrees.",
  },
];

export default function AboutPage() {
  const linkedInUrl = FOUNDER_SAME_AS.find((u) => u.includes("linkedin.com"));
  const xUrl = FOUNDER_SAME_AS.find((u) => u.includes("x.com"));
  const companyLinkedInUrl = ORG_SAME_AS.find((u) => u.includes("linkedin.com/company"));

  const aboutPageGraph = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": `${SITE_URL}/about#webpage`,
    url: `${SITE_URL}/about`,
    name: TITLE,
    description: DESCRIPTION,
    mainEntity: { "@id": `${SITE_URL}/#organization` },
    about: [
      { "@id": `${SITE_URL}/#organization` },
      { "@id": `${SITE_URL}/#founder` },
    ],
    inLanguage: "en",
  };

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          aboutPageGraph,
          buildOrganizationJsonLd(),
          buildFounderPersonJsonLd(),
          buildFaqJsonLd(FAQS),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "About Veyskill", path: "/about" },
          ]),
        ]}
      />

      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="vey-hero-canvas relative overflow-hidden border-b border-slate-200/60 py-14 sm:py-20">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 space-y-5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <span className="font-semibold text-[#4F46E5]">About</span>
            </nav>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-[#0B1220] max-w-3xl">
              Structured Learning Built Around the World&apos;s Best Public Educators
            </h1>
            <p className="text-sm sm:text-base text-[#526071] max-w-2xl leading-relaxed">
              Veyskill (<strong>veyskill.in</strong>) transforms public educational YouTube
              playlists, long lectures, and multi-creator batches into distraction-focused courses
              with AI Q&amp;A, graded module checks, cohort dashboards, and QR-verified completion
              certificates.
            </p>
          </div>
        </section>

        {/* Leadership / Founder & CEO */}
        <section id="leadership" className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="vey-card rounded-3xl p-6 sm:p-10 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
                  Leadership
                </p>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                  {FOUNDER_NAME} <span className="text-slate-500 font-semibold">(Channabasav)</span>
                </h2>
                <p className="text-sm font-semibold text-[#0D9488]">
                  Founder &amp; CEO, Veyskill
                </p>
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-600 pt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                  <span>Bengaluru (Bangalore), Karnataka, India · Founded 2026</span>
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                {linkedInUrl && (
                  <a
                    href={linkedInUrl}
                    target="_blank"
                    rel="me noopener noreferrer"
                    className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>LinkedIn</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                {xUrl && (
                  <a
                    href={xUrl}
                    target="_blank"
                    rel="me noopener noreferrer"
                    className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>X (Twitter)</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#526071] leading-relaxed max-w-3xl">
              {FOUNDER_BIO}
            </p>
          </div>
        </section>

        {/* Platform Pillars */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-12 sm:pb-16 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0D9488]">
              How Veyskill Works
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
              Built for Learners, Educators, Teams &amp; Colleges
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {PILLARS.map((item) => (
              <div key={item.title} className="vey-card rounded-2xl p-6 space-y-2">
                <div className="flex items-center gap-2 text-[#0B1220]">
                  <CheckCircle2 className="w-4.5 h-4.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                  <h3 className="font-display font-bold text-base">{item.title}</h3>
                </div>
                <p className="text-sm text-[#526071] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Visible FAQ */}
        <section className="border-t border-slate-200/70 bg-[#FAFBFD] py-12 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex items-center gap-2 text-[#4F46E5] text-xs font-bold uppercase tracking-[0.16em]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Frequently Asked Questions</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {FAQS.map((faq) => (
                <article key={faq.question} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
                  <h3 className="font-display font-bold text-base text-[#0B1220]">
                    {faq.question}
                  </h3>
                  <p className="text-sm text-[#526071] leading-relaxed">{faq.answer}</p>
                </article>
              ))}
            </div>

            <div className="pt-4 flex flex-wrap gap-3">
              <Link
                href="/explore"
                className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>Explore Courses</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/institutions/onboarding"
                className="btn-press h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-2"
              >
                <Award className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <span>For Colleges &amp; Universities</span>
              </Link>
              <Link
                href="/creators"
                className="btn-press h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center"
              >
                Creator Portal
              </Link>
              {companyLinkedInUrl && (
                <a
                  href={companyLinkedInUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Veyskill on LinkedIn</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
