import type { Metadata } from "next";
import { InstitutionOnboardingClient } from "@/components/InstitutionOnboardingClient";
import { JsonLd } from "@/components/JsonLd";
import { getInstitutionCourseCatalog } from "@/lib/institutionServer";
import { absoluteUrl, buildBreadcrumbJsonLd, buildFaqJsonLd, SITE_URL } from "@/lib/seo";
import type { InstitutionType } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Institution Onboarding for Colleges, Universities & Coaching",
  description:
    "Launch a verified College, University, or Coaching Institute workspace on Veyskill with 1–3 structured courses, live progress tracking, and QR-verified certificates.",
  alternates: { canonical: "/institutions/onboarding" },
  openGraph: {
    title: "Institution Onboarding for Colleges, Universities & Coaching | Veyskill",
    description:
      "Launch a verified College, University, or Coaching Institute workspace on Veyskill with 1–3 structured courses, live progress tracking, and QR-verified certificates.",
    url: "https://veyskill.in/institutions/onboarding",
  },
};

const ONBOARDING_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE_URL}/institutions/onboarding#webpage`,
    url: absoluteUrl("/institutions/onboarding"),
    name: "Institution Onboarding for Colleges, Universities & Coaching | Veyskill",
    description:
      "Launch a verified College, University, or Coaching Institute workspace on Veyskill with 1–3 structured courses, live progress tracking, and QR-verified certificates.",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    inLanguage: "en",
  },
  buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Veyskill for Teams", path: "/business" },
    { name: "Institution Onboarding", path: "/institutions/onboarding" },
  ]),
  buildFaqJsonLd([
    {
      question: "How quickly can a college or coaching institute launch a Veyskill cohort?",
      answer:
        "Select 1 to 3 verified courses, confirm your coordinator email (instant activation when using your verified sign-in email), and immediately share one student join link.",
    },
    {
      question: "Can universities manage multiple affiliated colleges?",
      answer:
        "Yes. Universities can register once to activate a central hub, add or link constituent colleges, and monitor completion rates, quiz scores, and QR-verified certificates across campuses.",
    },
  ]),
];

export default async function InstitutionOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const [sp, initialCourses] = await Promise.all([
    searchParams,
    getInstitutionCourseCatalog(),
  ]);
  const rawType = (sp.type || "").toLowerCase();
  const initialType: InstitutionType =
    rawType === "university"
      ? "university"
      : rawType === "coaching"
      ? "coaching"
      : "college";
  return (
    <>
      <JsonLd data={ONBOARDING_JSON_LD} />
      <InstitutionOnboardingClient
        initialType={initialType}
        initialCourses={initialCourses}
      />
    </>
  );
}
