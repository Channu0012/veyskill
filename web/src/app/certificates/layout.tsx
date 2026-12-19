import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify Credentials — Veyskill",
  description:
    "Verify SHA-256 Veyskill course certificates issued after passing mastery quizzes and written defense assessments.",
};

export default function CertificatesLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
