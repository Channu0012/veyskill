import type { Metadata } from "next";
import { Suspense } from "react";
import { CreateCourseClient } from "@/components/CreateCourseClient";

export const metadata: Metadata = {
  title: "Create Course Studio — Veyskill",
  description:
    "Convert any public YouTube playlist, long-form lecture, or multi-creator batch of videos into a structured course with quizzes, AI Q&A, and a custom cover thumbnail.",
};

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
