import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  extractTranscriptKeyConcepts,
  fetchYoutubeTranscript,
  sliceTranscriptForWindow,
} from "@/lib/youtubeTranscript";

export async function GET(request: NextRequest) {
  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "Sign in to access lesson transcripts." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const rl = await checkRateLimit({
    bucket: "yt-transcript",
    identifier: sessionPayload.user.uid || getClientIp(request),
    limit: 30,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many transcript requests. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const videoId = request.nextUrl.searchParams.get("videoId")?.trim() || "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return NextResponse.json(
      { ok: false, error: "Valid 11-character YouTube videoId is required." },
      { status: 400 }
    );
  }

  const rawStart = Number(request.nextUrl.searchParams.get("startSeconds") || "0");
  const rawEnd = request.nextUrl.searchParams.get("endSeconds");
  const startSeconds = Number.isFinite(rawStart) && rawStart >= 0 ? rawStart : 0;
  const endSeconds =
    rawEnd && Number.isFinite(Number(rawEnd)) ? Number(rawEnd) : undefined;

  const fullSegments = await fetchYoutubeTranscript(videoId);
  const segments =
    startSeconds > 0 || endSeconds !== undefined
      ? sliceTranscriptForWindow(fullSegments, startSeconds, endSeconds)
      : fullSegments.slice(0, 40);

  const keyConcepts = extractTranscriptKeyConcepts(segments, "", 6);
  return NextResponse.json({
    ok: true,
    videoId,
    count: segments.length,
    segments,
    keyConcepts,
  });
}
