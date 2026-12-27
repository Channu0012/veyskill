import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { saveQuizFlag } from "@/lib/quizGenerator";

const VALID_REASONS = new Set(["unclear", "wrong-answer", "off-topic", "typo"]);

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: {
    courseSlug?: string;
    moduleId?: string;
    questionId?: string;
    reason?: string;
    note?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  const user = sessionPayload?.user ?? null;
  const rl = await checkRateLimit({
    bucket: "quiz-flag",
    identifier: user?.uid ?? getClientIp(request),
    limit: 12,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many reports. Please wait a few minutes." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const courseSlug = body.courseSlug?.trim() || "";
  const moduleId = body.moduleId?.trim() || "";
  const questionId = body.questionId?.trim() || "";
  const reason = (body.reason?.trim() || "") as
    | "unclear"
    | "wrong-answer"
    | "off-topic"
    | "typo";

  if (!courseSlug || !moduleId || !questionId || !VALID_REASONS.has(reason)) {
    return NextResponse.json(
      { ok: false, error: "Missing required report details." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const saved = await saveQuizFlag({
    uid: user?.uid,
    courseSlug,
    moduleId,
    questionId,
    reason,
    note: body.note?.trim(),
  });

  if (!saved) {
    return NextResponse.json(
      { ok: false, error: "Could not save your question report right now. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
