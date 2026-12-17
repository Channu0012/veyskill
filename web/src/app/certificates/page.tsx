"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ExternalLink,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CURATED_COURSES, VERIFIED_DEMO_CERTIFICATES } from "@/data/courses";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
  getEarnedCertificates,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course, CourseProgress, IssuedCertificate } from "@/lib/types";

export default function CertificatesPage() {
  const router = useRouter();
  const rev = useStorageRevision();
  const earned: IssuedCertificate[] = rev >= 0 ? getEarnedCertificates() : [];
  const courses = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
  const progressMap: Record<string, CourseProgress> = rev >= 0 ? getAllProgressMap() : {};
  const [lookupId, setLookupId] = useState("");

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const id = lookupId.trim();
    if (!id) return;
    router.push(`/verify/${encodeURIComponent(id)}`);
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

  const sampleList = Object.values(VERIFIED_DEMO_CERTIFICATES);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        {/* Header & Public ID Verifier */}
        <section className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Cryptographic Credential Vault</span>
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900">
              Your Earned &amp; Verifiable Certificates
            </h1>
            <p className="text-sm text-slate-600">
              Every VEYSKILL certificate proves module completion and graded quiz proficiency
              (&gt;= 70%), issued with a verifiable SHA-256 verification digest.
            </p>
          </div>

          <form onSubmit={handleLookup} className="flex gap-2 w-full lg:w-96 shrink-0">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Verify ID (e.g. VEY-2027-DL01-KARPATHY)"
                aria-label="Lookup certificate verification ID"
                className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#0056D2]"
              />
            </div>
            <button
              type="submit"
              className="btn-press h-11 px-4 rounded-xl bg-[#0056D2] hover:bg-[#00419E] text-white text-xs font-semibold cursor-pointer"
            >
              Verify
            </button>
          </form>
        </section>

        {/* User Earned Certificates */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900">
            Issued To You ({earned.length})
          </h2>

          {earned.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {earned.map((cert) => (
                <div
                  key={cert.certId}
                  className="rounded-2xl bg-white border border-slate-200 p-6 shadow-xs space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Verified Graduate · {cert.averageScore}% Avg
                      </span>
                      <h3 className="font-certificate font-bold text-xl text-slate-900 mt-1">
                        {cert.courseTitle}
                      </h3>
                    </div>
                    <Award className="w-8 h-8 text-[#0056D2] shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-xs text-slate-600">
                    Recipient: <strong className="text-slate-900">{cert.learnerName}</strong> ·{" "}
                    ID: <code className="font-mono-code text-slate-800">{cert.certId}</code>
                  </p>
                  <Link
                    href={cert.verifyPath}
                    className="btn-press inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0056D2] text-white text-xs font-semibold"
                  >
                    <span>Open Official Certificate &amp; PDF</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-slate-200 p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-display font-bold text-base text-slate-900">
                  No personal certificates minted yet in this browser
                </p>
                <p className="text-sm text-slate-600">
                  Open any course studio, pass its module quizzes at &gt;= 70%, and claim your
                  SHA-256 verifiable certificate anytime.
                </p>
              </div>
              <Link
                href="/learn/product-ui-ux-figma-systems"
                className="btn-press px-5 py-2.5 rounded-xl bg-[#0056D2] text-white text-sm font-semibold shrink-0"
              >
                Start a Quick 1-Module Track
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
                      {stats.passedQuizzes}/{stats.totalLessons} quizzes passed ({stats.percentComplete}
                      %)
                    </p>
                  </div>
                  <Link
                    href={`/learn/${course.slug}`}
                    className="btn-press px-3.5 py-2 rounded-lg bg-[#F0F6FF] text-[#0056D2] text-xs font-bold shrink-0"
                  >
                    Resume
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Public Registry Samples */}
        <section className="space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900">
            Live Public Registry Examples (Inspect Employer View)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {sampleList.map((cert) => (
              <div
                key={cert.certId}
                className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Public Sample Credential</span>
                  </div>
                  <h3 className="font-certificate font-bold text-lg text-slate-900">
                    {cert.courseTitle}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Graduate: <strong>{cert.learnerName}</strong> · Score: {cert.averageScore}%
                  </p>
                </div>
                <Link
                  href={cert.verifyPath}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0056D2] hover:underline"
                >
                  Inspect Verification Page ({cert.certId})
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
