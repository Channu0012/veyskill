import { Suspense } from "react";
import type { Metadata } from "next";
import { DashboardClient } from "@/components/DashboardClient";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Track your daily study streak, 365-day orange consistency heatmap, live rankings, active courses, study buddy, and account settings.",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <DashboardClient />
    </Suspense>
  );
}