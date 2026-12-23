import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Credentials",
  description:
    "Verify QR and SHA-256 Veyskill course certificates issued after completing every module and passing graded mastery checks.",
  alternates: { canonical: "/certificates" },
};

export default function CertificatesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
