import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const privatePaths = [
    "/api/",
    "/account",
    "/dashboard",
    "/login",
    "/signup",
    "/team/",
    "/learn/",
    "/c/",
    "/verify/",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: privatePaths,
      },
      // Explicitly allow live AI search & retrieval crawlers for answer citations
      {
        userAgent: [
          "OAI-SearchBot",
          "ChatGPT-User",
          "Claude-SearchBot",
          "Claude-User",
          "PerplexityBot",
          "Perplexity-User",
          "Applebot",
        ],
        allow: "/",
        disallow: privatePaths,
      },
      // Opt out of foundation model training scrapers while keeping search visibility
      {
        userAgent: ["GPTBot", "ClaudeBot"],
        disallow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
