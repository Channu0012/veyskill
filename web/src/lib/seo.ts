import type { Course } from "@/lib/types";

export const SITE_URL = "https://veyskill.in";
export const SITE_NAME = "Veyskill";
export const SITE_TAGLINE = "Structured Courses From YouTube";
export const SITE_DESCRIPTION =
  "Turn public YouTube playlists, long lectures, and multi-creator batches into structured courses with timestamped AI Q&A, module quizzes, daily streaks, real rankings, and QR-verified certificates.";

export const FOUNDER_NAME = "Channu Patil";
export const FOUNDER_ALT_NAMES = ["Channabasav", "Channabasav Patil"];
export const FOUNDER_AGE = 20;
export const FOUNDER_PARENTS = {
  father: "Bhimappa",
  mother: "Laxmi",
};
export const FOUNDER_LOCATION = "Bengaluru (Bangalore), Karnataka, India";
export const FOUNDER_BIO =
  "Channu Patil (also known as Channabasav) is the 20-year-old founder of Veyskill, based in Bengaluru (Bangalore), Karnataka, India. Son of Bhimappa and Laxmi, he built Veyskill to transform public educational YouTube playlists and lectures into structured, verifiable learning experiences with AI Q&A, graded assessments, and full credit to original educators.";

export const BRAND_IMAGES = [
  `${SITE_URL}/brand/icon-512.png`,
  `${SITE_URL}/opengraph-image`,
  `${SITE_URL}/banners/banner-02.png`,
  `${SITE_URL}/banners/banner-03.png`,
  `${SITE_URL}/banners/banner-05.png`,
];

export function absoluteUrl(path = "/"): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${clean === "/" ? "" : clean}`;
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildFounderPersonJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": `${SITE_URL}/#founder`,
    name: FOUNDER_NAME,
    alternateName: FOUNDER_ALT_NAMES,
    jobTitle: "Founder",
    description: FOUNDER_BIO,
    url: `${SITE_URL}/about`,
    worksFor: { "@id": `${SITE_URL}/#organization` },
    affiliation: { "@id": `${SITE_URL}/#organization` },
    homeLocation: {
      "@type": "Place",
      name: "Bengaluru, Karnataka, India",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Bengaluru",
        addressRegion: "Karnataka",
        addressCountry: "IN",
      },
    },
    parent: [
      { "@type": "Person", name: FOUNDER_PARENTS.father },
      { "@type": "Person", name: FOUNDER_PARENTS.mother },
    ],
    knowsAbout: [
      "Online Education Platforms",
      "Structured Learning Design",
      "YouTube Educational Curation",
      "AI-Assisted Learning",
      "Verifiable Digital Credentials",
    ],
  };
}

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ["Veyskill Learning", "Veyskill Education"],
    url: SITE_URL,
    foundingDate: "2026",
    founder: { "@id": `${SITE_URL}/#founder` },
    foundingLocation: {
      "@type": "Place",
      name: "Bengaluru, Karnataka, India",
    },
    areaServed: "Worldwide",
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/brand/icon-512.png`,
      width: 512,
      height: 512,
      caption: "Veyskill Logo",
    },
    image: BRAND_IMAGES,
    description: SITE_DESCRIPTION,
    knowsAbout: [
      "Structured Online Courses",
      "YouTube Playlist to Course Conversion",
      "AI Tutoring & Timestamped Q&A",
      "Automated Educational Content Screening",
      "Graded Module Quizzes",
      "QR-Verified Learning Certificates",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@veyskill.in",
        url: `${SITE_URL}/about`,
        availableLanguage: ["English", "Hindi", "Kannada"],
      },
      {
        "@type": "ContactPoint",
        contactType: "legal and creator rights",
        email: "legal@veyskill.in",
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
    alternateName: "Veyskill — Structured Courses From YouTube",
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": `${SITE_URL}/#organization` },
    creator: { "@id": `${SITE_URL}/#founder` },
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

export function buildFaqJsonLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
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
    image: [course.thumbnailUrl, `${SITE_URL}/brand/icon-512.png`],
    inLanguage: course.languageCode || "en",
    educationalLevel: course.level,
    teaches: course.skills.slice(0, 6),
    provider: {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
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
    image: BRAND_IMAGES.slice(0, 2),
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
    author: { "@id": `${SITE_URL}/#founder` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    inLanguage: "en",
  };
}
