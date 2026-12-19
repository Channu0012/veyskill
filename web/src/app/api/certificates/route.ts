import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  getCloudCertificate,
  getCloudCourseRawStatus,
  saveCloudCertificate,
} from "@/lib/serverFirestoreRest";
import type { IssuedCertificate } from "@/lib/types";

export async function GET(request: NextRequest) {
  const certId = request.nextUrl.searchParams.get("certId")?.trim();
  if (!certId) {
    return NextResponse.json(
      { ok: false, error: "certId query parameter is required." },
      { status: 400 }
    );
  }

  const cert = await getCloudCertificate(certId);
  if (!cert) {
    return NextResponse.json({ ok: false, found: false, cert: null });
  }

  return NextResponse.json({ ok: true, found: true, cert });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<IssuedCertificate>;
    if (
      !body.certId ||
      !body.sha256Hash ||
      !body.courseSlug ||
      !body.courseTitle ||
      !body.learnerName
    ) {
      return NextResponse.json(
        { ok: false, error: "Missing required credential fields." },
        { status: 400 }
      );
    }

    const sessionUser = await getServerSessionUser();
    const courseResult = await getCloudCourseRawStatus(body.courseSlug);
    if (!courseResult.ok && !courseResult.notFound) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not verify course eligibility right now. Please try again.",
        },
        { status: 503 }
      );
    }
    const courseDoc = courseResult.ok ? courseResult.data : null;
    if (
      courseDoc &&
      (courseDoc.status === "deleted" ||
        courseDoc.eduGate?.verdict === "blocked" ||
        courseDoc.certEligible === false)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Certificates can only be issued for active, verified educational courses.",
        },
        { status: 403 }
      );
    }

    const cert: IssuedCertificate = {
      certId: body.certId,
      sha256Hash: body.sha256Hash,
      courseSlug: body.courseSlug,
      courseTitle: body.courseTitle,
      instructor: body.instructor || "YouTube Educator",
      learnerName: body.learnerName,
      issuedAt: body.issuedAt || "2027-01-15T12:00:00.000Z",
      averageScore: Math.max(70, Math.round(Number(body.averageScore) || 70)),
      totalHours: Math.max(1, Number(body.totalHours) || 1),
      skills: Array.isArray(body.skills) ? body.skills.slice(0, 6) : [],
      verifyPath: body.verifyPath || `/verify/${body.certId}`,
      assessmentMethod:
        body.assessmentMethod === "checkpoints-plus-defense"
          ? "checkpoints-plus-defense"
          : "checkpoints",
      ownerUid: sessionUser?.uid ?? body.ownerUid,
    };

    const persisted = await saveCloudCertificate(cert);
    return NextResponse.json({ ok: true, persisted, cert });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process certificate ledger write." },
      { status: 400 }
    );
  }
}
