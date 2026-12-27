import { NextRequest, NextResponse } from "next/server";
import {
  getServerSessionPayload,
  validateSameOrigin,
} from "@/lib/authSession";
import {
  getInstitutionFresh,
  getInstitutionStatsSummary,
  listInstitutionMembers,
  patchInstitution,
  recomputeMembersForCourseSwap,
  resolveVerifiedInstitutionCourses,
  rotateInstitutionJoinCode,
  syncCollegeMirrorToUniversity,
  toInstitutionCourseSummary,
} from "@/lib/institutionServer";
import {
  memberDocIdForUid,
  validateCourseSelectionCap,
} from "@/lib/institutionValidation";
import { computeDeduplicatedStandings } from "@/lib/rankingShared";
import type { StudentRankingEntry } from "@/lib/types";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ instId: string }> }
) {
  const { instId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Please sign in to view this dashboard." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const inst = await getInstitutionFresh(instId);
  if (!inst) {
    return NextResponse.json(
      { ok: false, error: "Institution workspace not found." },
      { status: 404 }
    );
  }

  const isCoordinator = inst.coordinatorUid === user.uid;
  const isParentUniAdmin = inst.parentUniversityId
    ? (await getInstitutionFresh(inst.parentUniversityId))?.coordinatorUid === user.uid
    : false;

  if (!isCoordinator && !isParentUniAdmin) {
    // Allow enrolled student read of their own summary only (never expose peer roster/PII)
    const members = await listInstitutionMembers(instId, 500);
    const self = members.find(
      (m) => !m.removed && (m.uid === user.uid || m.memberDocId === memberDocIdForUid(user.uid))
    );
    if (!self) {
      return NextResponse.json(
        { ok: false, error: "You do not have access to this institutional dashboard." },
        { status: 403 }
      );
    }
    const courses = await resolveVerifiedInstitutionCourses(inst.courseSlugs);
    return NextResponse.json(
      {
        ok: true,
        role: "student",
        institution: {
          institutionId: inst.institutionId,
          type: inst.type,
          name: inst.name,
          city: inst.city,
          state: inst.state,
          verificationBadge: inst.verificationBadge,
          parentUniversityId: inst.parentUniversityId,
          parentUniversityName: inst.parentUniversityName,
          courseSlugs: inst.courseSlugs,
          status: inst.status,
        },
        assignedCourses: courses.map(toInstitutionCourseSummary),
        self,
        members: [],
        topLearners: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const page = Math.max(1, Number(request.nextUrl.searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(5, Number(request.nextUrl.searchParams.get("limit") || 25)));
  const search = (request.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const sortParam = (request.nextUrl.searchParams.get("sort") || "progress").toLowerCase();

  const [members, courses] = await Promise.all([
    listInstitutionMembers(instId, 1000),
    resolveVerifiedInstitutionCourses(inst.courseSlugs),
  ]);

  const activeStudents = members.filter((m) => !m.removed && m.role === "student");
  const stats = await getInstitutionStatsSummary(instId, members);

  const filtered = activeStudents
    .filter((m) =>
      search
        ? m.name.toLowerCase().includes(search) ||
          (isCoordinator && m.email.toLowerCase().includes(search))
        : true
    )
    .sort((a, b) => {
      if (sortParam === "quiz") {
        const qDiff = (b.averageQuizScore ?? 0) - (a.averageQuizScore ?? 0);
        if (qDiff !== 0) return qDiff;
      } else if (sortParam === "certs") {
        const cDiff = (b.certificatesCount ?? 0) - (a.certificatesCount ?? 0);
        if (cDiff !== 0) return cDiff;
      }
      const pctDiff = (b.percentComplete ?? 0) - (a.percentComplete ?? 0);
      if (pctDiff !== 0) return pctDiff;
      return (b.averageQuizScore ?? 0) - (a.averageQuizScore ?? 0);
    });

  const totalMatches = filtered.length;
  const start = (page - 1) * pageSize;
  const pageMembers = filtered.slice(start, start + pageSize).map((m) => ({
    ...m,
    email:
      isCoordinator || inst.shareStudentContactsWithUniversity ? m.email : "",
  }));

  // Reuse rankingShared deduplication for Institution Top Learners (no emails exposed)
  const rankingPool: StudentRankingEntry[] = activeStudents.map((m) => ({
    uid: m.uid,
    displayName: m.name,
    photoUrl: m.photoUrl,
    totalXp:
      m.completedLessonsTotal * 25 +
      m.completedCoursesCount * 120 +
      m.certificatesCount * 150,
    completedLessons: m.completedLessonsTotal,
    passedQuizzes: Object.values(m.courseProgress ?? {}).reduce(
      (sum, cp) => sum + (cp?.passedQuizzes ?? 0),
      0
    ),
    defensesPassed: 0,
    certificatesCount: m.certificatesCount,
    currentStreakDays: 0,
    longestStreakDays: 0,
    lastActiveDate: m.lastActiveAt ? m.lastActiveAt.slice(0, 10) : null,
    updatedAt: m.lastActiveAt,
  }));
  const topLearners = computeDeduplicatedStandings(rankingPool).leaderboard.slice(0, 25);

  return NextResponse.json(
    {
      ok: true,
      role: isCoordinator ? "admin" : "university-viewer",
      institution: {
        ...inst,
        joinCode: isCoordinator ? inst.joinCode : "",
      },
      assignedCourses: courses.map(toInstitutionCourseSummary),
      stats,
      members: pageMembers,
      pagination: {
        page,
        pageSize,
        total: totalMatches,
        hasMore: start + pageSize < totalMatches,
      },
      topLearners,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ instId: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { instId } = await context.params;
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const inst = await getInstitutionFresh(instId);
  if (!inst) {
    return NextResponse.json(
      { ok: false, error: "Institution not found." },
      { status: 404 }
    );
  }
  if (inst.coordinatorUid !== user.uid) {
    return NextResponse.json(
      { ok: false, error: "Only the institution coordinator can modify settings." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: "rotate-join-code" | "update";
      courseSlugs?: string[];
      requireDomainMatchForStudents?: boolean;
      shareStudentContactsWithUniversity?: boolean;
      targetScore?: number;
      name?: string;
    };

    if (body.action === "rotate-join-code") {
      const nextCode = await rotateInstitutionJoinCode(instId);
      if (!nextCode) {
        return NextResponse.json(
          { ok: false, error: "Could not rotate join link right now." },
          { status: 500 }
        );
      }
      return NextResponse.json({ ok: true, joinCode: nextCode });
    }

    const updates: Parameters<typeof patchInstitution>[1] = {};
    let recomputedCount = 0;

    if (body.name && body.name.trim().length >= 3 && body.name.trim().length <= 120) {
      updates.name = body.name.trim().replace(/\s+/g, " ");
    }
    if (typeof body.requireDomainMatchForStudents === "boolean") {
      updates.requireDomainMatchForStudents =
        inst.verificationBadge === "domain-verified"
          ? body.requireDomainMatchForStudents
          : false;
    }
    if (typeof body.shareStudentContactsWithUniversity === "boolean") {
      updates.shareStudentContactsWithUniversity =
        body.shareStudentContactsWithUniversity;
    }
    if (typeof body.targetScore === "number") {
      updates.targetScore = Math.max(70, Math.min(100, Math.round(body.targetScore)));
    }

    if (Array.isArray(body.courseSlugs) && inst.type !== "university") {
      const cap = validateCourseSelectionCap(body.courseSlugs);
      if (!cap.ok) {
        return NextResponse.json(
          { ok: false, code: cap.code, error: cap.error },
          { status: 400 }
        );
      }
      const verified = await resolveVerifiedInstitutionCourses(cap.slugs);
      if (verified.length !== cap.slugs.length) {
        return NextResponse.json(
          {
            ok: false,
            error: "One or more selected courses are inactive or ineligible.",
          },
          { status: 400 }
        );
      }
      updates.courseSlugs = verified.map((c) => c.slug);
    }

    const ok = await patchInstitution(instId, updates);
    if (!ok) {
      return NextResponse.json(
        { ok: false, error: "Could not save institutional updates right now." },
        { status: 503 }
      );
    }

    if (updates.courseSlugs) {
      recomputedCount = await recomputeMembersForCourseSwap(
        instId,
        updates.courseSlugs
      );
    }

    if (inst.parentUniversityId) {
      await syncCollegeMirrorToUniversity(inst.parentUniversityId, instId);
    }

    const fresh = await getInstitutionFresh(instId);
    return NextResponse.json(
      {
        ok: true,
        institution: fresh,
        recomputedCount,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid update payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
