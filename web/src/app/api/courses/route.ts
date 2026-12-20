import { NextResponse } from "next/server";
import { listCloudCourses } from "@/lib/serverFirestoreRest";

export async function GET() {
  const courses = await listCloudCourses();
  return NextResponse.json(
    { ok: true, courses },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
