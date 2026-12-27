import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import {
  buildInstitutionVerificationHtml,
  hasEmailDeliveryConfigured,
  isDevEmailSinkAllowed,
  sendVerificationEmail,
} from "@/lib/emailService";
import {
  buildInstitutionId,
  createInstitutionVerificationRecord,
  deleteInstitutionDraft,
  getEmailLock,
  getInstitutionFresh,
  resolveVerifiedInstitutionCourses,
  saveInstitution,
  syncCollegeMirrorToUniversity,
} from "@/lib/institutionServer";
import {
  evaluateInstitutionDomainPolicy,
  generateJoinCode,
  INSTITUTION_DEFAULT_SEAT_LIMIT,
  validateCourseSelectionCap,
} from "@/lib/institutionValidation";
import type { InstitutionRecord } from "@/lib/types";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uniId: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { uniId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const uni = await getInstitutionFresh(uniId);
  if (!uni || uni.type !== "university" || uni.status !== "active") {
    return NextResponse.json({ ok: false, error: "Active university not found." }, { status: 404 });
  }
  if (uni.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the university coordinator can add constituent colleges." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimit({
    bucket: "uni-add-college",
    identifier: `${user.uid}:${getClientIp(request)}`,
    limit: 10,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many college invitations. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    let body: {
      name?: string;
      officialEmail?: string;
      coordinatorName?: string;
      coordinatorRole?: string;
      city?: string;
      state?: string;
      courseSlugs?: string[];
      requireDomainMatchForStudents?: boolean;
      shareStudentContactsWithUniversity?: boolean;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid college creation payload." },
        { status: 400 }
      );
    }

    const name = body.name?.trim().replace(/\s+/g, " ") || "";
    const officialEmail = body.officialEmail?.trim().toLowerCase() || "";
    const coordinatorName = body.coordinatorName?.trim().replace(/\s+/g, " ") || user.displayName;
    const city = body.city?.trim() || uni.city;
    const state = body.state?.trim() || uni.state;

    if (name.length < 3 || name.length > 120) {
      return NextResponse.json(
        { ok: false, error: "College name must be 3–120 characters." },
        { status: 400 }
      );
    }
    if (isInvalidCertificateName(coordinatorName, officialEmail)) {
      return NextResponse.json(
        { ok: false, error: "Enter the college coordinator's full name." },
        { status: 400 }
      );
    }

    const domainCheck = evaluateInstitutionDomainPolicy({
      type: "college",
      officialEmail,
      institutionName: name,
    });
    if (!domainCheck.ok) {
      return NextResponse.json(
        { ok: false, code: domainCheck.code, error: domainCheck.error },
        { status: 400 }
      );
    }

    const cap = validateCourseSelectionCap(body.courseSlugs);
    if (!cap.ok) {
      return NextResponse.json(
        { ok: false, code: cap.code, error: cap.error },
        { status: 400 }
      );
    }
    const verifiedCourses = await resolveVerifiedInstitutionCourses(cap.slugs);
    if (verifiedCourses.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Select 1–3 active verified courses." },
        { status: 400 }
      );
    }

    const existingLock = await getEmailLock(officialEmail);
    if (existingLock) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_ALREADY_REGISTERED",
          error:
            "That college email already has an active workspace. Use Link Existing College instead.",
        },
        { status: 409 }
      );
    }

    const collegeId = buildInstitutionId("college", name);
    const joinCode = generateJoinCode("VEY");
    const nowIso = new Date().toISOString();

    const college: InstitutionRecord = {
      institutionId: collegeId,
      type: "college",
      name,
      officialEmail,
      officialDomain: domainCheck.domain,
      verificationBadge: domainCheck.verificationBadge,
      coordinatorUid: user.uid,
      coordinatorName,
      coordinatorRole: body.coordinatorRole?.trim() || "College Coordinator",
      city,
      state,
      country: uni.country,
      status: "pending_verification",
      courseSlugs: verifiedCourses.map((c) => c.slug),
      joinCode,
      parentUniversityId: uni.institutionId,
      parentUniversityName: uni.name,
      requireDomainMatchForStudents: Boolean(body.requireDomainMatchForStudents),
      shareStudentContactsWithUniversity: Boolean(body.shareStudentContactsWithUniversity),
      seatLimit: INSTITUTION_DEFAULT_SEAT_LIMIT,
      targetScore: 75,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (!hasEmailDeliveryConfigured() && !isDevEmailSinkAllowed(request.nextUrl.hostname)) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_DELIVERY_UNAVAILABLE",
          error: "Verification email delivery is not active yet. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    const saved = await saveInstitution(college);
    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          code: "STORAGE_UNAVAILABLE",
          error: "Could not save college draft right now. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const rawToken = crypto.randomBytes(24).toString("base64url");
    const verif = await createInstitutionVerificationRecord({
      institutionId: collegeId,
      uid: user.uid,
      officialEmail,
      otpCode,
      rawToken,
    });
    if (!verif) {
      await deleteInstitutionDraft(collegeId);
      return NextResponse.json(
        {
          ok: false,
          code: "STORAGE_UNAVAILABLE",
          error: "Could not initialize college verification right now.",
        },
        { status: 503 }
      );
    }

    const verifyUrl = `${request.nextUrl.origin}/institutions/verify?vid=${encodeURIComponent(
      verif.verifId
    )}&token=${encodeURIComponent(rawToken)}`;
    const { html, text } = buildInstitutionVerificationHtml({
      institutionName: name,
      coordinatorName,
      otpCode,
      verifyUrl,
      institutionTypeLabel: `Affiliated College under ${uni.name}`,
    });

    const emailRes = await sendVerificationEmail({
      to: officialEmail,
      subject: `Verify ${name} under ${uni.name} on Veyskill`,
      html,
      text,
      hostname: request.nextUrl.hostname,
      purpose: "college-invite",
      otpCode,
      verifyUrl,
      institutionId: collegeId,
    });

    if (!emailRes.ok) {
      await deleteInstitutionDraft(collegeId, verif.verifId);
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_DELIVERY_UNAVAILABLE",
          error: "Verification email delivery is temporarily unavailable.",
        },
        { status: 503 }
      );
    }

    await syncCollegeMirrorToUniversity(uni.institutionId, collegeId);

    return NextResponse.json(
      {
        ok: true,
        collegeId,
        verifId: verif.verifId,
        status: "pending_verification",
        emailSent: true,
        deliveryMode: emailRes.mode === "dev-sink" ? "local-dev" : "sent",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[veyskill] POST /api/universities/[uniId]/colleges failed:", err);
    return NextResponse.json(
      { ok: false, error: "Could not create college workspace right now." },
      { status: 503 }
    );
  }
}
