import { CourseDetailClient } from "@/components/CourseDetailClient";
import { CURATED_COURSES } from "@/data/courses";
import { getCloudCourse } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CourseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const initialCourse =
    CURATED_COURSES.find((c) => c.slug === slug) ??
    (await getCloudCourse(slug)) ??
    null;
  return <CourseDetailClient slug={slug} initialCourse={initialCourse} />;
}
