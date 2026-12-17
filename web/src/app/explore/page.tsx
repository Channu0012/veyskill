import { Suspense } from "react";
import { ExploreClient } from "@/components/ExploreClient";

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
          Loading verified catalog...
        </div>
      }
    >
      <ExploreClient />
    </Suspense>
  );
}
