import { Suspense } from "react";
import { ExploreClient } from "@/components/ExploreClient";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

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
