import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  validateSameOrigin,
} from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { sendVerificationEmail } from "@/lib/emailService";
import {
  createUniversityLinkRequest,
  getInstitutionFresh,
} from "@/lib/institutionServer";
import { isValidEmail } from "@/lib/institutionValidation";

/**
 * Always returns uniform 202 Accepted regardless of whether the target college exists
 * to prevent email/institution enumeration.
 */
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
      { ok: false, error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const uni = await getInstitutionFresh(uniId);
  if (!uni || uni.type !== "university" || uni.status !== "active") {
    return NextResponse.json({ ok: false, error: "University not found." }, { status: 404 });
  }
  if (uni.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the university coordinator can send affiliation invites." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimit({
    bucket: "uni-link-req",
    identifier: `${user.uid}:${getClientIp(request)}`,
    limit: 15,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many link invitations. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const body = (await request.json()) as { collegeEmail?: string };
    const collegeEmail = body.collegeEmail?.trim().toLowerCase() || "";
    if (!isValidEmail(collegeEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid college coordinator email." },
        { status: 400 }
      );
    }

    const { affiliationCode } = await createUniversityLinkRequest({
      university: uni,
      targetEmail: collegeEmail,
    });

    const safeUni = uni.name.replace(/[<>]/g, "");
    const text = [
      `Hello,`,
      ``,
      `${safeUni} has invited your college to link under its Veyskill University Dashboard.`,
      ``,
      `Your one-time affiliation code: ${affiliationCode}`,
      ``,
      `Open your College Dashboard -> "Link to University" and enter this code to accept.`,
      `This code expires in 7 days. If unexpected, ignore this email.`,
    ].join("\n");

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;color:#0b1220;">
        <p style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin:0 0 8px;">Veyskill University Affiliation</p>
        <h1 style="font-size:20px;margin:0 0 12px;">${safeUni} invited your college</h1>
        <p style="font-size:14px;color:#475569;line-height:1.6;">Enter this one-time code inside your College Dashboard to approve the affiliation link. Your courses and students stay under your control.</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;text-align:center;margin:18px 0;">
          <p style="font-size:28px;font-weight:800;letter-spacing:0.2em;color:#0b1220;margin:0;font-family:monospace;">${affiliationCode}</p>
        </div>
        <p style="font-size:12px;color:#64748b;">Expires in 7 days.</p>
      </div>`;

    await sendVerificationEmail({
      to: collegeEmail,
      subject: `Affiliation invite from ${uni.name} on Veyskill`,
      html,
      text,
      hostname: request.nextUrl.hostname,
      purpose: "college-invite",
      otpCode: affiliationCode,
      institutionId: uni.institutionId,
    });

    return NextResponse.json(
      {
        ok: true,
        message:
          "If an eligible college coordinator uses that email, an affiliation code has been dispatched.",
      },
      { status: 202, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid link request payload." },
      { status: 400 }
    );
  }
}
