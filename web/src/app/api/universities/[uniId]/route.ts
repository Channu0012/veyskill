import { NextResponse } from "next/server";
import { getServerSessionPayload } from "@/lib/authSession";
import {
  getInstitutionFresh,
  getInstitutionStatsSummary,
  listUniversityColleges,
  syncCollegeMirrorToUniversity,
} from "@/lib/institutionServer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ uniId: string }> }
) {
  const { uniId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Please sign in to view this university hub." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const uni = await getInstitutionFresh(uniId);
  if (!uni || uni.type !== "university") {
    return NextResponse.json(
      { ok: false, error: "University workspace not found." },
      { status: 404 }
    );
  }
  if (uni.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the university coordinator can access this hub." },
      { status: 403 }
    );
  }

  const rawColleges = await listUniversityColleges(uniId);
  // Refresh mirrors stale by > 30s using Redis single-writer lease
  const refreshedColleges = await Promise.all(
    rawColleges.map(async (c) => {
      const ageMs = Date.now() - Date.parse(c.updatedAt || "");
      if (Number.isNaN(ageMs) || ageMs > 30_000) {
        return (await syncCollegeMirrorToUniversity(uniId, c.collegeId)) ?? c;
      }
      return c;
    })
  );

  const shardStats = await getInstitutionStatsSummary(uniId);
  const activeColleges = refreshedColleges.filter((c) => c.status !== "archived");

  const rollupTotalEnrolled = Math.max(
    shardStats.totalEnrolled,
    activeColleges.reduce((sum, c) => sum + (c.totalEnrolled ?? 0), 0)
  );
  const rollupLessonsCompleted = Math.max(
    shardStats.totalLessonsCompleted,
    activeColleges.reduce((sum, c) => sum + (c.totalLessonsCompleted ?? 0), 0)
  );
  const rollupCompletions = Math.max(
    shardStats.courseCompletions,
    activeColleges.reduce((sum, c) => sum + (c.courseCompletions ?? 0), 0)
  );
  const rollupCertificates = Math.max(
    shardStats.certificatesIssued,
    activeColleges.reduce((sum, c) => sum + (c.certificatesIssued ?? 0), 0)
  );
  const scoredColleges = activeColleges.filter((c) => (c.avgPercentComplete ?? 0) > 0);
  const avgPercentComplete =
    scoredColleges.length > 0
      ? Math.round(
          scoredColleges.reduce((sum, c) => sum + (c.avgPercentComplete ?? 0), 0) /
            scoredColleges.length
        )
      : 0;
  const quizColleges = activeColleges.filter((c) => (c.avgQuizScore ?? 0) > 0);
  const avgQuizScore =
    quizColleges.length > 0
      ? Math.round(
          quizColleges.reduce((sum, c) => sum + (c.avgQuizScore ?? 0), 0) /
            quizColleges.length
        )
      : 0;

  return NextResponse.json(
    {
      ok: true,
      university: uni,
      colleges: refreshedColleges.sort((a, b) =>
        (b.totalEnrolled ?? 0) - (a.totalEnrolled ?? 0)
      ),
      stats: {
        totalColleges: activeColleges.length,
        totalEnrolled: rollupTotalEnrolled,
        totalLessonsCompleted: rollupLessonsCompleted,
        courseCompletions: rollupCompletions,
        certificatesIssued: rollupCertificates,
        avgPercentComplete,
        avgQuizScore,
        updatedAt: new Date().toISOString(),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
