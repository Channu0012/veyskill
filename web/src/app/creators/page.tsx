"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { VeyskillPlayOrbIcon } from "@/components/VeyskillIcons";
import { FEATURED_CREATORS } from "@/data/creators";
import type { CreatorPartnerRequest } from "@/lib/types";

export default function CreatorsPortalPage() {
  const [channelUrl, setChannelUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [requestType, setRequestType] =
    useState<CreatorPartnerRequest["requestType"]>("partner-join");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<CreatorPartnerRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!channelUrl.trim() || !contactEmail.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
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
        setErrorMsg(data.error || "Unable to submit portal request.");
        return;
      }
      setSubmittedRecord(data.request);
      setChannelUrl("");
      setContactEmail("");
      setDetails("");
    } catch {
      setErrorMsg("Network error submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-white py-12 sm:py-16 border-b border-slate-100">
          <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200 text-xs font-semibold text-[#0D9488]">
              <VeyskillPlayOrbIcon className="w-4 h-4" />
              <span>Official YouTube Embeds · 20% B2B Creator Rev-Pool · 2027</span>
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-[#0B1220]">
              Built With YouTube Educators.{" "}
              <span className="block bg-gradient-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent mt-1">
                Full Attribution &amp; Revenue Alignment.
              </span>
            </h1>

            <p className="text-[#526071] text-sm sm:text-base max-w-3xl leading-relaxed">
              Veyskill never scrapes, re-hosts, or strips ad views from original creators. Every
              lesson plays directly inside the official{" "}
              <code className="font-mono-code text-xs px-1.5 py-0.5 rounded bg-slate-100">
                youtube-nocookie.com
              </code>{" "}
              embed, credits the creator&apos;s YouTube handle &amp; avatar prominently, and directs
              20% of B2B Team pathway revenue cleanly back to participating educators.
            </p>
          </div>
        </section>

        {/* Featured Partnered Educators */}
        <section className="py-12 bg-[#F9FAFB] border-b border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-2xl text-[#0B1220]">
                  Featured Open Video Educators
                </h2>
                <p className="text-sm text-[#526071]">
                  Every studio session retains official views, subscriptions, and direct channel attribution.
                </p>
              </div>
              <Link
                href="/explore"
                className="text-xs font-bold text-[#4F46E5] hover:underline"
              >
                Explore Structured Catalog →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURED_CREATORS.map((creator) => (
                <div
                  key={creator.id}
                  className="rounded-3xl border border-slate-200/90 bg-white p-5 space-y-3 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CreatorAvatar
                        name={creator.name}
                        avatarUrl={creator.avatarUrl}
                        initials={creator.initials}
                        accentColor={creator.accentColor}
                        sizeClass="h-11 w-11"
                      />
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-[#0B1220] truncate">
                          {creator.name}
                        </h3>
                        <p className="text-xs font-semibold text-[#4F46E5] truncate">
                          {creator.handleLabel}
                        </p>
                      </div>
                    </div>
                    <a
                      href={creator.channelUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${creator.name} channel on YouTube`}
                      className="text-slate-400 hover:text-[#4F46E5]"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  <p className="text-xs font-semibold text-[#0D9488]">{creator.specialty}</p>
                  <p className="text-xs text-[#526071] leading-relaxed">{creator.bio}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Partner Claim / Opt-Out Form */}
        <section className="py-12 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-6 space-y-4">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                <ShieldCheck className="w-4 h-4" />
                Creator Rights &amp; Rev-Share Onboarding
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#0B1220]">
                Claim Your Channel Or Update Attribution Preferences
              </h2>
              <p className="text-sm text-[#526071] leading-relaxed">
                Are you an engineering, design, or science educator on YouTube? Claim verified
                partner attribution to join the 20% B2B Team pool, update official links, or
                request immediate playlist exclusion under Section 512 / DMCA governance.
              </p>

              <div className="rounded-2xl border border-slate-200 bg-[#F9FAFB] p-4 space-y-2 text-xs text-slate-600">
                <p className="flex items-center gap-2 font-semibold text-[#0B1220]">
                  <Sparkles className="w-4 h-4 text-[#0D9488]" />
                  Guarantees For Every Educator
                </p>
                <p>• Zero video downloads, mirroring, or stream interception</p>
                <p>• Official YouTube playback credit &amp; direct channel subscription link</p>
                <p>• One-click channel verification &amp; 24-hour opt-out SLA</p>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-3xl border border-slate-200 bg-[#F9FAFB] p-6 sm:p-7 space-y-4">
              {submittedRecord ? (
                <div
                  data-testid="creator-ticket-confirmation"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-2.5"
                >
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Creator Request Logged ({submittedRecord.ticketId})</span>
                  </div>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Recorded <strong>{submittedRecord.requestType}</strong> request for{" "}
                    <strong>{submittedRecord.channelUrl}</strong>. Updates will be sent to{" "}
                    <strong>{submittedRecord.contactEmail}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedRecord(null)}
                    className="text-xs font-bold text-[#4F46E5] underline cursor-pointer"
                  >
                    Submit another channel request
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="creator-request-type"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Request Type
                    </label>
                    <select
                      id="creator-request-type"
                      value={requestType}
                      onChange={(e) =>
                        setRequestType(
                          e.target.value as CreatorPartnerRequest["requestType"]
                        )
                      }
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                    >
                      <option value="partner-join">Join 20% B2B Creator Partner Pool</option>
                      <option value="attribution-update">Update Channel Bio / Official Links</option>
                      <option value="opt-out">Exclude Channel / Playlist From Catalog</option>
                      <option value="dmca">Copyright / DMCA Formal Notice</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="creator-channel-url"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Official YouTube Channel URL
                    </label>
                    <input
                      id="creator-channel-url"
                      type="url"
                      required
                      value={channelUrl}
                      onChange={(e) => setChannelUrl(e.target.value)}
                      placeholder="https://www.youtube.com/@YourChannel"
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="creator-contact-email"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Channel Business / Creator Email
                    </label>
                    <input
                      id="creator-contact-email"
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="creator@domain.com"
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="creator-details"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Playlist URLs or Attribution Notes
                    </label>
                    <textarea
                      id="creator-details"
                      rows={3}
                      value={details}
                      onChange={(e) => setDetails(e.target.value)}
                      placeholder="Optional playlist links, verified handle notes, or preferred attribution title..."
                      className="w-full p-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  {errorMsg && (
                    <p className="text-xs font-medium text-rose-600">{errorMsg}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-press w-full h-11 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {submitting ? "Logging Request..." : "Submit Creator Request"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
