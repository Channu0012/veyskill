import type { Metadata } from "next";
import { DashboardClient } from "@/components/DashboardClient";

export const metadata: Metadata = {
  title: "Activity Dashboard",
  description:
    "Track your daily study streak, 365-day orange consistency heatmap, focus timer minutes, and active courses.",
  robots: { index: false, follow: false },
};

export default function DashboardPage() {
  return <DashboardClient />;
}
