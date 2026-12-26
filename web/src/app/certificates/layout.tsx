import type { Metadata } from "next";
import { absoluteUrl, DEFAULT_OG_IMAGE } from "@/lib/seo";

const DESCRIPTION =
  "View your earned Veyskill diplomas and verify QR or SHA-256 completion certificates issued after passing graded mastery checks.";

export const metadata: Metadata = {
  title: "Verify & View Learning Certificates",
  description: DESCRIPTION,
  alternates: { canonical: "/certificates" },
  openGraph: {
    title: "Verify & View Learning Certificates | Veyskill",
    description: DESCRIPTION,
    url: absoluteUrl("/certificates"),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Verify & View Learning Certificates | Veyskill",
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default function CertificatesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
