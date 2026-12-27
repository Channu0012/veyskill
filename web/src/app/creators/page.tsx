import { CreatorsPortalClient } from "@/components/CreatorsPortalClient";
import { JsonLd } from "@/components/JsonLd";
import { buildBreadcrumbJsonLd, sanitizeCourseForSsr } from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export default async function CreatorsPortalPage() {
  const rawCloudCourses = await listCloudCourses();
  const cloudCourses = rawCloudCourses.map((c) => sanitizeCourseForSsr(c));
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Creator Attribution Portal", path: "/creators" },
        ])}
      />
      <CreatorsPortalClient initialCloudCourses={cloudCourses} />
    </>
  );
}
