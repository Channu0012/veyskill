import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Veyskill",
  description:
    "Learn how Veyskill handles account sessions, learning progress, local storage preferences, and creator data.",
};

export default function PrivacyLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
