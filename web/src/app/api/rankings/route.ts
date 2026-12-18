import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/authSession";
import {
  readLocalRankings,
  sortAndComputeStandings,
  writeLocalRanking,
} from "@/lib/ranking";
import {
  getCloudRanking,
  getCloudUserState,
  listCloudRankings,
  saveCloudRanking,
  saveCloudUserState,
} from "@/lib/serverFirestoreRest";

export async function GET(request: NextRequest) {
  const sessionUser = await getServerSessionUser();
  const hostname = request.nextUrl.hostname;
  const limitParam = Number(request.nextUrl.searchParams.get("limit") || "50");
  const limit = Number.isFinite(limitParam) ? Math.max(5, Math.min(100, limitParam)) : 50;

  const cloudRankings = await listCloudRankings();
  const localRankings = readLocalRankings(hostname);

  const combinedMap = new Map<string, (typeof cloudRankings)[number]>();
  for (const item of [...localRankings, ...cloudRankings]) {
    const prev = combinedMap.get(item.uid);
    if (!prev || (item.updatedAt || "") > (prev.updatedAt || "")) {
      combinedMap.set(item.uid, item);
    }
  }

  const standings = sortAndComputeStandings(
    Array.from(combinedMap.values()),
    sessionUser?.uid
  );

  return NextResponse.json({
    ok: true,
    totalLearners: standings.totalLearners,
    myRank: standings.myRank,
    myEntry: standings.myEntry,
    percentile: standings.percentile,
    xpToNextRank: standings.xpToNextRank,
    leaderboard: standings.leaderboard.slice(0, limit),
  });
}

export async function PATCH(request: NextRequest) {
  const sessionUser = await getServerSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: "Authentication required to update ranking privacy." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as { anonymousRank?: boolean };
    const anonymousRank = Boolean(body.anonymousRank);
    const hostname = request.nextUrl.hostname;
    const nowIso = new Date().toISOString();

    const [userState, currentRank] = await Promise.all([
      getCloudUserState(sessionUser.uid),
      getCloudRanking(sessionUser.uid),
    ]);

    if (userState) {
      await saveCloudUserState({
        ...userState,
        anonymousRank,
        updatedAt: nowIso,
      });
    }

    if (currentRank) {
      const updated = {
        ...currentRank,
        anonymousRank,
        updatedAt: nowIso,
      };
      const saved = await saveCloudRanking(updated);
      if (!saved) writeLocalRanking(updated, hostname);
    }

    return NextResponse.json({ ok: true, anonymousRank });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to update ranking visibility preference." },
      { status: 400 }
    );
  }
}
