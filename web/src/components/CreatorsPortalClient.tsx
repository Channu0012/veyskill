"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { CreatorShareKit } from "@/components/CreatorShareKit";
import { VeyskillPlayOrbIcon } from "@/components/VeyskillIcons";
import { CURATED_COURSES } from "@/data/courses";
import { collectAllCourseCreators } from "@/data/creators";
import type { Course, CreatorPartnerRequest } from "@/lib/types";

interface CreatorsPortalClientProps {
  initialCloudCourses?: Course[];
}

export function CreatorsPortalClient({
  initialCloudCourses = [],
}: CreatorsPortalClientProps) {
  const [channelUrl, setChannelUrl] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [requestType, setRequestType] =
    useState<CreatorPartnerRequest["requestType"]>("partner-join");
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<CreatorPartnerRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const combinedCourses = useMemo(() => {
    const bySlug = new Map<string, Course>();
    for (const c of [...initialCloudCourses, ...CURATED_COURSES]) {
      if (c?.slug && !bySlug.has(c.slug)) bySlug.set(c.slug, c);
    }
    return Array.from(bySlug.values());
  }, [initialCloudCourses]);

  const allEducators = useMemo(() => {
    return collectAllCourseCreators(combinedCourses);
  }, [combinedCourses]);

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
        <section className="vey-hero-canvas relative overflow-hidden py-12 sm:py-16 border-b border-slate-200/60">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200 text-xs font-semibold text-[#0D9488]">
              <VeyskillPlayOrbIcon className="w-4 h-4" />
              <span>Open to Every Educational YouTube Channel · 2027</span>
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-[#0B1220]">
              You Do the Teaching.{" "}
              <span className="block bg-gradient-to-r from-[#4F46E5] via-[#0D9488] to-orange-500 bg-clip-text text-transparent mt-1">
                We Build Your Classroom.
              </span>
            </h1>

            <p className="text-[#526071] text-sm sm:text-base max-w-3xl leading-relaxed">
              Independent YouTube educators deserve more than comments and scattered links. Veyskill
              wraps your public playlists in focused modules, timestamped AI Q&amp;A, graded checks,
              orange streak tracking, and QR-verified certificates — while keeping 100% of views,
              reach, and attribution on your official channel via{" "}
              <code className="font-mono-code text-xs px-1.5 py-0.5 rounded bg-slate-100">
                youtube-nocookie.com
              </code>
              .
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="#share-kit"
                className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Get Your Share Link</span>
              </a>
              <Link
                href="/create"
                className="btn-press h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center"
              >
                Preview Course Studio
              </Link>
            </div>
          </div>
        </section>

        {/* Universal Pillars + Live Community Educator Ribbon */}
        <section className="vey-section-band py-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-2.5">
                <span className="h-10 w-10 rounded-xl bg-indigo-50 text-[#4F46E5] inline-flex items-center justify-center">
                  <VeyskillPlayOrbIcon className="w-5 h-5" />
                </span>
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  Official Views &amp; Ownership
                </h2>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Zero re-hosting or stream scraping. Every watch session runs directly on YouTube
                  so views, reach, and subscriptions stay with the original channel.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-2.5">
                <span className="h-10 w-10 rounded-xl bg-teal-50 text-[#0D9488] inline-flex items-center justify-center">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  Equal Credit on Every Track
                </h2>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Single courses, playlists, and multi-creator batches display every contributing
                  educator&apos;s real profile photo and channel name equally.
                </p>
              </div>

              <div className="rounded-3xl border border-slate-200/90 bg-white p-6 space-y-2.5">
                <span className="h-10 w-10 rounded-xl bg-slate-100 text-[#0B1220] inline-flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <h2 className="font-display font-bold text-base text-[#0B1220]">
                  20% Team Pool &amp; Channel Rights
                </h2>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Paid team subscriptions allocate 20% of collected net revenue across assigned
                  educators, with one-click attribution updates or opt-out requests.
                </p>
              </div>
            </div>

            {allEducators.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
                    Educators Across Active Courses ({allEducators.length})
                  </p>
                  <Link
                    href="/explore"
                    className="text-xs font-bold text-[#4F46E5] hover:underline"
                  >
                    Browse All Courses →
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {allEducators.map((creator) => (
                    <Link
                      key={creator.name}
                      href={`/explore?q=${encodeURIComponent(creator.name)}`}
                      className="btn-press inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full bg-white hover:bg-indigo-50/70 border border-slate-200/90 hover:border-indigo-200 transition-colors"
                    >
                      <CreatorAvatar
                        name={creator.name}
                        avatarUrl={creator.avatarUrl}
                        sizeClass="h-7 w-7 text-[10px]"
                      />
                      <span className="text-xs font-semibold text-[#0B1220] whitespace-nowrap">
                        {creator.name}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Interactive Self-Promotion Share Kit */}
        <CreatorShareKit courses={combinedCourses} />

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
                Any educator teaching programming, AI, science, design, business, or exam prep on
                YouTube can claim verified attribution to join the 20% B2B Team pool, update
                official links, or request immediate exclusion under Section 512 / DMCA governance.
              </p>

              <div className="rounded-2xl border border-slate-200 bg-[#F9FAFB] p-4 space-y-2 text-xs text-slate-600">
                <p className="flex items-center gap-2 font-semibold text-[#0B1220]">
                  <Sparkles className="w-4 h-4 text-[#0D9488]" />
                  Guarantees For Every Educator
                </p>
                <p>• Zero video downloads, mirroring, or stream interception</p>
                <p>• Official YouTube playback credit &amp; direct channel attribution</p>
                <p>• Simple channel verification &amp; 24-hour opt-out SLA</p>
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
