import type { MetadataRoute } from "next";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import { absoluteUrl, BRAND_IMAGES } from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const cloudCourses = await listCloudCourses();

  const staticRoutes: {
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
    images?: string[];
  }[] = [
    { path: "/", changeFrequency: "weekly", priority: 1.0, images: BRAND_IMAGES },
    { path: "/explore", changeFrequency: "daily", priority: 0.9 },
    { path: "/create", changeFrequency: "weekly", priority: 0.9 },
    { path: "/creators", changeFrequency: "weekly", priority: 0.8 },
    { path: "/business", changeFrequency: "monthly", priority: 0.8 },
    { path: "/institutions/onboarding", changeFrequency: "monthly", priority: 0.75 },
    { path: "/institutions/verify", changeFrequency: "monthly", priority: 0.55 },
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
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    })
  );

  // Only include curated + active EduGate-approved courses with rich thumbnail images
  const seenSlugs = new Set<string>();
  const courseEntries: MetadataRoute.Sitemap = [];

  for (const c of [...CURATED_COURSES, ...cloudCourses]) {
    if (!c?.slug || seenSlugs.has(c.slug)) continue;
    if (c.status === "deleted") continue;
    if (c.eduGate?.verdict === "blocked") continue;
    if (/^(guard-test|qa-test|test-)/i.test(c.slug)) continue;
    seenSlugs.add(c.slug);
    courseEntries.push({
      url: absoluteUrl(`/courses/${c.slug}`),
      lastModified: now,
      changeFrequency: "weekly",
      priority: CURATED_COURSES.some((cc) => cc.slug === c.slug) ? 0.85 : 0.75,
      ...(c.thumbnailUrl && /^https:\/\//.test(c.thumbnailUrl)
        ? { images: [c.thumbnailUrl] }
        : {}),
    });
  }

  return [
    ...staticRoutes.map((r) => ({
      url: absoluteUrl(r.path),
      lastModified: now,
      changeFrequency: r.changeFrequency,
      priority: r.priority,
      ...(r.images ? { images: r.images } : {}),
    })),
    ...categoryRoutes,
    ...courseEntries,
  ];
}
