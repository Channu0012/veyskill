import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import { saveQuizFlag } from "@/lib/quizGenerator";

const VALID_REASONS = new Set(["unclear", "wrong-answer", "off-topic", "typo"]);

export async function POST(request: NextRequest) {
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
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const user = await getServerSessionUser();
  const rl = await checkRateLimit({
    bucket: "quiz-flag",
    identifier: user?.uid ?? getClientIp(request),
    limit: 12,
    windowSeconds: 300,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many reports. Please wait a few minutes." },
      { status: 429 }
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
      { status: 400 }
    );
  }

  await saveQuizFlag({
    uid: user?.uid,
    courseSlug,
    moduleId,
    questionId,
    reason,
    note: body.note?.trim(),
  });

  return NextResponse.json({ ok: true });
}
