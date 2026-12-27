"use client";

import { useEffect, useMemo, useState } from "react";
import { Flame } from "lucide-react";
import { computeStudyGapStats } from "@/lib/studyGapStats";

const ORANGE_SCALE = [
  { bg: "bg-[#F1F5F9]", ring: "ring-slate-200/75", label: "Study gap (0)" },
  { bg: "bg-[#FFEDD5]", ring: "ring-orange-200/80", label: "Light (1)" },
  { bg: "bg-[#FDBA74]", ring: "ring-orange-300/80", label: "Steady (2–3)" },
  { bg: "bg-[#F97316]", ring: "ring-orange-500/70", label: "Focused (4–5)" },
  { bg: "bg-[#C2410C]", ring: "ring-orange-700/70", label: "Deep (6+)" },
] as const;

type RangePreset = 13 | 26 | 53;

const RANGE_OPTIONS: { weeks: RangePreset; label: string; days: number }[] = [
  { weeks: 13, label: "90d", days: 91 },
  { weeks: 26, label: "6m", days: 182 },
  { weeks: 53, label: "1y", days: 365 },
];

function getLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

function toYmdUTC(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

function formatReadableDate(ymd: string): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

interface DayCell {
  ymd: string;
  count: number;
  focusMinutes: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  month: number;
}

interface ActivityHeatmapProps {
  countsByDay: Record<string, number>;
  focusMinutesByDay?: Record<string, number>;
  weeksCount?: number;
  compact?: boolean;
  title?: string;
}

export function ActivityHeatmap({
  countsByDay,
  focusMinutesByDay = {},
  weeksCount = 53,
  compact = false,
  title = "Study Activity",
}: ActivityHeatmapProps) {
  const defaultPreset: RangePreset =
    weeksCount <= 13 ? 13 : weeksCount <= 26 ? 26 : 53;
  const [selectedWeeks, setSelectedWeeks] = useState<RangePreset>(defaultPreset);

  // Auto-focus compact 90-day range on narrow mobile viewports (never causes hydration mismatch)
  useEffect(() => {
    if (compact || weeksCount <= 26 || typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 639px)").matches) {
      const t = setTimeout(() => setSelectedWeeks(13), 0);
      return () => clearTimeout(t);
    }
  }, [compact, weeksCount]);

  const activeRangeDays =
    RANGE_OPTIONS.find((opt) => opt.weeks === selectedWeeks)?.days ?? 365;

  const {
    weeks,
    monthLabels,
    totalEvents,
    activeDaysCount,
    totalFocusMinutes,
    todayYmd,
    gapStats,
  } = useMemo(() => {
    const now = new Date();
    const todayUtc = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    );
    const todayKey = toYmdUTC(todayUtc);
    const todayDow = todayUtc.getUTCDay(); // 0=Sun..6=Sat

    const endUtc = new Date(todayUtc);
    endUtc.setUTCDate(endUtc.getUTCDate() + (6 - todayDow));

    const startUtc = new Date(endUtc);
    startUtc.setUTCDate(startUtc.getUTCDate() - (selectedWeeks * 7 - 1));

    const weeksArr: DayCell[][] = [];
    const labels: { weekIdx: number; label: string }[] = [];
    const monthFmt = new Intl.DateTimeFormat("en-US", {
      month: "short",
      timeZone: "UTC",
    });
    let lastMonth = -1;
    let eventsSum = 0;
    let daysActive = 0;
    let focusSum = 0;

    const cursor = new Date(startUtc);
    for (let w = 0; w < selectedWeeks; w += 1) {
      const col: DayCell[] = [];
      for (let d = 0; d < 7; d += 1) {
        const ymd = toYmdUTC(cursor);
        const isFuture = cursor > todayUtc;
        const count = isFuture ? 0 : Math.max(0, Math.round(countsByDay[ymd] ?? 0));
        const focusMinutes = isFuture
          ? 0
          : Math.max(0, Math.round(focusMinutesByDay[ymd] ?? 0));
        if (!isFuture) {
          eventsSum += count;
          if (count > 0 || focusMinutes > 0) daysActive += 1;
          focusSum += focusMinutes;
        }
        if (d === 0) {
          const m = cursor.getUTCMonth();
          if (m !== lastMonth) {
            labels.push({ weekIdx: w, label: monthFmt.format(cursor) });
            lastMonth = m;
          }
        }
        col.push({
          ymd,
          count,
          focusMinutes,
          level: isFuture ? 0 : getLevel(count > 0 ? count : focusMinutes > 0 ? 1 : 0),
          isFuture,
          month: cursor.getUTCMonth(),
        });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      weeksArr.push(col);
    }

    return {
      weeks: weeksArr,
      monthLabels: labels,
      totalEvents: eventsSum,
      activeDaysCount: daysActive,
      totalFocusMinutes: focusSum,
      todayYmd: todayKey,
      gapStats: computeStudyGapStats(
        countsByDay,
        focusMinutesByDay,
        activeRangeDays,
        todayKey
      ),
    };
  }, [countsByDay, focusMinutesByDay, selectedWeeks, activeRangeDays]);

  const [selectedDay, setSelectedDay] = useState<DayCell | null>(null);

  const inspected = useMemo(() => {
    if (selectedDay) return selectedDay;
    for (let w = weeks.length - 1; w >= 0; w -= 1) {
      const found = weeks[w].find((c) => c.ymd === todayYmd);
      if (found) return found;
    }
    return null;
  }, [selectedDay, weeks, todayYmd]);

  const cellSizeClass = compact ? "w-[11px] h-[11px]" : "w-[12.5px] h-[12.5px]";
  const colWidthPx = compact ? 15 : 16.5;

  const lastStudyLabel =
    gapStats.currentGapDays === null
      ? "No logs"
      : gapStats.currentGapDays === 0
      ? "Today"
      : gapStats.currentGapDays === 1
      ? "Yesterday"
      : `${gapStats.currentGapDays}d gap`;

  return (
    <div className="space-y-4 min-w-0">
      {/* Header Summary + Timeframe Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-xl bg-orange-50 border border-orange-200/80 text-orange-600 inline-flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 fill-orange-500 text-orange-500" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm sm:text-base text-[#0B1220] leading-tight">
              {title}
            </h3>
            <p className="text-[11.5px] text-slate-500 tabular-nums">
              <strong className="text-[#0B1220]">{totalEvents}</strong> learning{" "}
              {totalEvents === 1 ? "action" : "actions"} ·{" "}
              <strong className="text-[#0B1220]">{activeDaysCount}</strong> active{" "}
              {activeDaysCount === 1 ? "day" : "days"}
              {totalFocusMinutes > 0 ? (
                <>
                  {" "}
                  · <strong className="text-orange-600">{totalFocusMinutes} min</strong> focused
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!compact && (
            <div
              role="group"
              aria-label="Heatmap date range"
              className="inline-flex items-center rounded-full bg-slate-100/90 border border-slate-200/75 p-0.5 text-[11px] font-semibold"
            >
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.weeks}
                  type="button"
                  data-testid={`heatmap-range-${opt.label}`}
                  onClick={() => {
                    setSelectedWeeks(opt.weeks);
                    setSelectedDay(null);
                  }}
                  aria-pressed={selectedWeeks === opt.weeks}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    selectedWeeks === opt.weeks
                      ? "bg-white text-[#0B1220] shadow-xs"
                      : "text-slate-500 hover:text-[#0B1220]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Orange intensity legend */}
          <div
            className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-500"
            aria-label="Activity intensity legend"
          >
            <span>Less</span>
            {ORANGE_SCALE.map((tier) => (
              <span
                key={tier.label}
                title={tier.label}
                className={`w-3 h-3 rounded-[3px] ring-1 ring-inset ${tier.bg} ${tier.ring}`}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* GitHub-Style Study-Gap Intelligence Strip */}
      <div
        data-testid="study-gap-metrics"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
      >
        <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/75 px-3.5 py-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Consistency
          </p>
          <p className="font-display font-extrabold text-base text-[#0B1220] tabular-nums mt-0.5">
            {gapStats.consistencyPercent}%
            <span className="text-[11px] font-medium text-slate-400 ml-1">
              ({gapStats.activeDays}/{gapStats.rangeDays}d)
            </span>
          </p>
        </div>
        <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/75 px-3.5 py-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Longest Streak
          </p>
          <p className="font-display font-extrabold text-base text-orange-600 tabular-nums mt-0.5">
            {gapStats.longestStreak}d
          </p>
        </div>
        <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/75 px-3.5 py-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Longest Gap
          </p>
          <p className="font-display font-extrabold text-base text-[#0B1220] tabular-nums mt-0.5">
            {gapStats.longestGap}d
          </p>
        </div>
        <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/75 px-3.5 py-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
            Last Study
          </p>
          <p
            className={`font-display font-extrabold text-base tabular-nums mt-0.5 ${
              gapStats.currentGapDays === 0
                ? "text-[#0D9488]"
                : gapStats.currentGapDays !== null && gapStats.currentGapDays >= 3
                ? "text-amber-600"
                : "text-[#0B1220]"
            }`}
          >
            {lastStudyLabel}
          </p>
        </div>
      </div>

      {/* Scrollable Heatmap Grid (overflow contained inside card — zero page overflow) */}
      <div className="overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        <div
          className="inline-flex flex-col gap-1.5 min-w-max"
          role="grid"
          aria-label={`${selectedWeeks}-week orange activity heatmap`}
        >
          {/* Month labels row */}
          <div className="relative h-4 ml-8">
            {monthLabels.map((m) => (
              <span
                key={`${m.weekIdx}-${m.label}`}
                style={{ left: `${m.weekIdx * colWidthPx}px` }}
                className="absolute top-0 text-[10.5px] font-medium text-slate-400 select-none"
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex items-start gap-2">
            {/* Day-of-week rail */}
            <div
              className="grid grid-rows-7 gap-[4px] w-6 text-[10px] font-medium text-slate-400 select-none shrink-0"
              aria-hidden="true"
            >
              <span className="leading-[12.5px]">&nbsp;</span>
              <span className="leading-[12.5px]">Mon</span>
              <span className="leading-[12.5px]">&nbsp;</span>
              <span className="leading-[12.5px]">Wed</span>
              <span className="leading-[12.5px]">&nbsp;</span>
              <span className="leading-[12.5px]">Fri</span>
              <span className="leading-[12.5px]">&nbsp;</span>
            </div>

            {/* Weeks Grid */}
            <div className="flex gap-[4px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[4px]" role="row">
                  {week.map((day) => {
                    const tier = ORANGE_SCALE[day.level];
                    const isSelected = inspected?.ymd === day.ymd;
                    const isToday = day.ymd === todayYmd;
                    const statusLabel =
                      day.count === 0 && day.focusMinutes === 0
                        ? "Study gap — 0 activities"
                        : `${day.count} learning ${day.count === 1 ? "action" : "actions"}${
                            day.focusMinutes > 0 ? `, ${day.focusMinutes} focus min` : ""
                          }`;
                    return (
                      <button
                        key={day.ymd}
                        type="button"
                        role="gridcell"
                        disabled={day.isFuture}
                        onMouseEnter={() => !day.isFuture && setSelectedDay(day)}
                        onFocus={() => !day.isFuture && setSelectedDay(day)}
                        onClick={() => !day.isFuture && setSelectedDay(day)}
                        aria-label={`${formatReadableDate(day.ymd)}: ${statusLabel}`}
                        title={`${formatReadableDate(day.ymd)} · ${statusLabel}`}
                        className={`${cellSizeClass} rounded-[3px] transition-transform duration-100 ${
                          day.isFuture
                            ? "opacity-20 bg-slate-100 cursor-default"
                            : `${tier.bg} ring-1 ring-inset ${tier.ring} cursor-pointer hover:scale-125 focus:outline-none focus:ring-2 focus:ring-orange-600 ${
                                isSelected
                                  ? "ring-2 ring-[#0B1220] scale-110"
                                  : isToday
                                  ? "ring-2 ring-orange-500"
                                  : ""
                              }`
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Date Inspector Strip */}
      {inspected && (
        <div
          data-testid="heatmap-inspector"
          className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            inspected.count === 0 && inspected.focusMinutes === 0
              ? "bg-slate-50/90 border-slate-200/80"
              : "bg-[#FFF7ED]/70 border-orange-200/75"
          }`}
        >
          <div className="flex items-center gap-2 text-[#0B1220]">
            <span
              className={`w-3 h-3 rounded-[3px] ring-1 ring-inset shrink-0 ${
                ORANGE_SCALE[inspected.level].bg
              } ${ORANGE_SCALE[inspected.level].ring}`}
            />
            <span className="font-bold">{formatReadableDate(inspected.ymd)}</span>
            {inspected.ymd === todayYmd && (
              <span className="px-1.5 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
                Today
              </span>
            )}
          </div>
          <div className="text-slate-600 font-medium tabular-nums">
            {inspected.count === 0 && inspected.focusMinutes === 0 ? (
              "Study gap — no sessions recorded"
            ) : (
              <>
                <strong className="text-orange-700">{inspected.count}</strong>{" "}
                {inspected.count === 1 ? "activity" : "activities"}
                {inspected.focusMinutes > 0
                  ? ` · ${inspected.focusMinutes} min focused`
                  : ""}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
