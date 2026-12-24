"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Globe, Info, Layers, Play } from "lucide-react";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";
import type { DuplicateCourseSummary } from "@/lib/courseDedupe";

interface DuplicateCourseCardProps {
  course: DuplicateCourseSummary;
  headline?: string;
  subtext?: string;
}

/**
 * Calm, gallery-grade card rendered when the pasted YouTube playlist, standalone lecture,
 * or identical batch already exists on Veyskill — zero duplicate bloat.
 */
export function DuplicateCourseCard({
  course,
  headline = "Already on Veyskill",
  subtext = "This course is already structured with quizzes, study notes, and progress tracking. Jump straight in instead of creating a duplicate.",
}: DuplicateCourseCardProps) {
  const durationLabel = formatTotalMinutesExact(course.totalMinutes, course.durationHours);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="duplicate-course-card"
      className="animate-fade-up rounded-2xl bg-indigo-50/65 border border-indigo-200/90 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#3730A3]">
          <span className="h-6 w-6 rounded-full bg-white border border-indigo-200 inline-flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
          </span>
          <span>{headline}</span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-200/80 text-[10px] font-bold uppercase tracking-wider text-slate-600">
          Duplicate Blocked
        </span>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">{subtext}</p>

      <div className="rounded-2xl bg-white border border-slate-200/90 p-3 flex flex-col sm:flex-row gap-3.5 items-start sm:items-center shadow-2xs">
        <div className="w-full sm:w-36 aspect-video rounded-xl overflow-hidden bg-slate-100 shrink-0">
          <Image
            src={course.thumbnailUrl}
            alt={course.title}
            width={288}
            height={162}
            unoptimized
            className="w-full h-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="font-display font-bold text-sm sm:text-base text-[#0B1220] line-clamp-2 leading-snug">
            {course.title}
          </h3>
          <p className="text-xs text-slate-600 truncate font-medium">{course.instructor}</p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 pt-0.5">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
              {durationLabel}
            </span>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Layers className="w-3 h-3 text-slate-400" aria-hidden="true" />
              {course.lessonCount} {course.lessonCount === 1 ? "lesson" : "lessons"}
            </span>
            {course.language && (
              <>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  {course.language}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={`/learn/${course.slug}`}
          data-testid="duplicate-continue-link"
          className="btn-press h-10 px-5 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
          <span>Continue Learning</span>
        </Link>
        <Link
          href={`/courses/${course.slug}`}
          data-testid="duplicate-open-course-link"
          className="btn-press h-10 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5"
        >
          <span>Open Course</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

interface BatchOverlapBannerProps {
  courses: DuplicateCourseSummary[];
}

/**
 * Calm informational note shown when a single lecture exists inside a multi-creator batch,
 * confirming the user can still create it separately as its own standalone course.
 */
export function BatchOverlapInfoBanner({ courses }: BatchOverlapBannerProps) {
  if (!courses || courses.length === 0) return null;
  const first = courses[0];
  return (
    <div
      data-testid="batch-overlap-info"
      className="rounded-xl bg-teal-50/75 border border-teal-200/80 px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
    >
      <Info className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-slate-700 leading-relaxed">
        <span>
          This lecture is also included inside the multi-creator batch{" "}
          <Link
            href={`/courses/${first.slug}`}
            className="font-semibold text-[#0F766E] hover:underline"
          >
            {first.title}
          </Link>
          {courses.length > 1 ? ` and ${courses.length - 1} more` : ""}. You can still create it
          here as its own separate standalone course.
        </span>
      </div>
    </div>
  );
}
