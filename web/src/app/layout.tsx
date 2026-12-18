import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/jetbrains-mono";
import RootClientShell from "@/components/RootClientShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Veyskill — Structured Mastery From Open Video",
  description:
    "Veyskill transforms open YouTube playlists and long-form lectures into structured courses with ambient AI tutoring, auto-advancing chapters, and comprehension verification.",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/brand/veyskill-logo.png", type: "image/png" },
    ],
    shortcut: "/icon.svg",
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
        <RootClientShell>{children}</RootClientShell>
      </body>
    </html>
  );
}
