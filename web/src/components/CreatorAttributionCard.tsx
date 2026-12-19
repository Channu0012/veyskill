"use client";

import { ExternalLink } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";
import { resolveCourseCreators, resolveCreatorAttribution } from "@/data/creators";
import type { Course, Lesson } from "@/lib/types";

interface CreatorAttributionCardProps {
  course: Course;
  activeLesson?: Lesson;
  darkSurface?: boolean;
}

export function CreatorAttributionCard({
  course,
  activeLesson,
  darkSurface = false,
}: CreatorAttributionCardProps) {
  const allCreators = resolveCourseCreators(course);
  const isBatchCourse = Boolean(course.isMultiCreator);

  // For Multi-Creator Batch courses, show all participating creators cleanly instead of one single bio card.
  if (isBatchCourse) {
    if (allCreators.length === 0) return null;
    return (
      <section
        aria-label="Creators featured in this batch course"
        data-testid="batch-creators-strip"
        className={`rounded-2xl border px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 ${
          darkSurface
            ? "bg-slate-900 border-slate-800 text-slate-100"
            : "bg-[#F9FAFB] border-slate-200/90 text-[#0B1220]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-semibold mr-1 ${
              darkSurface ? "text-slate-400" : "text-slate-500"
            }`}
          >
            Creators in this course:
          </span>
          {allCreators.map((c) => {
            const inner = (
              <>
                <CreatorAvatar
                  name={c.name}
                  avatarUrl={c.avatarUrl}
                  sizeClass="h-5 w-5 text-[9px]"
                />
                <span>{c.name}</span>
                {c.channelUrl && (
                  <ExternalLink className="w-3 h-3 opacity-60" aria-hidden="true" />
                )}
              </>
            );
            const chipClass = `inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-xs font-semibold transition-colors ${
              darkSurface
                ? "bg-slate-800 border-slate-700 text-slate-100 hover:border-indigo-400"
                : "bg-white border-slate-200 text-[#0B1220] hover:border-[#4F46E5]"
            }`;
            return c.channelUrl ? (
              <a
                key={c.name}
                href={c.channelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={chipClass}
              >
                {inner}
              </a>
            ) : (
              <span key={c.name} className={chipClass}>
                {inner}
              </span>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            darkSurface ? "text-slate-400" : "text-slate-500"
          }`}
        >
          <VeyskillCredentialCrestIcon className="w-3.5 h-3.5 shrink-0" />
          <span>Official embed credit</span>
        </span>
      </section>
    );
  }

  const creator = resolveCreatorAttribution(course, activeLesson);

  return (
    <section
      aria-label="Original creator credit and copyright notice"
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
        darkSurface
          ? "bg-slate-900 border-slate-800 text-slate-100"
          : "bg-[#F9FAFB] border-slate-200/90 text-[#0B1220]"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <CreatorAvatar
            name={creator.name}
            avatarUrl={creator.avatarUrl}
            initials={creator.initials}
            accentColor={creator.accentColor}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-bold text-sm sm:text-base truncate">
                {creator.name}
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-[#0D9488] border border-teal-200">
                <VeyskillCredentialCrestIcon className="w-3 h-3" />
                Official Embed Credit
              </span>
            </div>
            <p className={`text-xs truncate ${darkSurface ? "text-slate-400" : "text-slate-500"}`}>
              {creator.handleLabel} · {creator.specialty}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={creator.channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press h-8 px-3.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>Creator Channel</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      <p
        className={`text-xs sm:text-sm leading-relaxed ${
          darkSurface ? "text-slate-300" : "text-[#526071]"
        }`}
      >
        <strong className={darkSurface ? "text-white" : "text-[#0B1220]"}>
          About the Creator:{" "}
        </strong>
        {creator.bio}
      </p>

      <p
        className={`text-[11px] pt-2 border-t flex items-start gap-1.5 ${
          darkSurface
            ? "border-slate-800 text-slate-400"
            : "border-slate-200/80 text-slate-500"
        }`}
      >
        <VeyskillCredentialCrestIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span>
          Streamed directly from YouTube&apos;s official privacy-enhanced player
          (youtube-nocookie.com). Veyskill never downloads, mirrors, or re-hosts media — 100% of
          views, credit, and copyright belong strictly to {creator.name}.
        </span>
      </p>
    </section>
  );
}
