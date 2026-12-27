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
  activateInstitutionDirectly,
  buildInstitutionId,
  createInstitutionVerificationRecord,
  deleteInstitutionDraft,
  getActiveAffiliationsForUser,
  getEmailLock,
  resolveVerifiedInstitutionCourses,
  saveInstitution,
} from "@/lib/institutionServer";
import {
  evaluateInstitutionDomainPolicy,
  generateJoinCode,
  INSTITUTION_DEFAULT_SEAT_LIMIT,
  validateCourseSelectionCap,
} from "@/lib/institutionValidation";
import type { InstitutionRecord, InstitutionType } from "@/lib/types";

export async function GET(request: NextRequest) {
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      {
        ok: true,
        authenticated: false,
        affiliations: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const mine = request.nextUrl.searchParams.get("mine");
  if (mine !== "1") {
    return NextResponse.json(
      { ok: false, error: "Unsupported query parameter." },
      { status: 400 }
    );
  }

  const affiliations = await getActiveAffiliationsForUser(user);
  return NextResponse.json(
    { ok: true, authenticated: true, affiliations },
    { headers: { "Cache-Control": "no-store" } }
  );
}

interface OnboardingBody {
  type?: InstitutionType;
  name?: string;
  officialEmail?: string;
  coordinatorName?: string;
  coordinatorRole?: string;
  city?: string;
  state?: string;
  country?: string;
  websiteUrl?: string;
  estimatedStudents?: number;
  courseSlugs?: string[];
  requireDomainMatchForStudents?: boolean;
  shareStudentContactsWithUniversity?: boolean;
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = await getServerSessionPayload();
    const user = payload?.user ?? null;
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_REQUIRED",
          error: "Please sign in first to register an institution workspace.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const ip = getClientIp(request);
    const rlIp = await checkRateLimit({
      bucket: "inst-create-ip",
      identifier: ip,
      limit: 5,
      windowSeconds: 60,
    });
    if (!rlIp.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many registration requests. Please wait a minute." },
        { status: 429, headers: { "Retry-After": String(rlIp.retryAfterSeconds) } }
      );
    }

    let body: OnboardingBody;
    try {
      body = (await request.json()) as OnboardingBody;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid institutional registration payload." },
        { status: 400 }
      );
    }
    const type: InstitutionType =
      body.type === "university"
        ? "university"
        : body.type === "coaching"
        ? "coaching"
        : "college";
    const name = body.name?.trim().replace(/\s+/g, " ") || "";
    const officialEmail = body.officialEmail?.trim().toLowerCase() || "";
    const coordinatorName =
      body.coordinatorName?.trim().replace(/\s+/g, " ") || user.displayName || "";
    const coordinatorRole = body.coordinatorRole?.trim().slice(0, 80) || "Coordinator";
    const city = body.city?.trim().slice(0, 80) || "";
    const state = body.state?.trim().slice(0, 80) || "";
    const country = body.country?.trim().slice(0, 80) || "India";
    const rawWebsite = body.websiteUrl?.trim() || "";
    const websiteUrl =
      rawWebsite && /^https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(rawWebsite)
        ? rawWebsite.slice(0, 200)
        : undefined;

    if (name.length < 3 || name.length > 120) {
      return NextResponse.json(
        { ok: false, error: "Institution name must be between 3 and 120 characters." },
        { status: 400 }
      );
    }
    if (isInvalidCertificateName(coordinatorName, officialEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter the coordinator's real full name." },
        { status: 400 }
      );
    }
    if (city.length < 2 || state.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Please provide both city and state." },
        { status: 400 }
      );
    }

    const domainCheck = evaluateInstitutionDomainPolicy({
      type,
      officialEmail,
      institutionName: name,
    });
    if (!domainCheck.ok) {
      return NextResponse.json(
        { ok: false, code: domainCheck.code, error: domainCheck.error },
        { status: 400 }
      );
    }

    const rlEmail = await checkRateLimit({
      bucket: "inst-create-email",
      identifier: officialEmail,
      limit: 3,
      windowSeconds: 3600,
    });
    if (!rlEmail.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many verification emails sent to this address. Try again later.",
        },
        { status: 429, headers: { "Retry-After": String(rlEmail.retryAfterSeconds) } }
      );
    }

    const existingLock = await getEmailLock(officialEmail);
    if (existingLock) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_ALREADY_REGISTERED",
          error:
            "This official email is already linked to an active institution workspace.",
        },
        { status: 409 }
      );
    }

    let finalCourseSlugs: string[] = [];
    if (type !== "university") {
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
          {
            ok: false,
            code: "NO_ELIGIBLE_COURSES",
            error: "Selected courses must be active and verified educational tracks.",
          },
          { status: 400 }
        );
      }
      finalCourseSlugs = verifiedCourses.map((c) => c.slug);
    } else if (Array.isArray(body.courseSlugs) && body.courseSlugs.length > 0) {
      const verified = await resolveVerifiedInstitutionCourses(body.courseSlugs);
      finalCourseSlugs = verified.map((c) => c.slug);
    }

    const institutionId = buildInstitutionId(type, name);
    const joinCode = generateJoinCode(type === "university" ? "UNI" : "VEY");
    const nowIso = new Date().toISOString();

    const record: InstitutionRecord = {
      institutionId,
      type,
      name,
      officialEmail,
      officialDomain: domainCheck.domain,
      verificationBadge: domainCheck.verificationBadge,
      coordinatorUid: user.uid,
      coordinatorName,
      coordinatorRole,
      city,
      state,
      country,
      websiteUrl,
      estimatedStudents:
        typeof body.estimatedStudents === "number" && body.estimatedStudents > 0
          ? Math.min(100_000, Math.round(body.estimatedStudents))
          : undefined,
      status: "pending_verification",
      courseSlugs: finalCourseSlugs,
      joinCode,
      requireDomainMatchForStudents:
        domainCheck.verificationBadge === "domain-verified"
          ? Boolean(body.requireDomainMatchForStudents)
          : false,
      shareStudentContactsWithUniversity: Boolean(
        body.shareStudentContactsWithUniversity
      ),
      seatLimit: INSTITUTION_DEFAULT_SEAT_LIMIT,
      targetScore: 75,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const matchesVerifiedSessionEmail =
      user.emailVerified === true &&
      user.email.trim().toLowerCase() === officialEmail;

    if (matchesVerifiedSessionEmail) {
      const activated = await activateInstitutionDirectly(record);
      if (!activated.ok) {
        return NextResponse.json(
          { ok: false, code: activated.code, error: activated.error },
          { status: activated.status }
        );
      }

      const dashboardHref =
        activated.institution.type === "university"
          ? `/university/${activated.institution.institutionId}`
          : `/institution/${activated.institution.institutionId}`;

      return NextResponse.json({
        ok: true,
        instantActivated: true,
        institutionId: activated.institution.institutionId,
        officialEmail: activated.institution.officialEmail,
        verificationBadge: activated.institution.verificationBadge,
        joinCode: activated.institution.joinCode,
        status: "active",
        dashboardHref,
      });
    }

    if (!hasEmailDeliveryConfigured() && !isDevEmailSinkAllowed(request.nextUrl.hostname)) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_DELIVERY_UNAVAILABLE",
          error:
            "Verification email delivery is not active yet. Sign in with this exact official Google email for instant activation, or try again shortly.",
        },
        { status: 503 }
      );
    }

    const saved = await saveInstitution(record);
    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          code: "STORAGE_UNAVAILABLE",
          error:
            "Institutional workspace storage is temporarily unavailable right now. Please try again in a moment.",
        },
        { status: 503 }
      );
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const rawToken = crypto.randomBytes(24).toString("base64url");
    const verif = await createInstitutionVerificationRecord({
      institutionId,
      uid: user.uid,
      officialEmail,
      otpCode,
      rawToken,
    });
    if (!verif) {
      await deleteInstitutionDraft(institutionId);
      return NextResponse.json(
        {
          ok: false,
          code: "STORAGE_UNAVAILABLE",
          error:
            "Could not initialize verification right now. Please try again in a moment.",
        },
        { status: 503 }
      );
    }

    const origin = request.nextUrl.origin;
    const verifyUrl = `${origin}/institutions/verify?vid=${encodeURIComponent(
      verif.verifId
    )}&token=${encodeURIComponent(rawToken)}`;
    const typeLabel =
      type === "university"
        ? "University"
        : type === "coaching"
        ? "Coaching Institute"
        : "College";
    const { html, text } = buildInstitutionVerificationHtml({
      institutionName: name,
      coordinatorName,
      otpCode,
      verifyUrl,
      institutionTypeLabel: typeLabel,
    });

    const emailRes = await sendVerificationEmail({
      to: officialEmail,
      subject: `Verify ${name} on Veyskill`,
      html,
      text,
      hostname: request.nextUrl.hostname,
      purpose: "institution-verify",
      otpCode,
      verifyUrl,
      institutionId,
    });

    if (!emailRes.ok) {
      await deleteInstitutionDraft(institutionId, verif.verifId);
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_DELIVERY_UNAVAILABLE",
          error:
            "Verification email delivery is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      institutionId,
      verifId: verif.verifId,
      officialEmail,
      verificationBadge: domainCheck.verificationBadge,
      status: "pending_verification",
      expiresAt: verif.expiresAt,
      deliveryMode: emailRes.mode === "dev-sink" ? "local-dev" : "sent",
    });
  } catch (err) {
    console.error("[veyskill] POST /api/institutions failed:", err);
    return NextResponse.json(
      {
        ok: false,
        code: "SERVER_ERROR",
        error: "Could not complete institution registration right now. Please try again.",
      },
      { status: 503 }
    );
  }
}
