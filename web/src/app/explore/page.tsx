import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreClient } from "@/components/ExploreClient";
import { JsonLd } from "@/components/JsonLd";
import { CURATED_COURSES } from "@/data/courses";
import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

const DESCRIPTION =
  "Browse curated and community-built YouTube courses with structured modules, timestamped AI Q&A, quizzes, and QR-verified certificates.";

export const metadata: Metadata = {
  title: "Structured YouTube Courses With Certificates",
  description: DESCRIPTION,
  alternates: { canonical: "/explore" },
  openGraph: {
    title: "Structured YouTube Courses With Certificates | Veyskill",
    description: DESCRIPTION,
    url: "https://veyskill.in/explore",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Structured YouTube Courses With Certificates | Veyskill",
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default async function ExplorePage() {
  const rawCloudCourses = await listCloudCourses();
  const cloudCourses = rawCloudCourses.map((c) => ({
    ...c,
    modules: c.modules.map((m) => ({
      ...m,
      lessons: m.lessons.map((l) => {
        const { transcriptSegments: _t, ...rest } = l;
        void _t;
        return rest;
      }),
    })),
  }));
  const seen = new Set<string>();
  const catalogList = [...CURATED_COURSES, ...cloudCourses].filter((c) => {
    if (!c?.slug || seen.has(c.slug)) return false;
    seen.add(c.slug);
    return true;
  });

  return (
    <>
      <JsonLd
        data={[
          buildCollectionPageJsonLd({
            name: "Explore Structured YouTube Courses",
            description: DESCRIPTION,
            path: "/explore",
            courses: catalogList,
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Explore Courses", path: "/explore" },
          ]),
        ]}
      />
      <section className="sr-only" aria-label="About Veyskill Course Catalog">
        <h1>Explore Structured YouTube Courses</h1>
        <p>{DESCRIPTION}</p>
      </section>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-white text-sm font-medium text-slate-600">
            Loading courses...
          </div>
        }
      >
        <ExploreClient cloudCourses={cloudCourses} />
      </Suspense>
    </>
  );
}
