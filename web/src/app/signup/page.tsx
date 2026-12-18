import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/AuthPageClient";

export const metadata: Metadata = {
  title: "Create Account — Veyskill",
  description:
    "Create your Veyskill learner account via Google Cloud or Email to unlock cross-device cloud sync and verified SHA-256 credentials.",
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F9FAFB]" />}>
      <AuthPageClient initialMode="signup" />
    </Suspense>
  );
}
