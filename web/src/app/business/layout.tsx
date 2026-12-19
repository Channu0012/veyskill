import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Veyskill for Teams & Organizations — Veyskill",
  description:
    "Assign structured YouTube learning pathways, track team mastery progress, and verify SHA-256 credentials across engineering and product cohorts.",
};

export default function BusinessLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
