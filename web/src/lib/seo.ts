import type { Course } from "@/lib/types";

export const SITE_URL = "https://veyskill.in";
export const SITE_NAME = "Veyskill";
export const SITE_TAGLINE = "Structured Courses From YouTube";
export const SITE_DESCRIPTION =
  "Turn YouTube playlists and lectures into structured courses with AI Q&A, module quizzes, study streaks, and QR-verified completion certificates.";

export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Veyskill — Structured Courses From YouTube",
};

export const FOUNDER_NAME = "Channu Patil";
export const FOUNDER_ALT_NAMES = ["Channabasav", "Channabasav Patil"];
export const FOUNDER_LOCATION = "Bengaluru (Bangalore), Karnataka, India";
export const SITE_HEADQUARTERS = {
  name: "Bengaluru (Bangalore), Karnataka, India",
  locality: "Bengaluru",
  region: "Karnataka",
  country: "IN",
};
// Only verified public profile URLs owned by the founder or Veyskill.
export const FOUNDER_SAME_AS: string[] = [
  "https://www.linkedin.com/in/channu-patil-a61526371/",
  "https://x.com/ChannuPati6409",
];
export const ORG_SAME_AS: string[] = [
  "https://www.linkedin.com/company/veyskill/",
];
export const FOUNDER_BIO =
  "Channu Patil (also known as Channabasav) is the founder and CEO of Veyskill, a Bengaluru (Bangalore), Karnataka, India-based education technology platform built in 2026 to turn public educational YouTube playlists, long lectures, and multi-creator batches into structured courses with timestamped AI Q&A, server-graded module assessments, college and university portals, QR-verified completion certificates, and full credit to original educators.";

export const BRAND_IMAGES = [
  `${SITE_URL}/brand/icon-512.png`,
  `${SITE_URL}/opengraph-image`,
  `${SITE_URL}/banners/banner-02.webp`,
  `${SITE_URL}/banners/banner-03.webp`,
  `${SITE_URL}/banners/banner-05.webp`,
];

export function sanitizeCourseCoverPath(
  course: Pick<Course, "slug" | "thumbnailUrl" | "coverThumbnailUrl" | "primaryYoutubeId">
): string {
  const candidate = (course.coverThumbnailUrl || course.thumbnailUrl || "").trim();
  if (/^data:image\//i.test(candidate)) {
    return `/api/courses/${encodeURIComponent(course.slug)}/cover`;
  }
  if (/^https?:\/\//i.test(candidate) || candidate.startsWith("/")) {
    return candidate;
  }
  if (course.primaryYoutubeId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(course.primaryYoutubeId)}/hqdefault.jpg`;
  }
  return "/brand/icon-512.png";
}

export function sanitizeCourseCoverUrl(
  course: Pick<Course, "slug" | "thumbnailUrl" | "coverThumbnailUrl" | "primaryYoutubeId">
): string {
  const resolved = sanitizeCourseCoverPath(course);
  if (/^data:image\//i.test(resolved)) {
    return `${SITE_URL}/api/courses/${encodeURIComponent(course.slug)}/cover`;
  }
  return /^https?:\/\//i.test(resolved) ? resolved : absoluteUrl(resolved);
}

export function sanitizeCourseMediaUrls<
  T extends Pick<Course, "slug" | "thumbnailUrl" | "coverThumbnailUrl" | "primaryYoutubeId"> & {
    ownerTokenHash?: unknown;
    ownerUid?: unknown;
  }
>(course: T): T {
  const { ownerTokenHash: _th, ownerUid: _ou, ...restCourse } = course;
  void _th;
  void _ou;
  const coverPath = `/api/courses/${encodeURIComponent(course.slug)}/cover`;
  const rawThumb = (course.thumbnailUrl || "").trim();
  const safeThumb = /^data:image\//i.test(rawThumb)
    ? coverPath
    : rawThumb ||
      (course.primaryYoutubeId
        ? `https://i.ytimg.com/vi/${encodeURIComponent(course.primaryYoutubeId)}/hqdefault.jpg`
        : "/brand/icon-512.png");
  const safeCover =
    course.coverThumbnailUrl && /^data:image\//i.test(course.coverThumbnailUrl.trim())
      ? coverPath
      : course.coverThumbnailUrl;

  return {
    ...restCourse,
    thumbnailUrl: safeThumb,
    ...(course.coverThumbnailUrl !== undefined ? { coverThumbnailUrl: safeCover } : {}),
  } as T;
}

export function sanitizeCourseForSsr<
  T extends Pick<Course, "slug" | "thumbnailUrl" | "coverThumbnailUrl" | "primaryYoutubeId"> & {
    ownerTokenHash?: unknown;
    ownerUid?: unknown;
    modules: { lessons: { transcriptSegments?: unknown }[] }[];
  }
>(course: T): T {
  const mediaSanitized = sanitizeCourseMediaUrls(course);
  return {
    ...mediaSanitized,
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
    jobTitle: "Founder & CEO",
    description: FOUNDER_BIO,
    url: SITE_URL,
    nationality: {
      "@type": "Country",
      name: "India",
    },
    worksFor: { "@id": `${SITE_URL}/#organization` },
    affiliation: { "@id": `${SITE_URL}/#organization` },
    homeLocation: {
      "@type": "Place",
      name: SITE_HEADQUARTERS.name,
      address: {
        "@type": "PostalAddress",
        addressLocality: SITE_HEADQUARTERS.locality,
        addressRegion: SITE_HEADQUARTERS.region,
        addressCountry: SITE_HEADQUARTERS.country,
      },
    },
    knowsLanguage: ["en", "hi", "kn"],
    knowsAbout: [
      "Online Education Platforms",
      "Structured Learning Design",
      "YouTube Educational Curation",
      "AI-Assisted Learning",
      "Assessment Design",
      "Verifiable Digital Credentials",
      "Educational Technology in India",
    ],
    ...(FOUNDER_SAME_AS.length > 0 ? { sameAs: FOUNDER_SAME_AS } : {}),
  };
}

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ["Veyskill Learning", "Veyskill Education", "Veyskill Bengaluru"],
    slogan: SITE_TAGLINE,
    url: SITE_URL,
    foundingDate: "2026",
    founder: { "@id": `${SITE_URL}/#founder` },
    foundingLocation: {
      "@type": "Place",
      name: SITE_HEADQUARTERS.name,
      address: {
        "@type": "PostalAddress",
        addressLocality: SITE_HEADQUARTERS.locality,
        addressRegion: SITE_HEADQUARTERS.region,
        addressCountry: SITE_HEADQUARTERS.country,
      },
    },
    location: {
      "@type": "Place",
      name: SITE_HEADQUARTERS.name,
      address: {
        "@type": "PostalAddress",
        addressLocality: SITE_HEADQUARTERS.locality,
        addressRegion: SITE_HEADQUARTERS.region,
        addressCountry: SITE_HEADQUARTERS.country,
      },
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: SITE_HEADQUARTERS.locality,
      addressRegion: SITE_HEADQUARTERS.region,
      addressCountry: SITE_HEADQUARTERS.country,
    },
    areaServed: "Worldwide",
    knowsLanguage: ["en", "hi", "kn"],
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/brand/icon-512.png`,
      width: 512,
      height: 512,
      caption: "Veyskill Logo",
    },
    image: BRAND_IMAGES,
    description: `${SITE_DESCRIPTION} Founded in 2026 by Channu Patil (Channabasav) and based in Bengaluru (Bangalore), Karnataka, India.`,
    knowsAbout: [
      "Structured Online Courses",
      "YouTube Playlist to Course Conversion",
      "AI Tutoring & Timestamped Q&A",
      "Automated Educational Content Screening",
      "Server-Graded Module Assessments",
      "College & University Cohort Portals",
      "QR-Verified Learning Certificates",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@veyskill.in",
        url: SITE_URL,
        areaServed: "Worldwide",
        availableLanguage: ["English", "Hindi", "Kannada"],
      },
      {
        "@type": "ContactPoint",
        contactType: "legal and creator rights",
        email: "legal@veyskill.in",
        url: `${SITE_URL}/creators`,
        areaServed: "Worldwide",
        availableLanguage: ["English"],
      },
    ],
    ...(ORG_SAME_AS.length > 0 ? { sameAs: ORG_SAME_AS } : {}),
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
    about: { "@id": `${SITE_URL}/#organization` },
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

export function buildHomeEntityGraphJsonLd() {
  const { "@context": _oc, ...org } = buildOrganizationJsonLd();
  const { "@context": _fc, ...founder } = buildFounderPersonJsonLd();
  const { "@context": _wc, ...website } = buildWebSiteJsonLd();
  void _oc;
  void _fc;
  void _wc;
  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      founder,
      website,
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: `${SITE_NAME} — ${SITE_TAGLINE}`,
        description: SITE_DESCRIPTION,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#organization` },
        mainEntity: { "@id": `${SITE_URL}/#organization` },
        author: { "@id": `${SITE_URL}/#founder` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${SITE_URL}/opengraph-image`,
          width: 1200,
          height: 630,
        },
        inLanguage: "en",
      },
    ],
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
  const safeImageUrl = sanitizeCourseCoverUrl(course);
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
    image: [safeImageUrl, `${SITE_URL}/brand/icon-512.png`],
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
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      category: "Free",
      price: 0,
      priceCurrency: "INR",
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
