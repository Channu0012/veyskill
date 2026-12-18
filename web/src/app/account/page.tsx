import type { Metadata } from "next";
import { AccountDashboardClient } from "@/components/AccountDashboardClient";

export const metadata: Metadata = {
  title: "My Learning Hub — Veyskill",
  description:
    "Manage your synced YouTube courses, earned SHA-256 credentials, and Google Cloud / Email authentication settings.",
};

export default function AccountPage() {
  return <AccountDashboardClient />;
}
