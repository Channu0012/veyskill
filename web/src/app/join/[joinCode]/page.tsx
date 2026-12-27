import type { Metadata } from "next";
import { JoinInstitutionClient } from "@/components/JoinInstitutionClient";
import {
  getInstitution,
  getJoinCodeDoc,
  resolveVerifiedInstitutionCourses,
  toInstitutionCourseSummary,
} from "@/lib/institutionServer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Join Institutional Cohort — Veyskill",
  description: "Enroll in your college, university, or coaching institute cohort on Veyskill.",
  robots: { index: false, follow: false },
};

export default async function JoinInstitutionPage({
  params,
}: {
  params: Promise<{ joinCode: string }>;
}) {
  const { joinCode } = await params;
  const cleanCode = decodeURIComponent(joinCode).trim().toUpperCase();
  const codeDoc = await getJoinCodeDoc(cleanCode);
  let initialData = null;

  if (codeDoc?.active) {
    const inst = await getInstitution(codeDoc.institutionId);
    if (inst && inst.status === "active" && inst.joinCode === codeDoc.joinCode) {
      const courses = await resolveVerifiedInstitutionCourses(inst.courseSlugs);
      initialData = {
        institution: {
          institutionId: inst.institutionId,
          type: inst.type,
          name: inst.name,
          city: inst.city,
          state: inst.state,
          verificationBadge: inst.verificationBadge,
          officialDomain: inst.requireDomainMatchForStudents ? inst.officialDomain : undefined,
          requireDomainMatchForStudents: inst.requireDomainMatchForStudents,
          parentUniversityName: inst.parentUniversityName,
          joinCode: inst.joinCode,
        },
        courses: courses.map(toInstitutionCourseSummary),
      };
    }
  }

  return <JoinInstitutionClient joinCode={cleanCode} initialData={initialData} />;
}
