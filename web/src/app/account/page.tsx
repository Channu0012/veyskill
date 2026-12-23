import type { Metadata } from "next";
import { AccountDashboardClient } from "@/components/AccountDashboardClient";

export const metadata: Metadata = {
  title: "My Learning Hub",
  description:
    "Manage your synced YouTube courses, earned credentials, study streaks, and authentication settings.",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <AccountDashboardClient />;
}
