import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";

export const metadata: Metadata = {
  title: "Terms of Service (2027)",
  description:
    "Veyskill Terms of Service effective January 2027 covering official video embeds, AI study guidance, learner credentials, and platform standards.",
  alternates: { canonical: "/terms" },
};

const SECTIONS = [
  {
    id: "01",
    title: "1. Acceptance & Scope (Effective January 2027)",
    body: [
      "By accessing Veyskill, using the interactive Learning Studio, generating a course sequence from a public URL, or verifying a SHA-256 credential, you agree to these Terms of Service and our 2027 Privacy, Cookie, and Copyright policies.",
      "Veyskill is operated by Veyskill Inc. to transform publicly playable educational lectures into structured study environments with quizzes, personal notes, and contextual study support.",
    ],
  },
  {
    id: "02",
    title: "2. Official Video Embeds & Creator Ownership",
    body: [
      "Veyskill does not host, mirror, rip, re-encode, or redistribute third-party creator video streams. All video lessons render directly through the official YouTube IFrame Player API with creator attribution and outbound channel links.",
      "Every creator retains 100% ownership, monetization control, and copyright over their original video recordings, slides, and spoken instruction.",
    ],
  },
  {
    id: "03",
    title: "3. Course Generator & URL Structuring",
    body: [
      "When using Create Course to convert a YouTube playlist URL or multi-hour public lecture into study episodes, you represent that the referenced material is publicly accessible and used strictly for personal or authorized educational study.",
      "Automated segment boundaries and practice questions generated for imported videos are structural learning aids and may not reflect an instructor's endorsement unless explicitly partnered.",
    ],
  },
  {
    id: "04",
    title: "4. AI Study Companion Guidance",
    body: [
      "The embedded Ask AI Tutor provides syllabus-grounded explanations, concept summaries, and code walkthroughs to assist comprehension.",
      "AI outputs can occasionally simplify or misstate technical nuances. Learners and enterprise teams must verify production code, mathematical proofs, medical, safety, or legal decisions against authoritative primary documentation.",
    ],
  },
  {
    id: "05",
    title: "5. Veyskill Credentials & Assessment Integrity",
    body: [
      "Veyskill certificates signify completion of tracked modules and achieving the minimum passing threshold (>= 70%) on platform comprehension quizzes as of the issuance timestamp.",
      "Credentials include a deterministic SHA-256 verification digest inspectable via public verification routes. Unless an enterprise cohort is paired with an accredited institution under separate agreement, Veyskill credentials are non-academic mastery records rather than formal university degrees.",
    ],
  },
  {
    id: "06",
    title: "6. Acceptable Platform Conduct",
    body: [
      "Users may not attempt to bypass YouTube creator playback restrictions, scrape or automate bulk credential minting, submit deceptive URL inputs, or impersonate educators, accrediting bodies, or other learners.",
    ],
  },
  {
    id: "07",
    title: "7. Enterprise & Institutional Licensing",
    body: [
      "Organizations deploying Veyskill for Teams remain governed by mutually executed Master Services Agreements alongside these baseline terms, including SSO administration, creator rev-share allocation, and audit reporting.",
    ],
  },
  {
    id: "08",
    title: "8. Disclaimers, Liability & Governing Law",
    body: [
      "Veyskill provides its web interface and learning utilities on an 'as available' basis. To the fullest extent permitted by applicable law in 2027, aggregate liability for platform service interruptions shall not exceed fees paid by the claimant during the preceding twelve months.",
      "For formal legal inquiries, regulatory correspondence, or compliance notices, contact legal@veyskill.org.",
    ],
  },
];

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-x-0 top-0 h-72" />
        <div className="relative max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 space-y-8">
        <header className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-7 sm:p-9 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-xs font-bold text-[#4F46E5]">
              <VeyskillCredentialCrestIcon className="w-4 h-4" />
              Legal Documentation · 2027 Edition
            </span>
            <span className="text-xs font-mono-code font-semibold text-slate-500">
              Effective: January 1, 2027
            </span>
          </div>

          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
            Terms of Service
          </h1>
          <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
            Clear standards governing student learning studios, YouTube creator embeds, AI tutoring,
            and verifiable credential records on Veyskill in 2027.
          </p>

          <div className="pt-2 flex flex-wrap gap-3 text-xs font-semibold">
            <Link
              href="/privacy"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F9FAFB] border border-slate-200 text-slate-700 hover:text-[#4F46E5]"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Privacy Policy
            </Link>
            <Link
              href="/cookies"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F9FAFB] border border-slate-200 text-slate-700 hover:text-[#4F46E5]"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              Cookie Policy
            </Link>
            <Link
              href="/copyright"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#F9FAFB] border border-slate-200 text-slate-700 hover:text-[#4F46E5]"
            >
              <BookOpenCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Creator Rights &amp; DMCA
            </Link>
          </div>
        </header>

        <section className="rounded-3xl bg-white border border-slate-200/90 divide-y divide-slate-100">
          {SECTIONS.map((sec) => (
            <article key={sec.id} className="p-6 sm:p-8 space-y-3">
              <h2 className="font-display font-bold text-lg text-[#0B1220]">{sec.title}</h2>
              {sec.body.map((paragraph) => (
                <p
                  key={paragraph}
                  className="text-sm text-[#526071] leading-relaxed"
                >
                  {paragraph}
                </p>
              ))}
            </article>
          ))}
        </section>

        <aside className="rounded-2xl bg-teal-50/70 border border-teal-200 p-5 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs sm:text-sm text-teal-950 leading-relaxed">
            <strong>2027 Plain-Language Commitment:</strong> Creators keep full video ownership,
            learners retain full control of local study data, and enterprises receive audit-ready
            governance.
          </p>
        </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
