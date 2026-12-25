import type { Metadata } from "next";
import { InstitutionOnboardingClient } from "@/components/InstitutionOnboardingClient";
import type { InstitutionType } from "@/lib/types";

export const metadata: Metadata = {
  title: "Institution Onboarding — Veyskill for Colleges, Universities & Coaching",
  description:
    "Launch a verified College, University, or Coaching Institute workspace on Veyskill with 1–3 structured courses, live progress tracking, and QR-verified certificates.",
};

export default async function InstitutionOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const sp = await searchParams;
  const rawType = (sp.type || "").toLowerCase();
  const initialType: InstitutionType =
    rawType === "university"
      ? "university"
      : rawType === "coaching"
      ? "coaching"
      : "college";
  return <InstitutionOnboardingClient initialType={initialType} />;
}
