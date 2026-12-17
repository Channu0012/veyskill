import { VerifyCertClient } from "@/components/VerifyCertClient";
import { VERIFIED_DEMO_CERTIFICATES } from "@/data/courses";

interface PageProps {
  params: Promise<{ certId: string }>;
}

export default async function VerifyCertificatePage({ params }: PageProps) {
  const { certId } = await params;
  const decoded = decodeURIComponent(certId);
  const initialCert = VERIFIED_DEMO_CERTIFICATES[decoded] ?? null;
  return <VerifyCertClient certId={decoded} initialCert={initialCert} />;
}
