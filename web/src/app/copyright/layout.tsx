import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Copyright & Attribution Policy",
  description:
    "Review Veyskill official YouTube embedding standards, creator attribution policy, and DMCA takedown request process.",
  alternates: { canonical: "/copyright" },
};

export default function CopyrightLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
