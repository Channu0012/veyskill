import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { CURATED_COURSES } from "@/data/courses";
import { saveCloudTeamMember, saveCloudTeamPathway } from "@/lib/serverFirestoreRest";
import type { TeamMemberProgress, TeamPathway } from "@/lib/types";

interface CreateTeamPayload {
  teamName?: string;
  leadName?: string;
  organizationDomain?: string;
  courseSlugs?: string[];
  targetScore?: number;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as CreateTeamPayload;
    const teamName = body.teamName?.trim() || "";
    const leadName = body.leadName?.trim() || "Engineering Lead";
    const orgDomain = body.organizationDomain?.trim() || "";

    if (teamName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Team name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const requestedSlugs = Array.isArray(body.courseSlugs)
      ? body.courseSlugs.filter((s) => typeof s === "string" && s.trim().length > 0)
      : [];
    const courseSlugs =
      requestedSlugs.length > 0
        ? requestedSlugs.slice(0, 6)
        : [CURATED_COURSES[0].slug, CURATED_COURSES[1].slug];

    const slugPart = teamName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28);
    const shortHash = crypto.randomBytes(3).toString("hex");
    const teamId = `tm-${slugPart || "team"}-${shortHash}`;
    const nowIso = new Date().toISOString();

    const team: TeamPathway = {
      teamId,
      teamName,
      organizationDomain: orgDomain || undefined,
      leadName,
      courseSlugs,
      targetScore: Math.max(70, Math.min(100, Number(body.targetScore) || 80)),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const initialMember: TeamMemberProgress = {
      memberId: `lead_${shortHash}`,
      name: leadName,
      completedSlugs: [],
      averageScore: 0,
      lastActiveAt: nowIso,
    };

    const [teamSaved] = await Promise.all([
      saveCloudTeamPathway(team),
      saveCloudTeamMember(teamId, initialMember),
    ]);

    return NextResponse.json({
      ok: true,
      persisted: teamSaved,
      team,
      initialMember,
      workspaceUrl: `/team/${teamId}`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to publish team workspace." },
      { status: 400 }
    );
  }
}
