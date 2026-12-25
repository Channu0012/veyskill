import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  formatCertificateTitle,
  generateShortCodeFromSeed,
  isInvalidCertificateName,
  normalizeCertificateName,
} from "@/lib/certificateFormat";
import { CURATED_COURSES } from "@/data/courses";
import {
  getInstitution,
  listUserEnrollments,
  propagateCourseProgressToInstitutions,
} from "@/lib/institutionServer";
import { progressRepo } from "@/lib/repositories/progressRepo";
import {
  getCloudCertificate,
  getCloudCertificateByShortCode,
  getCloudCourseRawStatus,
  saveCloudCertificate,
  saveShortCertMap,
} from "@/lib/serverFirestoreRest";
import { computeVerifiedCourseStats } from "@/lib/teamServer";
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

  return NextResponse.json(
    { ok: true, found: true, cert },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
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
    if (!sessionUser) {
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_REQUIRED",
          error: "Please sign in to issue and verify a course certificate.",
        },
        { status: 401 }
      );
    }

    const cleanLearnerName = normalizeCertificateName(body.learnerName);
    if (isInvalidCertificateName(cleanLearnerName, sessionUser.email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Please enter your real full name for the certificate (not an email address or placeholder).",
        },
        { status: 400 }
      );
    }

    const curatedCourse = CURATED_COURSES.find((c) => c.slug === body.courseSlug);
    const courseResult = curatedCourse
      ? { ok: true as const, data: curatedCourse, notFound: false as const }
      : await getCloudCourseRawStatus(body.courseSlug);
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

    // Server-side completion & average score verification (blocks client-forged scores/hashes)
    const serverProgress = await progressRepo.getCourseProgress(
      sessionUser.uid,
      body.courseSlug
    );
    let verifiedAverageScore = Math.max(
      70,
      Math.min(100, Math.round(Number(body.averageScore) || 70))
    );
    if (courseDoc) {
      const stats = computeVerifiedCourseStats(courseDoc, serverProgress ?? undefined);
      if (!stats.eligibleForCertificate) {
        return NextResponse.json(
          {
            ok: false,
            code: "COMPLETION_REQUIRED",
            error:
              "Complete all lessons and pass every module assessment at 70% or above before claiming your certificate.",
          },
          { status: 403 }
        );
      }
      verifiedAverageScore = Math.max(70, Math.min(100, stats.averageQuizScore));
    }

    const issuedAt = new Date().toISOString();
    const serverSha256 = crypto
      .createHash("sha256")
      .update(
        `${cleanCertId}|${sessionUser.uid}|${body.courseSlug}|${cleanLearnerName}|${verifiedAverageScore}`,
        "utf8"
      )
      .digest("hex");

    // Preserve certId suffix as shortCode so /c/<code> always resolves directly against certificates/VEY-YYYY-<code>
    const certIdSuffixMatch = cleanCertId.match(/^VEY-20[2-9][0-9]-([A-HJ-NP-Z2-9]{6,8})$/);
    const bodyShortCode =
      body.shortCode && /^[A-HJ-NP-Z2-9]{6,8}$/.test(body.shortCode.trim().toUpperCase())
        ? body.shortCode.trim().toUpperCase()
        : null;
    const shortCode =
      certIdSuffixMatch?.[1] ??
      bodyShortCode ??
      generateShortCodeFromSeed(`${cleanCertId}|${serverSha256}`);

    const cleanCertTitle =
      body.certificateTitle?.trim() ||
      formatCertificateTitle(courseDoc?.title || body.courseTitle, {
        slug: body.courseSlug,
        instructor: courseDoc?.instructor || body.instructor,
        categoryLabel: courseDoc?.categoryLabel,
      });

    // Attach primary institutional affiliation if enrolled in this course
    let institutionMeta: {
      institutionId?: string;
      institutionName?: string;
      universityId?: string;
    } = {};
    const enrollments = (await listUserEnrollments(sessionUser.uid)).filter((e) => !e.removed);
    for (const enr of enrollments) {
      const inst = await getInstitution(enr.institutionId);
      if (inst && inst.status === "active" && inst.courseSlugs.includes(body.courseSlug)) {
        institutionMeta = {
          institutionId: inst.institutionId,
          institutionName: inst.name,
          ...(inst.parentUniversityId ? { universityId: inst.parentUniversityId } : {}),
        };
        break;
      }
    }

    const cert: IssuedCertificate = {
      certId: cleanCertId,
      shortCode,
      sha256Hash: serverSha256,
      courseSlug: body.courseSlug,
      courseTitle: courseDoc?.title || body.courseTitle,
      certificateTitle: cleanCertTitle,
      instructor: courseDoc?.instructor || body.instructor || "YouTube Educator",
      learnerName: cleanLearnerName,
      issuedAt,
      averageScore: verifiedAverageScore,
      totalHours: Math.max(1, Number(courseDoc?.durationHours ?? body.totalHours) || 1),
      skills: Array.isArray(courseDoc?.skills ?? body.skills)
        ? (courseDoc?.skills ?? body.skills ?? []).slice(0, 6)
        : [],
      verifyPath: `/verify/${cleanCertId}`,
      assessmentMethod:
        body.assessmentMethod === "checkpoints-plus-defense"
          ? "checkpoints-plus-defense"
          : "checkpoints",
      ownerUid: sessionUser.uid,
      ...institutionMeta,
    };

    const [savedCert] = await Promise.all([
      saveCloudCertificate(cert),
      saveShortCertMap({
        shortCode,
        certId: cert.certId,
        createdAt: issuedAt,
      }).catch(() => false),
    ]);

    if (serverProgress) {
      await propagateCourseProgressToInstitutions({
        uid: sessionUser.uid,
        courseSlug: body.courseSlug,
        prevProgress: serverProgress,
        nextProgress: serverProgress,
        certIdIssued: cert.certId,
      });
    }

    return NextResponse.json(
      { ok: true, persisted: savedCert, cert },
      { status: savedCert ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process certificate ledger write." },
      { status: 400 }
    );
  }
}
