"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Clock, Globe } from "lucide-react";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { resolveCourseCreators } from "@/data/creators";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";
import type { Course } from "@/lib/types";

interface CourseCardProps {
  course: Course;
  progressPercent?: number;
}

export function CourseCard({ course, progressPercent }: CourseCardProps) {
  const creators = resolveCourseCreators(course);
  const creatorDisplay = creators.map((c) => c.name).join(", ");
  const hasProgress = typeof progressPercent === "number" && progressPercent > 0;
  const clampedProgress = hasProgress ? Math.min(100, progressPercent) : 0;

  return (
    <Link
      href={`/courses/${course.slug}`}
      data-testid={`course-card-${course.slug}`}
      className="vey-card group relative flex flex-col h-full rounded-[22px] p-2.5 transition-[transform,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] min-w-0"
    >
      {/* Pure, unobstructed thumbnail framed in a crisp gallery matte — zero overlays */}
      <div className="relative aspect-video w-full rounded-[14px] bg-slate-100 overflow-hidden ring-1 ring-inset ring-slate-900/[0.06]">
        <Image
          src={course.thumbnailUrl}
          alt={course.title}
          width={640}
          height={360}
          loading="eager"
          unoptimized
          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.03]"
        />
      </div>

      {/* Editorial title-first layout with aligned baseline footer */}
      <div className="flex-1 flex flex-col px-1.5 pt-3.5 pb-1.5 gap-3 min-w-0">
        <h3 className="font-display font-bold text-[15.5px] leading-[1.35] tracking-[-0.018em] text-[#0B1220] line-clamp-2 min-h-[2.7em] transition-colors duration-150 group-hover:text-[#4F46E5]">
          {course.title}
        </h3>

        <div className="mt-auto space-y-2.5">
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <CreatorAvatarStack
                creators={creators}
                sizeClass="h-6 w-6 text-[9.5px]"
                maxVisible={4}
              />
              <span
                className="truncate text-[12.5px] font-medium text-slate-600"
                title={creatorDisplay}
              >
                {creatorDisplay}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {course.language && course.language !== "English" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50/80 border border-sky-200/70 text-[11px] font-semibold text-sky-800 shrink-0">
                  <Globe className="w-2.5 h-2.5 text-sky-500" aria-hidden="true" />
                  {course.language}
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F6FA] border border-slate-200/70 text-[11.5px] font-semibold tabular-nums text-slate-600 shrink-0">
                <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                {formatTotalMinutesExact(course.totalMinutes, course.durationHours)}
              </span>
            </div>
          </div>

          {hasProgress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  In progress
                </span>
                <span className="tabular-nums">{clampedProgress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-[width] duration-300"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
