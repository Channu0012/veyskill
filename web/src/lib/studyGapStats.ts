export interface StudyGapStats {
  rangeDays: number;
  activeDays: number;
  gapDays: number;
  consistencyPercent: number;
  totalActions: number;
  totalFocusMinutes: number;
  longestStreak: number;
  currentStreak: number;
  longestGap: number;
  currentGapDays: number | null;
  avgActionsPerActiveDay: number;
}

function toYmdUTC(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

/**
 * Computes honest GitHub-style study consistency and gap metrics over the last
 * `rangeDays` calendar days ending at `todayYmd`.
 */
export function computeStudyGapStats(
  countsByDay: Record<string, number>,
  focusMinutesByDay: Record<string, number>,
  rangeDays: number,
  todayYmd: string
): StudyGapStats {
  const safeDays = Math.max(7, Math.min(371, Math.round(rangeDays)));
  const todayUtc = new Date(`${todayYmd}T00:00:00Z`);

  let activeDays = 0;
  let totalActions = 0;
  let totalFocusMinutes = 0;
  let longestStreak = 0;
  let runningStreak = 0;
  let longestGap = 0;
  let runningGap = 0;
  let seenAnyActive = false;
  let lastActiveIndex = -1;

  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const dt = new Date(todayUtc);
    dt.setUTCDate(dt.getUTCDate() - i);
    const ymd = toYmdUTC(dt);
    const count = Math.max(0, Math.round(countsByDay[ymd] ?? 0));
    const focus = Math.max(0, Math.round(focusMinutesByDay[ymd] ?? 0));
    const dayIndex = safeDays - 1 - i;

    totalActions += count;
    totalFocusMinutes += focus;

    if (count > 0 || focus > 0) {
      seenAnyActive = true;
      activeDays += 1;
      lastActiveIndex = dayIndex;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
      runningGap = 0;
    } else {
      runningStreak = 0;
      if (seenAnyActive) {
        runningGap += 1;
        if (runningGap > longestGap) longestGap = runningGap;
      }
    }
  }

  // Trailing current streak (allowing today or yesterday as active window)
  let currentStreak = 0;
  for (let offset = 0; offset < safeDays; offset += 1) {
    const dt = new Date(todayUtc);
    dt.setUTCDate(dt.getUTCDate() - offset);
    const ymd = toYmdUTC(dt);
    const active =
      Math.max(0, Math.round(countsByDay[ymd] ?? 0)) > 0 ||
      Math.max(0, Math.round(focusMinutesByDay[ymd] ?? 0)) > 0;
    if (active) {
      currentStreak += 1;
    } else if (offset === 0) {
      continue;
    } else {
      break;
    }
  }

  const currentGapDays =
    lastActiveIndex >= 0 ? safeDays - 1 - lastActiveIndex : null;
  const consistencyPercent =
    safeDays > 0 ? Math.round((activeDays / safeDays) * 100) : 0;

  return {
    rangeDays: safeDays,
    activeDays,
    gapDays: Math.max(0, safeDays - activeDays),
    consistencyPercent,
    totalActions,
    totalFocusMinutes,
    longestStreak,
    currentStreak,
    longestGap,
    currentGapDays,
    avgActionsPerActiveDay:
      activeDays > 0 ? Math.round((totalActions / activeDays) * 10) / 10 : 0,
  };
}
