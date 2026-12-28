import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/jetbrains-mono";
import { AuthProvider } from "@/components/AuthProvider";
import { AutonomousCompanionHost } from "@/components/AutonomousCompanionHost";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { FocusGenieDock } from "@/components/FocusGenieDock";
import { NavigationProgressBar } from "@/components/NavigationProgressBar";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import {
  FOUNDER_NAME,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1220" },
  ],
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${SITE_TAGLINE}`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  authors: [{ name: `${FOUNDER_NAME} (Channabasav)`, url: SITE_URL }],
  creator: `${FOUNDER_NAME} (Channabasav)`,
  publisher: SITE_NAME,
  category: "education",
  classification: "Education Platform",
  keywords: [
    "Veyskill",
    "YouTube playlist to course",
    "structured YouTube learning",
    "AI tutor for YouTube lectures",
    "verifiable learning certificates",
    "online course platform",
    "module quizzes",
    "study focus timer",
    "Channu Patil",
    "Channabasav",
    "Veyskill founder",
    "Veyskill Bengaluru",
    "Veyskill Bangalore",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_IN",
    alternateLocale: ["en_US"],
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: ["/opengraph-image"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/brand/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/brand/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: [{ url: "/favicon.ico", type: "image/x-icon" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    founder: "Channu Patil (Channabasav), Bengaluru (Bangalore), Karnataka, India",
    "geo.region": "IN-KA",
    "geo.placename": "Bengaluru, Karnataka, India",
    "DC.creator": "Channu Patil (Channabasav)",
    "DC.publisher": "Veyskill",
    "DC.coverage": "Bengaluru, Karnataka, India; Worldwide",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased bg-white">
      <body className="min-h-full flex flex-col bg-white text-[#0B1220] selection:bg-indigo-100 selection:text-indigo-950">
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
      </body>
    </html>
  );
}
