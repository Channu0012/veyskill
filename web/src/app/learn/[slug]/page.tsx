import { Suspense } from "react";
import { LearningStudioClient } from "@/components/LearningStudioClient";
import { CURATED_COURSES } from "@/data/courses";
import { getCloudCourse } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function LearnCoursePage({ params }: PageProps) {
  const { slug } = await params;
  const initialCourse =
    CURATED_COURSES.find((c) => c.slug === slug) ??
    (await getCloudCourse(slug)) ??
    null;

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
