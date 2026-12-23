import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";
import { JsonLd } from "@/components/JsonLd";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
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
  },
};

export default async function HomePage() {
  const cloudCourses = await listCloudCourses();
  return (
    <>
      <JsonLd data={[buildOrganizationJsonLd(), buildWebSiteJsonLd()]} />
      <HomeClient initialCloudCourses={cloudCourses} />
    </>
  );
}
