import type { Metadata } from "next";
import { CourseDetailClient } from "@/components/CourseDetailClient";
import { JsonLd } from "@/components/JsonLd";
import { CURATED_COURSES } from "@/data/courses";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildCourseJsonLd,
} from "@/lib/seo";
import { getCloudCourseCached } from "@/lib/serverFirestoreRest";

export const revalidate = 120;

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function resolveCourse(slug: string) {
  return (
    CURATED_COURSES.find((c) => c.slug === slug) ??
    (await getCloudCourseCached(slug)) ??
    null
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = await resolveCourse(slug);
  if (!course) {
    return {
      title: "Course Not Found",
      robots: { index: false, follow: false },
    };
  }

  const description = (
    course.subtitle ||
    `Learn ${course.title} by ${course.instructor} in structured YouTube modules with timestamped AI Q&A, quizzes, and a QR-verified certificate.`
  ).slice(0, 160);
  const canonicalPath = `/courses/${course.slug}`;

  return {
    title: course.title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title: `${course.title} | Veyskill`,
      description,
      url: absoluteUrl(canonicalPath),
      images: course.thumbnailUrl
        ? [{ url: course.thumbnailUrl, width: 1280, height: 720, alt: course.title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${course.title} | Veyskill`,
      description,
      images: course.thumbnailUrl ? [course.thumbnailUrl] : undefined,
    },
  };
}

export default async function CourseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const initialCourse = await resolveCourse(slug);

  return (
    <>
      {initialCourse && (
        <JsonLd
          data={[
            buildCourseJsonLd(initialCourse),
            buildBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Explore Courses", path: "/explore" },
              {
                name: initialCourse.categoryLabel,
                path: `/categories/${initialCourse.category}`,
              },
              { name: initialCourse.title, path: `/courses/${initialCourse.slug}` },
            ]),
          ]}
        />
      )}
      <CourseDetailClient slug={slug} initialCourse={initialCourse} />
    </>
  );
}
