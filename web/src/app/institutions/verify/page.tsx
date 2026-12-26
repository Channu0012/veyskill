import type { Metadata } from "next";
import { InstitutionVerifyClient } from "@/components/InstitutionVerifyClient";

export const metadata: Metadata = {
  title: "Verify Institution",
  robots: { index: false, follow: false },
};

export default async function InstitutionVerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ vid?: string; token?: string }>;
}) {
  const sp = await searchParams;
  return <InstitutionVerifyClient verifId={sp.vid || ""} token={sp.token || ""} />;
}
