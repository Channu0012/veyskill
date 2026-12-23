import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/AuthPageClient";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to Veyskill with Google Cloud or Email to sync your structured playlists, study notes, and verified credentials.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F9FAFB]" />}>
      <AuthPageClient initialMode="signin" />
    </Suspense>
  );
}
