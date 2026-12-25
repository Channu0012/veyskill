import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { verifyAndActivateInstitution } from "@/lib/institutionServer";

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: "inst-verify",
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many verification attempts. Please wait a minute." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    let body: {
      verifId?: string;
      otpCode?: string;
      token?: string;
    };
    try {
      body = (await request.json()) as {
        verifId?: string;
        otpCode?: string;
        token?: string;
      };
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid verification payload." },
        { status: 400 }
      );
    }

    const verifId = body.verifId?.trim() || "";
    if (!/^vf_[a-f0-9]{24}$/.test(verifId)) {
      return NextResponse.json(
        { ok: false, error: "Invalid verification reference." },
        { status: 400 }
      );
    }

    const sessionUser = await getServerSessionUser();
    const res = await verifyAndActivateInstitution({
      verifId,
      otpCode: body.otpCode?.trim() || undefined,
      rawToken: body.token?.trim() || undefined,
      sessionUser,
    });

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, code: res.code, error: res.error },
        { status: res.status }
      );
    }

    const dashboardHref =
      res.institution.type === "university"
        ? `/university/${res.institution.institutionId}`
        : `/institution/${res.institution.institutionId}`;

    return NextResponse.json({
      ok: true,
      institution: {
        institutionId: res.institution.institutionId,
        type: res.institution.type,
        name: res.institution.name,
        joinCode: res.institution.joinCode,
        verificationBadge: res.institution.verificationBadge,
        status: res.institution.status,
      },
      dashboardHref,
      requiresSignInForDashboard: res.requiresSignInForDashboard,
    });
  } catch (err) {
    console.error("[veyskill] POST /api/institutions/verify-email failed:", err);
    return NextResponse.json(
      { ok: false, error: "Verification service is temporarily unavailable." },
      { status: 503 }
    );
  }
}
