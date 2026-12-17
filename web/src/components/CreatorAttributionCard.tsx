"use client";

import { ExternalLink } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { VeyskillCredentialCrestIcon } from "@/components/VeyskillIcons";
import { resolveCreatorAttribution } from "@/data/creators";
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
  const creator = resolveCreatorAttribution(course, activeLesson);
  const watchId = activeLesson?.youtubeId ?? course.primaryYoutubeId;
  const watchUrl = `https://www.youtube.com/watch?v=${watchId}`;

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
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-press h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 ${
              darkSurface
                ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500"
                : "border-slate-200 bg-white text-[#0B1220] hover:border-[#4F46E5]"
            }`}
          >
            <span>Watch on YouTube</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
          <a
            href={creator.channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-press h-8 px-3 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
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
