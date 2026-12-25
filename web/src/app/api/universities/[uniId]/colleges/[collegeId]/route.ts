import { NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  getInstitutionFresh,
  unlinkCollegeFromUniversity,
} from "@/lib/institutionServer";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ uniId: string; collegeId: string }> }
) {
  const { uniId, collegeId } = await context.params;
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const [uni, college] = await Promise.all([
    getInstitutionFresh(uniId),
    getInstitutionFresh(collegeId),
  ]);
  if (!uni || !college || college.parentUniversityId !== uniId) {
    return NextResponse.json(
      { ok: false, error: "Affiliated college relationship not found." },
      { status: 404 }
    );
  }

  const allowed =
    uni.coordinatorUid === user.uid || college.coordinatorUid === user.uid;
  if (!allowed) {
    return NextResponse.json(
      { ok: false, error: "Only the university or college coordinator can unlink." },
      { status: 403 }
    );
  }

  await unlinkCollegeFromUniversity(uniId, collegeId);
  return NextResponse.json({ ok: true, unlinked: collegeId });
}
