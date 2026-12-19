import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Creator Attribution Portal — Veyskill",
  description:
    "Partner with Veyskill to manage official channel attribution, structured course links, and creator verification requests.",
};

export default function CreatorsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
