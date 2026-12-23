import type { Course } from "@/lib/types";

export const SITE_URL = "https://veyskill.in";
export const SITE_NAME = "Veyskill";
export const SITE_DESCRIPTION =
  "Turn public YouTube playlists and lectures into structured courses with timestamped AI Q&A, quizzes, daily study streaks, real student rankings, and QR-verified certificates.";

export function absoluteUrl(path = "/"): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${clean === "/" ? "" : clean}`;
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/brand/veyskill-logo.png`,
    },
    description: SITE_DESCRIPTION,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "legal and creator rights",
        email: "legal@veyskill.org",
        url: `${SITE_URL}/creators`,
      },
    ],
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/explore?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function buildCourseJsonLd(course: Course) {
  const courseUrl = absoluteUrl(`/courses/${course.slug}`);
  const totalLessons = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
  const workload = `PT${Math.max(1, Math.round(course.durationHours))}H`;
  const instructors =
    Array.isArray(course.creatorNames) && course.creatorNames.length > 0
      ? course.creatorNames
      : [course.instructor].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${courseUrl}#course`,
    name: course.title,
    description:
      course.subtitle ||
      `Structured YouTube course covering ${course.categoryLabel} by ${course.instructor}.`,
    url: courseUrl,
    image: course.thumbnailUrl,
    inLanguage: "en",
    educationalLevel: course.level,
    teaches: course.skills.slice(0, 6),
    provider: {
      "@type": "Organization",
      name: SITE_NAME,
      sameAs: SITE_URL,
    },
    ...(instructors.length > 0
      ? {
          instructor: instructors.slice(0, 5).map((name) => ({
            "@type": "Person",
            name,
          })),
        }
      : {}),
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "online",
      courseWorkload: workload,
    },
    ...(totalLessons > 0 ? { numberOfCredits: totalLessons } : {}),
  };
}

export function buildCollectionPageJsonLd(opts: {
  name: string;
  description: string;
  path: string;
  courses?: Pick<Course, "slug" | "title">[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: opts.name,
    description: opts.description,
    url: absoluteUrl(opts.path),
    isPartOf: { "@id": `${SITE_URL}/#website` },
    ...(opts.courses && opts.courses.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: opts.courses.length,
            itemListElement: opts.courses.slice(0, 30).map((course, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              name: course.title,
              url: absoluteUrl(`/courses/${course.slug}`),
            })),
          },
        }
      : {}),
  };
}

export function buildArticleJsonLd(opts: {
  headline: string;
  description: string;
  path: string;
  datePublished?: string;
  dateModified?: string;
}) {
  const url = absoluteUrl(opts.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: opts.headline,
    description: opts.description,
    mainEntityOfPage: url,
    url,
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
    author: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    inLanguage: "en",
  };
}
