import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit } from "@/lib/capacityControl";
import {
  formatCertificateTitle,
  generateShortCodeFromSeed,
  isInvalidCertificateName,
  normalizeCertificateName,
} from "@/lib/certificateFormat";
import { CURATED_COURSES } from "@/data/courses";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  getInstitution,
  listUserEnrollments,
  propagateCourseProgressToInstitutions,
} from "@/lib/institutionServer";
import { recordServerActivityAndRanking } from "@/lib/realtimeSync";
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

function stripPrivateCertificateFields(
  cert: IssuedCertificate
): Omit<IssuedCertificate, "ownerUid"> {
  const { ownerUid: _omit, ...publicCert } = cert as IssuedCertificate & {
    ownerTokenHash?: unknown;
  };
  void _omit;
  if ("ownerTokenHash" in publicCert) {
    delete (publicCert as Record<string, unknown>).ownerTokenHash;
  }
  return publicCert;
}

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
    { ok: true, found: true, cert: stripPrivateCertificateFields(cert) },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } }
  );
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin certificate issuance requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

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
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const cleanCertId = body.certId.trim().toUpperCase();
    if (!/^VEY-20[2-9][0-9]-[A-Z0-9-]{4,36}$/.test(cleanCertId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid credential ID format." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const sessionPayload = await getServerSessionPayload();
    if (!sessionPayload) {
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_REQUIRED",
          error: "Please sign in to issue and verify a course certificate.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }
    const sessionUser = sessionPayload.user;

    const rl = await checkRateLimit({
      bucket: "certificates-issue",
      identifier: sessionUser.uid,
      limit: 10,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many certificate requests. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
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
        { status: 400, headers: { "Cache-Control": "no-store" } }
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
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    const courseDoc = courseResult.ok ? courseResult.data : null;
    if (!courseDoc) {
      return NextResponse.json(
        {
          ok: false,
          error: "Course could not be verified on the server for certificate issuance.",
        },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (
      courseDoc.status === "deleted" ||
      courseDoc.eduGate?.verdict === "blocked" ||
      courseDoc.certEligible === false
    ) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Certificates can only be issued for active, verified educational courses.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    // Strictly server-authoritative completion & average score verification
    const serverProgress = await progressRepo.getCourseProgress(
      sessionUser.uid,
      body.courseSlug
    );
    const stats = computeVerifiedCourseStats(courseDoc, serverProgress ?? undefined);
    if (!stats.eligibleForCertificate) {
      return NextResponse.json(
        {
          ok: false,
          code: "COMPLETION_REQUIRED",
          error:
            "Complete all lessons and pass every module assessment at 70% or above before claiming your certificate.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    const verifiedAverageScore = Math.max(70, Math.min(100, stats.averageQuizScore));

    const issuedAt = new Date().toISOString();
    const serverSha256 = crypto
      .createHash("sha256")
      .update(
        `${cleanCertId}|${sessionUser.uid}|${body.courseSlug}|${cleanLearnerName}|${verifiedAverageScore}`,
        "utf8"
      )
      .digest("hex");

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
      formatCertificateTitle(courseDoc.title, {
        slug: body.courseSlug,
        instructor: courseDoc.instructor,
        categoryLabel: courseDoc.categoryLabel,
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
      courseTitle: courseDoc.title,
      certificateTitle: cleanCertTitle,
      instructor: courseDoc.instructor || "YouTube Educator",
      learnerName: cleanLearnerName,
      issuedAt,
      averageScore: verifiedAverageScore,
      totalHours: Math.max(1, Number(courseDoc.durationHours) || 1),
      skills: Array.isArray(courseDoc.skills) ? courseDoc.skills.slice(0, 6) : [],
      verifyPath: `/verify/${cleanCertId}`,
      assessmentMethod:
        body.assessmentMethod === "checkpoints-plus-defense"
          ? "checkpoints-plus-defense"
          : "checkpoints",
      ownerUid: sessionUser.uid,
      ...institutionMeta,
    };

    const db = await getAdminDb();
    let savedCert = false;

    if (db) {
      try {
        const outcome = await db.runTransaction(async (tx) => {
          const certRef = db.collection("certificates").doc(cleanCertId);
          const shortRef = db.collection("short_certs").doc(shortCode);
          const [certSnap, shortSnap] = await Promise.all([
            tx.get(certRef),
            tx.get(shortRef),
          ]);
          if (certSnap.exists) {
            return { ok: false as const, conflict: true };
          }
          if (shortSnap.exists) {
            const existingShort = shortSnap.data() as { certId?: string } | undefined;
            if (existingShort?.certId && existingShort.certId !== cleanCertId) {
              return { ok: false as const, conflict: true };
            }
          }
          tx.create(certRef, cert);
          tx.create(shortRef, {
            shortCode,
            certId: cert.certId,
            createdAt: issuedAt,
          });
          return { ok: true as const, conflict: false };
        });

        if (outcome.conflict) {
          return NextResponse.json(
            { ok: false, error: "This certificate ID has already been issued." },
            { status: 409, headers: { "Cache-Control": "no-store" } }
          );
        }
        savedCert = outcome.ok;
      } catch {
        savedCert = false;
      }
    } else {
      const existing = await getCloudCertificate(cleanCertId);
      if (existing) {
        return NextResponse.json(
          { ok: false, error: "This certificate ID has already been issued." },
          { status: 409, headers: { "Cache-Control": "no-store" } }
        );
      }
      const [certOk] = await Promise.all([
        saveCloudCertificate(cert),
        saveShortCertMap({
          shortCode,
          certId: cert.certId,
          createdAt: issuedAt,
        }).catch(() => false),
      ]);
      savedCert = certOk;
    }

    if (!savedCert) {
      return NextResponse.json(
        { ok: false, error: "Could not save certificate right now. Please try again." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (serverProgress) {
      await propagateCourseProgressToInstitutions({
        uid: sessionUser.uid,
        courseSlug: body.courseSlug,
        prevProgress: serverProgress,
        nextProgress: serverProgress,
        certIdIssued: cert.certId,
      });
    }

    await recordServerActivityAndRanking({
      user: sessionUser,
      hostname: request.nextUrl.hostname,
      activityDelta: 3,
    });

    return NextResponse.json(
      { ok: true, persisted: true, cert: stripPrivateCertificateFields(cert) },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process certificate ledger write." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
