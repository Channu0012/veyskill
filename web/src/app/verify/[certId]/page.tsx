import { VerifyCertClient } from "@/components/VerifyCertClient";
import { VERIFIED_DEMO_CERTIFICATES } from "@/data/courses";
import { getCloudCertificate } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ certId: string }>;
}

export default async function VerifyCertificatePage({ params }: PageProps) {
  const { certId } = await params;
  const decoded = decodeURIComponent(certId);
  const initialCert =
    VERIFIED_DEMO_CERTIFICATES[decoded] ??
    (await getCloudCertificate(decoded)) ??
    null;
  return <VerifyCertClient certId={decoded} initialCert={initialCert} />;
}
