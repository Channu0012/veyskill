"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, RotateCcw, Search } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CourseCard } from "@/components/CourseCard";
import { VeyskillSparkIcon } from "@/components/VeyskillIcons";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import { searchEntireSite } from "@/lib/search";
import type { CategoryId, Course, CourseProgress } from "@/lib/types";

function ExploreInner({
  cloudCourses,
  initialQuery,
  initialCategory,
}: {
  cloudCourses: Course[];
  initialQuery: string;
  initialCategory: CategoryId | "all";
}) {
  const rev = useStorageRevision();
  const courses = useMemo(() => {
    const localAndCurated = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
    const bySlug = new Map<string, Course>();
    for (const c of [...localAndCurated, ...cloudCourses]) {
      if (c?.slug && !bySlug.has(c.slug)) {
        bySlug.set(c.slug, c);
      }
    }
    return Array.from(bySlug.values());
  }, [rev, cloudCourses]);

  const progressMap: Record<string, CourseProgress> = rev >= 0 ? getAllProgressMap() : {};
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CategoryId | "all">(initialCategory);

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
      if (matchedCourseSlugs && !matchedCourseSlugs.has(course.slug)) return false;
      return true;
    });

    if (searchHits) {
      const rank = new Map(searchHits.courses.map((h, i) => [h.course.slug, i]));
      return [...list].sort(
        (a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999)
      );
    }

    return list;
  }, [courses, category, searchHits]);

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar initialQuery={query} />

      <main className="flex-1">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
          {/* Clean Search Header */}
          <div className="max-w-2xl mx-auto text-center space-y-5">
            <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
              Explore Courses
            </h1>

            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search topics, creators, lessons, or paste a YouTube link..."
                aria-label="Search courses"
                className="w-full h-12 pl-11 pr-5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#4F46E5] focus:ring-4 focus:ring-indigo-500/10 transition-all"
              />
            </div>

            {searchHits?.looksLikeYoutubeUrl && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-[#4F46E5]">
                <span>YouTube link detected</span>
                <Link
                  href={`/create?url=${encodeURIComponent(query.trim())}`}
                  className="inline-flex items-center gap-1 underline"
                >
                  Open in Create Course <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            {/* Simple Category Strip */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                      active
                        ? "bg-[#0B1220] border-[#0B1220] text-white"
                        : "bg-white border-slate-200 text-slate-600 hover:border-[#4F46E5] hover:text-[#4F46E5]"
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Lesson Matches when actively searching */}
          {searchHits && searchHits.lessons.length > 0 && (
            <section
              aria-label="Matching chapters and lessons"
              className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-5 space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                Matching Lessons ({searchHits.lessons.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchHits.lessons.map((hit) => (
                  <Link
                    key={`${hit.courseSlug}-${hit.lessonId}`}
                    href={`/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`}
                    className="btn-press rounded-xl border border-slate-200 hover:border-[#4F46E5]/50 bg-white p-3.5 flex flex-col justify-between gap-1"
                  >
                    <span className="font-display font-bold text-xs sm:text-sm text-[#0B1220] line-clamp-1">
                      {hit.lessonTitle}
                    </span>
                    <span className="text-[11px] text-slate-500 line-clamp-1">
                      {hit.matchHint}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Clean Course Cards Grid */}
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
                No courses matched &quot;{query || "this topic"}&quot;
              </h2>
              <p className="text-sm text-[#526071] max-w-md mx-auto">
                Have a specific playlist or lecture in mind? Paste the YouTube link in Create Course
                and start studying in seconds.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-slate-200 bg-white text-sm font-semibold text-[#0B1220] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Search</span>
                </button>
                <Link
                  href="/create"
                  className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
                >
                  Create From YouTube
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

export function ExploreClient({ cloudCourses = [] }: { cloudCourses?: Course[] }) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const rawCategory = searchParams.get("category") ?? "all";
  const initialCategory = (
    CATEGORIES.some((c) => c.id === rawCategory) ? rawCategory : "all"
  ) as CategoryId | "all";

  return (
    <ExploreInner
      key={`${initialQuery}|${initialCategory}`}
      cloudCourses={cloudCourses}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
    />
  );
}
