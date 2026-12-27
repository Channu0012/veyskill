import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, getClientIp } from "@/lib/capacityControl";
import {
  getCloudTeamPathway,
  listCloudTeamMembers,
  patchCloudTeamMember,
  patchCloudTeamPathway,
  publishTeamActivityPing,
  saveCloudTeamMember,
} from "@/lib/serverFirestoreRest";
import {
  buildVerifiedMemberProgress,
  generateInviteCode,
  memberDocIdForUid,
  resolveTeamCourses,
  sanitizeTeamForViewer,
  TEAM_MAX_COURSES,
  TEAM_STARTER_SEAT_LIMIT,
} from "@/lib/teamServer";

interface RouteContext {
  params: Promise<{ teamId: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { teamId } = await context.params;
  const cleanId = decodeURIComponent(teamId).trim();
  const inviteParam = request.nextUrl.searchParams.get("invite");

  const [team, rawMembers, payload] = await Promise.all([
    getCloudTeamPathway(cleanId),
    listCloudTeamMembers(cleanId),
    getServerSessionPayload(),
  ]);
  const viewer = payload?.user ?? null;

  if (!team || team.status === "archived") {
    return NextResponse.json(
      { ok: false, found: false, team: null, members: [] },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const assignedCourses = await resolveTeamCourses(team.courseSlugs ?? []);
  const sanitized = sanitizeTeamForViewer({
    team,
    rawMembers,
    viewer,
    inviteParam,
    assignedCourses,
  });

  return NextResponse.json(
    {
      ok: true,
      found: true,
      ...sanitized,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest, context: RouteContext) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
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
          error: "Sign in to join this team pathway and sync verified progress.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rl = await checkRateLimit({
      bucket: "teams-join",
      identifier: `${user.uid}:${getClientIp(request)}`,
      limit: 15,
      windowSeconds: 60,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many team requests. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rl.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const { teamId } = await context.params;
    const cleanId = decodeURIComponent(teamId).trim();
    const body = (await request.json().catch(() => ({}))) as { inviteCode?: string };

    const [team, rawMembers] = await Promise.all([
      getCloudTeamPathway(cleanId),
      listCloudTeamMembers(cleanId),
    ]);

    if (!team || team.status === "archived") {
      return NextResponse.json(
        { ok: false, error: "This team pathway is no longer active." },
        { status: 404 }
      );
    }

    const activeMembers = rawMembers.filter((m) => !m.removed);
    const myMemberId = memberDocIdForUid(user.uid);
    const isOwner = Boolean(team.ownerUid && team.ownerUid === user.uid);
    const existingMember = activeMembers.find(
      (m) => m.uid === user.uid || m.memberId === myMemberId
    );

    if (!isOwner && !existingMember) {
      // Enforce invite code when configured
      if (
        team.inviteCode &&
        (!body.inviteCode ||
          body.inviteCode.trim().toUpperCase() !== team.inviteCode.toUpperCase())
      ) {
        return NextResponse.json(
          {
            ok: false,
            code: "INVITE_REQUIRED",
            error: "A valid team invite link or code is required to join.",
          },
          { status: 403 }
        );
      }

      // Enforce organization email domain lock when configured
      const requiredDomain = team.organizationDomain
        ?.trim()
        .toLowerCase()
        .replace(/^@/, "");
      if (requiredDomain && !user.email.toLowerCase().endsWith(`@${requiredDomain}`)) {
        return NextResponse.json(
          {
            ok: false,
            code: "DOMAIN_MISMATCH",
            error: `This workspace requires a @${requiredDomain} email address.`,
          },
          { status: 403 }
        );
      }

      // Enforce seat limit
      const seatLimit = team.seatLimit ?? TEAM_STARTER_SEAT_LIMIT;
      if (activeMembers.length >= seatLimit) {
        return NextResponse.json(
          {
            ok: false,
            code: "SEAT_LIMIT_REACHED",
            error: `All ${seatLimit} seats in this workspace are filled. Ask your team lead to upgrade.`,
          },
          { status: 409 }
        );
      }
    }

    // Recompute progress deterministically on the server (zero client-spoofed scores!)
    const assignedCourses = await resolveTeamCourses(team.courseSlugs ?? []);
    const verifiedMember = await buildVerifiedMemberProgress(
      user,
      isOwner ? "owner" : "member",
      assignedCourses
    );

    const persisted = await saveCloudTeamMember(cleanId, verifiedMember);
    if (!persisted) {
      return NextResponse.json(
        { ok: false, error: "Could not save verified progress right now." },
        { status: 503 }
      );
    }

    await publishTeamActivityPing(cleanId);
    const updatedMembers = await listCloudTeamMembers(cleanId);
    const sanitized = sanitizeTeamForViewer({
      team,
      rawMembers: updatedMembers,
      viewer: user,
      inviteParam: body.inviteCode ?? team.inviteCode,
      assignedCourses,
    });

    return NextResponse.json(
      {
        ok: true,
        persisted: true,
        member: verifiedMember,
        ...sanitized,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to sync team member progress." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = await getServerSessionPayload();
    const user = payload?.user ?? null;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sign in required." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { teamId } = await context.params;
    const cleanId = decodeURIComponent(teamId).trim();
    const team = await getCloudTeamPathway(cleanId);
    if (!team) {
      return NextResponse.json({ ok: false, error: "Team not found." }, { status: 404 });
    }

    if (!team.ownerUid || team.ownerUid !== user.uid) {
      return NextResponse.json(
        { ok: false, error: "Only the team owner can modify workspace settings." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      teamName?: string;
      organizationDomain?: string;
      targetScore?: number;
      dueDate?: string | null;
      showPeerScores?: boolean;
      rotateInviteCode?: boolean;
      courseSlugs?: string[];
    };

    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (typeof body.teamName === "string" && body.teamName.trim().length >= 2) {
      updates.teamName = body.teamName.trim().slice(0, 100);
    }
    if (typeof body.organizationDomain === "string") {
      const cleaned = body.organizationDomain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^@/, "")
        .split("/")[0];
      if (!cleaned) {
        updates.organizationDomain = "";
      } else if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned)) {
        updates.organizationDomain = cleaned;
      } else {
        return NextResponse.json(
          { ok: false, error: "Invalid organization domain format." },
          { status: 400 }
        );
      }
    }
    if (typeof body.targetScore === "number") {
      updates.targetScore = Math.max(70, Math.min(100, Math.round(body.targetScore)));
    }
    if (body.dueDate === null || body.dueDate === "") {
      updates.dueDate = "";
    } else if (typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)) {
      updates.dueDate = body.dueDate;
    }
    if (typeof body.showPeerScores === "boolean") {
      updates.showPeerScores = body.showPeerScores;
    }
    if (body.rotateInviteCode) {
      updates.inviteCode = generateInviteCode();
    }
    if (Array.isArray(body.courseSlugs)) {
      const resolved = await resolveTeamCourses(body.courseSlugs.slice(0, TEAM_MAX_COURSES));
      if (resolved.length === 0) {
        return NextResponse.json(
          { ok: false, error: "Keep at least one active course assigned." },
          { status: 400 }
        );
      }
      updates.courseSlugs = resolved.map((c) => c.slug);
    }

    const res = await patchCloudTeamPathway(cleanId, updates);
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "Failed to save workspace settings." },
        { status: 503 }
      );
    }

    await publishTeamActivityPing(cleanId);

    const [updatedTeam, rawMembers] = await Promise.all([
      getCloudTeamPathway(cleanId),
      listCloudTeamMembers(cleanId),
    ]);
    if (!updatedTeam) {
      return NextResponse.json({ ok: false, error: "Team reload failed." }, { status: 500 });
    }
    const assignedCourses = await resolveTeamCourses(updatedTeam.courseSlugs ?? []);
    const sanitized = sanitizeTeamForViewer({
      team: updatedTeam,
      rawMembers,
      viewer: user,
      inviteParam: updatedTeam.inviteCode,
      assignedCourses,
    });

    return NextResponse.json(
      { ok: true, ...sanitized },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to update team workspace." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin requests are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = await getServerSessionPayload();
    const user = payload?.user ?? null;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Sign in required." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { teamId } = await context.params;
    const cleanId = decodeURIComponent(teamId).trim();
    const memberId = request.nextUrl.searchParams.get("memberId")?.trim();

    const team = await getCloudTeamPathway(cleanId);
    if (!team) {
      return NextResponse.json({ ok: false, error: "Team not found." }, { status: 404 });
    }

    if (!team.ownerUid || team.ownerUid !== user.uid) {
      return NextResponse.json(
        { ok: false, error: "Only the team owner can remove members or archive this team." },
        { status: 403 }
      );
    }

    if (memberId) {
      if (memberId === memberDocIdForUid(user.uid)) {
        return NextResponse.json(
          { ok: false, error: "You cannot remove the team owner. Archive the team instead." },
          { status: 400 }
        );
      }
      const res = await patchCloudTeamMember(cleanId, memberId, {
        removed: true,
        lastActiveAt: new Date().toISOString(),
      });
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not remove team member right now." },
          { status: 503 }
        );
      }
      await publishTeamActivityPing(cleanId);
      return NextResponse.json(
        { ok: true, removedMemberId: memberId },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = await patchCloudTeamPathway(cleanId, {
      status: "archived",
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "Could not archive team workspace right now." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    await publishTeamActivityPing(cleanId);
    return NextResponse.json(
      { ok: true, archivedTeamId: cleanId },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to process delete request." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
