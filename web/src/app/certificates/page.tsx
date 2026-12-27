"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Search, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";
import { getCertificateDisplayTitle, getCertificateShortCode } from "@/lib/certificateFormat";
import { absoluteUrl, buildBreadcrumbJsonLd, buildFaqJsonLd, SITE_URL } from "@/lib/seo";
import { CURATED_COURSES } from "@/data/courses";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
  getEarnedCertificates,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course, CourseProgress, IssuedCertificate } from "@/lib/types";

const CERTIFICATES_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE_URL}/certificates#webpage`,
    url: absoluteUrl("/certificates"),
    name: "Verify & View Learning Certificates | Veyskill",
    description:
      "View your earned Veyskill completion certificates and verify QR or SHA-256 credentials issued after passing graded module assessments.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    inLanguage: "en",
  },
  buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Earned Certificates", path: "/certificates" },
  ]),
  buildFaqJsonLd([
    {
      question: "How do I unlock a Veyskill completion certificate?",
      answer:
        "Complete every lesson in a course and score 70% or higher on all graded module assessments to unlock your official QR-verified completion certificate.",
    },
    {
      question: "How can employers or colleges verify a Veyskill certificate?",
      answer:
        "Employers can scan the certificate QR code or enter the issued credential ID or short verification code on the Veyskill Certificates page to inspect the read-only record.",
    },
  ]),
];

export default function CertificatesPage() {
  const router = useRouter();
  const rev = useStorageRevision();
  const earned: IssuedCertificate[] = rev >= 0 ? getEarnedCertificates() : [];
  const courses = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
  const progressMap: Record<string, CourseProgress> = rev >= 0 ? getAllProgressMap() : {};
  const [lookupId, setLookupId] = useState("");

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const raw = lookupId.trim();
    if (!raw) return;
    // Support pasting full QR verification URLs directly
    const shortUrlMatch = raw.match(/\/c\/([A-Za-z0-9-]{4,36})\/?$/i);
    const verifyUrlMatch = raw.match(/\/verify\/([A-Za-z0-9-]{4,48})\/?$/i);
    const extracted = (shortUrlMatch?.[1] ?? verifyUrlMatch?.[1] ?? raw).trim();
    if (/^[A-HJ-NP-Z2-9]{6,8}$/i.test(extracted)) {
      router.push(`/c/${encodeURIComponent(extracted.toUpperCase())}`);
      return;
    }
    router.push(`/verify/${encodeURIComponent(extracted.toUpperCase())}`);
  };

  const inProgress = courses
    .map((course) => {
      const p = progressMap[course.slug];
      if (!p) return null;
      const stats = computeCourseCompletion(course, p);
      if (stats.completedLessons === 0 && stats.passedQuizzes === 0) return null;
      return { course, stats };
    })
    .filter((item): item is { course: Course; stats: ReturnType<typeof computeCourseCompletion> } =>
      Boolean(item)
    );

  return (
    <div className="min-h-screen flex flex-col vey-page-shell">
      <JsonLd data={CERTIFICATES_JSON_LD} />
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div
          aria-hidden="true"
          className="vey-hero-canvas pointer-events-none absolute inset-x-0 top-0 h-80"
        />
        <div className="relative max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
          {/* Header & Public ID Verifier (Zero sample certificates shown) */}
          <section className="vey-elevated-frame rounded-[1.75rem] bg-white border p-6 sm:p-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-xs font-bold text-[#0D9488]">
              <VeyskillCredentialCrestIcon className="w-4 h-4" />
              <span>Credential Vault &amp; Verification</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
              Your Earned Certificates
            </h1>
            <p className="text-sm text-[#526071] max-w-2xl">
              Certificates are generated only after completing every module and passing all graded
              assessments (&gt;= 70%). Employers can verify an issued credential code below.
            </p>

            <form onSubmit={handleLookup} className="flex flex-wrap sm:flex-nowrap gap-2 max-w-lg pt-1">
              <div className="relative flex-1 min-w-[220px]">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  placeholder="Enter issued verification code or ID"
                  aria-label="Lookup certificate verification ID"
                  className="w-full h-11 pl-10 pr-3.5 rounded-full border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5]"
                />
              </div>
              <button
                type="submit"
                className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Verify
              </button>
            </form>
          </section>

          {/* User Earned Certificates Only */}
          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl text-slate-900">
              Issued To You ({earned.length})
            </h2>

            {earned.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {earned.map((cert) => (
                  <SpotlightTiltCard
                    key={cert.certId}
                    maxTiltDeg={3}
                    className="rounded-3xl bg-white border border-slate-200/90 p-6 shadow-xs space-y-4 hover:border-[#4F46E5]/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D9488]">
                          Verified Graduate · {cert.averageScore}% Avg
                        </span>
                        <h3 className="font-certificate font-bold text-xl text-[#0B1220] mt-1">
                          {getCertificateDisplayTitle(cert)}
                        </h3>
                      </div>
                      <VeyskillCredentialCrestIcon className="w-8 h-8 shrink-0" />
                    </div>
                    <p className="text-xs text-[#526071]">
                      Recipient: <strong className="text-[#0B1220]">{cert.learnerName}</strong> ·
                      ID: <code className="font-mono-code text-[#0B1220]">{cert.certId}</code>
                    </p>
                    <Link
                      href={`/c/${getCertificateShortCode(cert)}`}
                      className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold"
                    >
                      <span>Open Official Certificate &amp; Download</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </SpotlightTiltCard>
                ))}
              </div>
            ) : (
              <div className="rounded-3xl bg-[#F9FAFB] border border-slate-200 p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="h-10 w-10 rounded-2xl bg-white border border-slate-200 inline-flex items-center justify-center shrink-0">
                    <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <p className="font-display font-bold text-base text-[#0B1220]">
                      Certificates unlock after full course completion
                    </p>
                    <p className="text-sm text-[#526071]">
                      Finish every lesson and score &gt;= 70% on each module assessment to unlock
                      and view your official Veyskill certificate with a scannable QR code.
                    </p>
                  </div>
                </div>
                <Link
                  href="/explore"
                  className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold shrink-0"
                >
                  Explore Courses
                </Link>
              </div>
            )}
          </section>

          {/* Active Courses In Progress */}
          {inProgress.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display font-bold text-xl text-slate-900">
                Your Active Progress ({inProgress.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {inProgress.map(({ course, stats }) => (
                  <div
                    key={course.slug}
                    className="rounded-xl bg-white border border-slate-200 p-5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-sm text-slate-900 truncate">
                        {course.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        {stats.completedLessons}/{stats.totalLessons} watched ·{" "}
                        {stats.passedQuizzes}/{stats.totalLessons} quizzes passed (
                        {stats.percentComplete}%)
                      </p>
                    </div>
                    <Link
                      href={`/learn/${course.slug}`}
                      className="btn-press px-4 py-2 rounded-full bg-indigo-50 text-[#4F46E5] text-xs font-bold shrink-0"
                    >
                      Resume
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Simple Verification Note */}
          <div className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] px-5 py-4 flex items-center gap-3 text-xs text-[#526071]">
            <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" aria-hidden="true" />
            <span>
              Veyskill never previews or issues sample diplomas before completion — every visible
              certificate is backed by a completed curriculum and verified assessment score.
            </span>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
