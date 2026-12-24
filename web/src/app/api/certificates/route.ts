import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  formatCertificateTitle,
  generateShortCodeFromSeed,
  isInvalidCertificateName,
  normalizeCertificateName,
} from "@/lib/certificateFormat";
import {
  getCloudCertificate,
  getCloudCertificateByShortCode,
  getCloudCourseRawStatus,
  saveCloudCertificate,
  saveShortCertMap,
} from "@/lib/serverFirestoreRest";
import type { IssuedCertificate } from "@/lib/types";

export async function GET(request: NextRequest) {
  const certId = request.nextUrl.searchParams.get("certId")?.trim();
  const shortCode = request.nextUrl.searchParams.get("code")?.trim().toUpperCase();

  if (!certId && !shortCode) {
    return NextResponse.json(
      { ok: false, error: "certId or code query parameter is required." },
      { status: 400 }
    );
  }

  const cert = shortCode
    ? await getCloudCertificateByShortCode(shortCode)
    : await getCloudCertificate(certId!);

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

    const cleanCertId = body.certId.trim().toUpperCase();
    if (!/^VEY-20[2-9][0-9]-[A-Z0-9-]{4,36}$/.test(cleanCertId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid credential ID format." },
        { status: 400 }
      );
    }

    const sessionUser = await getServerSessionUser();
    const cleanLearnerName = normalizeCertificateName(body.learnerName);
    if (isInvalidCertificateName(cleanLearnerName, sessionUser?.email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter your real full name for the certificate (not an email address or placeholder).",
        },
        { status: 400 }
      );
    }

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

    const shortCode =
      body.shortCode && /^[A-HJ-NP-Z2-9]{6,8}$/.test(body.shortCode.toUpperCase())
        ? body.shortCode.toUpperCase()
        : generateShortCodeFromSeed(`${cleanCertId}|${body.sha256Hash}`);

    const cleanCertTitle =
      body.certificateTitle?.trim() ||
      formatCertificateTitle(body.courseTitle, {
        slug: body.courseSlug,
        instructor: body.instructor || courseDoc?.instructor,
        categoryLabel: courseDoc?.categoryLabel,
      });

    const issuedAt = body.issuedAt || new Date().toISOString();

    const cert: IssuedCertificate = {
      certId: cleanCertId,
      shortCode,
      sha256Hash: body.sha256Hash,
      courseSlug: body.courseSlug,
      courseTitle: body.courseTitle,
      certificateTitle: cleanCertTitle,
      instructor: body.instructor || courseDoc?.instructor || "YouTube Educator",
      learnerName: cleanLearnerName,
      issuedAt,
      averageScore: Math.max(70, Math.min(100, Math.round(Number(body.averageScore) || 70))),
      totalHours: Math.max(1, Number(body.totalHours) || 1),
      skills: Array.isArray(body.skills) ? body.skills.slice(0, 6) : [],
      verifyPath: `/c/${shortCode}`,
      assessmentMethod:
        body.assessmentMethod === "checkpoints-plus-defense"
          ? "checkpoints-plus-defense"
          : "checkpoints",
      ownerUid: sessionUser?.uid ?? body.ownerUid,
    };

    const [persisted] = await Promise.all([
      saveCloudCertificate(cert),
      saveShortCertMap({
        shortCode,
        certId: cert.certId,
        createdAt: issuedAt,
      }),
    ]);

    return NextResponse.json({ ok: true, persisted, cert });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process certificate ledger write." },
      { status: 400 }
    );
  }
}
