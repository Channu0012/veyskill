import type { Metadata } from "next";
import { VerifyCertClient } from "@/components/VerifyCertClient";
import { getCertificateDisplayTitle } from "@/lib/certificateFormat";
import { getCloudCertificateByShortCode } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const cleanCode = decodeURIComponent(code).trim().toUpperCase();
  const cert = await getCloudCertificateByShortCode(cleanCode);
  if (!cert) {
    return {
      title: "Verify Credential",
      description: "Verify an issued Veyskill course certificate.",
      robots: { index: false, follow: false },
    };
  }
  const title = getCertificateDisplayTitle(cert);
  return {
    title: `${cert.learnerName} — ${title}`,
    description: `Verified Veyskill credential awarded to ${cert.learnerName} for completing ${title} (${cert.averageScore}% mastery score).`,
    robots: { index: false, follow: false },
  };
}

export default async function ShortVerifyCertificatePage({ params }: PageProps) {
  const { code } = await params;
  const cleanCode = decodeURIComponent(code).trim().toUpperCase();
  const cert = await getCloudCertificateByShortCode(cleanCode);
  return (
    <VerifyCertClient
      certId={cert?.certId ?? cleanCode}
      shortCode={cleanCode}
      initialCert={cert}
    />
  );
}
