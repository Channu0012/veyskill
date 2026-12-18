import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  getCloudUserState,
  saveCloudUserState,
  type CloudUserState,
} from "@/lib/serverFirestoreRest";
import type { Course, CourseProgress } from "@/lib/types";

export async function GET() {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Google Cloud OAuth session required." },
      { status: 401 }
    );
  }

  const state = await getCloudUserState(user.uid);
  return NextResponse.json({
    ok: true,
    progressMap: state?.progressMap ?? {},
    customCourses: Array.isArray(state?.customCourses) ? state.customCourses : [],
  });
}

export async function POST(request: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Google Cloud OAuth session required." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      progressMap?: Record<string, CourseProgress>;
      customCourses?: Course[];
    };

    const payload: CloudUserState = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      progressMap:
        body.progressMap && typeof body.progressMap === "object" ? body.progressMap : {},
      customCourses: Array.isArray(body.customCourses)
        ? body.customCourses.slice(0, 40)
        : [],
      updatedAt: new Date().toISOString(),
    };

    const persisted = await saveCloudUserState(payload);
    return NextResponse.json({ ok: true, persisted });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to serialize user sync state." },
      { status: 400 }
    );
  }
}
