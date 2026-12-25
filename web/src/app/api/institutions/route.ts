import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { isInvalidCertificateName } from "@/lib/certificateFormat";
import {
  buildInstitutionVerificationHtml,
  sendVerificationEmail,
} from "@/lib/emailService";
import {
  buildInstitutionId,
  createInstitutionVerificationRecord,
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
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      affiliations: [],
    });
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
  try {
    const user = await getServerSessionUser();
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_REQUIRED",
          error: "Please sign in first to register an institution workspace.",
        },
        { status: 401 }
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

    const body = (await request.json()) as OnboardingBody;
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

    const saved = await saveInstitution(record);
    if (!saved) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not save your institution draft right now. Please try again.",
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
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid institutional registration payload." },
      { status: 400 }
    );
  }
}
