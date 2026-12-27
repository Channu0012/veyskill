import type { Metadata } from "next";
import { Suspense } from "react";
import { LearningStudioClient } from "@/components/LearningStudioClient";
import { CURATED_COURSES } from "@/data/courses";
import { sanitizeCourseMediaUrls } from "@/lib/seo";
import { getCloudCourseCached } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: "Learning Studio",
    alternates: { canonical: `/courses/${slug}` },
    robots: { index: false, follow: false },
  };
}

export default async function LearnCoursePage({ params }: PageProps) {
  const { slug } = await params;
  const rawCourse =
    CURATED_COURSES.find((c) => c.slug === slug) ??
    (await getCloudCourseCached(slug)) ??
    null;
  const initialCourse = rawCourse ? sanitizeCourseMediaUrls(rawCourse) : null;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
          Loading Learning Studio...
        </div>
      }
    >
      <LearningStudioClient slug={slug} initialCourse={initialCourse} />
    </Suspense>
  );
}
