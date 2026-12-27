import { NextResponse } from "next/server";
import { getServerSessionPayload } from "@/lib/authSession";
import { buildCsvDocument } from "@/lib/csvEscape";
import {
  getInstitutionFresh,
  listInstitutionMembers,
  listUniversityColleges,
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
      { ok: false, error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const uni = await getInstitutionFresh(uniId);
  if (!uni || uni.type !== "university" || uni.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the university coordinator can export rollup reports." },
      { status: 403 }
    );
  }

  const colleges = await listUniversityColleges(uniId);
  const headers = [
    "College Name",
    "City",
    "State",
    "Status",
    "Student Name",
    "Student Email (if shared)",
    "Completed Lessons",
    "Total Assigned Lessons",
    "Progress %",
    "Average Quiz %",
    "Certificates Earned",
  ];

  const rows: Array<Array<string | number>> = [];
  for (const col of colleges) {
    const members = await listInstitutionMembers(col.collegeId, 500);
    const students = members.filter((m) => !m.removed && m.role === "student");
    if (students.length === 0) {
      rows.push([
        col.name,
        col.city,
        col.state,
        col.status,
        "",
        "",
        0,
        0,
        0,
        0,
        0,
      ]);
      continue;
    }
    for (const s of students) {
      rows.push([
        col.name,
        col.city,
        col.state,
        col.status,
        s.name,
        col.shareStudentContactsWithUniversity ? s.email : "",
        s.completedLessonsTotal,
        s.totalLessonsAssigned,
        s.percentComplete,
        s.averageQuizScore,
        s.certificatesCount,
      ]);
    }
  }

  const csv = buildCsvDocument(headers, rows);
  const safeName = uni.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "university";
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="veyskill-${safeName}-rollup.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
