"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { OfficialCertificateCanvas } from "@/components/OfficialCertificateCanvas";
import {
  buildLinkedInCertUrl,
  buildPublicVerificationSummary,
  buildShortVerifyUrl,
  formatIssuedDate,
  getCertificateDisplayTitle,
  getCertificateShortCode,
} from "@/lib/certificateFormat";
import {
  buildCertificateFileName,
  downloadCertificatePdf,
  downloadCertificatePng,
  exportCertificatePngBlob,
} from "@/lib/certificateRenderer";
import { findCertificateById, findCertificateByShortCode } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { IssuedCertificate } from "@/lib/types";

interface VerifyCertClientProps {
  certId: string;
  shortCode?: string;
  initialCert: IssuedCertificate | null;
}

export function VerifyCertClient({
  certId,
  shortCode,
  initialCert,
}: VerifyCertClientProps) {
  const rev = useStorageRevision();
  const [cloudCert, setCloudCert] = useState<IssuedCertificate | null>(initialCert);
  const [cloudLookupDone, setCloudLookupDone] = useState<boolean>(Boolean(initialCert));
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const localCert =
    rev >= 0
      ? (shortCode ? findCertificateByShortCode(shortCode) : undefined) ??
        findCertificateById(certId) ??
        null
      : null;

  const cert = initialCert ?? cloudCert ?? localCert;
  const verifiedOnLedger = Boolean(initialCert || cloudCert);
  const checked = Boolean(cert) || (rev >= 0 && cloudLookupDone);

  useEffect(() => {
    if (initialCert || localCert) return;
    let active = true;
    const qs = shortCode
      ? `code=${encodeURIComponent(shortCode)}`
      : `certId=${encodeURIComponent(certId)}`;
    fetch(`/api/certificates?${qs}`)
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
  }, [certId, shortCode, initialCert, localCert]);

  if (!cert && !checked) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
        <Navbar />
        <main className="flex-1 flex flex-col items-center justify-center p-8 gap-2 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#4F46E5]" />
          <span>Verifying credential...</span>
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
          <h1 className="font-display font-bold text-2xl text-[#0B1220]">
            Credential Not Found
          </h1>
          <p className="text-sm text-slate-600">
            No issued certificate matched{" "}
            <code className="font-mono-code font-bold">{shortCode || certId}</code>.
          </p>
          <p className="text-xs text-slate-500">
            Need help locating an issued record? Email{" "}
            <a
              href={`mailto:support@veyskill.in?subject=${encodeURIComponent(
                `Certificate Verification Help: ${shortCode || certId}`
              )}`}
              className="font-semibold text-[#4F46E5] hover:underline"
            >
              support@veyskill.in
            </a>{" "}
            with your credential ID or check your{" "}
            <Link href="/certificates" className="font-semibold text-[#4F46E5] hover:underline">
              Certificate Vault
            </Link>
            .
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/explore"
              className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold"
            >
              Explore Courses
            </Link>
            <Link
              href="/certificates"
              className="btn-press px-4 py-2 rounded-full border border-slate-300 bg-white text-slate-800 text-xs font-semibold"
            >
              Certificate Vault
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const cleanCourseTitle = getCertificateDisplayTitle(cert);
  const achievementSummary = buildPublicVerificationSummary(cert);
  const formattedDate = formatIssuedDate(cert.issuedAt);
  const resolvedCode = getCertificateShortCode(cert);
  const publicOrigin =
    typeof window !== "undefined" && !/localhost|127\.0\.0\.1/.test(window.location.origin)
      ? "https://veyskill.in"
      : typeof window !== "undefined"
      ? window.location.origin
      : "https://veyskill.in";
  const shareUrl = buildShortVerifyUrl(cert, publicOrigin);
  const canonicalShareUrl = `https://veyskill.in/verify/${encodeURIComponent(cert.certId)}`;
  const linkedInAddUrl = buildLinkedInCertUrl(cert, canonicalShareUrl);
  const shareText = `I just earned a verified Veyskill certificate for ${cleanCourseTitle} (${cert.averageScore}% mastery). Verify here:`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("Could not copy link automatically. Copy it from the address bar.");
    }
  };

  const handleDownloadPng = async () => {
    if (downloadingPng) return;
    setDownloadingPng(true);
    setActionError(null);
    try {
      await downloadCertificatePng(cert);
    } catch {
      setActionError("Could not export PNG right now. Please try again.");
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setActionError(null);
    try {
      await downloadCertificatePdf(cert);
    } catch {
      setActionError("Could not export PDF right now. Please try again.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleShare = async () => {
    setActionError(null);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        const blob = await exportCertificatePngBlob(cert);
        const file = new File([blob], buildCertificateFileName(cert, "png"), {
          type: "image/png",
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${cert.learnerName} — ${cleanCourseTitle}`,
            text: `${shareText} ${shareUrl}`,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: `${cert.learnerName} — ${cleanCourseTitle}`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === "AbortError") return;
      }
    }
    setShareOpen((prev) => !prev);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5">
        {/* Prominent QR-Verified Summary Banner */}
        <section
          aria-label="Verified credential summary"
          data-testid="verified-summary-card"
          className={`rounded-3xl bg-white border p-5 sm:p-7 shadow-[0_16px_42px_-24px_rgba(13,148,136,0.22)] space-y-4 ${
            verifiedOnLedger ? "border-emerald-200/90" : "border-amber-200/90"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {verifiedOnLedger ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified Official Record · Read-Only</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Local Copy · Not synced to Official Ledger</span>
                  </span>
                )}
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-[#3730A3] text-[11px] font-bold tabular-nums">
                  {cert.averageScore}% Mastery
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold tabular-nums">
                  {Math.max(1, Math.round(cert.totalHours || 1))} hrs coursework
                </span>
                {cert.institutionName && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold">
                    {cert.institutionName}
                  </span>
                )}
              </div>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tracking-tight truncate">
                {cert.learnerName}
              </h1>
              <p className="text-sm font-semibold text-[#0B1220]">
                {cleanCourseTitle}{" "}
                <span className="font-normal text-[#526071]">· Issued {formattedDate}</span>
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
              <code className="px-2.5 py-1 rounded-lg bg-slate-100 text-[11px] font-mono-code font-bold text-[#0B1220]">
                {cert.certId}
              </code>
              <Link
                href="/certificates"
                className="text-xs font-semibold text-[#4F46E5] hover:underline inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                All Credentials
              </Link>
            </div>
          </div>

          <p className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 px-4 py-3 text-xs sm:text-[13.5px] leading-relaxed text-slate-700">
            {achievementSummary}
          </p>

          {!verifiedOnLedger && (
            <div
              data-testid="local-cert-sync-guidance"
              className="rounded-2xl bg-amber-50/85 border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-950"
            >
              <span>
                This certificate is saved only in this browser. Sign in and open the course
                studio to sync it to the public QR verification ledger.
              </span>
              <Link
                href={`/login?next=${encodeURIComponent(`/learn/${cert.courseSlug}`)}`}
                className="btn-press shrink-0 h-8 px-3.5 rounded-full bg-amber-900 hover:bg-[#0B1220] text-white text-[11px] font-semibold inline-flex items-center justify-center"
              >
                Sign in &amp; Sync to Official Ledger
              </Link>
            </div>
          )}
        </section>

        {/* Official 2000×1414 Veyskill Certificate Preview */}
        <div className="print-only-full">
          <OfficialCertificateCanvas cert={cert} />
        </div>

        {actionError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700"
          >
            {actionError}
          </p>
        )}

        {/* Primary Action Bar: LinkedIn, Download PNG, Download PDF, Share */}
        <div className="relative rounded-2xl bg-white border border-slate-200/90 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={linkedInAddUrl}
              target="_blank"
              rel="noreferrer"
              data-testid="add-to-linkedin-btn"
              className="btn-press h-10 px-4 rounded-xl bg-[#0A66C2] hover:bg-[#004182] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <span>Add to LinkedIn</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>

            <button
              type="button"
              disabled={downloadingPng}
              onClick={() => void handleDownloadPng()}
              data-testid="download-cert-png-btn"
              className="btn-press h-10 px-4 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {downloadingPng ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
              data-testid="download-cert-pdf-btn"
              className="btn-press h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {downloadingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileText className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              )}
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              data-testid="print-cert-btn"
              className="btn-press h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Print</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => void handleShare()}
                data-testid="share-cert-btn"
                className="btn-press h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <span>Share</span>
              </button>

              {shareOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 bottom-12 w-56 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 space-y-1 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyLink();
                      setShareOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-[#0B1220] flex items-center gap-2 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Copy Short Link</span>
                  </button>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalShareUrl)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-[#0B1220] flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#0A66C2]" />
                    <span>Share on LinkedIn Post</span>
                  </a>
                  <a
                    href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(canonicalShareUrl)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-[#0B1220] flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-700" />
                    <span>Share on X</span>
                  </a>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${canonicalShareUrl}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-50 text-xs font-semibold text-[#0B1220] flex items-center gap-2"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Share on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-[#4F46E5] hover:bg-indigo-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied {resolvedCode}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="font-mono-code">veyskill.in/verify/{cert.certId}</span>
              </>
            )}
          </button>
        </div>

        {/* Compact Verification Metadata Accordion */}
        <section className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-semibold text-slate-600 hover:bg-slate-50/70 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
              Verification details &amp; cryptographic proof
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                detailsOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {detailsOpen && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 text-xs text-slate-600">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    Credential ID
                  </span>
                  <code className="font-mono-code font-bold text-[#0B1220]">{cert.certId}</code>
                </div>
                <div>
                  <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    Public Verification Link
                  </span>
                  <span className="font-mono-code text-[#4F46E5] break-all">{canonicalShareUrl}</span>
                </div>
              </div>
              <div>
                <span className="block text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  SHA-256 Digest
                </span>
                <code className="font-mono-code text-[11px] break-all text-slate-700">
                  {cert.sha256Hash}
                </code>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {cert.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] text-[11px] font-semibold"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
                <Link
                  href={`/courses/${cert.courseSlug}`}
                  className="font-semibold text-[#4F46E5] hover:underline shrink-0"
                >
                  View Course Syllabus →
                </Link>
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
