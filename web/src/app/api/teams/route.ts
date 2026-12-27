import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  listCloudTeamMembers,
  listCloudTeamPathways,
  publishTeamActivityPing,
  saveCloudTeamMember,
  saveCloudTeamPathway,
} from "@/lib/serverFirestoreRest";
import {
  buildVerifiedMemberProgress,
  generateInviteCode,
  memberDocIdForUid,
  resolveTeamCourses,
  TEAM_MAX_COURSES,
  TEAM_STARTER_SEAT_LIMIT,
} from "@/lib/teamServer";
import type { TeamPathway } from "@/lib/types";

interface CreateTeamPayload {
  teamName?: string;
  leadName?: string;
  organizationDomain?: string;
  courseSlugs?: string[];
  targetScore?: number;
  dueDate?: string;
  showPeerScores?: boolean;
}

export async function GET() {
  const payload = await getServerSessionPayload();
  const user = payload?.user ?? null;
  if (!user) {
    return NextResponse.json(
      { ok: true, authenticated: false, teams: [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const allTeams = await listCloudTeamPathways();
  const activeTeams = allTeams.filter((t) => t.status !== "archived");
  const myMemberId = memberDocIdForUid(user.uid);

  const enriched = await Promise.all(
    activeTeams.map(async (team) => {
      const isOwner = Boolean(team.ownerUid && team.ownerUid === user.uid);
      const members = await listCloudTeamMembers(team.teamId);
      const activeMembers = members.filter((m) => !m.removed);
      const isMember = activeMembers.some(
        (m) => m.uid === user.uid || m.memberId === myMemberId
      );
      if (!isOwner && !isMember) return null;

      return {
        teamId: team.teamId,
        teamName: team.teamName,
        organizationDomain: team.organizationDomain,
        leadName: team.leadName,
        role: isOwner ? ("owner" as const) : ("member" as const),
        plan: team.plan ?? "starter",
        seatLimit: team.seatLimit ?? TEAM_STARTER_SEAT_LIMIT,
        memberCount: activeMembers.length,
        courseCount: (team.courseSlugs ?? []).length,
        dueDate: team.dueDate,
        inviteCode: isOwner ? team.inviteCode : undefined,
        updatedAt: team.updatedAt,
      };
    })
  );

  const teams = enriched
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));

  return NextResponse.json(
    { ok: true, authenticated: true, teams },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  if (!validateSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin team requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = await getServerSessionPayload();
    const user = payload?.user ?? null;
    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          code: "AUTH_REQUIRED",
          error: "Please sign in to launch and manage a team pathway.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rl = await checkRateLimit({
      bucket: "teams-create",
      identifier: `${user.uid}:${getClientIp(req)}`,
      limit: 6,
      windowSeconds: 300,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many team workspace requests. Please wait a few minutes." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const body = (await req.json()) as CreateTeamPayload;
    const teamName = body.teamName?.trim().slice(0, 100) || "";
    const leadName = (body.leadName?.trim() || user.displayName || "Team Lead").slice(0, 100);
    const rawDomain = (body.organizationDomain ?? "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^@/, "")
      .split("/")[0];

    if (teamName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Team name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (rawDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(rawDomain)) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid company domain (for example, acme.dev)." },
        { status: 400 }
      );
    }

    // Enforce Starter Cohort cap: 1 active unpaid starter pathway per account
    const existingTeams = await listCloudTeamPathways();
    const activeOwnedStarter = existingTeams.filter(
      (t) =>
        t.ownerUid === user.uid &&
        t.status !== "archived" &&
        (t.plan ?? "starter") === "starter"
    );
    if (activeOwnedStarter.length >= 1) {
      return NextResponse.json(
        {
          ok: false,
          code: "STARTER_LIMIT_REACHED",
          existingTeamId: activeOwnedStarter[0].teamId,
          error:
            "Starter accounts include 1 active 5-seat pathway. Archive your current pathway or request a Teams Pro quote for unlimited cohorts.",
        },
        { status: 409 }
      );
    }

    const requestedSlugs = Array.isArray(body.courseSlugs)
      ? body.courseSlugs.filter((s) => typeof s === "string" && s.trim().length > 0)
      : [];

    if (requestedSlugs.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Select at least one verified course for this pathway." },
        { status: 400 }
      );
    }

    const resolvedCourses = await resolveTeamCourses(requestedSlugs.slice(0, TEAM_MAX_COURSES));
    if (resolvedCourses.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "None of the selected courses are currently active and eligible.",
        },
        { status: 400 }
      );
    }

    const dueDate =
      body.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate.trim())
        ? body.dueDate.trim()
        : undefined;

    const slugPart = teamName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);
    const shortHash = crypto.randomBytes(3).toString("hex");
    const teamId = `tm-${slugPart || "team"}-${shortHash}`;
    const inviteCode = generateInviteCode();
    const nowIso = new Date().toISOString();

    const team: TeamPathway = {
      teamId,
      teamName,
      organizationDomain: rawDomain || undefined,
      leadName,
      ownerUid: user.uid,
      inviteCode,
      plan: "starter",
      seatLimit: TEAM_STARTER_SEAT_LIMIT,
      dueDate,
      showPeerScores: Boolean(body.showPeerScores),
      status: "active",
      courseSlugs: resolvedCourses.map((c) => c.slug),
      targetScore: Math.max(70, Math.min(100, Math.round(Number(body.targetScore) || 80))),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ownerMember = await buildVerifiedMemberProgress(user, "owner", resolvedCourses);

    const [teamSaved] = await Promise.all([
      saveCloudTeamPathway(team),
      saveCloudTeamMember(teamId, ownerMember),
    ]);

    if (!teamSaved) {
      return NextResponse.json(
        { ok: false, error: "Could not persist team workspace right now. Please try again." },
        { status: 503 }
      );
    }

    await publishTeamActivityPing(teamId);

    return NextResponse.json(
      {
        ok: true,
        persisted: true,
        team,
        initialMember: ownerMember,
        workspaceUrl: `/team/${teamId}?invite=${encodeURIComponent(inviteCode)}`,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to publish team workspace." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
