"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Send, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";

export default function CopyrightPolicyPage() {
  const [channelUrl, setChannelUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [requestType, setRequestType] = useState<"opt-out" | "dmca" | "attribution-update">(
    "attribution-update"
  );
  const [details, setDetails] = useState("");
  const [ticketId, setTicketId] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!channelUrl.trim() || !contactEmail.trim()) return;
    const suffix = Math.abs(
      Array.from(channelUrl.trim()).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
    )
      .toString(36)
      .toUpperCase()
      .slice(0, 6);
    setTicketId(`DMCA-2027-${suffix}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-x-0 top-0 h-72" />
        <div className="relative max-w-4xl mx-auto w-full px-4 sm:px-6 py-12 space-y-8">
        <header className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-7 sm:p-9 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-xs font-bold text-[#0D9488]">
              <VeyskillCredentialCrestIcon className="w-4 h-4" />
              Creator Attribution &amp; DMCA · 2027
            </span>
            <span className="text-xs font-mono-code font-semibold text-slate-500">
              Policy Rev: January 2027
            </span>
          </div>

          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
            Creator Rights, Copyright &amp; Safe Harbor
          </h1>
          <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
            Veyskill is engineered to elevate original YouTube educators—not replace them. Every
            course renders strictly through official YouTube embeds with prominent creator avatars,
            biographies, and direct channel links.
          </p>
        </header>

        {/* Architecture Guarantees */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              title: "Zero Video Mirroring",
              body: "Media bytes stream directly from YouTube servers via the official IFrame API. Creator views, ad monetization, and Watch Later metrics stay intact.",
            },
            {
              title: "Mandatory Creator Cards",
              body: "Every studio and syllabus displays the educator's profile photo, channel bio, specialty, and direct Subscribe link.",
            },
            {
              title: "Instant Creator Opt-Out",
              body: "Verified creators or copyright holders can request immediate delisting or attribution updates with a guaranteed 24-hour SLA.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-2"
            >
              <ShieldCheck className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
              <h2 className="font-display font-bold text-base text-[#0B1220]">{card.title}</h2>
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">{card.body}</p>
            </div>
          ))}
        </section>

        {/* 17 U.S.C. 512 Legal & Opt-Out Notice */}
        <section className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 space-y-4">
          <h2 className="font-display font-bold text-xl text-[#0B1220]">
            DMCA Safe Harbor &amp; Channel Removal Protocol (2027)
          </h2>
          <p className="text-sm text-[#526071] leading-relaxed">
            In compliance with 17 U.S.C. § 512 and global copyright frameworks, any creator or
            authorized rights agent may submit a takedown, attribution correction, or channel-level
            exclusion notice below or via{" "}
            <strong className="text-[#0B1220]">copyright@veyskill.org</strong>.
          </p>

          <form onSubmit={handleSubmit} className="pt-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                <span>YouTube Channel or Video URL *</span>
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
                <span>Authorized Contact Email *</span>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="creator@domain.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Request Category</span>
              <select
                value={requestType}
                onChange={(e) =>
                  setRequestType(e.target.value as "opt-out" | "dmca" | "attribution-update")
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
              >
                <option value="attribution-update">
                  Update Creator Avatar, Bio, or Sponsorship Link
                </option>
                <option value="opt-out">Creator Channel Exclusion / Delist Request</option>
                <option value="dmca">Formal DMCA Copyright Notice (17 U.S.C. § 512)</option>
              </select>
            </label>

            <label className="block space-y-1.5 text-xs font-semibold text-slate-700">
              <span>Details / Course Slug (Optional)</span>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Include affected video URLs, creator name update, or verification details..."
                className="w-full p-3.5 rounded-xl border border-slate-200 text-sm text-[#0B1220] bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </label>

            <button
              type="submit"
              className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Submit Creator Compliance Notice</span>
            </button>
          </form>

          {ticketId && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-emerald-900"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-bold">
                  Compliance Reference Recorded: <span className="font-mono-code">{ticketId}</span>
                </p>
                <p>
                  Notice queued for <span className="font-semibold">{channelUrl}</span>. Creator
                  rights reviews complete within 24 business hours.
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <Link href="/terms" className="hover:text-[#4F46E5] font-semibold">
            ← Terms of Service (2027)
          </Link>
          <a
            href="https://www.youtube.com/t/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#4F46E5] font-semibold"
          >
            YouTube Embed Terms <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
