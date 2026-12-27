import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
} from "@/lib/authSession";
import {
  listCloudCourses,
  sanitizeCourseCoverForClient,
} from "@/lib/serverFirestoreRest";
import type { Course } from "@/lib/types";

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function stripCourseOwnerFields(course: Course): Course {
  const sanitized = sanitizeCourseCoverForClient(course);
  const { ownerTokenHash: _th, ownerUid: _ou, ...rest } = sanitized;
  void _th;
  void _ou;
  return rest;
}

export async function GET(request: NextRequest) {
  const fresh = request.nextUrl.searchParams.get("fresh") === "1";
  const mine = request.nextUrl.searchParams.get("mine") === "1";
  const courses = await listCloudCourses({
    fresh: fresh || mine,
    includeOwnerToken: mine,
  });

  if (mine) {
    const sessionPayload = await getServerSessionPayload();
    const sessionUser = sessionPayload?.user ?? null;
    const store = await cookies();
    const rawOwnerKey = store.get(OWNER_KEY_COOKIE_NAME)?.value;
    const hashedOwner = rawOwnerKey ? hashOwnerKey(rawOwnerKey) : null;

    const myCourses = courses
      .filter((c) => {
        const byUid = Boolean(sessionUser?.uid && c.ownerUid && c.ownerUid === sessionUser.uid);
        const byToken = Boolean(
          hashedOwner && c.ownerTokenHash && timingSafeMatch(hashedOwner, c.ownerTokenHash)
        );
        return byUid || byToken;
      })
      .map(stripCourseOwnerFields);

    return NextResponse.json(
      { ok: true, courses: myCourses },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { ok: true, courses: courses.map(stripCourseOwnerFields) },
    {
      headers: {
        "Cache-Control": fresh
          ? "no-store"
          : "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
