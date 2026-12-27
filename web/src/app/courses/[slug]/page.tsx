import type { Metadata } from "next";
import { CourseDetailClient } from "@/components/CourseDetailClient";
import { JsonLd } from "@/components/JsonLd";
import { CURATED_COURSES } from "@/data/courses";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildCourseJsonLd,
  sanitizeCourseCoverUrl,
  sanitizeCourseForSsr,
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

const UPPERCASE_ACRONYMS = new Set([
  "AI", "ML", "DSA", "SQL", "API", "UI", "UX", "CSS", "HTML",
  "JS", "TS", "LLM", "NLP", "AWS", "GCP", "GPT", "RAG", "CLI",
  "OOP", "DOM", "HTTP", "HTTPS", "REST", "SDK", "CI", "CD",
  "DBMS", "NOSQL", "JWT", "SSO", "QR", "PDF", "PNG", "SVG",
  "CPU", "GPU", "CS50", "SEO", "MERN", "MEAN", "PERN",
]);

const MINOR_WORDS = new Set([
  "a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with", "vs",
]);

function preserveKnownAcronyms(title: string): string {
  return title
    .replace(/\b(ai|ml|dsa|sql|api|ui|ux|css|html|js|ts|llm|nlp|aws|gcp)\b/gi, (m) =>
      m.toUpperCase()
    )
    .replace(/\bllms\b/gi, "LLMs")
    .replace(/\bapis\b/gi, "APIs");
}

function compactSeoTitle(rawTitle: string): string {
  const clean = rawTitle.replace(/\s+/g, " ").trim();
  // Normalize aggressive ALL-CAPS YouTube titles while preserving uppercase acronyms
  const caseFixed =
    clean.length > 18 && clean === clean.toUpperCase()
      ? clean.replace(/\b([A-Za-z0-9]+)\b/g, (word, _g, offset: number) => {
          if (UPPERCASE_ACRONYMS.has(word)) return word;
          if (word === "LLMS") return "LLMs";
          if (word === "APIS") return "APIs";
          const lower = word.toLowerCase();
          if (offset > 0 && MINOR_WORDS.has(lower)) {
            const prevChar = clean[offset - 1];
            const prevTwo = clean.slice(Math.max(0, offset - 2), offset);
            if (prevChar !== ":" && prevTwo !== "- " && prevTwo !== "— " && prevTwo !== "| ") {
              return lower;
            }
          }
          return word[0].toUpperCase() + word.slice(1).toLowerCase();
        })
      : clean;
  const normalized = preserveKnownAcronyms(caseFixed);
  if (normalized.length <= 60) return normalized;
  const slice = normalized.slice(0, 57);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 36 ? slice.slice(0, lastSpace) : slice).replace(/[\s|—:-]+$/, "")}…`;
}

function stripHeavyCoursePayload<
  T extends {
    slug: string;
    thumbnailUrl: string;
    coverThumbnailUrl?: string;
    primaryYoutubeId: string;
    modules: { lessons: { transcriptSegments?: unknown }[] }[];
  }
>(course: T): T {
  return sanitizeCourseForSsr(course);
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
  const rawCover = (course.coverThumbnailUrl || course.thumbnailUrl || "").trim();
  const metaImageUrl = /^data:image\//i.test(rawCover)
    ? `https://veyskill.in/api/courses/${encodeURIComponent(course.slug)}/cover`
    : sanitizeCourseCoverUrl(course);

  return {
    title: seoTitle,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title: `${seoTitle} | Veyskill`,
      description,
      url: absoluteUrl(canonicalPath),
      images: metaImageUrl ? [{ url: metaImageUrl, alt: seoTitle }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${seoTitle} | Veyskill`,
      description,
      images: metaImageUrl ? [metaImageUrl] : undefined,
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
