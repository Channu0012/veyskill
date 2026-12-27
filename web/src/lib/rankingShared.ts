import type { StudentRankingEntry } from "@/lib/types";

export interface PublicRankedLearner extends StudentRankingEntry {
  rank: number;
  publicName: string;
  isCurrentUser?: boolean;
}

const PLACEHOLDER_NAMES = new Set([
  "learner",
  "user",
  "guest",
  "student",
  "anonymous",
  "unknown",
  "unnamed",
  "test",
  "admin",
  "member",
  "demo",
  "n/a",
  "na",
]);

export function normalizeRankingNameKey(rawName: string): string {
  return rawName.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isValidLeaderboardDisplayName(rawName: string | undefined | null): boolean {
  if (!rawName || typeof rawName !== "string") return false;
  const trimmed = rawName.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2) return false;
  if (trimmed.includes("@")) return false;
  // Must contain at least one letter (Unicode-safe)
  if (!/\p{L}/u.test(trimmed)) return false;
  const key = trimmed.toLowerCase();
  if (PLACEHOLDER_NAMES.has(key)) return false;
  if (/^learner\s*#?[a-z0-9]{3,}$/i.test(trimmed)) return false;
  return true;
}

export function formatPublicRankName(entry: {
  uid: string;
  displayName: string;
  anonymousRank?: boolean;
}): string {
  if (entry.anonymousRank) {
    return `Learner #${entry.uid.slice(-4).toUpperCase()}`;
  }
  return entry.displayName.trim().replace(/\s+/g, " ");
}

function compareEntries(a: StudentRankingEntry, b: StudentRankingEntry): number {
  if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
  if (b.currentStreakDays !== a.currentStreakDays) {
    return b.currentStreakDays - a.currentStreakDays;
  }
  if (b.completedLessons !== a.completedLessons) {
    return b.completedLessons - a.completedLessons;
  }
  const timeCmp = (b.updatedAt || "").localeCompare(a.updatedAt || "");
  if (timeCmp !== 0) return timeCmp;
  return a.uid.localeCompare(b.uid);
}

/**
 * Computes deduplicated, named-only public standings (strictly one row per real person)
 * while preserving the signed-in user's personal rank metrics.
 */
export function computeDeduplicatedStandings(
  rawEntries: StudentRankingEntry[],
  currentUid?: string
): {
  leaderboard: PublicRankedLearner[];
  totalLearners: number;
  myRank: number | null;
  myEntry: PublicRankedLearner | null;
  percentile: number | null;
  xpToNextRank: number | null;
} {
  // 1. Deduplicate by UID (keep newest update, or higher XP on tie)
  const byUid = new Map<string, StudentRankingEntry>();
  for (const item of rawEntries) {
    if (!item?.uid) continue;
    const prev = byUid.get(item.uid);
    if (
      !prev ||
      (item.updatedAt || "") > (prev.updatedAt || "") ||
      ((item.updatedAt || "") === (prev.updatedAt || "") && item.totalXp > prev.totalXp)
    ) {
      byUid.set(item.uid, item);
    }
  }

  const allSorted = Array.from(byUid.values()).sort(compareEntries);

  // 2. Build public leaderboard: named-only, non-anonymous, deduplicated by normalized name
  const seenNames = new Set<string>();
  const publicRows: PublicRankedLearner[] = [];
  for (const entry of allSorted) {
    if (entry.anonymousRank) continue;
    if (!isValidLeaderboardDisplayName(entry.displayName)) continue;
    const nameKey = normalizeRankingNameKey(entry.displayName);
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);
    publicRows.push({
      ...entry,
      displayName: entry.displayName.trim().replace(/\s+/g, " "),
      photoUrl: entry.photoUrl,
      publicName: formatPublicRankName(entry),
      rank: publicRows.length + 1,
    });
  }

  const totalLearners = publicRows.length;

  // 3. Resolve signed-in user's rank (even if hidden or merged under same name)
  let myEntry: PublicRankedLearner | null = null;
  if (currentUid) {
    const publicHit = publicRows.find((r) => r.uid === currentUid);
    if (publicHit) {
      myEntry = publicHit;
    } else {
      const rawMe = byUid.get(currentUid);
      if (rawMe) {
        // Fallback: if merged by identical name, share that person's public rank
        const sameNameHit =
          !rawMe.anonymousRank && isValidLeaderboardDisplayName(rawMe.displayName)
            ? publicRows.find(
                (r) =>
                  normalizeRankingNameKey(r.displayName) ===
                  normalizeRankingNameKey(rawMe.displayName)
              )
            : undefined;
        if (sameNameHit) {
          myEntry = { ...sameNameHit, uid: rawMe.uid };
        } else {
          const allIdx = allSorted.findIndex((r) => r.uid === currentUid);
          myEntry = {
            ...rawMe,
            photoUrl: rawMe.anonymousRank ? undefined : rawMe.photoUrl,
            publicName: formatPublicRankName(rawMe),
            rank: allIdx >= 0 ? allIdx + 1 : totalLearners + 1,
          };
        }
      }
    }
  }

  const myRank = myEntry ? myEntry.rank : null;

  let percentile: number | null = null;
  if (myRank !== null && totalLearners > 0) {
    percentile = Math.max(
      1,
      Math.min(100, Math.round(((totalLearners - Math.min(myRank, totalLearners) + 1) / totalLearners) * 100))
    );
  }

  let xpToNextRank: number | null = null;
  if (myRank !== null && myRank > 1 && myEntry) {
    const ahead = publicRows[myRank - 2];
    if (ahead) {
      xpToNextRank = Math.max(1, ahead.totalXp - myEntry.totalXp + 1);
    }
  }

  return {
    leaderboard: publicRows,
    totalLearners,
    myRank,
    myEntry,
    percentile,
    xpToNextRank,
  };
}
