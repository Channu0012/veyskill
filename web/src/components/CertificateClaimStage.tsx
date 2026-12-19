"use client";

import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { computeModuleStatus } from "@/lib/storage";
import type { Course, CourseProgress } from "@/lib/types";

interface CertificateClaimStageProps {
  course: Course;
  progress: CourseProgress;
  averageScore: number;
  eligible: boolean;
  learnerName: string;
  claiming: boolean;
  darkSurface?: boolean;
  onLearnerNameChange: (name: string) => void;
  onOpenModule: (moduleIdx: number) => void;
  onClaimCertificate: () => void;
}

export function CertificateClaimStage({
  course,
  progress,
  averageScore,
  eligible,
  learnerName,
  claiming,
  darkSurface = false,
  onLearnerNameChange,
  onOpenModule,
  onClaimCertificate,
}: CertificateClaimStageProps) {
  const cardBg = darkSurface
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/90 text-[#0B1220]";
  const muted = darkSurface ? "text-slate-400" : "text-[#526071]";

  const passedModulesCount = course.modules.filter((m) => computeModuleStatus(m, progress).passed).length;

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
              ? "Your Verified Certificate Is Unlocked"
              : "Complete Every Module to Unlock Your Certificate"}
          </h2>
          <p className={`text-sm max-w-xl ${muted}`}>
            {eligible
              ? `Congratulations! You finished every lesson and averaged ${averageScore}% across all module assessments.`
              : `Finish every lesson and score 70% or above on each module assessment (${passedModulesCount} of ${course.modules.length} modules passed).`}
          </p>
        </div>

        <div className="px-3.5 py-2 rounded-xl border border-teal-200/80 bg-teal-50/70 text-[#0D9488] text-xs font-bold tabular-nums">
          {passedModulesCount} / {course.modules.length} Modules Passed
        </div>
      </div>

      {/* Live Serif Diploma Preview (when eligible) */}
      {eligible && (
        <div className="rounded-2xl border-2 border-[#0B1220]/10 bg-gradient-to-br from-[#F8FAFC] via-white to-indigo-50/40 p-6 sm:p-8 text-center space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#4F46E5]">
            Veyskill Verified Credential
          </p>
          <p className="text-xs text-slate-500">This certifies that</p>
          <p className="font-certificate text-3xl sm:text-4xl font-bold text-[#0B1220]">
            {learnerName.trim() || "Your Full Name"}
          </p>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
            has successfully completed all modules and assessments for{" "}
            <strong className="text-[#0B1220]">{course.title}</strong> ({course.durationHours}h)
            with an average score of <strong className="text-emerald-700">{averageScore}%</strong>.
          </p>
          <div className="pt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            SHA-256 Cryptographically Verifiable
          </div>
        </div>
      )}

      {/* Claim Controls */}
      {eligible && (
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label htmlFor="cert-claim-name" className="block text-xs font-bold text-slate-700">
              Full Name on Certificate
            </label>
            <input
              id="cert-claim-name"
              type="text"
              value={learnerName}
              onChange={(e) => onLearnerNameChange(e.target.value)}
              placeholder="Enter your full name"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0B1220] focus:outline-none focus:border-[#0D9488]"
            />
          </div>
          <button
            type="button"
            disabled={claiming || learnerName.trim().length < 2}
            onClick={onClaimCertificate}
            className="h-11 px-6 rounded-xl bg-gradient-to-b from-[#10B981] to-[#059669] disabled:opacity-50 text-white text-sm font-semibold shadow-[0_10px_22px_-10px_rgba(5,150,105,0.65)] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer active:scale-[0.97]"
          >
            <GraduationCap className="w-4 h-4" />
            <span>{claiming ? "Issuing Credential..." : "Issue Verified Certificate"}</span>
          </button>
        </div>
      )}

      {/* Step-by-Step Module Checklist */}
      <div className="space-y-2.5">
        <h3 className="font-display font-bold text-sm">Course Completion Checklist</h3>
        <div className={`rounded-2xl border divide-y overflow-hidden ${darkSurface ? "border-slate-800 divide-slate-800" : "border-slate-200/90 divide-slate-100"}`}>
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
