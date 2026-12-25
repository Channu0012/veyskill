import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  findPendingLinkRequestByCode,
  getInstitutionFresh,
  patchDoc,
  patchInstitution,
  syncCollegeMirrorToUniversity,
} from "@/lib/institutionServer";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ instId: string }> }
) {
  const { instId } = await context.params;
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401 }
    );
  }

  const college = await getInstitutionFresh(instId);
  if (!college || college.type !== "college") {
    return NextResponse.json(
      { ok: false, error: "Only standalone colleges can link under a university." },
      { status: 404 }
    );
  }
  if (college.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the college coordinator can accept university affiliation." },
      { status: 403 }
    );
  }
  if (college.parentUniversityId) {
    return NextResponse.json(
      {
        ok: false,
        code: "ALREADY_LINKED_TO_UNIVERSITY",
        error: `This college is already affiliated with ${college.parentUniversityName || "a university"}. Unlink first before joining another.`,
      },
      { status: 409 }
    );
  }

  try {
    const body = (await request.json()) as { affiliationCode?: string };
    const code = body.affiliationCode?.trim().toUpperCase() || "";
    if (!/^UNI-[A-Z0-9]{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid university affiliation code (format: UNI-XXXXXX)." },
        { status: 400 }
      );
    }

    const reqDoc = await findPendingLinkRequestByCode(code);
    if (!reqDoc || Date.now() > Date.parse(reqDoc.expiresAt)) {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired affiliation code." },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    await Promise.all([
      patchInstitution(college.institutionId, {
        parentUniversityId: reqDoc.universityId,
        parentUniversityName: reqDoc.universityName,
      }),
      patchDoc("university_link_requests", reqDoc.requestId, {
        status: "accepted",
        collegeId: college.institutionId,
        respondedAt: nowIso,
      }),
    ]);

    await syncCollegeMirrorToUniversity(reqDoc.universityId, college.institutionId);

    return NextResponse.json({
      ok: true,
      parentUniversityId: reqDoc.universityId,
      parentUniversityName: reqDoc.universityName,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not process affiliation request." },
      { status: 400 }
    );
  }
}
