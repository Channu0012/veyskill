import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerSessionUser } from "@/lib/authSession";
import { getInstitutionCourseCatalog } from "@/lib/institutionServer";
import { InstitutionDashboardClient } from "@/components/InstitutionDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Institution Dashboard — Veyskill",
  robots: { index: false, follow: false },
};

export default async function InstitutionDashboardPage({
  params,
}: {
  params: Promise<{ instId: string }>;
}) {
  const [{ instId }, user, initialCourses] = await Promise.all([
    params,
    getServerSessionUser(),
    getInstitutionCourseCatalog(),
  ]);
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/institution/${instId}`)}`);
  }
  return (
    <InstitutionDashboardClient
      instId={instId}
      initialCourses={initialCourses}
    />
  );
}
