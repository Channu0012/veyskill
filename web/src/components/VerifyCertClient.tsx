"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Printer,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { VeyskillLogo } from "@/components/VeyskillLogo";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";
import { findCertificateById } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { IssuedCertificate } from "@/lib/types";

interface VerifyCertClientProps {
  certId: string;
  initialCert: IssuedCertificate | null;
}

export function VerifyCertClient({ certId, initialCert }: VerifyCertClientProps) {
  const rev = useStorageRevision();
  const [cloudCert, setCloudCert] = useState<IssuedCertificate | null>(initialCert);
  const [cloudLookupDone, setCloudLookupDone] = useState<boolean>(Boolean(initialCert));
  const localCert = rev >= 0 ? findCertificateById(certId) ?? null : null;
  const cert = initialCert ?? cloudCert ?? localCert;
  const checked = Boolean(cert) || (rev >= 0 && cloudLookupDone);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialCert || localCert) return;
    let active = true;
    fetch(`/api/certificates?certId=${encodeURIComponent(certId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; cert?: IssuedCertificate } | null) => {
        if (active && data?.ok && data.cert) {
          setCloudCert(data.cert);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCloudLookupDone(true);
      });
    return () => {
      active = false;
    };
  }, [certId, initialCert, localCert]);

  if (!cert && !checked) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8 text-sm text-slate-600">
          Verifying cryptographic digest...
        </main>
        <Footer />
      </div>
    );
  }

  if (!cert) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <Navbar />
        <main className="flex-1 max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="h-14 w-14 rounded-full bg-red-50 text-red-600 inline-flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Certificate ID Not Found
          </h1>
          <p className="text-sm text-slate-600">
            No issued record matched <code className="font-mono-code font-bold">{certId}</code> in
            this browser vault or the public registry.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/verify/VEY-2027-DL01-KARPATHY"
              className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold"
            >
              Inspect Verified Example
            </Link>
            <Link
              href="/certificates"
              className="btn-press px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold"
            >
              Back to Vault
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const issueDate = new Date(cert.issuedAt);
  const formattedDate = issueDate.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const shareUrl =
    typeof window !== "undefined" ? window.location.href : `https://veyskill.org${cert.verifyPath}`;

  const linkedInAddUrl = `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(
    cert.courseTitle
  )}&organizationName=VEYSKILL&issueYear=${issueDate.getFullYear()}&issueMonth=${
    issueDate.getMonth() + 1
  }&certId=${encodeURIComponent(cert.certId)}&certUrl=${encodeURIComponent(shareUrl)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored quietly
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB]">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Top Employer Verification Banner */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl bg-teal-50/90 border border-teal-200 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <VeyskillCredentialCrestIcon className="w-6 h-6 shrink-0" />
            <div>
              <p className="text-sm font-bold text-[#0B1220]">
                Authentic Veyskill Open Certificate Verified
              </p>
              <p className="text-xs text-teal-900">
                Completed full curriculum &amp; graded assessments (&gt;= 70% threshold ·{" "}
                {cert.averageScore}% achieved).
              </p>
            </div>
          </div>

          <Link
            href="/certificates"
            className="text-xs font-semibold text-[#0D9488] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Certificate Vault
          </Link>
        </div>

        {/* Printable Diploma Frame */}
        <article className="print-only-full prism-ring-border rounded-3xl bg-white border border-slate-200 shadow-lg p-6 sm:p-12 relative overflow-hidden">
          <div className="absolute inset-3 border border-indigo-900/10 rounded-2xl pointer-events-none" />

          <div className="relative z-10 space-y-8">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
              <div className="space-y-1.5">
                <VeyskillLogo size="sm" />
                <p className="text-xs text-slate-500">
                  Verified Open-Learning Credential · Issued {formattedDate}
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-teal-50 border border-teal-200 text-[#0D9488] text-xs font-bold self-start">
                <VeyskillCredentialCrestIcon className="w-4 h-4" />
                <span>PASS VERIFIED · {cert.averageScore}%</span>
              </div>
            </div>

            {/* Center Recipient Block */}
            <div className="space-y-4 py-2">
              <p className="text-xs uppercase tracking-widest font-semibold text-slate-500">
                This certifies that
              </p>
              <h1 className="font-certificate font-bold text-3xl sm:text-5xl text-[#0B1220]">
                {cert.learnerName}
              </h1>
              <p className="text-sm sm:text-base text-[#526071] max-w-2xl leading-relaxed">
                has successfully completed the structured lecture curriculum, interactive comprehension
                checkpoints, and graded mastery assessments for:
              </p>
              <h2 className="font-certificate font-bold text-xl sm:text-3xl text-[#4F46E5] leading-snug">
                {cert.courseTitle}
              </h2>
              <p className="text-sm text-[#526071]">
                Curated Open Instruction By:{" "}
                <strong className="text-[#0B1220]">{cert.instructor}</strong> ·{" "}
                <span className="tabular-nums">{cert.totalHours} study hours</span>
              </p>
            </div>

            {/* Verified Skills */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Demonstrated Competencies
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {cert.assessmentMethod === "checkpoints-plus-defense"
                    ? "Verified Quiz Checkpoints + AI Concept Defense"
                    : "Verified Module Checkpoints & Curriculum Completion"}
                </span>
                {cert.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-[#4F46E5]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            {/* Signature & Cryptographic Footer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-slate-200 pt-6 text-xs">
              <div>
                <p className="font-display font-bold text-sm text-slate-900">
                  VEYSKILL Assessment Board
                </p>
                <p className="text-slate-500">Open Verification Infrastructure</p>
              </div>
              <div className="sm:text-right space-y-1">
                <p className="text-slate-500">
                  Credential ID:{" "}
                  <code className="font-mono-code font-bold text-slate-900">{cert.certId}</code>
                </p>
                <p className="text-[11px] font-mono-code text-slate-500 break-all">
                  SHA-256: {cert.sha256Hash}
                </p>
              </div>
            </div>
          </div>
        </article>

        {/* Share & Export Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={linkedInAddUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-press h-10 px-4 rounded-lg bg-[#0A66C2] hover:bg-[#004182] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>Add to LinkedIn Profile</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn-press h-10 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Print / Save PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="btn-press h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Copied Verification Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy Public URL</span>
                </>
              )}
            </button>
          </div>

          <Link
            href={`/courses/${cert.courseSlug}`}
            className="text-xs font-semibold text-[#4F46E5] hover:underline"
          >
            Inspect Course Syllabus
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
