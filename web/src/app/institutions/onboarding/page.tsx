import type { Metadata } from "next";
import { InstitutionOnboardingClient } from "@/components/InstitutionOnboardingClient";
import { getInstitutionCourseCatalog } from "@/lib/institutionServer";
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
    <InstitutionOnboardingClient
      initialType={initialType}
      initialCourses={initialCourses}
    />
  );
}
