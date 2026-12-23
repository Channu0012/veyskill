"use client";

import React, { Suspense } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { NavigationProgressBar } from "@/components/NavigationProgressBar";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { FocusGenieDock } from "@/components/FocusGenieDock";

export function RootClientShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={null}>
        <NavigationProgressBar />
      </Suspense>
      {children}
      <FocusGenieDock />
      <CookieConsentBanner />
    </AuthProvider>
  );
}

export default RootClientShell;
