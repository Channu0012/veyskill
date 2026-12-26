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

function compactSeoTitle(rawTitle: string): string {
  const clean = rawTitle.replace(/\s+/g, " ").trim();
  // Normalize aggressive ALL-CAPS YouTube titles so SERP CTR stays clean
  const normalized =
    clean.length > 18 && clean === clean.toUpperCase()
      ? clean.replace(/\w\S*/g, (w) => w[0] + w.slice(1).toLowerCase())
      : clean;
  if (normalized.length <= 60) return normalized;
  const slice = normalized.slice(0, 57);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 36 ? slice.slice(0, lastSpace) : slice).replace(/[\s|—:-]+$/, "")}…`;
}

function stripHeavyCoursePayload<T extends { modules: { lessons: { transcriptSegments?: unknown }[] }[] }>(
  course: T
): T {
  return {
    ...course,
    modules: course.modules.map((m) => ({
      ...m,
      lessons: m.lessons.map((l) => {
        const { transcriptSegments: _t, ...rest } = l;
        void _t;
        return rest;
      }),
    })),
  };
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

  const seoTitle = compactSeoTitle(course.title);
  const description = (
    course.subtitle && course.subtitle.length >= 90
      ? course.subtitle
      : `Learn ${course.title} by ${course.instructor} in structured YouTube modules with timestamped AI Q&A, quizzes, and a QR-verified certificate.`
  ).slice(0, 158);
  const canonicalPath = `/courses/${course.slug}`;

  return {
    title: seoTitle,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title: `${seoTitle} | Veyskill`,
      description,
      url: absoluteUrl(canonicalPath),
      images: course.thumbnailUrl ? [{ url: course.thumbnailUrl, alt: seoTitle }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${seoTitle} | Veyskill`,
      description,
      images: course.thumbnailUrl ? [course.thumbnailUrl] : undefined,
    },
  };
}

export default async function CourseDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const rawCourse = await resolveCourse(slug);
  const initialCourse = rawCourse ? stripHeavyCoursePayload(rawCourse) : null;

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
