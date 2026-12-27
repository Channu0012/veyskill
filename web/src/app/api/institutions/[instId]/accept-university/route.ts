import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  findPendingLinkRequestByCode,
  getInstitutionFresh,
  patchDoc,
  patchInstitution,
  syncCollegeMirrorToUniversity,
} from "@/lib/institutionServer";
import { sha256EmailLock, timingSafeHexMatch } from "@/lib/institutionValidation";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ instId: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin affiliation requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { instId } = await context.params;
  const payload = await getServerSessionPayload();
  if (!payload) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const user = payload.user;

  const rl = await checkRateLimit({
    bucket: "inst-accept-uni",
    identifier: `${user.uid}:${getClientIp(request)}`,
    limit: 10,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many affiliation attempts. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const college = await getInstitutionFresh(instId);
  if (!college || college.type !== "college") {
    return NextResponse.json(
      { ok: false, error: "Only standalone colleges can link under a university." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (college.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the college coordinator can accept university affiliation." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (college.parentUniversityId) {
    return NextResponse.json(
      {
        ok: false,
        code: "ALREADY_LINKED_TO_UNIVERSITY",
        error: `This college is already affiliated with ${college.parentUniversityName || "a university"}. Unlink first before joining another.`,
      },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json()) as { affiliationCode?: string };
    const code = body.affiliationCode?.trim().toUpperCase() || "";
    if (!/^UNI-[A-Z0-9]{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid university affiliation code (format: UNI-XXXXXX)." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const reqDoc = await findPendingLinkRequestByCode(code, user.email);
    if (
      !reqDoc ||
      Date.now() > Date.parse(reqDoc.expiresAt) ||
      !timingSafeHexMatch(reqDoc.targetEmailHash, sha256EmailLock(user.email))
    ) {
      return NextResponse.json(
        { ok: false, error: "Invalid, expired, or unauthorized affiliation code." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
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

    return NextResponse.json(
      {
        ok: true,
        parentUniversityId: reqDoc.universityId,
        parentUniversityName: reqDoc.universityName,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not process affiliation request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
