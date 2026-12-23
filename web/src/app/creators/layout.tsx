import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Creator Attribution Portal",
  description:
    "How Veyskill credits every educational YouTube channel through official embeds, a 20% paid team revenue pool, and instant opt-out / DMCA controls.",
  alternates: { canonical: "/creators" },
};

export default function CreatorsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
