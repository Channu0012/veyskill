import { CreatorsPortalClient } from "@/components/CreatorsPortalClient";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export default async function CreatorsPortalPage() {
  const cloudCourses = await listCloudCourses();
  return <CreatorsPortalClient initialCloudCourses={cloudCourses} />;
}
