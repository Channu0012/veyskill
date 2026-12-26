import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { absoluteUrl, buildBreadcrumbJsonLd, DEFAULT_OG_IMAGE } from "@/lib/seo";

const DESCRIPTION =
  "Assign structured YouTube learning pathways, track cohort mastery progress, export compliance CSVs, and verify QR/SHA-256 credentials across teams.";

export const metadata: Metadata = {
  title: "Veyskill for Teams & Organizations",
  description: DESCRIPTION,
  alternates: { canonical: "/business" },
  openGraph: {
    type: "website",
    title: "Veyskill for Teams & Organizations | Veyskill",
    description: DESCRIPTION,
    url: absoluteUrl("/business"),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyskill for Teams & Organizations | Veyskill",
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default function BusinessLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Veyskill for Teams", path: "/business" },
        ])}
      />
      {children}
    </>
  );
}
