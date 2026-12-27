import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";
import { JsonLd } from "@/components/JsonLd";
import {
  buildHomeEntityGraphJsonLd,
  sanitizeCourseForSsr,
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
  const cloudCourses = rawCloudCourses.map((c) => sanitizeCourseForSsr(c));
  return (
    <>
      <JsonLd data={buildHomeEntityGraphJsonLd()} />
      <HomeClient initialCloudCourses={cloudCourses} />
    </>
  );
}
