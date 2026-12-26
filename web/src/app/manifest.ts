import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Veyskill — Structured Courses From YouTube",
    short_name: "Veyskill",
    description:
      "Turn public YouTube playlists and lectures into structured courses with AI Q&A, graded module checks, daily study streaks, and QR-verified certificates.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    lang: "en",
    dir: "ltr",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/brand/icon-48.png",
        sizes: "48x48",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-96.png",
        sizes: "96x96",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-maskable-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/brand/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Explore Courses",
        short_name: "Explore",
        description: "Browse structured YouTube courses",
        url: "/explore",
        icons: [{ src: "/brand/icon-96.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Create Course",
        short_name: "Create",
        description: "Turn a YouTube playlist into a course",
        url: "/create",
        icons: [{ src: "/brand/icon-96.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Activity Dashboard",
        short_name: "Dashboard",
        description: "Track study streaks and progress",
        url: "/dashboard",
        icons: [{ src: "/brand/icon-96.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Certificates",
        short_name: "Certificates",
        description: "View or verify earned diplomas",
        url: "/certificates",
        icons: [{ src: "/brand/icon-96.png", sizes: "96x96", type: "image/png" }],
      },
    ],
  };
}
