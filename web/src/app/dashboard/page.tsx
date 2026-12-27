import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/DashboardClient";
import { getServerSessionPayload } from "@/lib/authSession";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Track your daily study streak, 365-day orange consistency heatmap, live rankings, active courses, study buddy, and account settings.",
  robots: { index: false, follow: false },
};

interface DashboardPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await getServerSessionPayload();
  if (!session) {
    const sp = await searchParams;
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(sp)) {
      if (typeof val === "string" && val.length > 0) qs.set(key, val);
    }
    const target = qs.toString() ? `/dashboard?${qs.toString()}` : "/dashboard";
    redirect(`/login?next=${encodeURIComponent(target)}`);
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <DashboardClient />
    </Suspense>
  );
}