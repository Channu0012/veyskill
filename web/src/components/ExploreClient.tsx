"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Layers,
  Link2,
  PlayCircle,
  RotateCcw,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CourseCard } from "@/components/CourseCard";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { SearchHighlight } from "@/components/SearchHighlight";
import { VeyskillSearchLensIcon, VeyskillSparkIcon } from "@/components/VeyskillIcons";
import { useVeyskillAuth } from "@/lib/authContext";
import { subscribeCatalogLive } from "@/lib/cloudClient";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import { resolveCourseCreators } from "@/data/creators";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import {
  isYoutubeSearchInput,
  POPULAR_SEARCH_TOPICS,
  saveRecentSearch,
  searchEntireSite,
} from "@/lib/search";
import type {
  CategoryId,
  Course,
  CourseFormat,
  CourseProgress,
  DifficultyLevel,
} from "@/lib/types";

type SortMode = "curated" | "shortest" | "longest";

const VALID_FORMATS: CourseFormat[] = [
  "Full Course",
  "Specialization Track",
  "Deep Dive Lecture",
];

function ExploreInner({
  cloudCourses,
  initialQuery,
  initialCategory,
  initialLevel,
  initialFormat,
}: {
  cloudCourses: Course[];
  initialQuery: string;
  initialCategory: CategoryId | "all";
  initialLevel: DifficultyLevel | "all";
  initialFormat: CourseFormat | "all";
}) {
  const router = useRouter();
  const rev = useStorageRevision();
  const { user } = useVeyskillAuth();
  const [liveCloudCourses, setLiveCloudCourses] = useState<Course[]>([]);
  const [deletedSlugs, setDeletedSlugs] = useState<ReadonlySet<string>>(() => new Set());
  const inflightFetchRef = useRef<Promise<void> | null>(null);

  const pullLiveCatalog = useCallback((fresh: boolean) => {
    if (inflightFetchRef.current && !fresh) return inflightFetchRef.current;
    const url = fresh ? "/api/courses?fresh=1" : "/api/courses";
    const req = fetch(url, { cache: fresh ? "no-store" : "default" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; courses?: Course[] } | null) => {
        // Never wipe SSR/local catalog on a transient empty or failed response
        if (data?.ok && Array.isArray(data.courses) && data.courses.length > 0) {
          setLiveCloudCourses(data.courses);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (inflightFetchRef.current === req) {
          inflightFetchRef.current = null;
        }
      });
    inflightFetchRef.current = req;
    return req;
  }, []);

  useEffect(() => {
    let active = true;
    void pullLiveCatalog(cloudCourses.length === 0);
    const unsub = subscribeCatalogLive((ev) => {
      if (!active || !ev?.slug) return;
      if (ev.action === "deleted") {
        setDeletedSlugs((prev) => {
          const next = new Set(prev);
          next.add(ev.slug);
          return next;
        });
        setLiveCloudCourses((prev) => prev.filter((c) => c.slug !== ev.slug));
        return;
      }
      setDeletedSlugs((prev) => {
        if (!prev.has(ev.slug)) return prev;
        const next = new Set(prev);
        next.delete(ev.slug);
        return next;
      });
      void pullLiveCatalog(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [cloudCourses.length, pullLiveCatalog]);

  const courses = useMemo(() => {
    const localAndCurated = rev >= 0 ? getAllAvailableCourses() : CURATED_COURSES;
    const bySlug = new Map<string, Course>();
    const upsert = (c: Course, preferIncomingMeta: boolean) => {
      if (!c?.slug || deletedSlugs.has(c.slug)) return;
      if (c.status === "deleted" || c.eduGate?.verdict === "blocked") return;
      const prev = bySlug.get(c.slug);
      if (!prev) {
        bySlug.set(c.slug, c);
        return;
      }
      const base = preferIncomingMeta ? prev : c;
      const win = preferIncomingMeta ? c : prev;
      const modules =
        win.modules && win.modules.length > 0 ? win.modules : (base.modules ?? []);
      bySlug.set(c.slug, { ...base, ...win, modules });
    };
    for (const c of localAndCurated) upsert(c, false);
    for (const c of cloudCourses) upsert(c, false);
    for (const c of liveCloudCourses) upsert(c, true);
    return Array.from(bySlug.values());
  }, [rev, cloudCourses, liveCloudCourses, deletedSlugs]);

  const progressMap: Record<string, CourseProgress> = rev >= 0 ? getAllProgressMap() : {};
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [category, setCategory] = useState<CategoryId | "all">(initialCategory);
  const [level, setLevel] = useState<DifficultyLevel | "all">(initialLevel);
  const [format, setFormat] = useState<CourseFormat | "all">(initialFormat);
  const [language, setLanguage] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortMode>("curated");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const availableLanguages = useMemo(() => {
    const langs = new Set<string>();
    for (const c of courses) {
      langs.add(c.language || "English");
    }
    return Array.from(langs).sort((a, b) => a.localeCompare(b));
  }, [courses]);

  const trimmedQuery = query.trim();
  const isYtUrl = useMemo(() => isYoutubeSearchInput(trimmedQuery), [trimmedQuery]);
  const isDefaultView =
    !trimmedQuery &&
    category === "all" &&
    level === "all" &&
    format === "all" &&
    language === "all" &&
    sortBy === "curated";

  const spotlightCourse = courses[0] ?? null;
  const spotlightCreators = useMemo(
    () => (spotlightCourse ? resolveCourseCreators(spotlightCourse) : []),
    [spotlightCourse]
  );

  const searchHits = useMemo(() => {
    if (!trimmedQuery) return null;
    return searchEntireSite(trimmedQuery, courses, {
      courses: 60,
      lessons: 6,
      creators: 4,
      destinations: 2,
    });
  }, [trimmedQuery, courses]);

  const filtered = useMemo(() => {
    const matchedCourseSlugs = searchHits
      ? new Set(searchHits.courses.map((h) => h.course.slug))
      : null;

    const list = courses.filter((course) => {
      if (category !== "all" && course.category !== category) return false;
      if (level !== "all" && course.level !== level) return false;
      if (format !== "all" && course.format !== format) return false;
      if (language !== "all" && (course.language || "English") !== language) return false;
      if (matchedCourseSlugs && !matchedCourseSlugs.has(course.slug)) return false;
      return true;
    });

    if (sortBy === "shortest") {
      return [...list].sort((a, b) => a.durationHours - b.durationHours);
    }
    if (sortBy === "longest") {
      return [...list].sort((a, b) => b.durationHours - a.durationHours);
    }
    if (searchHits) {
      const rank = new Map(searchHits.courses.map((h, i) => [h.course.slug, i]));
      return [...list].sort(
        (a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999)
      );
    }
    return list;
  }, [courses, category, level, format, language, sortBy, searchHits]);

  const gridCourses =
    isDefaultView && spotlightCourse && filtered.length > 3
      ? filtered.slice(1)
      : filtered;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedQuery) return;
    if (isYtUrl) {
      router.push(`/create?url=${encodeURIComponent(trimmedQuery)}`);
      return;
    }
    saveRecentSearch(trimmedQuery);
    inputRef.current?.blur();
  };

  const resetFilters = () => {
    setQuery("");
    setCategory("all");
    setLevel("all");
    setFormat("all");
    setLanguage("all");
    setSortBy("curated");
    inputRef.current?.focus();
  };

  const hasActiveFilter =
    Boolean(trimmedQuery) ||
    category !== "all" ||
    level !== "all" ||
    format !== "all" ||
    language !== "all" ||
    sortBy !== "curated";

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <Navbar initialQuery={query} />

      <main className="flex-1 overflow-x-clip">
        {/* Elevated Editorial Discovery Hero */}
        <section className="vey-hero-canvas relative border-b border-slate-200/70">
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-9 sm:pt-14 sm:pb-11 space-y-6">
            <div className="max-w-2xl mx-auto text-center space-y-4">
              <h1 className="font-display font-extrabold text-3xl sm:text-[2.75rem] leading-[1.06] tracking-[-0.035em] text-[#0B1220]">
                Learn what matters,{" "}
                <span className="bg-linear-to-r from-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent sm:whitespace-nowrap">
                  without the noise.
                </span>
              </h1>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                Structured tracks from respected educators with quizzes, notes, and verified
                certificates. Paste any YouTube link below to turn it into a course.
              </p>

              <form
                onSubmit={handleSubmit}
                role="search"
                className={`mt-2 flex items-center h-13 rounded-full border pl-4 pr-2 transition-[background-color,border-color,box-shadow] duration-150 ease-(--ease-out) ${
                  focused
                    ? "bg-white border-[#4F46E5]/55 shadow-[0_0_0_4px_rgba(79,70,229,0.09),0_16px_32px_-16px_rgba(11,18,32,0.18)]"
                    : "bg-white hover:border-slate-300 border-slate-200/90 shadow-[0_4px_18px_-8px_rgba(11,18,32,0.09)]"
                }`}
              >
                <span aria-hidden="true" className="pr-3 inline-flex items-center shrink-0">
                  {isYtUrl ? (
                    <Link2 className="w-5 h-5 text-[#4F46E5]" />
                  ) : (
                    <VeyskillSearchLensIcon
                      className="w-5 h-5"
                      active={focused || trimmedQuery.length > 0}
                    />
                  )}
                </span>

                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search topics, creators, lessons, or paste a YouTube link..."
                  aria-label="Search courses"
                  className="flex-1 min-w-0 h-full bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none pr-2"
                />

                {trimmedQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="h-8 w-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 inline-flex items-center justify-center mr-1 cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="submit"
                  className={`h-9 px-4 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.96] ${
                    isYtUrl
                      ? "bg-linear-to-b from-[#6366F1] to-[#4338CA]"
                      : "bg-[#0B1220] hover:bg-[#4F46E5]"
                  }`}
                >
                  <span>{isYtUrl ? "Create" : "Search"}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </form>

              {searchHits?.didYouMean && (
                <p className="text-xs text-slate-500">
                  Showing closest matches for{" "}
                  <button
                    type="button"
                    onClick={() => setQuery(searchHits.didYouMean!)}
                    className="font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    {searchHits.didYouMean}
                  </button>
                </p>
              )}

              {searchHits?.looksLikeYoutubeUrl && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-semibold text-[#4F46E5]">
                  <span>YouTube link detected</span>
                  <Link
                    href={`/create?url=${encodeURIComponent(trimmedQuery)}`}
                    className="inline-flex items-center gap-1 underline"
                  >
                    Open in Create Course <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}
            </div>

            {/* Category Rail + Level/Sort Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setCategory(cat.id);
                      }}
                      className={`btn-press px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? "bg-[#0B1220] border-[#0B1220] text-white"
                          : "bg-white border-slate-200/90 text-slate-600 hover:border-[#4F46E5] hover:text-[#4F46E5]"
                      }`}
                    >
                      {cat.shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {availableLanguages.length > 1 && (
                  <select
                    aria-label="Filter by language"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-8.5 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-[#0B1220] focus:outline-none focus:border-[#4F46E5] cursor-pointer"
                  >
                    <option value="all">All languages</option>
                    {availableLanguages.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filter by format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as CourseFormat | "all")}
                  className="h-8.5 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-[#0B1220] focus:outline-none focus:border-[#4F46E5] cursor-pointer"
                >
                  <option value="all">All formats</option>
                  {VALID_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as DifficultyLevel | "all")}
                  className="h-8.5 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-[#0B1220] focus:outline-none focus:border-[#4F46E5] cursor-pointer"
                >
                  <option value="all">All levels</option>
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>

                <select
                  aria-label="Sort courses"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                  className="h-8.5 px-3 rounded-full border border-slate-200 bg-white text-xs font-semibold text-[#0B1220] focus:outline-none focus:border-[#4F46E5] cursor-pointer"
                >
                  <option value="curated">Curated order</option>
                  <option value="shortest">Shortest first</option>
                  <option value="longest">Longest first</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-10">
          {/* Featured Course Spotlight (pure 16:9 thumbnail — ZERO text stamped on image) */}
          {isDefaultView && spotlightCourse && (
            <section aria-label="Featured course spotlight">
              <Link
                href={`/courses/${spotlightCourse.slug}`}
                data-testid="explore-spotlight-card"
                className="vey-elevated-frame group grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center rounded-4xl bg-white border p-4 sm:p-5 transition-[border-color,box-shadow,transform] duration-200 [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5"
              >
                <div className="lg:col-span-6 aspect-video rounded-2xl overflow-hidden bg-slate-100 ring-1 ring-inset ring-slate-900/6">
                  <Image
                    src={spotlightCourse.thumbnailUrl}
                    alt={spotlightCourse.title}
                    width={800}
                    height={450}
                    loading="eager"
                    unoptimized
                    className="w-full h-full object-cover transition-transform duration-500 ease-(--ease-out) [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.03]"
                  />
                </div>

                <div className="lg:col-span-6 space-y-4 px-1 sm:px-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5] font-bold">
                      Featured Pick
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-[#0D9488]">
                      {spotlightCourse.categoryLabel}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="inline-flex items-center gap-1 text-slate-500 font-medium tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {spotlightCourse.durationHours}h
                    </span>
                  </div>

                  <h2 className="font-display font-extrabold text-2xl sm:text-3xl leading-[1.14] tracking-[-0.028em] text-[#0B1220] group-hover:text-[#4F46E5] transition-colors">
                    {spotlightCourse.title}
                  </h2>

                  <p className="text-sm text-[#526071] leading-relaxed line-clamp-2">
                    {spotlightCourse.subtitle}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CreatorAvatarStack
                        creators={spotlightCreators}
                        sizeClass="h-7 w-7 text-[10px]"
                        maxVisible={4}
                      />
                      <span className="text-xs font-semibold text-slate-700 truncate">
                        {spotlightCreators.map((c) => c.name).join(", ")}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#0B1220] group-hover:bg-[#4F46E5] text-white text-xs font-semibold transition-colors shrink-0">
                      <span>View syllabus</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            </section>
          )}

          {/* Matching Creators Row when searching */}
          {searchHits && searchHits.creators.length > 0 && (
            <section aria-label="Matching educators" className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 pr-1">
                Creators
              </span>
              {searchHits.creators.map((cr) => (
                <button
                  key={cr.name}
                  type="button"
                  onClick={() => setQuery(cr.name.replace(/\s*\([^)]*\)\s*/g, "").trim())}
                  className="btn-press inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5]/50 text-xs font-semibold text-[#0B1220] cursor-pointer"
                >
                  <CreatorAvatar
                    name={cr.name}
                    avatarUrl={cr.avatarUrl}
                    accentColor="#4F46E5"
                    sizeClass="h-6 w-6 text-[9px]"
                  />
                  <span>
                    <SearchHighlight text={cr.name} query={trimmedQuery} />
                  </span>
                  {cr.courseCount > 0 && (
                    <span className="text-[10.5px] font-mono-code text-slate-400">
                      {cr.courseCount}
                    </span>
                  )}
                </button>
              ))}
            </section>
          )}

          {/* Direct Lesson Matches */}
          {searchHits && searchHits.lessons.length > 0 && (
            <section
              aria-label="Matching chapters and lessons"
              className="rounded-3xl bg-[#F8FAFD] border border-slate-200/90 p-5 sm:p-6 space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#4F46E5]">
                Matching Lessons ({searchHits.lessons.length})
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {searchHits.lessons.map((hit) => (
                  <Link
                    key={`${hit.courseSlug}-${hit.lessonId}`}
                    href={
                      user
                        ? `/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`
                        : `/login?next=${encodeURIComponent(
                            `/learn/${hit.courseSlug}?lesson=${encodeURIComponent(hit.lessonId)}`
                          )}`
                    }
                    className="btn-press rounded-2xl border border-slate-200 hover:border-[#4F46E5]/50 bg-white p-3.5 flex items-start gap-2.5"
                  >
                    <PlayCircle className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span className="font-display font-bold text-xs sm:text-sm text-[#0B1220] line-clamp-1 block">
                        <SearchHighlight text={hit.lessonTitle} query={trimmedQuery} />
                      </span>
                      <span className="text-[11px] text-slate-500 line-clamp-1 block">
                        {hit.timeLabel ? `[${hit.timeLabel}] ` : ""}
                        {hit.matchHint}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Course Catalog Grid */}
          {gridCourses.length > 0 ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
                <div className="space-y-0.5">
                  <h2 className="font-display font-bold text-lg sm:text-xl text-[#0B1220]">
                    {isDefaultView
                      ? "All Structured Courses"
                      : `${filtered.length} ${filtered.length === 1 ? "Course" : "Courses"}`}
                  </h2>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {filtered.length} available
                    {category !== "all"
                      ? ` in ${CATEGORIES.find((c) => c.id === category)?.shortLabel ?? category}`
                      : ""}
                    {format !== "all" ? ` · ${format}` : ""}
                    {level !== "all" ? ` · ${level}` : ""}
                  </p>
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {gridCourses.map((course) => {
                  const p = progressMap[course.slug];
                  const pct = p ? computeCourseCompletion(course, p).percentComplete : 0;
                  return <CourseCard key={course.slug} course={course} progressPercent={pct} />;
                })}
              </div>
            </section>
          ) : (
            <div className="rounded-3xl bg-[#F8FAFD] border border-slate-200 p-10 text-center space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-white border border-slate-200 inline-flex items-center justify-center mx-auto">
                <VeyskillSparkIcon className="w-6 h-6" />
              </div>
              <h2 className="font-display font-bold text-xl text-[#0B1220]">
                No courses matched &quot;{query || "these filters"}&quot;
              </h2>
              <p className="text-sm text-[#526071] max-w-md mx-auto">
                Try another topic below or paste a YouTube playlist into Create Course.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {POPULAR_SEARCH_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      setCategory("all");
                      setLevel("all");
                      setFormat("all");
                      setQuery(topic);
                    }}
                    className="btn-press px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5] hover:text-[#4F46E5] text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    {topic}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-press inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-slate-200 bg-white text-sm font-semibold text-[#0B1220] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset filters</span>
                </button>
                <Link
                  href="/create"
                  className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
                >
                  Create from YouTube
                </Link>
              </div>
            </div>
          )}

          {/* Bottom Course Studio CTA Band */}
          <section className="rounded-4xl border border-slate-200/90 bg-linear-to-r from-[#F8FAFD] via-white to-indigo-50/55 p-7 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-xl">
              <span className="h-11 w-11 rounded-2xl bg-white border border-slate-200/90 text-[#4F46E5] inline-flex items-center justify-center shrink-0 shadow-2xs">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#0B1220]">
                  Missing a playlist you love?
                </h2>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Paste any educational YouTube playlist, long lecture, or multi-creator batch to
                  structure chapters, quizzes, and study tracking automatically.
                </p>
              </div>
            </div>
            <Link
              href="/create"
              className="btn-press h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
            >
              <span>Open Course Studio</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </section>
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
  const rawLevel = searchParams.get("level") ?? "all";
  const initialLevel = (
    ["Beginner", "Intermediate", "Advanced"].includes(rawLevel) ? rawLevel : "all"
  ) as DifficultyLevel | "all";
  const rawFormat = searchParams.get("format") ?? "all";
  const initialFormat = (
    VALID_FORMATS.includes(rawFormat as CourseFormat) ? rawFormat : "all"
  ) as CourseFormat | "all";

  return (
    <ExploreInner
      key={`${initialQuery}|${initialCategory}|${initialLevel}|${initialFormat}`}
      cloudCourses={cloudCourses}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      initialLevel={initialLevel}
      initialFormat={initialFormat}
    />
  );
}