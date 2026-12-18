import { TeamWorkspaceClient } from "@/components/TeamWorkspaceClient";
import { getCloudTeamPathway, listCloudTeamMembers } from "@/lib/serverFirestoreRest";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ teamId: string }>;
}

export default async function TeamWorkspacePage({ params }: PageProps) {
  const { teamId } = await params;
  const decoded = decodeURIComponent(teamId);
  const [initialTeam, initialMembers] = await Promise.all([
    getCloudTeamPathway(decoded),
    listCloudTeamMembers(decoded),
  ]);

  return (
    <TeamWorkspaceClient
      teamId={decoded}
      initialTeam={initialTeam}
      initialMembers={initialMembers}
    />
  );
}
