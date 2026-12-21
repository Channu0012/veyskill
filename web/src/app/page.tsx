import { HomeClient } from "@/components/HomeClient";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export default async function HomePage() {
  const cloudCourses = await listCloudCourses();
  return <HomeClient initialCloudCourses={cloudCourses} />;
}
