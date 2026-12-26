import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";
import { JsonLd } from "@/components/JsonLd";
import {
  buildHomeEntityGraphJsonLd,
  SITE_DESCRIPTION,
  SITE_URL,
} from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Veyskill — Structured Courses From YouTube",
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    url: SITE_URL,
    title: "Veyskill — Structured Courses From YouTube",
    description: SITE_DESCRIPTION,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Veyskill" }],
  },
};

export default async function HomePage() {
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
  return (
    <>
      <JsonLd data={buildHomeEntityGraphJsonLd()} />
      <HomeClient initialCloudCourses={cloudCourses} />
    </>
  );
}
