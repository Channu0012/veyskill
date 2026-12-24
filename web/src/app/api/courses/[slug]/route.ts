import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getServerSessionUser,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
} from "@/lib/authSession";
import {
  deleteSourceIndex,
  getCloudCourseRawStatus,
  getSourceIndex,
  publishCatalogPing,
  softDeleteCloudCourse,
} from "@/lib/serverFirestoreRest";

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(slug || "").trim().toLowerCase();
    if (!cleanSlug || !/^[a-z0-9_-]{3,120}$/.test(cleanSlug)) {
      return NextResponse.json(
        { ok: false, error: "Invalid course slug." },
        { status: 400 }
      );
    }

    const adminKey = process.env.ADMIN_CLEANUP_KEY?.trim();
    const headerAdminKey = req.headers.get("x-veyskill-admin-key")?.trim();
    const isAdmin =
      Boolean(adminKey && headerAdminKey && timingSafeMatch(adminKey, headerAdminKey));

    const existingResult = await getCloudCourseRawStatus(cleanSlug);
    if (!existingResult.ok) {
      if (existingResult.notFound) {
        return NextResponse.json(
          { ok: false, deletedSlug: cleanSlug, alreadyGone: true, error: "Course not found." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: "Could not verify course ownership right now. Please try again.",
        },
        { status: 503 }
      );
    }
    const existing = existingResult.data;

    if (!isAdmin) {
      const sessionUser = await getServerSessionUser();
      const store = await cookies();
      const rawOwnerKey = store.get(OWNER_KEY_COOKIE_NAME)?.value;
      const hashedOwner = rawOwnerKey ? hashOwnerKey(rawOwnerKey) : null;

      const ownsByUid = Boolean(
        sessionUser?.uid && existing.ownerUid && sessionUser.uid === existing.ownerUid
      );
      const ownsByToken = Boolean(
        hashedOwner && existing.ownerTokenHash && timingSafeMatch(hashedOwner, existing.ownerTokenHash)
      );

      if (!ownsByUid && !ownsByToken) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Only the learner who created this course can remove it from Veyskill.",
          },
          { status: 403 }
        );
      }
    }

    const res = await softDeleteCloudCourse(cleanSlug);
    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not remove course from cloud storage right now.",
        },
        { status: res.status >= 400 ? res.status : 500 }
      );
    }

    // Clear canonical source_index so removed courses can be cleanly re-imported later
    if (existing.sourceKey) {
      const idxRec = await getSourceIndex(existing.sourceKey);
      if (!idxRec || idxRec.slug === cleanSlug) {
        await deleteSourceIndex(existing.sourceKey);
      }
    }
    void publishCatalogPing("deleted", cleanSlug);

    return NextResponse.json({ ok: true, deletedSlug: cleanSlug });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to delete course right now." },
      { status: 500 }
    );
  }
}
