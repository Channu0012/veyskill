import { NextRequest, NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import { sanitizeCourseCoverUrl } from "@/lib/seo";
import { getCloudCourseCached, getCloudCourseRaw } from "@/lib/serverFirestoreRest";

const DATA_URI_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i;

function sanitizeSlug(raw: string): string | null {
  const clean = decodeURIComponent(raw || "").trim().toLowerCase();
  if (!clean || !/^[a-z0-9_-]{3,120}$/.test(clean)) return null;
  return clean;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = sanitizeSlug(slug);
  if (!cleanSlug) {
    return NextResponse.json({ ok: false, error: "Invalid course slug." }, { status: 400 });
  }

  const curated = CURATED_COURSES.find((c) => c.slug === cleanSlug) ?? null;
  const rawCloud = curated ? null : await getCloudCourseRaw(cleanSlug);
  const course =
    curated ??
    (rawCloud &&
    rawCloud.status !== "deleted" &&
    rawCloud.eduGate?.verdict !== "blocked"
      ? rawCloud
      : await getCloudCourseCached(cleanSlug));

  if (!course || course.status === "deleted" || course.eduGate?.verdict === "blocked") {
    return NextResponse.json({ ok: false, error: "Course not found." }, { status: 404 });
  }

  const rawCover = (course.coverThumbnailUrl || course.thumbnailUrl || "").trim();
  const dataMatch = rawCover.match(DATA_URI_RE);
  if (dataMatch) {
    try {
      const subtype = dataMatch[1].toLowerCase() === "jpg" ? "jpeg" : dataMatch[1].toLowerCase();
      const base64Clean = dataMatch[2].replace(/\s+/g, "");
      const buf = Buffer.from(base64Clean, "base64");
      if (buf.length > 0 && buf.length <= 5 * 1024 * 1024) {
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": `image/${subtype}`,
            "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    } catch {
      // Fall through to safe fallback redirect
    }
  }

  let redirectTarget = sanitizeCourseCoverUrl(course);
  if (
    !redirectTarget ||
    redirectTarget.startsWith("data:") ||
    redirectTarget.includes(`/api/courses/${encodeURIComponent(course.slug)}/cover`)
  ) {
    redirectTarget = course.primaryYoutubeId
      ? `https://i.ytimg.com/vi/${encodeURIComponent(course.primaryYoutubeId)}/hqdefault.jpg`
      : new URL("/brand/icon-512.png", request.nextUrl.origin).toString();
  }

  return NextResponse.redirect(redirectTarget, {
    status: 302,
    headers: {
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
