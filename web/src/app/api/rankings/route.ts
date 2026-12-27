import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerSessionPayload, validateSameOrigin } from "@/lib/authSession";
import { checkRateLimit, kvGetJson, kvSetJson } from "@/lib/capacityControl";
import {
  invalidateRankingsSnapshot,
  RANKINGS_SNAPSHOT_CACHE_KEY,
  readLocalRankings,
  sortAndComputeStandings,
  writeLocalRanking,
} from "@/lib/ranking";
import { publishLeaderboardPing } from "@/lib/realtimeSync";
import {
  getCloudRanking,
  getCloudUserState,
  listCloudRankings,
  saveCloudRanking,
  saveCloudUserState,
  updateCloudUserStateTx,
} from "@/lib/serverFirestoreRest";
import type { StudentRankingEntry } from "@/lib/types";

function maskPublicUid(uid: string): string {
  const digest = crypto.createHash("sha256").update(uid, "utf8").digest("hex").slice(0, 10);
  return `r_${digest}`;
}

export async function GET(request: NextRequest) {
  const sessionPayload = await getServerSessionPayload();
  const sessionUser = sessionPayload?.user ?? null;
  const hostname = request.nextUrl.hostname;
  const limitParam = Number(request.nextUrl.searchParams.get("limit") || "10");
  const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(10, limitParam)) : 10;

  let cloudRankings = await kvGetJson<StudentRankingEntry[]>(RANKINGS_SNAPSHOT_CACHE_KEY);
  let snapshotCached = Boolean(cloudRankings);
  if (!cloudRankings) {
    cloudRankings = await listCloudRankings();
    snapshotCached = false;
    if (cloudRankings.length > 0) {
      await kvSetJson(RANKINGS_SNAPSHOT_CACHE_KEY, cloudRankings, 30);
    }
  }
  const localRankings = readLocalRankings(hostname);

  const combinedMap = new Map<string, StudentRankingEntry>();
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

  let latestUpdatedAt = "";
  for (const entry of combinedMap.values()) {
    if ((entry.updatedAt || "") > latestUpdatedAt) {
      latestUpdatedAt = entry.updatedAt || "";
    }
  }

  const maskedLeaderboard = standings.leaderboard.slice(0, limit).map((entry) => ({
    ...entry,
    uid: maskPublicUid(entry.uid),
    isCurrentUser: Boolean(sessionUser?.uid && entry.uid === sessionUser.uid),
  }));

  const maskedMyEntry = standings.myEntry
    ? {
        ...standings.myEntry,
        uid: maskPublicUid(standings.myEntry.uid),
        isCurrentUser: true,
      }
    : null;

  return NextResponse.json(
    {
      ok: true,
      totalLearners: standings.totalLearners,
      myRank: standings.myRank,
      myEntry: maskedMyEntry,
      percentile: standings.percentile,
      xpToNextRank: standings.xpToNextRank,
      updatedAt: latestUpdatedAt || new Date().toISOString(),
      cached: snapshotCached,
      leaderboard: maskedLeaderboard,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Cross-origin ranking updates are not permitted." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sessionPayload = await getServerSessionPayload();
  if (!sessionPayload) {
    return NextResponse.json(
      { ok: false, error: "Authentication required to update ranking privacy." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const sessionUser = sessionPayload.user;

  const rl = await checkRateLimit({
    bucket: "rankings-privacy",
    identifier: sessionUser.uid,
    limit: 12,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many privacy updates. Please wait a moment." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  try {
    const body = (await request.json()) as { anonymousRank?: boolean };
    const anonymousRank = Boolean(body.anonymousRank);
    const hostname = request.nextUrl.hostname;
    const nowIso = new Date().toISOString();

    const [currentRank] = await Promise.all([
      getCloudRanking(sessionUser.uid),
    ]);

    if (typeof updateCloudUserStateTx === "function") {
      const txRes = await updateCloudUserStateTx(sessionUser.uid, (fresh) => {
        if (!fresh) return null;
        return {
          ...fresh,
          anonymousRank,
          updatedAt: nowIso,
        };
      });
      if (!txRes.ok && txRes.status === 503) {
        const userState = await getCloudUserState(sessionUser.uid);
        if (userState) {
          await saveCloudUserState({
            ...userState,
            anonymousRank,
            updatedAt: nowIso,
          });
        }
      }
    } else {
      const userState = await getCloudUserState(sessionUser.uid);
      if (userState) {
        await saveCloudUserState({
          ...userState,
          anonymousRank,
          updatedAt: nowIso,
        });
      }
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

    await invalidateRankingsSnapshot();
    await publishLeaderboardPing(true);

    return NextResponse.json(
      { ok: true, anonymousRank },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unable to update ranking visibility preference." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
