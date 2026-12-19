import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Copyright & Attribution Policy — Veyskill",
  description:
    "Review Veyskill YouTube embedding standards, creator attribution policy, and DMCA takedown request process.",
};

export default function CopyrightLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
