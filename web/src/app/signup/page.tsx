import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthPageClient } from "@/components/AuthPageClient";

export const metadata: Metadata = {
  title: "Create Account",
  description:
    "Create your Veyskill learner account via Google Cloud or Email to unlock cross-device sync and verified credentials.",
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F9FAFB]" />}>
      <AuthPageClient initialMode="signup" />
    </Suspense>
  );
}
