import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookie Preferences — Veyskill",
  description:
    "Manage essential, analytics, and preference cookie controls across your Veyskill learning sessions.",
};

export default function CookiesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
