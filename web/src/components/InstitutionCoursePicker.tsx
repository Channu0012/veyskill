"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { CATEGORIES } from "@/data/courses";
import type { InstitutionCatalogItem } from "@/lib/institutionServer";

interface InstitutionCoursePickerProps {
  courses: InstitutionCatalogItem[];
  selectedSlugs: string[];
  onChange: (nextSlugs: string[]) => void;
  maxCourses?: number;
  maxListHeightClass?: string;
  compact?: boolean;
  onCapHit?: (message: string) => void;
}

const PAGE_STEP = 12;

export function CourseThumb({
  item,
  className,
}: {
  item: Pick<InstitutionCatalogItem, "thumbnailUrl" | "title"> & { primaryYoutubeId?: string };
  className: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const ytFallback = item.primaryYoutubeId
    ? `https://i.ytimg.com/vi/${item.primaryYoutubeId}/hqdefault.jpg`
    : "";
  const src = !failed ? item.thumbnailUrl || ytFallback : "";

  // Catch images that already failed during SSR/before React hydrated
  useEffect(() => {
    const el = imgRef.current;
    if (!el || !src) return;
    if (el.complete) {
      if (el.naturalWidth === 0) setFailed(true);
      else setLoaded(true);
    }
  }, [src]);

  return (
    <div
      className={`${className} relative overflow-hidden bg-gradient-to-br from-indigo-100 via-slate-50 to-teal-100 flex items-center justify-center`}
    >
      <span
        aria-hidden="true"
        className="text-[#4F46E5] font-display font-extrabold text-sm select-none"
      >
        {item.title.slice(0, 1).toUpperCase()}
      </span>
      {src && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={imgRef}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

/**
 * Reusable high-speed Institutions course picker.
 * Renders real 16:9 thumbnails, unmistakable animated tick (✓) checkboxes,
 * a visual 3-slot selected tray with live hours/lessons summary,
 * category filter chips, instant search, and paginated reveal ("Show more").
 */
export function InstitutionCoursePicker({
  courses,
  selectedSlugs,
  onChange,
  maxCourses = 3,
  maxListHeightClass = "max-h-[420px]",
  compact = false,
  onCapHit,
}: InstitutionCoursePickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_STEP);

  const bySlug = useMemo(() => {
    const m = new Map<string, InstitutionCatalogItem>();
    for (const c of courses) m.set(c.slug, c);
    return m;
  }, [courses]);

  const selectedItems = useMemo(
    () =>
      selectedSlugs
        .map((slug) => bySlug.get(slug))
        .filter((c): c is InstitutionCatalogItem => Boolean(c)),
    [selectedSlugs, bySlug]
  );

  const totals = useMemo(() => {
    let hours = 0;
    let lessons = 0;
    for (const item of selectedItems) {
      hours += Number(item.durationHours) || 0;
      lessons += Number(item.totalLessons) || 0;
    }
    return {
      hours: Math.round(hours * 10) / 10,
      lessons,
    };
  }, [selectedItems]);

  const availableCategories = useMemo(() => {
    const present = new Set(courses.map((c) => c.category));
    return CATEGORIES.filter((cat) => cat.id === "all" || present.has(cat.id));
  }, [courses]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses.filter((c) => {
      if (category !== "all" && c.category !== category) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.instructor.toLowerCase().includes(q) ||
        c.categoryLabel.toLowerCase().includes(q) ||
        c.language.toLowerCase().includes(q)
      );
    });
  }, [courses, category, query]);

  const shownCourses = useMemo(
    () => (query.trim() ? filtered : filtered.slice(0, visibleCount)),
    [filtered, query, visibleCount]
  );

  const hasMore = !query.trim() && filtered.length > visibleCount;
  const isAtCap = selectedSlugs.length >= maxCourses;

  const toggle = (slug: string) => {
    if (selectedSlugs.includes(slug)) {
      onChange(selectedSlugs.filter((s) => s !== slug));
      return;
    }
    if (selectedSlugs.length >= maxCourses) {
      onCapHit?.(`Maximum ${maxCourses} courses allowed per workspace. Untick one to swap.`);
      return;
    }
    onChange([...selectedSlugs, slug]);
  };

  return (
    <div className="space-y-3.5" data-testid="institution-course-picker">
      {/* Header + Cap Pill */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className={`font-display font-bold text-[#0B1220] ${compact ? "text-base" : "text-lg"}`}>
            Select 1–{maxCourses} Courses
          </h2>
          <p className="text-xs text-slate-500">
            Tick the courses to assign. Every track includes verified completion certificates.
          </p>
        </div>
        <span
          data-testid="course-cap-badge"
          className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-mono-code font-bold border ${
            isAtCap
              ? "bg-amber-50 text-amber-800 border-amber-200"
              : selectedSlugs.length > 0
              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
              : "bg-indigo-50 text-[#4F46E5] border-indigo-200"
          }`}
        >
          {selectedSlugs.length}/{maxCourses} picked
        </span>
      </div>

      {/* 3-Slot Visual Thumbnail Tray */}
      <div
        className="grid grid-cols-3 gap-2"
        data-testid="course-slot-tray"
        aria-label="Selected course slots"
      >
        {Array.from({ length: maxCourses }, (_, slotIdx) => {
          const slug = selectedSlugs[slotIdx];
          const item = slug ? bySlug.get(slug) : undefined;
          if (!item) {
            return (
              <div
                key={`slot-${slotIdx}`}
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50/75 p-2 flex flex-col items-center justify-center text-center min-h-[78px] gap-0.5"
              >
                <span className="text-[10px] font-mono-code font-bold uppercase tracking-wider text-slate-400">
                  Slot {slotIdx + 1}
                </span>
                <span className="text-[10px] text-slate-400">Tick below</span>
              </div>
            );
          }
          return (
            <div
              key={item.slug}
              className="group relative rounded-xl border border-[#4F46E5]/50 bg-indigo-50/50 overflow-hidden shadow-xs"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-200">
                <CourseThumb item={item} className="w-full h-full" />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-[#4F46E5] text-white text-[9px] font-mono-code font-extrabold leading-none shadow-xs">
                  #{slotIdx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => toggle(item.slug)}
                  aria-label={`Remove ${item.title}`}
                  title={`Remove ${item.title}`}
                  className="btn-press absolute top-1 right-1 h-5 w-5 rounded-full bg-[#0B1220]/80 hover:bg-rose-600 text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
              <p className="px-1.5 py-1 text-[10px] font-bold text-[#0B1220] truncate">
                {item.title}
              </p>
            </div>
          );
        })}
      </div>

      {/* Live Cohort Totals Strip */}
      {selectedItems.length > 0 && (
        <div
          data-testid="cohort-summary-strip"
          className="rounded-xl bg-[#F8FAFC] border border-slate-200/85 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-3 text-slate-700 font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
              {totals.hours}h total
            </span>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              {totals.lessons} lessons
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
            <Award className="w-3.5 h-3.5" aria-hidden="true" />
            QR Cert Ready
          </span>
        </div>
      )}

      {/* Search + Category Pills */}
      <div className="space-y-2">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="picker-search-input"
            placeholder={`Search all ${courses.length} verified courses...`}
            className="w-full h-10 pl-10 pr-8 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs text-[#0B1220] focus:bg-white focus:border-[#4F46E5] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear course search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-5 w-5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Filter courses by subject"
        >
          {availableCategories.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategory(cat.id);
                  setVisibleCount(PAGE_STEP);
                }}
                className={`btn-press shrink-0 h-7 px-2.5 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0B1220] border-[#0B1220] text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:border-[#4F46E5]/50 hover:text-[#0B1220]"
                }`}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rich Thumbnail + Unmistakable Tick (✓) Course Cards */}
      <div className={`${maxListHeightClass} overflow-y-auto space-y-2 pr-1`}>
        {shownCourses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-1.5">
            <Sparkles className="w-5 h-5 text-slate-400 mx-auto" aria-hidden="true" />
            <p className="text-xs font-bold text-[#0B1220]">No matching courses</p>
            <p className="text-[11px] text-slate-500">
              Try another keyword or clear your category filter.
            </p>
          </div>
        ) : (
          shownCourses.map((c) => {
            const slotIndex = selectedSlugs.indexOf(c.slug);
            const picked = slotIndex >= 0;
            const disabled = !picked && isAtCap;

            return (
              <div
                key={c.slug}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-pressed={picked}
                aria-disabled={disabled}
                aria-label={`${picked ? "Selected" : "Select"} course: ${c.title}`}
                data-testid={`pick-course-${c.slug}`}
                onClick={() => toggle(c.slug)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle(c.slug);
                  }
                }}
                title={disabled ? `Max ${maxCourses} picked — untick one to swap` : undefined}
                className={`group relative rounded-2xl border p-2.5 flex items-center gap-3 transition-[border-color,background-color,box-shadow,opacity] duration-150 select-none ${
                  picked
                    ? "border-[#4F46E5] bg-indigo-50/60 shadow-[0_8px_22px_-14px_rgba(79,70,229,0.55)] cursor-pointer"
                    : disabled
                    ? "border-slate-200/80 bg-slate-50/60 opacity-55 cursor-not-allowed"
                    : "border-slate-200 bg-white hover:border-[#4F46E5]/55 hover:bg-indigo-50/20 cursor-pointer"
                }`}
              >
                {/* Crisp 16:9 Thumbnail */}
                <div className="relative w-24 sm:w-28 aspect-video rounded-xl overflow-hidden shrink-0 border border-slate-200/75 bg-slate-100">
                  <CourseThumb item={c} className="w-full h-full" />
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#0B1220]/78 text-white text-[9px] font-mono-code font-bold tabular-nums leading-none backdrop-blur-xs">
                    {c.durationHours}h
                  </span>
                  {picked && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-[#4F46E5] text-white text-[9px] font-mono-code font-extrabold leading-none shadow-xs">
                      #{slotIndex + 1}
                    </span>
                  )}
                </div>

                {/* Course Metadata */}
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-xs sm:text-[13px] font-bold text-[#0B1220] leading-snug line-clamp-2 group-hover:text-[#4F46E5] transition-colors">
                    {c.title}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{c.instructor}</p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[10px] font-semibold text-slate-600">
                      {c.categoryLabel}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                      {c.totalLessons} lessons
                    </span>
                    {c.language && c.language !== "English" && (
                      <span className="px-1.5 py-0.5 rounded-md bg-teal-50 text-[10px] font-semibold text-teal-700">
                        {c.language}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Column: Preview Icon + Unmistakable Bold Tick Checkbox */}
                <div className="flex flex-col items-center justify-between gap-2 shrink-0 pr-0.5">
                  <span
                    data-testid={`pick-tick-${c.slug}`}
                    className={`h-6 w-6 rounded-lg border-2 inline-flex items-center justify-center transition-[background-color,border-color,transform] duration-150 ${
                      picked
                        ? "bg-[#4F46E5] border-[#4F46E5] text-white scale-105 shadow-[0_4px_12px_-4px_rgba(79,70,229,0.7)]"
                        : "bg-white border-slate-300 text-transparent group-hover:border-[#4F46E5]/70"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                  </span>

                  <a
                    href={`/courses/${c.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Preview ${c.title}`}
                    title="Preview syllabus in new tab"
                    className="h-5 w-5 rounded-md text-slate-400 hover:text-[#4F46E5] hover:bg-indigo-50 inline-flex items-center justify-center"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            );
          })
        )}

        {hasMore && (
          <button
            type="button"
            data-testid="picker-show-more"
            onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
            className="btn-press w-full h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0B1220] cursor-pointer"
          >
            Show more courses ({filtered.length - visibleCount} remaining)
          </button>
        )}
      </div>
    </div>
  );
}
