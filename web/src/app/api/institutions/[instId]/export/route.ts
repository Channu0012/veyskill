import { NextResponse } from "next/server";
import { getServerSessionPayload } from "@/lib/authSession";
import { buildCsvDocument } from "@/lib/csvEscape";
import { getInstitutionFresh, listInstitutionMembers } from "@/lib/institutionServer";

export async function GET(
  _request: Request,
  context: { params: Promise<{ instId: string }> }
) {
  const { instId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const inst = await getInstitutionFresh(instId);
  if (!inst || inst.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the institution coordinator can export student records." },
      { status: 403 }
    );
  }

  const members = await listInstitutionMembers(instId, 5000);
  const students = members
    .filter((m) => !m.removed && m.role === "student")
    .sort((a, b) => (b.percentComplete ?? 0) - (a.percentComplete ?? 0));

  const headers = [
    "Student Name",
    "Email",
    "Email Verified",
    "Completed Lessons",
    "Total Lessons Assigned",
    "Progress %",
    "Average Quiz Score %",
    "Courses Completed",
    "Certificates Earned",
    "Last Active",
  ];

  const rows = students.map((m) => [
    m.name,
    m.email,
    m.emailVerified ? "Yes" : "No",
    m.completedLessonsTotal,
    m.totalLessonsAssigned,
    m.percentComplete,
    m.averageQuizScore,
    m.completedCoursesCount,
    m.certificatesCount,
    m.lastActiveAt,
  ]);

  const csv = buildCsvDocument(headers, rows);
  const safeName = inst.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "institution";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="veyskill-${safeName}-report.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
