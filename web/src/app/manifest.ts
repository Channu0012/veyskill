import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Veyskill — Structured Courses From YouTube",
    short_name: "Veyskill",
    description:
      "Turn public YouTube playlists and lectures into structured courses with timestamped AI Q&A, quizzes, daily study streaks, and QR-verified certificates.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#4f46e5",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/brand/veyskill-logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
