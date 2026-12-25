import { NextResponse } from "next/server";
import {
  getInstitution,
  getJoinCodeDoc,
  resolveVerifiedInstitutionCourses,
  toInstitutionCourseSummary,
} from "@/lib/institutionServer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ joinCode: string }> }
) {
  const { joinCode } = await context.params;
  const codeDoc = await getJoinCodeDoc(joinCode);
  if (!codeDoc || !codeDoc.active) {
    return NextResponse.json(
      { ok: false, error: "This join link is invalid or has been rotated." },
      { status: 404 }
    );
  }

  const inst = await getInstitution(codeDoc.institutionId);
  if (!inst || inst.status !== "active" || inst.joinCode !== codeDoc.joinCode) {
    return NextResponse.json(
      { ok: false, error: "This institution cohort is no longer accepting joins on this link." },
      { status: 404 }
    );
  }

  const courses = await resolveVerifiedInstitutionCourses(inst.courseSlugs);
  return NextResponse.json(
    {
      ok: true,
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
    },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } }
  );
}
