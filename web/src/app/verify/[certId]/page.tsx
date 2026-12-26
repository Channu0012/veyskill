import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VerifyCertClient } from "@/components/VerifyCertClient";
import { getCloudCertificate } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify Credential",
  description: "Verify an issued Veyskill course certificate.",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ certId: string }>;
}

export default async function VerifyCertificatePage({ params }: PageProps) {
  const { certId } = await params;
  const decoded = decodeURIComponent(certId).trim();
  if (!decoded || decoded === "[id]" || decoded.includes("[") || decoded.includes("]")) {
    notFound();
  }
  const initialCert = await getCloudCertificate(decoded);
  return <VerifyCertClient certId={decoded} initialCert={initialCert} />;
}
