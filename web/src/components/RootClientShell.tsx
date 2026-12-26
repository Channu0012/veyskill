"use client";

import React, { Suspense } from "react";
import { AuthProvider } from "@/components/AuthProvider";
import { NavigationProgressBar } from "@/components/NavigationProgressBar";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { FocusGenieDock } from "@/components/FocusGenieDock";
import { AutonomousCompanionHost } from "@/components/AutonomousCompanionHost";
import { PwaRegistrar } from "@/components/PwaRegistrar";

export function RootClientShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <Suspense fallback={null}>
        <NavigationProgressBar />
      </Suspense>
      {children}
      <AutonomousCompanionHost />
      <FocusGenieDock />
      <CookieConsentBanner />
      <PwaRegistrar />
    </AuthProvider>
  );
}

export default RootClientShell;
