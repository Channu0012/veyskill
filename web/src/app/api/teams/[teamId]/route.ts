import { NextRequest, NextResponse } from "next/server";
import {
  getCloudTeamPathway,
  listCloudTeamMembers,
  saveCloudTeamMember,
} from "@/lib/serverFirestoreRest";
import type { TeamMemberProgress } from "@/lib/types";

interface RouteContext {
  params: Promise<{ teamId: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const { teamId } = await context.params;
  const cleanId = decodeURIComponent(teamId).trim();

  const [team, members] = await Promise.all([
    getCloudTeamPathway(cleanId),
    listCloudTeamMembers(cleanId),
  ]);

  if (!team) {
    return NextResponse.json({
      ok: false,
      found: false,
      team: null,
      members: [],
    });
  }

  return NextResponse.json({ ok: true, found: true, team, members });
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { teamId } = await context.params;
    const cleanId = decodeURIComponent(teamId).trim();
    const body = (await request.json()) as Partial<TeamMemberProgress>;
    const name = body.name?.trim() || "";

    if (!name) {
      return NextResponse.json(
        { ok: false, error: "Learner name is required to join or sync progress." },
        { status: 400 }
      );
    }

    const memberId =
      body.memberId?.trim() ||
      `m_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 24)}`;

    const member: TeamMemberProgress = {
      memberId,
      name,
      email: body.email?.trim() || undefined,
      completedSlugs: Array.isArray(body.completedSlugs) ? body.completedSlugs : [],
      averageScore: Math.max(0, Math.min(100, Math.round(Number(body.averageScore) || 0))),
      lastActiveAt: new Date().toISOString(),
    };

    const persisted = await saveCloudTeamMember(cleanId, member);
    const members = await listCloudTeamMembers(cleanId);

    return NextResponse.json({
      ok: true,
      persisted,
      member,
      members: members.length > 0 ? members : [member],
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to sync team member progress." },
      { status: 400 }
    );
  }
}
