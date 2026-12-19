import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreClient } from "@/components/ExploreClient";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const metadata: Metadata = {
  title: "Explore Courses — Veyskill",
  description:
    "Browse curated and community-built YouTube courses with structured lessons, timestamped AI Q&A, quizzes, and verifiable certificates.",
};

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const cloudCourses = await listCloudCourses();

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-sm font-medium text-slate-600">
          Loading courses...
        </div>
      }
    >
      <ExploreClient cloudCourses={cloudCourses} />
    </Suspense>
  );
}
