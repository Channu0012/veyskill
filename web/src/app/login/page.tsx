import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/AuthPageClient";

export const metadata: Metadata = {
  title: "Sign In — Veyskill",
  description:
    "Sign in to Veyskill with Google Cloud or Email to sync your structured playlists, study notes, Concept Defenses, and SHA-256 credentials.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F9FAFB]" />}>
      <AuthPageClient initialMode="signin" />
    </Suspense>
  );
}
