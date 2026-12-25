import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getServerSessionUser } from "@/lib/authSession";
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
  const { instId } = await params;
  const user = await getServerSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/institution/${instId}`)}`);
  }
  return <InstitutionDashboardClient instId={instId} />;
}
