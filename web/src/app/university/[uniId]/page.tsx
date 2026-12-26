import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerSessionUser } from "@/lib/authSession";
import { getInstitutionCourseCatalog } from "@/lib/institutionServer";
import { UniversityDashboardClient } from "@/components/UniversityDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "University Hub — Veyskill",
  robots: { index: false, follow: false },
};

export default async function UniversityDashboardPage({
  params,
}: {
  params: Promise<{ uniId: string }>;
}) {
  const [{ uniId }, user, initialCourses] = await Promise.all([
    params,
    getServerSessionUser(),
    getInstitutionCourseCatalog(),
  ]);
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/university/${uniId}`)}`);
  }
  return (
    <UniversityDashboardClient
      uniId={uniId}
      initialCourses={initialCourses}
    />
  );
}
