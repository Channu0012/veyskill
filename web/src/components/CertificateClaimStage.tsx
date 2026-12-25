"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { OfficialCertificateCanvas } from "@/components/OfficialCertificateCanvas";
import {
  buildCourseCertificateTitle,
  generateShortCodeFromSeed,
  isInvalidCertificateName,
} from "@/lib/certificateFormat";
import { computeModuleStatus } from "@/lib/storage";
import type { Course, CourseProgress, IssuedCertificate } from "@/lib/types";

interface CertificateClaimStageProps {
  course: Course;
  progress: CourseProgress;
  averageScore: number;
  eligible: boolean;
  learnerName: string;
  learnerEmail?: string;
  claiming: boolean;
  isSignedIn?: boolean;
  claimError?: string | null;
  darkSurface?: boolean;
  onLearnerNameChange: (name: string) => void;
  onOpenModule: (moduleIdx: number) => void;
  onRequestSignIn?: () => void;
  onClaimCertificate: () => void;
}

export function CertificateClaimStage({
  course,
  progress,
  averageScore,
  eligible,
  learnerName,
  learnerEmail,
  claiming,
  isSignedIn = true,
  claimError = null,
  darkSurface = false,
  onLearnerNameChange,
  onOpenModule,
  onRequestSignIn,
  onClaimCertificate,
}: CertificateClaimStageProps) {
  const cardBg = darkSurface
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/90 text-[#0B1220]";
  const muted = darkSurface ? "text-slate-400" : "text-[#526071]";

  const passedModulesCount = course.modules.filter(
    (m) => computeModuleStatus(m, progress).passed
  ).length;
  const cleanCourseTitle = useMemo(() => buildCourseCertificateTitle(course), [course]);
  const nameIsInvalid = isInvalidCertificateName(learnerName, learnerEmail);

  const previewCert = useMemo<IssuedCertificate>(() => {
    const now = new Date();
    const previewCode = generateShortCodeFromSeed(`${course.slug}|${learnerName || "preview"}`);
    return {
      certId: `VEY-${now.getFullYear()}-${previewCode}`,
      shortCode: previewCode,
      sha256Hash: "preview",
      courseSlug: course.slug,
      courseTitle: course.title,
      certificateTitle: cleanCourseTitle,
      instructor: course.instructor,
      learnerName: nameIsInvalid ? "Your Full Name" : learnerName.trim(),
      issuedAt: now.toISOString(),
      averageScore: Math.max(70, Math.round(averageScore || 70)),
      totalHours: course.durationHours,
      skills: course.skills.slice(0, 5),
      verifyPath: `/c/${previewCode}`,
    };
  }, [course, cleanCourseTitle, learnerName, nameIsInvalid, averageScore]);

  return (
    <section
      aria-label="Course certificate progress and claim"
      data-testid="certificate-claim-stage"
      className={`rounded-2xl border p-6 sm:p-8 shadow-[0_20px_50px_-28px_rgba(11,18,32,0.18)] space-y-6 ${cardBg}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0D9488]">
            {eligible ? <Award className="w-4 h-4" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{eligible ? "Ready to Claim" : "Step-by-Step Credential"}</span>
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            {eligible
              ? "Your Official Veyskill Certificate Is Unlocked"
              : "Complete Every Module to Unlock Your Certificate"}
          </h2>
          <p className={`text-sm max-w-xl ${muted}`}>
            {eligible
              ? `Congratulations! Confirm your full name below — it will be printed permanently on your certificate for ${cleanCourseTitle}.`
              : `Finish every lesson and score 70% or above on each module assessment (${passedModulesCount} of ${course.modules.length} modules passed).`}
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl border border-teal-200/80 bg-teal-50/70 text-[#0D9488] text-xs font-bold tabular-nums">
          {passedModulesCount} / {course.modules.length} Modules Passed
        </div>
      </div>

      {/* Live Official Template Preview */}
      {eligible && (
        <div className="space-y-3">
          <OfficialCertificateCanvas cert={previewCert} isPreview />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Live preview on official Veyskill template · Scannable short QR link
            </span>
            <span>
              Course name on certificate:{" "}
              <strong className={darkSurface ? "text-slate-100" : "text-[#0B1220]"}>
                {cleanCourseTitle}
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Full Name Confirmation & Issue Controls */}
      {eligible && (
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-5 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="cert-claim-name"
                className="block text-xs font-bold text-slate-700"
              >
                Full Name on Certificate{" "}
                <span className="font-normal text-slate-500">(locked once issued)</span>
              </label>
              <input
                id="cert-claim-name"
                type="text"
                value={learnerName}
                onChange={(e) => onLearnerNameChange(e.target.value)}
                placeholder="Enter your real full name (e.g. Channu Patil)"
                className={`w-full h-11 px-3.5 rounded-xl border bg-white text-sm text-[#0B1220] focus:outline-none ${
                  learnerName.trim().length > 0 && nameIsInvalid
                    ? "border-rose-300 focus:border-rose-500"
                    : "border-slate-200 focus:border-[#0D9488]"
                }`}
              />
            </div>
            <button
              type="button"
              disabled={claiming || nameIsInvalid}
              data-testid="issue-certificate-btn"
              onClick={onClaimCertificate}
              className="h-11 px-6 rounded-xl bg-linear-to-b from-[#10B981] to-[#059669] disabled:opacity-50 text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(5,150,105,0.65)] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer active:scale-[0.97]"
            >
              <GraduationCap className="w-4 h-4" />
              <span>{claiming ? "Issuing Certificate..." : "Issue Official Certificate"}</span>
            </button>
          </div>

          {learnerName.trim().length > 0 && nameIsInvalid && (
            <p role="alert" className="text-xs font-semibold text-rose-600">
              Please enter your real full name — email addresses or usernames cannot be printed on
              Veyskill certificates.
            </p>
          )}

          {!isSignedIn && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
              <span>
                <strong>Sign in required:</strong> issuing links your QR code securely so anyone
                scanning it can verify and download your official certificate.
              </span>
              {onRequestSignIn && (
                <button
                  type="button"
                  onClick={onRequestSignIn}
                  className="font-bold text-[#4F46E5] hover:underline cursor-pointer shrink-0"
                >
                  Sign in now →
                </button>
              )}
            </div>
          )}

          {claimError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
            >
              {claimError}
            </p>
          )}
        </div>
      )}

      {/* Step-by-Step Module Checklist */}
      <div className="space-y-2.5">
        <h3 className="font-display font-bold text-sm">Course Completion Checklist</h3>
        <div
          className={`rounded-2xl border divide-y overflow-hidden ${
            darkSurface ? "border-slate-800 divide-slate-800" : "border-slate-200/90 divide-slate-100"
          }`}
        >
          {course.modules.map((mod, idx) => {
            const st = computeModuleStatus(mod, progress);
            return (
              <div
                key={mod.id}
                className={`px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                  darkSurface ? "bg-slate-900" : "bg-white"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {st.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <ClipboardCheck className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">{mod.title}</p>
                    <p className={`text-xs ${muted}`}>
                      {st.completedLessons}/{st.totalLessons} lessons watched ·{" "}
                      {st.passed
                        ? `Assessment passed (${st.bestScore}%)`
                        : st.bestScore !== null
                        ? `Best attempt ${st.bestScore}% (need 70%)`
                        : "Assessment pending"}
                    </p>
                  </div>
                </div>

                {!st.passed && (
                  <button
                    type="button"
                    onClick={() => onOpenModule(idx)}
                    className="h-8 px-3 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[#4F46E5] text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>{st.allLessonsDone ? "Take Assessment" : "Continue"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
