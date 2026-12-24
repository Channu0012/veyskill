"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Crown, Flame, Medal, Sparkles, Trophy } from "lucide-react";
import { ScrollReveal } from "@/components/MotionPrimitives";
import type { PublicRankedLearner } from "@/lib/rankingShared";

interface RankingsPayload {
  ok?: boolean;
  leaderboard?: PublicRankedLearner[];
  totalLearners?: number;
}

interface PodiumSlotConfig {
  rank: 1 | 2 | 3;
  orderClass: string;
  heightClass: string;
  pedestalBg: string;
  borderClass: string;
  badgeBg: string;
  ringClass: string;
  accentText: string;
  label: string;
}

const PODIUM_SLOTS: PodiumSlotConfig[] = [
  {
    rank: 2,
    orderClass: "order-2 sm:order-1 sm:mt-8",
    heightClass: "sm:min-h-[250px]",
    pedestalBg: "bg-gradient-to-b from-slate-50 via-white to-slate-100/80",
    borderClass: "border-slate-300/90",
    badgeBg: "bg-slate-200 text-slate-700",
    ringClass: "ring-4 ring-slate-200/80",
    accentText: "text-slate-600",
    label: "2nd Place",
  },
  {
    rank: 1,
    orderClass: "order-1 sm:order-2",
    heightClass: "sm:min-h-[296px]",
    pedestalBg: "bg-gradient-to-b from-amber-50/90 via-white to-orange-50/60",
    borderClass: "border-amber-300/95",
    badgeBg: "bg-amber-400 text-[#0B1220]",
    ringClass: "ring-4 ring-amber-200/90",
    accentText: "text-amber-700",
    label: "1st Place",
  },
  {
    rank: 3,
    orderClass: "order-3 sm:order-3 sm:mt-11",
    heightClass: "sm:min-h-[234px]",
    pedestalBg: "bg-gradient-to-b from-orange-50/80 via-white to-amber-50/40",
    borderClass: "border-orange-200/95",
    badgeBg: "bg-orange-200 text-orange-900",
    ringClass: "ring-4 ring-orange-200/75",
    accentText: "text-orange-700",
    label: "3rd Place",
  },
];

function PodiumRankIcon({ rank }: { rank: 1 | 2 | 3 }) {
  if (rank === 1) return <Crown className="w-4 h-4 fill-amber-900/20 text-[#0B1220]" aria-hidden="true" />;
  return <Medal className="w-4 h-4" aria-hidden="true" />;
}

export function TopRankingsPodium() {
  const [rows, setRows] = useState<PublicRankedLearner[]>([]);
  const [totalLearners, setTotalLearners] = useState(0);
  const [loading, setLoading] = useState(true);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, true>>({});

  useEffect(() => {
    let active = true;
    fetch("/api/rankings?limit=10", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RankingsPayload | null) => {
        if (!active || !data?.ok) return;
        const list = Array.isArray(data.leaderboard) ? data.leaderboard.slice(0, 3) : [];
        setRows(list);
        setTotalLearners(Number(data.totalLearners) || list.length);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const byRank = new Map<number, PublicRankedLearner>();
  for (const r of rows) {
    if (r.rank >= 1 && r.rank <= 3) byRank.set(r.rank, r);
  }

  return (
    <section
      id="rankings"
      data-testid="home-top3-podium"
      className="vey-section-band py-16 sm:py-22"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
        <ScrollReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#4F46E5]">
                <Trophy className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Live Learner Standings</span>
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#0B1220] tracking-tight">
                Top 3 learners on Veyskill right now.
              </h2>
              <p className="text-sm text-[#526071]">
                Real rankings updated from completed lessons, passed quizzes, daily streaks, and
                verified certificates — never fake profiles or duplicates.
              </p>
            </div>
            <Link
              href="/dashboard?tab=rankings"
              className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 self-start md:self-auto"
            >
              <span>View Top 10</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 items-end">
          {PODIUM_SLOTS.map((slot) => {
            const learner = byRank.get(slot.rank);

            if (loading) {
              return (
                <div
                  key={slot.rank}
                  className={`${slot.orderClass} ${slot.heightClass} rounded-3xl border border-slate-200/80 bg-white/80 p-6 animate-pulse flex flex-col items-center justify-center gap-3`}
                >
                  <div className="h-16 w-16 rounded-full bg-slate-200/70" />
                  <div className="h-4 w-28 rounded-full bg-slate-200/70" />
                  <div className="h-3 w-20 rounded-full bg-slate-100" />
                </div>
              );
            }

            if (!learner) {
              return (
                <div
                  key={slot.rank}
                  data-testid={`podium-slot-${slot.rank}`}
                  className={`${slot.orderClass} ${slot.heightClass} rounded-3xl border border-dashed border-slate-300 bg-white/75 p-6 flex flex-col items-center justify-center text-center gap-3`}
                >
                  <span
                    className={`h-11 w-11 rounded-2xl ${slot.badgeBg} inline-flex items-center justify-center font-display font-extrabold text-sm`}
                  >
                    #{slot.rank}
                  </span>
                  <div className="space-y-1">
                    <p className="font-display font-bold text-base text-[#0B1220]">
                      Open {slot.label}
                    </p>
                    <p className="text-xs text-[#526071] max-w-[200px]">
                      Earn real XP from lessons &amp; quizzes to claim this podium spot.
                    </p>
                  </div>
                  <Link
                    href="/explore"
                    className="btn-press mt-1 px-4 py-1.5 rounded-full bg-slate-100 hover:bg-[#0B1220] hover:text-white text-xs font-semibold text-[#0B1220] transition-colors"
                  >
                    Start Learning
                  </Link>
                </div>
              );
            }

            const isFirst = slot.rank === 1;
            return (
              <div
                key={slot.rank}
                data-testid={`podium-slot-${slot.rank}`}
                className={`${slot.orderClass} ${slot.heightClass} relative rounded-3xl border ${slot.borderClass} ${slot.pedestalBg} p-6 sm:p-7 flex flex-col items-center justify-between text-center gap-4 shadow-[0_18px_46px_-26px_rgba(11,18,32,0.18)] transition-transform duration-200 hover:-translate-y-1`}
              >
                <div className="flex flex-col items-center gap-3.5 w-full">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${slot.badgeBg}`}
                  >
                    <PodiumRankIcon rank={slot.rank} />
                    <span>{slot.label}</span>
                  </span>

                  <div
                    className={`relative ${
                      isFirst ? "h-20 w-20 text-2xl" : "h-16 w-16 text-xl"
                    } rounded-full bg-white text-[#0B1220] font-display font-extrabold inline-flex items-center justify-center overflow-hidden ${slot.ringClass} shadow-sm`}
                  >
                    {learner.photoUrl && !brokenPhotos[learner.uid] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={learner.photoUrl}
                        alt=""
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenPhotos((prev) =>
                            prev[learner.uid] ? prev : { ...prev, [learner.uid]: true }
                          )
                        }
                      />
                    ) : (
                      <span>{learner.publicName.slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>

                  <div className="space-y-1 min-w-0 w-full">
                    <h3
                      className={`font-display font-extrabold ${
                        isFirst ? "text-xl sm:text-2xl" : "text-lg"
                      } text-[#0B1220] truncate px-2`}
                    >
                      {learner.publicName}
                    </h3>
                    <p className="text-xs text-[#526071] tabular-nums">
                      {learner.completedLessons} lesson{learner.completedLessons === 1 ? "" : "s"} ·{" "}
                      {learner.passedQuizzes} quiz{learner.passedQuizzes === 1 ? "" : "zes"}
                    </p>
                  </div>
                </div>

                <div className="w-full pt-3 border-t border-slate-200/70 flex items-center justify-center gap-3 flex-wrap">
                  <span
                    className={`font-mono-code font-extrabold ${
                      isFirst ? "text-base" : "text-sm"
                    } text-[#0B1220] tabular-nums inline-flex items-center gap-1`}
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${slot.accentText}`} aria-hidden="true" />
                    {learner.totalXp.toLocaleString()} XP
                  </span>
                  {learner.currentStreakDays > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200/80 text-[11px] font-bold text-orange-700 tabular-nums">
                      <Flame className="w-3 h-3 fill-orange-500 text-orange-500" aria-hidden="true" />
                      {learner.currentStreakDays}d
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!loading && totalLearners > 0 && (
          <p className="text-center text-xs text-slate-500 tabular-nums">
            Showing the top {Math.min(3, rows.length)} of {totalLearners} verified named learner
            {totalLearners === 1 ? "" : "s"} · Updated live from real study activity
          </p>
        )}
      </div>
    </section>
  );
}
