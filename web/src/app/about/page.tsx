import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildFounderPersonJsonLd,
  buildOrganizationJsonLd,
  FOUNDER_AGE,
  FOUNDER_BIO,
  FOUNDER_LOCATION,
  FOUNDER_NAME,
  FOUNDER_PARENTS,
  SITE_DESCRIPTION,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "About Veyskill & Founder Channu Patil (Channabasav)",
  description:
    "Learn about Veyskill's mission and its 20-year-old founder Channu Patil (Channabasav), based in Bengaluru, Karnataka, India — turning public YouTube lectures into structured, verifiable learning.",
  alternates: { canonical: "/about" },
  openGraph: {
    url: `${SITE_URL}/about`,
    title: "About Veyskill & Founder Channu Patil (Channabasav)",
    description:
      "Meet Channu Patil (Channabasav), founder of Veyskill in Bengaluru, Karnataka, India, and learn how Veyskill builds structured, creator-crediting education on top of YouTube.",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Veyskill" }],
  },
};

const ABOUT_FAQS = [
  {
    question: "Who is the founder of Veyskill?",
    answer: FOUNDER_BIO,
  },
  {
    question: "Where is Veyskill based?",
    answer: `Veyskill was founded in ${FOUNDER_LOCATION} and serves learners, educators, and study teams worldwide.`,
  },
  {
    question: "What problem does Veyskill solve?",
    answer:
      "Billions of people already study on YouTube, yet playlists lack structure, distraction-free pacing, comprehension checks, progress streaks, and verifiable completion records. Veyskill layers curriculum structure, timestamped AI Q&A, module quizzes, focus tools, and QR-verified certificates directly on top of official YouTube embeds.",
  },
  {
    question: "Are Veyskill certificates accredited university degrees?",
    answer:
      "No. Veyskill certificates are non-academic, cryptographically verifiable records of structured course completion and graded module assessments (>= 70%). They complement formal degrees and let employers inspect exact skills and scores in one scan.",
  },
  {
    question: "How does Veyskill support and respect YouTube educators?",
    answer:
      "Veyskill never downloads, re-hosts, or mirrors creator videos. All playback runs through official YouTube embeds, every educator receives profile attribution, and creators can submit updates or opt-out requests anytime through the Creator Partner Portal.",
  },
];

const PLATFORM_PILLARS = [
  {
    title: "Autonomous Course Studio",
    body: "Converts public YouTube playlists, long-form lectures, and multi-creator batches into organized modules with real durations, auto-detected language, topic, and difficulty.",
    Icon: Sparkles,
  },
  {
    title: "Education-Only Screening",
    body: "Automated curriculum verification blocks movies, songs, memes, podcasts, and entertainment clips so every course and certificate represents genuine skill building.",
    Icon: ShieldCheck,
  },
  {
    title: "Official Creator Credit",
    body: "Streams directly from YouTube's official embed player so original educators keep ownership, views, and full visual attribution across the entire workspace.",
    Icon: BookOpen,
  },
  {
    title: "QR-Verified Credentials",
    body: "Learners earn clean completion certificates linked to short verification URLs and cryptographic hashes once all lessons and graded module checks (>= 70%) are passed.",
    Icon: Award,
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          buildOrganizationJsonLd(),
          buildFounderPersonJsonLd(),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
          buildFaqJsonLd(ABOUT_FAQS),
        ]}
      />

      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="vey-hero-canvas relative border-b border-slate-200/70">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 shadow-2xs text-xs font-semibold text-[#4F46E5]">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>About Veyskill</span>
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.06] tracking-[-0.035em] text-[#0B1220] text-balance">
              Turning open video into{" "}
              <span className="bg-linear-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                structured mastery.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#526071] leading-relaxed max-w-2xl mx-auto">
              {SITE_DESCRIPTION}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/explore"
                className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>Explore Courses</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/create"
                className="btn-press h-11 px-6 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-[#0B1220] text-sm font-semibold inline-flex items-center"
              >
                Open Course Studio
              </Link>
            </div>
          </div>
        </section>

        {/* Founder Section (clean, dignified, E-E-A-T aligned) */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="rounded-3xl bg-white border border-slate-200/90 shadow-[0_20px_54px_-32px_rgba(11,18,32,0.18)] p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-4 flex flex-col items-center md:items-start text-center md:text-left gap-4">
              <div className="w-24 h-24 rounded-3xl bg-[#F8FAFD] border border-slate-200/90 flex items-center justify-center shadow-sm">
                <Image
                  src="/brand/icon-192.png"
                  alt="Veyskill official brand mark"
                  width={72}
                  height={72}
                  className="w-16 h-16 object-contain"
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
                  Founder
                </p>
                <h2 className="font-display font-extrabold text-2xl text-[#0B1220]">
                  {FOUNDER_NAME}
                </h2>
                <p className="text-sm font-medium text-slate-500">
                  Also known as Channabasav
                </p>
              </div>
              <div className="flex flex-col gap-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center justify-center md:justify-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                  <span>{FOUNDER_LOCATION}</span>
                </span>
                <span className="inline-flex items-center justify-center md:justify-start gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                  <span>Age {FOUNDER_AGE} · Founder &amp; Product Builder</span>
                </span>
              </div>
            </div>

            <div className="md:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-2">
                <VeyskillLogo size="sm" />
                <span className="text-slate-300">·</span>
                <span className="text-xs font-semibold text-slate-500">Founded 2026</span>
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220] leading-snug">
                Built to turn distraction-heavy video into focused, verifiable education.
              </h3>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                <strong>{FOUNDER_NAME}</strong> (<strong>Channabasav</strong>) is a{" "}
                {FOUNDER_AGE}-year-old founder based in <strong>Bengaluru (Bangalore), Karnataka, India</strong>.
                Raised by his parents, <strong>{FOUNDER_PARENTS.father}</strong> and{" "}
                <strong>{FOUNDER_PARENTS.mother}</strong>, he started Veyskill after seeing how
                millions of motivated learners study world-class lectures on YouTube without clear
                structure, progress tracking, graded checks, or credible certificates.
              </p>
              <p className="text-sm text-[#526071] leading-relaxed">
                His vision is simple: build a global, learner-first education platform that rivals
                top online academies while sending every view, attribution, and credit straight back
                to the original YouTube educators who teach the world.
              </p>
            </div>
          </div>
        </section>

        {/* Platform Pillars */}
        <section className="vey-section-band py-14 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
                How Veyskill Works
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                Designed for serious learners and respected educators.
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {PLATFORM_PILLARS.map(({ title, body, Icon }) => (
                <article
                  key={title}
                  className="rounded-2xl bg-white border border-slate-200/85 p-6 space-y-3"
                >
                  <span className="h-10 w-10 rounded-xl bg-indigo-50 border border-indigo-200/70 text-[#4F46E5] inline-flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-display font-bold text-lg text-[#0B1220]">{title}</h3>
                  <p className="text-sm text-[#526071] leading-relaxed">{body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Direct Q&A for Learners & Answer Engines */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-6">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#4F46E5]">
              Frequently Asked
            </p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
              Key facts about Veyskill
            </h2>
          </div>

          <div className="space-y-3.5">
            {ABOUT_FAQS.map((item) => (
              <div
                key={item.question}
                className="rounded-2xl bg-white border border-slate-200/85 p-5 space-y-2"
              >
                <h3 className="font-display font-bold text-base text-[#0B1220] inline-flex items-start gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-[#0D9488] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                  <span>{item.question}</span>
                </h3>
                <p className="text-sm text-[#526071] leading-relaxed pl-6">{item.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
