"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CourseCard } from "@/components/CourseCard";
import {
  VeyskillCompassIcon,
  VeyskillEngineIcon,
  VeyskillSparkIcon,
} from "@/components/VeyskillIcons";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import { searchEntireSite } from "@/lib/search";
import type { CategoryId, CourseFormat, CourseProgress, DifficultyLevel } from "@/lib/types";

function ExploreInner({
  initialQuery,
  initialCategory,
  initialLevel,
  initialFormat,
}: {
  initialQuery: string;
  initialCategory: CategoryId | "all";
  initialLevel: DifficultyLevel | "All";
  initialFormat: CourseFormat | "All";
}) {
  const rev = useStorageRevision();
  const courses = useMemo(
    () => (rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES),
    [rev]
  );
  const progressMap: Record<string, CourseProgress> = rev >= 0 ? getAllProgressMap() : {};
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CategoryId | "all">(initialCategory);
  const [level, setLevel] = useState<DifficultyLevel | "All">(initialLevel);
  const [format, setFormat] = useState<CourseFormat | "All">(initialFormat);
  const [durationFilter, setDurationFilter] = useState<"all" | "short" | "deep">("all");
  const [sortBy, setSortBy] = useState<"rating" | "hours-asc" | "hours-desc">("rating");

  const searchHits = useMemo(() => {
    const q = query.trim();
    if (!q) return null;
    return searchEntireSite(q, courses, { courses: 60, lessons: 6, creators: 4, destinations: 2 });
  }, [query, courses]);

  const filtered = useMemo(() => {
    const matchedCourseSlugs = searchHits
      ? new Set(searchHits.courses.map((h) => h.course.slug))
      : null;

    const list = courses.filter((course) => {
      if (category !== "all" && course.category !== category) return false;
      if (level !== "All" && course.level !== level) return false;
      if (format !== "All" && course.format !== format) return false;
      if (durationFilter === "short" && course.durationHours >= 10) return false;
      if (durationFilter === "deep" && course.durationHours < 10) return false;
      if (matchedCourseSlugs && !matchedCourseSlugs.has(course.slug)) return false;
      return true;
    });

    if (sortBy === "rating" && searchHits) {
      const rank = new Map(searchHits.courses.map((h, i) => [h.course.slug, i]));
      return [...list].sort(
        (a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999)
      );
    }

    return [...list].sort((a, b) => {
      if (sortBy === "hours-asc") return a.durationHours - b.durationHours;
      if (sortBy === "hours-desc") return b.durationHours - a.durationHours;
      return b.reviewCount - a.reviewCount;
    });
  }, [courses, category, level, format, durationFilter, searchHits, sortBy]);

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
    setLevel("All");
    setFormat("All");
    setDurationFilter("all");
    setSortBy("rating");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar initialQuery={query} />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-x-0 top-0 h-80" />
        <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
          {/* Header & Multi-Facet Filter Bar */}
          <div className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 space-y-2.5">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F9FAFB] border border-slate-200 text-xs font-semibold text-[#4F46E5]">
                  <VeyskillCompassIcon className="w-4 h-4" />
                  Structured Learning Catalog
                </span>
                <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                  Explore Open Video Curricula
                </h1>
                <p className="text-sm text-[#526071] max-w-2xl">
                  Browse structured tracks across AI, Cloud, Engineering, and Design—or convert any
                  public YouTube link in one click.
                </p>
                <div className="pt-1">
                  <Link
                    href="/create"
                    className="btn-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold shadow-xs"
                  >
                    <VeyskillEngineIcon className="w-4 h-4" />
                    <span>Import Playlist / Video</span>
                  </Link>
                </div>
              </div>

              <div className="hidden lg:grid lg:col-span-4 grid-cols-1 gap-2.5">
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#526071]">Available Curricula</span>
                  <span className="font-display font-extrabold text-base text-[#0B1220]">
                    {courses.length} Tracks
                  </span>
                </div>
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#526071]">Creator Broadcasts</span>
                  <span className="font-display font-extrabold text-base text-[#0D9488]">
                    100% Attributed
                  </span>
                </div>
                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#526071]">Assessment Spec</span>
                  <span className="font-display font-extrabold text-base text-[#4F46E5]">
                    SHA-256 Digest
                  </span>
                </div>
              </div>
            </div>

          {/* Category Chips */}
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`btn-press px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer ${
                    active
                      ? "bg-[#4F46E5] border-[#4F46E5] text-white shadow-2xs"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:border-[#4F46E5] hover:text-[#4F46E5]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Facet Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by keyword or skill..."
                aria-label="Filter catalog keyword"
                className="w-full h-10 pl-9 pr-3 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as DifficultyLevel | "All")}
              aria-label="Filter by difficulty level"
              className="h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="All">Level: All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>

            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as CourseFormat | "All")}
              aria-label="Filter by format"
              className="h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="All">Format: All Tracks</option>
              <option value="Full Course">Full Course</option>
              <option value="Specialization Track">Specialization Track</option>
              <option value="Deep Dive Lecture">Deep Dive Lecture</option>
            </select>

            <select
              value={durationFilter}
              onChange={(e) => setDurationFilter(e.target.value as "all" | "short" | "deep")}
              aria-label="Filter by duration"
              className="h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="all">Duration: Any Length</option>
              <option value="short">Under 10 Hours</option>
              <option value="deep">Deep Track (10+ Hours)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "rating" | "hours-asc" | "hours-desc")}
              aria-label="Sort catalog"
              className="h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
            >
              <option value="rating">Sort: Most Popular</option>
              <option value="hours-asc">Sort: Shortest First</option>
              <option value="hours-desc">Sort: Longest First</option>
            </select>
          </div>
        </div>

        {/* Results Meta */}
        <div className="flex items-center justify-between text-sm text-slate-600">
          <div className="inline-flex items-center gap-2 font-medium">
            <SlidersHorizontal className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
            <span>
              Showing <strong className="text-[#0B1220]">{filtered.length}</strong> of{" "}
              {courses.length} structured courses
            </span>
          </div>
          {(query || category !== "all" || level !== "All" || format !== "All" || durationFilter !== "all") && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset all filters
            </button>
          )}
        </div>

        {/* Matching Direct Lessons & Chapter Jumps when Searching */}
        {searchHits && searchHits.lessons.length > 0 && (
          <section
            aria-label="Matching chapters and lessons"
            className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
              Direct Lesson &amp; Chapter Matches ({searchHits.lessons.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {searchHits.lessons.map((hit) => (
                <Link
                  key={`${hit.courseSlug}-${hit.lessonId}`}
                  href={`/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`}
                  className="btn-press rounded-xl border border-slate-200 hover:border-[#4F46E5]/50 bg-[#F9FAFB] hover:bg-white p-3.5 flex flex-col justify-between gap-1.5"
                >
                  <span className="font-display font-bold text-xs sm:text-sm text-[#0B1220] line-clamp-1">
                    {hit.lessonTitle}
                  </span>
                  <span className="text-[11px] text-slate-500 line-clamp-1">{hit.matchHint}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Grid or Empty State */}
        {filtered.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filtered.map((course) => {
              const p = progressMap[course.slug];
              const pct = p ? computeCourseCompletion(course, p).percentComplete : 0;
              return <CourseCard key={course.slug} course={course} progressPercent={pct} />;
            })}
          </div>
        ) : (
          <div className="rounded-3xl bg-[#F9FAFB] border border-slate-200 p-10 text-center space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-white border border-slate-200 inline-flex items-center justify-center mx-auto">
              <VeyskillSparkIcon className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-xl text-[#0B1220]">
              No matching catalog courses found
            </h2>
            <p className="text-sm text-[#526071] max-w-md mx-auto">
              Need a niche tutorial or conference talk? Paste any YouTube link into our instant
              Course Builder to study it with AI assistance and graded quizzes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={resetFilters}
                className="btn-press px-5 py-2.5 rounded-full border border-slate-200 bg-white text-sm font-semibold text-[#0B1220] cursor-pointer"
              >
                Clear Filters
              </button>
              <Link
                href="/create"
                className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
              >
                Build From YouTube URL
              </Link>
            </div>
          </div>
        )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export function ExploreClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const rawCategory = searchParams.get("category") ?? "all";
  const initialCategory = (
    CATEGORIES.some((c) => c.id === rawCategory) ? rawCategory : "all"
  ) as CategoryId | "all";
  const rawLevel = searchParams.get("level") ?? "All";
  const initialLevel = (
    ["Beginner", "Intermediate", "Advanced"].includes(rawLevel) ? rawLevel : "All"
  ) as DifficultyLevel | "All";
  const rawFormat = searchParams.get("format") ?? "All";
  const initialFormat = (
    ["Full Course", "Specialization Track", "Deep Dive Lecture"].includes(rawFormat)
      ? rawFormat
      : "All"
  ) as CourseFormat | "All";

  return (
    <ExploreInner
      key={`${initialQuery}|${initialCategory}|${initialLevel}|${initialFormat}`}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialLevel={initialLevel}
      initialFormat={initialFormat}
    />
  );
}
