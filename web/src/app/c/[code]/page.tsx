import type { Metadata } from "next";
import { VerifyCertClient } from "@/components/VerifyCertClient";
import { VERIFIED_DEMO_CERTIFICATES } from "@/data/courses";
import { getCertificateDisplayTitle, getCertificateShortCode } from "@/lib/certificateFormat";
import { getCloudCertificateByShortCode } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ code: string }>;
}

async function resolveShortCert(rawCode: string) {
  const code = decodeURIComponent(rawCode).trim().toUpperCase();
  const demoHit = Object.values(VERIFIED_DEMO_CERTIFICATES).find(
    (c) => getCertificateShortCode(c) === code
  );
  if (demoHit) return { code, cert: demoHit };
  const cloud = await getCloudCertificateByShortCode(code);
  return { code, cert: cloud };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { code } = await params;
  const { cert } = await resolveShortCert(code);
  if (!cert) {
    return {
      title: "Verify Credential — Veyskill",
      description: "Verify an authentic Veyskill course certificate.",
    };
  }
  const title = getCertificateDisplayTitle(cert);
  return {
    title: `${cert.learnerName} — ${title} | Veyskill Certificate`,
    description: `Verified Veyskill credential awarded to ${cert.learnerName} for completing ${title} (${cert.averageScore}% mastery score).`,
  };
}

export default async function ShortVerifyCertificatePage({ params }: PageProps) {
  const { code } = await params;
  const { code: cleanCode, cert } = await resolveShortCert(code);
  return <VerifyCertClient certId={cert?.certId ?? cleanCode} shortCode={cleanCode} initialCert={cert} />;
}
