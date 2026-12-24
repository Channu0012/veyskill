import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocumentShell, type LegalTocItem } from "@/components/LegalDocumentShell";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Veyskill Terms of Service explaining how accounts, official YouTube embeds, AI study assistance, assessments, certificates, and team workspaces operate.",
  alternates: { canonical: "/terms" },
};

const TOC: LegalTocItem[] = [
  { id: "scope", label: "1. Who we are and scope" },
  { id: "accounts", label: "2. Accounts and sign-in" },
  { id: "embeds", label: "3. YouTube embeds and ownership" },
  { id: "builder", label: "4. Course builder and EduGate" },
  { id: "ai-tutor", label: "5. AI study tutor" },
  { id: "certificates", label: "6. Assessments and certificates" },
  { id: "teams", label: "7. Team workspaces" },
  { id: "conduct", label: "8. Acceptable use" },
  { id: "liability", label: "9. Disclaimers and liability" },
  { id: "law", label: "10. Updates and governing law" },
];

export default function TermsOfServicePage() {
  return (
    <LegalDocumentShell
      title="Terms of Service"
      summary="These terms describe the rules for using Veyskill, including accounts, official YouTube embeds, course structuring tools, AI study help, module assessments, and verifiable certificates."
      meta={[
        { label: "Effective date", value: "January 1, 2027" },
        { label: "Version", value: "2.0" },
        { label: "Applies to", value: "Learners, creators & teams" },
        { label: "Contact", value: "legal@veyskill.in" },
      ]}
      toc={TOC}
    >
      <section id="scope" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          1. Who we are and scope of these terms
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Veyskill (<strong>veyskill.in</strong>) is an online learning workspace that organizes
            publicly playable educational YouTube playlists, lectures, and curated multi-creator
            batches into structured courses with notes, assessments, study timers, and completion
            records.
          </p>
          <p>
            By browsing the site, signing in, creating a structured course, using the AI tutor, or
            verifying a certificate, you agree to these Terms of Service along with our{" "}
            <Link href="/privacy">Privacy Policy</Link>, <Link href="/cookies">Cookie Policy</Link>,
            and <Link href="/copyright">Creator Rights &amp; DMCA Policy</Link>. If you do not agree
            with any part of these terms, please stop using the service.
          </p>
        </div>
      </section>

      <section id="accounts" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          2. Accounts, sign-in, and responsibility
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            You may browse courses and study locally in your browser without an account. Creating an
            account via Google Sign-In or email and password unlocks cloud progress sync, daily
            study streaks, real-time learner rankings, team cohort access, and sharable server-verified
            certificates.
          </p>
          <p>
            You are responsible for keeping your sign-in credentials secure and for activity that
            occurs under your account. Provide an accurate display name when confirming your
            certificate identity, and notify <strong>legal@veyskill.in</strong> promptly if you
            suspect unauthorized account access.
          </p>
        </div>
      </section>

      <section id="embeds" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          3. Official YouTube embeds and creator ownership
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Veyskill does not download, mirror, re-encode, store, or redistribute video files from
            YouTube. Every lesson streams directly from YouTube through the official YouTube IFrame
            Player (<code>youtube-nocookie.com</code>), keeping views, reach, and attribution tied
            to the original channel.
          </p>
          <p>
            Original educators retain full copyright, ownership, and control over their videos. If a
            creator removes a video, makes it private, or disables embedding on YouTube, playback on
            Veyskill stops automatically. Creator removal or attribution updates can also be
            requested directly through our <Link href="/copyright">Creator Rights &amp; DMCA page</Link>.
          </p>
        </div>
      </section>

      <section id="builder" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          4. Course builder and EduGate screening
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            When you paste a YouTube playlist URL, long-form lecture URL, or multi-creator batch
            into Create Course, you confirm the links are publicly accessible and intended for
            educational study.
          </p>
          <p>
            Veyskill automatically runs educational relevance checks (<strong>EduGate</strong>) to
            filter out entertainment media such as movies, songs, music videos, trailers, and
            non-educational clips. We reserve the right to remove, unpublish, or mark any course
            ineligible for certificates if it violates educational standards or creator rights.
          </p>
        </div>
      </section>

      <section id="ai-tutor" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          5. AI study tutor
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            The in-studio AI tutor helps explain concepts, summarize lessons, and answer questions
            grounded in the active course outline. Responses are generated automatically and may
            occasionally contain inaccuracies or outdated technical details.
          </p>
          <p>
            Always verify production code, mathematical proofs, financial calculations, medical
            guidance, safety procedures, and legal decisions against authoritative primary sources
            and qualified professionals.
          </p>
        </div>
      </section>

      <section id="certificates" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          6. Assessments and certificates
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Veyskill certificates unlock only after completing all lessons in an eligible course and
            scoring <strong>70% or higher</strong> on every module assessment. Issued certificates
            include a unique short verification URL, scannable QR code, and SHA-256 verification
            digest.
          </p>
          <p>
            Unless an enterprise or academic program explicitly states otherwise in a separate
            written agreement, Veyskill certificates are <strong>non-academic mastery records</strong>{" "}
            verifying platform completion rather than accredited university degrees or government
            licenses.
          </p>
        </div>
      </section>

      <section id="teams" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          7. Team workspaces and cohort tracking
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Organizations using Veyskill for Teams may assemble assigned pathways with invite links,
            seat limits, due dates, optional email-domain restrictions, and readiness exports.
            Workspace owners are responsible for ensuring they have authorization to share cohort
            progress inside their organization.
          </p>
          <p>
            Where paid team subscriptions are contracted separately, 20% of collected net
            subscription revenue is allocated to the creator attribution pool across assigned
            educators under our published revenue framework.
          </p>
        </div>
      </section>

      <section id="conduct" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          8. Acceptable use and security
        </h2>
        <div className="vey-legal-prose space-y-2.5 text-sm sm:text-[15px]">
          <p>When using Veyskill, you agree not to:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Attempt to circumvent EduGate screening, assessment grading, or session security.</li>
            <li>Automate scraping, bulk account creation, or forged certificate generation.</li>
            <li>Impersonate an educator, employer, university, or another learner.</li>
            <li>Bypass YouTube embed controls or interfere with creator playback attribution.</li>
            <li>Probe, disrupt, or overload platform APIs or cloud database endpoints.</li>
          </ul>
        </div>
      </section>

      <section id="liability" className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          9. Disclaimers and limitation of liability
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Veyskill is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
            Because courses rely in part on third-party public video availability, we cannot
            guarantee uninterrupted access to every external YouTube stream.
          </p>
          <p>
            To the fullest extent permitted by applicable law, Veyskill is not liable for indirect,
            incidental, consequential, or loss-of-profit damages arising from platform use. Total
            direct liability for any claim relating to the service will not exceed the amount you
            paid to Veyskill in the twelve months preceding the claim (or zero if no paid fees were
            collected).
          </p>
        </div>
      </section>

      <section id="law" className="scroll-mt-24 space-y-3">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          10. Updates, termination, and governing law
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            We may update these terms as new features launch. When material changes are made, we
            will update the effective date and version at the top of this page. Continued use after
            updates take effect indicates acceptance of the revised terms.
          </p>
          <p>
            These terms are governed by the applicable laws of India, including relevant provisions
            of the Information Technology Act and the Digital Personal Data Protection Act, 2023,
            without limiting mandatory consumer protections that apply in your home jurisdiction.
          </p>
          <p>
            Questions about these terms can be sent to <strong>legal@veyskill.in</strong>.
          </p>
        </div>
      </section>
    </LegalDocumentShell>
  );
}