import type { MetadataRoute } from "next";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import { absoluteUrl, BRAND_IMAGES } from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 3600;

const SITE_LAST_UPDATED = new Date("2026-12-26T00:00:00.000Z");

function xmlEscape(value: string): string {
  return value
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSitemapImageUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  // Strip expiring signed query strings on YouTube CDN thumbnails (e.g. ?sqp=...&rs=...)
  // so XML stays valid and Googlebot-Image never crawls expired URLs.
  if (/^i\d*\.ytimg\.com$/i.test(parsed.hostname) || /^img\.youtube\.com$/i.test(parsed.hostname)) {
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  }
  return xmlEscape(parsed.toString());
}

function parseRealLastMod(candidate?: string): Date | undefined {
  if (!candidate) return undefined;
  const d = new Date(candidate);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cloudCourses = await listCloudCourses();

  const staticRoutes: {
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
    images?: string[];
  }[] = [
    { path: "/", changeFrequency: "weekly", priority: 1.0, images: BRAND_IMAGES },
    { path: "/about", changeFrequency: "monthly", priority: 0.85 },
    { path: "/explore", changeFrequency: "daily", priority: 0.9 },
    { path: "/create", changeFrequency: "weekly", priority: 0.9 },
    { path: "/creators", changeFrequency: "weekly", priority: 0.8 },
    { path: "/business", changeFrequency: "monthly", priority: 0.8 },
    { path: "/institutions/onboarding", changeFrequency: "monthly", priority: 0.75 },
    { path: "/certificates", changeFrequency: "monthly", priority: 0.7 },
    { path: "/guides", changeFrequency: "weekly", priority: 0.8 },
    {
      path: "/guides/learn-from-youtube-like-coursera",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      path: "/guides/verifiable-learning-certificates",
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      path: "/guides/free-dsa-course-cpp-python-roadmap",
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      path: "/compare/veyskill-vs-youtube-playlists-vs-coursera",
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
    { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
    { path: "/cookies", changeFrequency: "yearly", priority: 0.25 },
    { path: "/copyright", changeFrequency: "yearly", priority: 0.35 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = CATEGORIES.filter((c) => c.id !== "all").map(
    (cat) => ({
      url: absoluteUrl(`/categories/${cat.id}`),
      lastModified: SITE_LAST_UPDATED,
      changeFrequency: "weekly",
      priority: 0.8,
    })
  );

  // Only include curated + active EduGate-approved courses with XML-safe thumbnail URLs
  const seenSlugs = new Set<string>();
  const courseEntries: MetadataRoute.Sitemap = [];

  for (const c of [...CURATED_COURSES, ...cloudCourses]) {
    if (!c?.slug || seenSlugs.has(c.slug)) continue;
    if (c.status === "deleted") continue;
    if (c.eduGate?.verdict === "blocked") continue;
    if (/^(guard-test|qa-test|test-)/i.test(c.slug)) continue;
    seenSlugs.add(c.slug);
    const safeThumb = sanitizeSitemapImageUrl(c.thumbnailUrl);
    const courseLastMod =
      parseRealLastMod(c.eduGate?.checkedAt) ||
      SITE_LAST_UPDATED;
    courseEntries.push({
      url: xmlEscape(absoluteUrl(`/courses/${c.slug}`)),
      lastModified: courseLastMod,
      changeFrequency: "weekly",
      priority: CURATED_COURSES.some((cc) => cc.slug === c.slug) ? 0.85 : 0.75,
      ...(safeThumb ? { images: [safeThumb] } : {}),
    });
  }

  return [
    ...staticRoutes.map((r) => ({
      url: xmlEscape(absoluteUrl(r.path)),
      lastModified: SITE_LAST_UPDATED,
      changeFrequency: r.changeFrequency,
      priority: r.priority,
      ...(r.images
        ? {
            images: r.images
              .map((img) => sanitizeSitemapImageUrl(img))
              .filter((img): img is string => Boolean(img)),
          }
        : {}),
    })),
    ...categoryRoutes,
    ...courseEntries,
  ];
}
