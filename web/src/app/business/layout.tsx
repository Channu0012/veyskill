import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Veyskill for Teams & Organizations",
  description:
    "Assign structured YouTube learning pathways, track cohort mastery progress, export compliance CSVs, and verify QR/SHA-256 credentials across teams.",
  alternates: { canonical: "/business" },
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
