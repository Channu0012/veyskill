"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
} from "lucide-react";
import {
  LegalDocumentShell,
  type LegalTocItem,
} from "@/components/LegalDocumentShell";
import type { CreatorPartnerRequest } from "@/lib/types";

const TOC: LegalTocItem[] = [
  { id: "principles", label: "1. Creator-first rules" },
  { id: "safe-harbor", label: "2. DMCA & notice checklist" },
  { id: "submit-notice", label: "3. Submit a compliance notice" },
  { id: "sla", label: "4. Response timeline" },
];

export default function CopyrightPolicyPage() {
  const [channelUrl, setChannelUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [requestType, setRequestType] =
    useState<CreatorPartnerRequest["requestType"]>("attribution-update");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<CreatorPartnerRequest | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!channelUrl.trim() || !contactEmail.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSubmittedRecord(null);
    try {
      const res = await fetch("/api/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelUrl: channelUrl.trim(),
          contactEmail: contactEmail.trim(),
          requestType,
          details: details.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        request?: CreatorPartnerRequest;
        error?: string;
      };
      if (!res.ok || !data.request) {
        setErrorMsg(data.error || "Could not submit your compliance notice. Please check the URL and email.");
        return;
      }
      setSubmittedRecord(data.request);
      setChannelUrl("");
      setContactEmail("");
      setDetails("");
    } catch {
      setErrorMsg("Network error submitting your notice. You can also email copyright@veyskill.in directly.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <LegalDocumentShell
      title="Creator Rights & DMCA"
      summary="Original YouTube educators keep full copyright, views, and monetization. Use this policy and persisted compliance desk to request attribution updates, channel opt-outs, or formal takedowns."
      meta={[
        { label: "Effective date", value: "January 1, 2027" },
        { label: "Version", value: "2.0" },
        { label: "Review SLA", value: "24 business hours" },
        { label: "Contact", value: "copyright@veyskill.in" },
      ]}
      toc={TOC}
    >
      <section
        id="principles"
        className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          1. How Veyskill respects creator ownership
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: "Official embeds only",
              body: "Video streams load straight from YouTube via youtube-nocookie.com. We do not mirror, download, or re-host creator video files.",
            },
            {
              title: "Clear educator credit",
              body: "Course cards, studio players, and syllabi show each educator's real profile photo, channel name, and direct channel attribution.",
            },
            {
              title: "Fast opt-out control",
              body: "Any verified creator or rights holder can update metadata or request removal of their channel from Veyskill listings.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl bg-[#FAFBFD] border border-slate-200/85 p-5 space-y-2"
            >
              <ShieldCheck className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
              <h3 className="font-display font-bold text-sm text-[#0B1220]">{card.title}</h3>
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="safe-harbor"
        className="scroll-mt-24 space-y-3 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          2. Formal DMCA notice checklist (17 U.S.C. § 512)
        </h2>
        <div className="vey-legal-prose space-y-2.5 text-sm sm:text-[15px]">
          <p>
            If you are submitting a formal copyright removal request under 17 U.S.C. § 512 or
            equivalent applicable copyright law, please include:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Identification of the copyrighted work claimed to have been infringed.</li>
            <li>The exact YouTube channel URL, video URL, or Veyskill course slug to review.</li>
            <li>Your contact email (and relationship if acting on behalf of a rights holder).</li>
            <li>A good-faith statement that the referenced listing is unauthorized.</li>
            <li>
              A statement that the information provided is accurate and that you are authorized to
              act for the copyright owner.
            </li>
          </ul>
          <p>
            Direct legal notices can always be emailed to <strong>copyright@veyskill.in</strong>.
          </p>
        </div>
      </section>

      <section
        id="submit-notice"
        className="scroll-mt-24 space-y-4 border-b border-slate-100 pb-8"
      >
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          3. Submit a creator rights or DMCA notice
        </h2>
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-7 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                <span>YouTube channel or video URL *</span>
                <input
                  type="url"
                  required
                  value={channelUrl}
                  onChange={(e) => setChannelUrl(e.target.value)}
                  placeholder="https://www.youtube.com/@yourchannel"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
                />
              </label>

              <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                <span>Authorized contact email *</span>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="creator@example.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Request category</span>
              <select
                value={requestType}
                onChange={(e) =>
                  setRequestType(e.target.value as CreatorPartnerRequest["requestType"])
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
              >
                <option value="attribution-update">
                  Update creator avatar, name, or bio link
                </option>
                <option value="opt-out">Channel opt-out / delist from Veyskill</option>
                <option value="dmca">Formal DMCA copyright notice (17 U.S.C. § 512)</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Details, course slug, or statement</span>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share affected URLs, requested correction, or statutory notice details..."
                className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Recording notice...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Submit compliance notice</span>
                </>
              )}
            </button>
          </form>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {submittedRecord && (
            <div
              role="status"
              data-testid="copyright-ticket-receipt"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-emerald-900"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold">
                  Notice recorded:{" "}
                  <span className="font-mono-code">{submittedRecord.ticketId}</span>
                </p>
                <p>
                  Logged for <strong>{submittedRecord.channelUrl}</strong>. Save your reference ID
                  for follow-ups to <strong>copyright@veyskill.in</strong>.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="sla" className="scroll-mt-24 space-y-3">
        <h2 className="font-display font-bold text-xl text-[#0B1220]">
          4. Review timeline and references
        </h2>
        <div className="vey-legal-prose space-y-3 text-sm sm:text-[15px]">
          <p>
            Verified creator attribution updates, opt-outs, and complete DMCA notices are reviewed
            within <strong>24 business hours</strong>. Listings removed under an opt-out or valid
            copyright notice are prevented from appearing in public catalog recommendations.
          </p>
          <p className="flex flex-wrap items-center gap-4 pt-1">
            <Link href="/creators">Visit Creator Partner Portal</Link>
            <a
              href="https://www.youtube.com/t/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1"
            >
              YouTube Terms of Service
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </p>
        </div>
      </section>
    </LegalDocumentShell>
  );
}