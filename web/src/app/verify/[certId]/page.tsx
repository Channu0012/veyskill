import { VerifyCertClient } from "@/components/VerifyCertClient";
import { getCloudCertificate } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ certId: string }>;
}

export default async function VerifyCertificatePage({ params }: PageProps) {
  const { certId } = await params;
  const decoded = decodeURIComponent(certId);
  const initialCert = await getCloudCertificate(decoded);
  return <VerifyCertClient certId={decoded} initialCert={initialCert} />;
}
