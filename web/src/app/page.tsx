import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";
import { JsonLd } from "@/components/JsonLd";
import {
  buildFaqJsonLd,
  buildFounderPersonJsonLd,
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  FOUNDER_BIO,
  SITE_DESCRIPTION,
  SITE_URL,
} from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Veyskill — Structured Courses From YouTube",
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    url: SITE_URL,
    title: "Veyskill — Structured Courses From YouTube",
    description: SITE_DESCRIPTION,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Veyskill" }],
  },
};

const HOME_FAQ = [
  {
    question: "What is Veyskill?",
    answer:
      "Veyskill is a structured online learning platform that turns public YouTube playlists, long-form lectures, and multi-creator video batches into organized courses with timestamped AI Q&A, graded module quizzes, daily study streaks, real student rankings, and QR-verified certificates.",
  },
  {
    question: "Who is the founder of Veyskill?",
    answer: FOUNDER_BIO,
  },
  {
    question: "Does Veyskill download or mirror YouTube videos?",
    answer:
      "No. Every video streams directly through YouTube's official privacy-enhanced player so original educators keep their views, ownership, and channel credit.",
  },
  {
    question: "How does Veyskill keep courses educational and certificate-ready?",
    answer:
      "Every submitted playlist or lecture is screened automatically to verify educational structure and subject matter. Movies, songs, memes, podcasts, and entertainment clips are blocked so verifiable certificates represent real learning.",
  },
];

export default async function HomePage() {
  const cloudCourses = await listCloudCourses();
  return (
    <>
      <JsonLd
        data={[
          buildOrganizationJsonLd(),
          buildFounderPersonJsonLd(),
          buildWebSiteJsonLd(),
          buildFaqJsonLd(HOME_FAQ),
        ]}
      />
      <HomeClient initialCloudCourses={cloudCourses} />
    </>
  );
}
