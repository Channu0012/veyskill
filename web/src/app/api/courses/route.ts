import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionUser,
  hashOwnerKey,
  OWNER_KEY_COOKIE_NAME,
} from "@/lib/authSession";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const fresh = request.nextUrl.searchParams.get("fresh") === "1";
  const mine = request.nextUrl.searchParams.get("mine") === "1";
  const courses = await listCloudCourses({
    fresh: fresh || mine,
    includeOwnerToken: mine,
  });

  if (mine) {
    const sessionUser = await getServerSessionUser();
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
      .map((c) => {
        const copy = { ...c };
        delete copy.ownerTokenHash;
        return copy;
      });

    return NextResponse.json(
      { ok: true, courses: myCourses },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { ok: true, courses },
    {
      headers: {
        "Cache-Control": fresh
          ? "no-store"
          : "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
