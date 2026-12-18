import { NextRequest, NextResponse } from "next/server";
import {
  extractTranscriptKeyConcepts,
  fetchYoutubeTranscript,
  sliceTranscriptForWindow,
} from "@/lib/youtubeTranscript";

export async function GET(request: NextRequest) {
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
