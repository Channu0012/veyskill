import { CreatorsPortalClient } from "@/components/CreatorsPortalClient";
import { JsonLd } from "@/components/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export default async function CreatorsPortalPage() {
  const cloudCourses = await listCloudCourses();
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
