import { NextRequest, NextResponse } from "next/server";
import { validateSameOrigin } from "@/lib/authSession";
import {
  checkRateLimit,
  getClientIp,
  recordCoursePresencePing,
} from "@/lib/capacityControl";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin presence requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit({
      bucket: "presence",
      identifier: ip,
      limit: 60,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many presence updates." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = (await request.json()) as {
      courseSlug?: string;
      sessionId?: string;
    };
    const courseSlug = body.courseSlug?.trim() || "";
    const sessionId = body.sessionId?.trim() || "";
    if (!/^[a-zA-Z0-9_-]{2,120}$/.test(courseSlug) || sessionId.length < 4) {
      return NextResponse.json(
        { ok: false, error: "Invalid presence payload." },
        { status: 400 }
      );
    }

    const activeLearners = await recordCoursePresencePing(courseSlug, sessionId);
    return NextResponse.json(
      { ok: true, activeLearners },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
}
