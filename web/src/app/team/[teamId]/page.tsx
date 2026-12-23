import type { Metadata } from "next";
import { TeamWorkspaceClient } from "@/components/TeamWorkspaceClient";
import { getServerSessionUser } from "@/lib/authSession";
import {
  getCloudTeamPathway,
  listCloudTeamMembers,
} from "@/lib/serverFirestoreRest";
import { resolveTeamCourses, sanitizeTeamForViewer } from "@/lib/teamServer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Team Learning Workspace",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ teamId: string }>;
  searchParams: Promise<{ invite?: string }>;
}

export default async function TeamWorkspacePage({ params, searchParams }: PageProps) {
  const [{ teamId }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getServerSessionUser(),
  ]);
  const decoded = decodeURIComponent(teamId);
  const inviteParam = typeof sp.invite === "string" ? sp.invite : undefined;

  const [rawTeam, rawMembers] = await Promise.all([
    getCloudTeamPathway(decoded),
    listCloudTeamMembers(decoded),
  ]);

  if (!rawTeam || rawTeam.status === "archived") {
    return (
      <TeamWorkspaceClient
        teamId={decoded}
        inviteParam={inviteParam}
        initialData={null}
      />
    );
  }

  const assignedCourses = await resolveTeamCourses(rawTeam.courseSlugs ?? []);
  const sanitized = sanitizeTeamForViewer({
    team: rawTeam,
    rawMembers,
    viewer,
    inviteParam,
    assignedCourses,
  });

  return (
    <TeamWorkspaceClient
      teamId={decoded}
      inviteParam={inviteParam}
      initialData={sanitized}
    />
  );
}
