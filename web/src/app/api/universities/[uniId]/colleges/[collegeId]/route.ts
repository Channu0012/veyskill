import { NextResponse } from "next/server";
import {
  getServerSessionPayload,
  validateSameOrigin,
} from "@/lib/authSession";
import {
  getInstitutionFresh,
  unlinkCollegeFromUniversity,
} from "@/lib/institutionServer";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ uniId: string; collegeId: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { uniId, collegeId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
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
  return NextResponse.json(
    { ok: true, unlinked: collegeId },
    { headers: { "Cache-Control": "no-store" } }
  );
}
