import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookie Preferences",
  description:
    "Manage essential, analytics, and preference cookie controls across your Veyskill learning sessions.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
