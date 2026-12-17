import { Suspense } from "react";
import { CreateCourseClient } from "@/components/CreateCourseClient";

export default function CreateCoursePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-sm text-slate-600">
          Loading Course Studio...
        </div>
      }
    >
      <CreateCourseClient />
    </Suspense>
  );
}
