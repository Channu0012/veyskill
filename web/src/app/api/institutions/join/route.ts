import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { buildStudentOtpHtml, sendVerificationEmail } from "@/lib/emailService";
import {
  createStudentOtp,
  getInstitution,
  getJoinCodeDoc,
  joinInstitutionAtomic,
  resolveVerifiedInstitutionCourses,
  toInstitutionCourseSummary,
  verifyStudentOtp,
} from "@/lib/institutionServer";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin enrollment requests are not permitted." },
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
          error: "Please sign in or create an account to join this cohort.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const ip = getClientIp(request);
    const [rlUid, rlIp] = await Promise.all([
      checkRateLimit({
        bucket: "inst-join-uid",
        identifier: user.uid,
        limit: 10,
        windowSeconds: 60,
      }),
      checkRateLimit({
        bucket: "inst-join-ip",
        identifier: ip,
        limit: 60,
        windowSeconds: 60,
      }),
    ]);
    if (!rlUid.allowed || !rlIp.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many join requests. Please wait a few seconds." },
        { status: 429, headers: { "Retry-After": "10" } }
      );
    }

    const body = (await request.json()) as {
      joinCode?: string;
      action?: "join" | "send-otp" | "verify-otp";
      otpId?: string;
      otpCode?: string;
    };

    const joinCode = body.joinCode?.trim().toUpperCase() || "";
    if (!joinCode) {
      return NextResponse.json(
        { ok: false, error: "Join code is required." },
        { status: 400 }
      );
    }

    if (body.action === "send-otp") {
      const codeDoc = await getJoinCodeDoc(joinCode);
      const inst = codeDoc?.active ? await getInstitution(codeDoc.institutionId) : null;
      if (!inst || inst.status !== "active") {
        return NextResponse.json(
          { ok: false, error: "Invalid join link." },
          { status: 404 }
        );
      }
      const otpCode = String(crypto.randomInt(100000, 1000000));
      const otpDoc = await createStudentOtp({
        uid: user.uid,
        email: user.email,
        institutionId: inst.institutionId,
        otpCode,
      });
      if (!otpDoc) {
        return NextResponse.json(
          { ok: false, error: "Could not start verification right now. Please try again shortly." },
          { status: 503 }
        );
      }
      const { html, text } = buildStudentOtpHtml({
        institutionName: inst.name,
        otpCode,
      });
      const emailRes = await sendVerificationEmail({
        to: user.email,
        subject: `Verification code for ${inst.name}`,
        html,
        text,
        hostname: request.nextUrl.hostname,
        purpose: "student-email-otp",
        otpCode,
        institutionId: inst.institutionId,
      });
      if (!emailRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not send verification email right now." },
          { status: 503 }
        );
      }
      return NextResponse.json({
        ok: true,
        otpId: otpDoc.otpId,
        sentTo: user.email,
      });
    }

    let emailVerifiedOverride = false;
    if (body.action === "verify-otp") {
      if (!body.otpId || !body.otpCode) {
        return NextResponse.json(
          { ok: false, error: "Enter the 6-digit verification code." },
          { status: 400 }
        );
      }
      const check = await verifyStudentOtp({
        otpId: body.otpId,
        uid: user.uid,
        otpCode: body.otpCode,
      });
      if (!check.ok) {
        return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
      }
      emailVerifiedOverride = true;
    }

    const res = await joinInstitutionAtomic({
      joinCode,
      user,
      emailVerifiedOverride,
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, code: res.code, error: res.error },
        { status: res.status }
      );
    }

    const courses = await resolveVerifiedInstitutionCourses(res.institution.courseSlugs);
    return NextResponse.json(
      {
        ok: true,
        alreadyEnrolled: res.alreadyEnrolled,
        institution: {
          institutionId: res.institution.institutionId,
          type: res.institution.type,
          name: res.institution.name,
          verificationBadge: res.institution.verificationBadge,
          parentUniversityName: res.institution.parentUniversityName,
          dashboardHref: `/institution/${res.institution.institutionId}`,
        },
        courses: courses.map(toInstitutionCourseSummary),
        member: res.member,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[veyskill] POST /api/institutions/join failed:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to complete enrollment right now. Please try again." },
      { status: 503 }
    );
  }
}
