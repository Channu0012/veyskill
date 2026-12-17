"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Clock, Play, Sparkles, Star } from "lucide-react";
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

  return (
    <SpotlightTiltCard
      maxTiltDeg={3}
      className="group rounded-2xl bg-white border border-slate-200/90 hover:border-[#4F46E5]/50 hover:shadow-[0_20px_44px_-12px_rgba(79,70,229,0.16)] overflow-hidden"
    >
      <Link
        href={`/courses/${course.slug}`}
        className="flex flex-col h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] rounded-2xl"
      >
        <div className="relative aspect-video w-full bg-slate-100 overflow-hidden">
          <Image
            src={course.thumbnailUrl}
            alt={course.title}
            width={480}
            height={270}
            loading="eager"
            unoptimized
            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.045]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent" />

          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/90 backdrop-blur-md text-[#0B1220] shadow-xs">
              <Sparkles className="w-3 h-3 text-[#4F46E5]" aria-hidden="true" />
              <span>AI Tutor + Quiz</span>
            </span>
          </div>

          {/* Center Tactile Play Indicator (materializes subtly from 0.92 scale) */}
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 scale-[0.92] group-hover:opacity-100 group-hover:scale-100 transition-all duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
          >
            <span className="h-11 w-11 rounded-full apple-glass flex items-center justify-center shadow-lg">
              <Play className="w-4 h-4 fill-[#0B1220] text-[#0B1220] ml-0.5" />
            </span>
          </span>

          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#0D9488] text-white shadow-xs">
            Open · Structured
          </span>
        </div>

        <div className="flex-1 p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#4F46E5] truncate">{course.partnerBadge}</span>
            <span className="text-slate-500 font-medium shrink-0">{course.level}</span>
          </div>

          <h3 className="font-display font-bold text-base leading-snug text-[#0B1220] line-clamp-2 group-hover:text-[#4F46E5] transition-colors">
            {course.title}
          </h3>

          <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
            <CreatorAvatar
              name={creator.name}
              avatarUrl={creator.avatarUrl}
              initials={creator.initials}
              accentColor={creator.accentColor}
              sizeClass="h-5 w-5 text-[9px]"
            />
            <p className="truncate">
              {course.instructor} · <span className="text-slate-500">{course.format}</span>
            </p>
          </div>

          {typeof progressPercent === "number" && progressPercent > 0 && (
            <div className="pt-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  In Progress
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

          <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
              {course.rating.toFixed(1)}
              <span className="text-slate-500 font-normal">
                ({course.reviewCount.toLocaleString()})
              </span>
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums text-slate-600">
              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              {course.durationHours}h
            </span>
          </div>
        </div>
      </Link>
    </SpotlightTiltCard>
  );
}
