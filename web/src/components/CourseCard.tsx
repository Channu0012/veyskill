"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";
import { resolveCreatorAttribution } from "@/data/creators";
import type { Course } from "@/lib/types";

interface CourseCardProps {
  course: Course;
  progressPercent?: number;
}

export function CourseCard({ course, progressPercent }: CourseCardProps) {
  const creator = resolveCreatorAttribution(course);
  const creatorDisplay =
    course.creatorNames && course.creatorNames.length > 0
      ? course.creatorNames.join(", ")
      : course.instructor;

  return (
    <SpotlightTiltCard
      maxTiltDeg={2.5}
      className="group rounded-2xl bg-white border border-slate-200/90 hover:border-[#4F46E5]/50 hover:shadow-[0_18px_40px_-14px_rgba(79,70,229,0.14)] overflow-hidden"
    >
      <Link
        href={`/courses/${course.slug}`}
        data-testid={`course-card-${course.slug}`}
        className="flex flex-col h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-2xl"
      >
        {/* Pure, unobstructed thumbnail — zero text, pills, or dark overlays */}
        <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
          <Image
            src={course.thumbnailUrl}
            alt={course.title}
            width={480}
            height={270}
            loading="eager"
            unoptimized
            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.035]"
          />
        </div>

        {/* Clean card meta: YouTuber avatar & name + Hours + Course title */}
        <div className="flex-1 p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2 min-w-0">
              <CreatorAvatar
                name={creator.name}
                avatarUrl={creator.avatarUrl}
                initials={creator.initials}
                accentColor={creator.accentColor}
                sizeClass="h-5 w-5 text-[9px]"
              />
              <span
                className="truncate font-medium text-slate-600"
                title={creatorDisplay}
              >
                {creatorDisplay}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 tabular-nums text-slate-500 font-medium shrink-0">
              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              {course.durationHours}h
            </span>
          </div>

          <h3 className="font-display font-bold text-base leading-snug text-[#0B1220] line-clamp-2 group-hover:text-[#4F46E5] transition-colors">
            {course.title}
          </h3>

          {typeof progressPercent === "number" && progressPercent > 0 && (
            <div className="mt-auto pt-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  In progress
                </span>
                <span className="tabular-nums">{progressPercent}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, progressPercent)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </Link>
    </SpotlightTiltCard>
  );
}
