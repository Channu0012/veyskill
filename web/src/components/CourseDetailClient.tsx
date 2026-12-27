"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Star,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AskVeyskillDrawer } from "@/components/AskVeyskillDrawer";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { CreatorAttributionCard } from "@/components/CreatorAttributionCard";
import { SpotlightTiltCard } from "@/components/MotionPrimitives";
import { useVeyskillAuth } from "@/lib/authContext";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillPlayOrbIcon,
} from "@/components/VeyskillIcons";
import { resolveCourseCreators } from "@/data/creators";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";
import {
  computeCourseCompletion,
  findCourseBySlug,
  getCourseProgress,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { Course, CourseReview } from "@/lib/types";

interface CourseDetailClientProps {
  slug: string;
  initialCourse: Course | null;
}

export function CourseDetailClient({ slug, initialCourse }: CourseDetailClientProps) {
  const rev = useStorageRevision();
  const { user } = useVeyskillAuth();
  const checkedClient = Boolean(initialCourse) || rev >= 0;
  const course = initialCourse ?? (rev >= 0 ? findCourseBySlug(slug) ?? null : null);
  const progress = course && rev >= 0 ? getCourseProgress(course.slug) : null;
  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() => {
    const firstId = initialCourse?.modules[0]?.id;
    return firstId ? { [firstId]: true } : {};
  });
  const [tutorOpen, setTutorOpen] = useState(false);

  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [reviewStats, setReviewStats] = useState<{
    reviewCount: number;
    averageRating: number | null;
  }>({ reviewCount: 0, averageRating: null });
  const [myRating, setMyRating] = useState<number>(5);
  const [myReviewComment, setMyReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!course?.slug) return;
    let active = true;
    fetch(`/api/reviews?slug=${encodeURIComponent(course.slug)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            reviews?: CourseReview[];
            reviewCount?: number;
            averageRating?: number | null;
          } | null
        ) => {
          if (active && data?.ok) {
            setReviews(data.reviews ?? []);
            setReviewStats({
              reviewCount: data.reviewCount ?? 0,
              averageRating: data.averageRating ?? null,
            });
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [course?.slug]);

  if (!course && !checkedClient) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8 text-sm text-slate-600">
          Loading structured course syllabus...
        </main>
        <Footer />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex-1 max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Course Not Found in Catalog
          </h1>
          <p className="text-sm text-slate-600">
            If this was a custom YouTube URL from another browser, you can regenerate it in 2
            seconds cleanly.
          </p>
          <div className="flex justify-center gap-3">
            <Link
              href="/explore"
              className="btn-press px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
            >
              Browse Catalog
            </Link>
            <Link
              href="/create"
              className="btn-press px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800"
            >
              Import YouTube URL
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const completion = progress
    ? computeCourseCompletion(course, progress)
    : {
        totalLessons: course.modules.reduce((acc, m) => acc + m.lessons.length, 0),
        completedLessons: 0,
        passedQuizzes: 0,
        averageQuizScore: 0,
        percentComplete: 0,
        eligibleForCertificate: false,
      };

  const firstLesson = course.modules[0]?.lessons[0];
  const toggleModule = (id: string) =>
    setOpenModules((prev) => ({ ...prev, [id]: !prev[id] }));

  const creators = course ? resolveCourseCreators(course) : [];
  const creatorNamesLabel = creators.map((c) => c.name).join(", ");

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />

      <main className="flex-1">
        {/* Luminous Apple/Linear Course Hero */}
        <section className="relative overflow-hidden bg-linear-to-br from-[#F3F6FF] via-white to-[#F9FAFB] border-b border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-5">
              {/* Breadcrumbs */}
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
                <Link href="/explore" className="hover:text-[#4F46E5] font-medium">
                  Explore
                </Link>
                <span>/</span>
                <Link
                  href={`/categories/${course.category}`}
                  className="font-semibold text-[#4F46E5] hover:underline"
                >
                  {course.categoryLabel}
                </Link>
                <span>/</span>
                <span className="truncate text-slate-500">{course.format}</span>
              </nav>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full apple-glass border border-slate-200/90 text-xs font-semibold text-[#0B1220]">
                <VeyskillCredentialCrestIcon className="w-4 h-4" />
                <span>{course.partnerBadge} · Verified Credential Included</span>
              </div>

              <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-slate-900 leading-tight">
                {course.title}
              </h1>

              <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-3xl">
                {course.subtitle}
              </p>

              {/* Real Metadata Strip (Zero Fabricated Numbers) */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-700 pt-1">
                {reviewStats.reviewCount > 0 && reviewStats.averageRating !== null && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" />
                    {reviewStats.averageRating.toFixed(1)} ({reviewStats.reviewCount}{" "}
                    {reviewStats.reviewCount === 1 ? "verified review" : "verified reviews"})
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  {formatTotalMinutesExact(course.totalMinutes, course.durationHours)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-slate-500" aria-hidden="true" />
                  {course.level} · {completion.totalLessons}{" "}
                  {completion.totalLessons === 1 ? "lesson" : "lessons"}
                </span>
                {course.language && (
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    {course.language}
                  </span>
                )}
                {course.eduGate?.verdict === "approved" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-xs font-semibold text-[#0F766E]">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Verified Edu
                  </span>
                )}
              </div>

              {/* Instructor Row (stacked profile photos for all creators) */}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <CreatorAvatarStack
                  creators={creators}
                  sizeClass="h-7 w-7 text-[10px]"
                  maxVisible={8}
                />
                <span className="text-slate-600">
                  {creators.length > 1 ? "Featured Creators:" : "Original YouTube Instructor:"}{" "}
                  <strong className="text-slate-900">{creatorNamesLabel}</strong>
                </span>
                {creators.length === 1 && course.creatorHandle && (
                  <a
                    href={course.creatorHandle}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Creator Channel <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  href={
                    user
                      ? `/learn/${course.slug}`
                      : `/login?next=${encodeURIComponent(`/learn/${course.slug}`)}`
                  }
                  data-testid="course-start-cta"
                  className="btn-press h-12 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white font-semibold text-sm inline-flex items-center gap-2 shadow-sm"
                >
                  {user ? (
                    <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {user
                      ? completion.completedLessons > 0
                        ? `Resume Studio (${completion.percentComplete}%)`
                        : "Launch Course Studio"
                      : "Sign in to Start Course"}
                  </span>
                </Link>

                {user ? (
                  <button
                    type="button"
                    onClick={() => setTutorOpen(true)}
                    className="btn-press h-12 px-5 rounded-full bg-white hover:bg-indigo-50 border border-indigo-200 text-[#4F46E5] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <VeyskillAiPrismIcon className="w-4 h-4" />
                    <span>Ask VEYSKILL AI Fit Check</span>
                  </button>
                ) : (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/courses/${course.slug}`)}`}
                    className="btn-press h-12 px-5 rounded-full bg-white hover:bg-indigo-50 border border-indigo-200 text-[#4F46E5] font-semibold text-sm inline-flex items-center gap-2"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign in for AI Fit Check</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Right Sidebar Open-Access Trust Card */}
            <SpotlightTiltCard
              maxTiltDeg={3}
              className="lg:col-span-4 prism-ring-border rounded-3xl apple-glass border border-slate-200/90 shadow-lg overflow-hidden"
            >
              <div className="relative aspect-video bg-slate-900">
                <Image
                  src={course.thumbnailUrl}
                  alt={course.title}
                  width={480}
                  height={270}
                  loading="eager"
                  unoptimized
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-linear-to-t from-slate-950/75 via-slate-950/20 to-transparent flex items-end p-4">
                  <Link
                    href={
                      user
                        ? `/learn/${course.slug}`
                        : `/login?next=${encodeURIComponent(`/learn/${course.slug}`)}`
                    }
                    className="btn-press w-full h-10 rounded-lg bg-white/95 hover:bg-white text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-2"
                  >
                    {user ? (
                      <Play className="w-3.5 h-3.5 fill-slate-900" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-800" aria-hidden="true" />
                    )}
                    {user ? "Open Interactive Studio" : "Sign in to Enter Studio"}
                  </Link>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs text-slate-500 font-medium">Tuition &amp; Credential</p>
                    <p className="font-display font-extrabold text-2xl text-[#0D9488]">Open Access</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    No Card Needed
                  </span>
                </div>

                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Official YouTube embed + timestamp jumps</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Unlimited AI Study Tutor guidance</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>Graded assessments (&gt;= 70% mastery rule)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>SHA-256 verifiable LinkedIn certificate</span>
                  </li>
                </ul>
              </div>
            </SpotlightTiltCard>
          </div>
        </section>

        {/* OUTCOMES + CREATOR ATTRIBUTION + SKILLS */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-8">
            <CreatorAttributionCard course={course} />
            <div className="rounded-2xl border border-slate-200 p-6 sm:p-7 space-y-4">
              <h2 className="font-display font-bold text-xl text-slate-900">
                What You&apos;ll Master
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {course.outcomes.map((outcome) => (
                  <div key={outcome} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <CheckCircle2
                      className="w-4 h-4 text-[#4F46E5] mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{outcome}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Verified Skills
                </p>
                <div className="flex flex-wrap gap-2">
                  {course.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-[#4F46E5]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* MODULE SYLLABUS ACCORDION */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Curriculum &amp; Graded Checkpoints ({course.modules.length} Modules)
                </h2>
                {user ? (
                  <span className="text-xs font-semibold text-slate-500">
                    {completion.passedQuizzes}/{completion.totalLessons} quizzes passed
                  </span>
                ) : (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/learn/${course.slug}`)}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-semibold text-[#4F46E5] hover:bg-indigo-100 transition-colors"
                  >
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    <span>Sign in to unlock lessons &amp; quizzes</span>
                  </Link>
                )}
              </div>

              <div className="space-y-3">
                {course.modules.map((mod) => {
                  const isOpen = Boolean(openModules[mod.id]);

                  return (
                    <div
                      key={mod.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleModule(mod.id)}
                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 cursor-pointer"
                      >
                        <div>
                          <h3 className="font-display font-bold text-base text-slate-900">
                            {mod.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">{mod.summary}</p>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="border-t border-slate-100 divide-y divide-slate-100">
                          {mod.lessons.map((lesson) => {
                            const score = progress?.quizScores[lesson.id];
                            const done = progress?.completedLessonIds.includes(lesson.id);

                            return (
                              <div
                                key={lesson.id}
                                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40"
                              >
                                <div className="flex items-start gap-3">
                                  <VeyskillPlayOrbIcon className="w-4 h-4 mt-0.5 shrink-0" />
                                  <div>
                                    <p className="text-sm font-semibold text-slate-900">
                                      {lesson.title}
                                    </p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                      {lesson.durationMinutes} min · {lesson.chapters.length}{" "}
                                      chapters · {lesson.quiz.length} quiz questions
                                      {lesson.authorName ? ` · ${lesson.authorName}` : ""}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {typeof score === "number" && (
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        score >= 70
                                          ? "bg-emerald-100 text-emerald-800"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      Quiz {score}%
                                    </span>
                                  )}
                                  {done && (
                                    <CheckCircle2
                                      className="w-4 h-4 text-emerald-600"
                                      aria-label="Lesson completed"
                                    />
                                  )}
                                  <Link
                                    href={
                                      user
                                        ? `/learn/${course.slug}?lesson=${encodeURIComponent(
                                            lesson.id
                                          )}`
                                        : `/login?next=${encodeURIComponent(
                                            `/learn/${course.slug}?lesson=${encodeURIComponent(
                                              lesson.id
                                            )}`
                                          )}`
                                    }
                                    className="btn-press px-3.5 py-1.5 rounded-full bg-white border border-slate-200 hover:border-[#4F46E5] text-xs font-semibold text-[#4F46E5] inline-flex items-center gap-1"
                                  >
                                    {!user && <Lock className="w-3 h-3" aria-hidden="true" />}
                                    <span>{user ? "Study" : "Sign in"}</span>
                                  </Link>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Verified Student Reviews Only */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Learner Reviews
                  </h2>
                  <p className="text-xs text-slate-500">
                    Only real signed-in learners who finished lessons in this course can post a review.
                  </p>
                </div>
                {reviewStats.reviewCount > 0 && reviewStats.averageRating !== null && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {reviewStats.averageRating.toFixed(1)} ({reviewStats.reviewCount})
                  </span>
                )}
              </div>

              {user && completion.completedLessons > 0 ? (
                <form
                  onSubmit={async (e: FormEvent) => {
                    e.preventDefault();
                    if (!myReviewComment.trim() || submittingReview) return;
                    setSubmittingReview(true);
                    setReviewMessage(null);
                    try {
                      const res = await fetch("/api/reviews", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          slug: course.slug,
                          rating: myRating,
                          comment: myReviewComment.trim(),
                        }),
                      });
                      const data = (await res.json()) as {
                        ok?: boolean;
                        reviews?: CourseReview[];
                        reviewCount?: number;
                        averageRating?: number | null;
                        error?: string;
                      };
                      if (!res.ok || !data.ok) {
                        setReviewMessage(data.error || "Could not submit your review.");
                        return;
                      }
                      setReviews(data.reviews ?? []);
                      setReviewStats({
                        reviewCount: data.reviewCount ?? 0,
                        averageRating: data.averageRating ?? null,
                      });
                      setMyReviewComment("");
                      setReviewMessage("Thank you! Your verified review is now live.");
                    } catch {
                      setReviewMessage("Network issue submitting review.");
                    } finally {
                      setSubmittingReview(false);
                    }
                  }}
                  className="rounded-xl bg-[#F9FAFB] border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1220]">
                      Share your experience ({completion.completedLessons} lessons done)
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setMyRating(starVal)}
                          aria-label={`Rate ${starVal} stars`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              starVal <= myRating
                                ? "text-amber-500 fill-amber-500"
                                : "text-slate-300"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={myReviewComment}
                    onChange={(e) => setMyReviewComment(e.target.value)}
                    placeholder="What helped you most or who should take this course?"
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600">{reviewMessage ?? ""}</span>
                    <button
                      type="submit"
                      disabled={submittingReview || myReviewComment.trim().length < 4}
                      className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {submittingReview ? "Posting..." : "Post Review"}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-slate-500">
                  {user
                    ? "Finish at least one lesson in this course to unlock verified reviewing."
                    : "Sign in and complete at least one lesson to leave a verified review."}
                </p>
              )}

              {reviews.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No learner reviews yet. Complete a lesson to become the first verified reviewer.
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((revItem) => (
                    <div
                      key={revItem.uid}
                      className="rounded-xl border border-slate-100 bg-[#F9FAFB] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#0B1220]">{revItem.displayName}</span>
                        <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                          <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                          {revItem.rating}/5
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                        {revItem.comment}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Completed {revItem.completedLessons} lesson
                        {revItem.completedLessons === 1 ? "" : "s"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Certificate Preview Right Column */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-3xl bg-[#F9FAFB] border border-slate-200 p-6 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <VeyskillCredentialCrestIcon className="w-4 h-4" />
                <span>Verified Course Credential</span>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3 text-center">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4F46E5]">
                  VEYSKILL OPEN CREDENTIAL
                </p>
                <p className="font-certificate font-bold text-lg text-[#0B1220] leading-snug">
                  {course.title}
                </p>
                <p className="text-xs text-slate-500">Verified Master Assessment (&gt;= 70%)</p>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono-code text-slate-500">
                  <span>SHA-256 Digest</span>
                  <span className="text-[#0D9488] font-semibold">Instant Mint</span>
                </div>
              </div>
              <p className="text-xs text-[#526071] leading-relaxed">
                Complete all lectures and clear every module quiz with &gt;= 70% inside the
                Learning Studio to claim your public verification link.
              </p>
              <Link
                href={
                  user
                    ? `/learn/${course.slug}`
                    : `/login?next=${encodeURIComponent(`/learn/${course.slug}`)}`
                }
                className="btn-press w-full h-10 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {!user && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{user ? "Earn This Credential" : "Sign in to Earn Credential"}</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {user && tutorOpen && (
        <AskVeyskillDrawer
          key={`${course.slug}:overview`}
          mode="drawer"
          isOpen={tutorOpen}
          onClose={() => setTutorOpen(false)}
          courseTitle={course.title}
          lessonTitle={firstLesson?.title ?? course.title}
          lessonSummary={course.subtitle}
          youtubeId={firstLesson?.youtubeId ?? course.primaryYoutubeId}
          startSeconds={firstLesson?.startSeconds}
          endSeconds={firstLesson?.endSeconds}
          chapters={firstLesson?.chapters ?? []}
          quiz={firstLesson?.quiz ?? []}
        />
      )}

      <Footer />
    </div>
  );
}
