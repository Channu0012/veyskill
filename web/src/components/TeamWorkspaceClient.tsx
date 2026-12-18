"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { useVeyskillAuth } from "@/components/AuthProvider";
import { resolveCreatorAttribution } from "@/data/creators";
import { CURATED_COURSES } from "@/data/courses";
import {
  computeCourseCompletion,
  getAllProgressMap,
  getLearnerName,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { TeamMemberProgress, TeamPathway } from "@/lib/types";

const LOCAL_TEAM_STORAGE_KEY = "veyskill_teams_v1";

interface LocalTeamBundle {
  team: TeamPathway;
  members: TeamMemberProgress[];
}

function readLocalTeamBundle(teamId: string): LocalTeamBundle | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_TEAM_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LocalTeamBundle>;
    return map[teamId] ?? null;
  } catch {
    return null;
  }
}

function saveLocalTeamBundle(bundle: LocalTeamBundle): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LOCAL_TEAM_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LocalTeamBundle>) : {};
    map[bundle.team.teamId] = bundle;
    window.localStorage.setItem(LOCAL_TEAM_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

interface TeamWorkspaceClientProps {
  teamId: string;
  initialTeam: TeamPathway | null;
  initialMembers: TeamMemberProgress[];
}

export function TeamWorkspaceClient({
  teamId,
  initialTeam,
  initialMembers,
}: TeamWorkspaceClientProps) {
  const rev = useStorageRevision();
  const { user } = useVeyskillAuth();
  const localBundle = rev >= 0 && !initialTeam ? readLocalTeamBundle(teamId) : null;
  const [remoteTeam, setRemoteTeam] = useState<TeamPathway | null>(initialTeam);
  const [membersOverride, setMembersOverride] = useState<TeamMemberProgress[] | null>(null);
  const [remoteDone, setRemoteDone] = useState<boolean>(Boolean(initialTeam));
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [joinName, setJoinName] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinStatus, setJoinStatus] = useState<string | null>(null);

  useEffect(() => {
    if (initialTeam || localBundle?.team) return;
    let active = true;
    fetch(`/api/teams/${encodeURIComponent(teamId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (data: {
          ok?: boolean;
          team?: TeamPathway | null;
          members?: TeamMemberProgress[];
        } | null) => {
          if (active && data?.ok && data.team) {
            setRemoteTeam(data.team);
            if (Array.isArray(data.members) && data.members.length > 0) {
              setMembersOverride(data.members);
            }
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (active) setRemoteDone(true);
      });
    return () => {
      active = false;
    };
  }, [teamId, initialTeam, localBundle]);

  const team = initialTeam ?? remoteTeam ?? localBundle?.team ?? null;
  const members = useMemo(
    () => membersOverride ?? localBundle?.members ?? initialMembers,
    [membersOverride, localBundle, initialMembers]
  );
  const loadedLocal = Boolean(team) || (rev >= 0 && remoteDone);

  const effectiveDefaultName = user?.displayName || (rev >= 0 ? getLearnerName() : "");

  const assignedCourses = useMemo(() => {
    if (!team) return [];
    return team.courseSlugs
      .map((s) => CURATED_COURSES.find((c) => c.slug === s))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [team]);

  const creatorSharePerSeat = useMemo(() => {
    if (assignedCourses.length === 0) return 0;
    // 20% of $18/seat B2B monthly SaaS allocated evenly across assigned educators
    return Math.round((3.6 / assignedCourses.length) * 100) / 100;
  }, [assignedCourses.length]);

  const handleCopyInvite = async () => {
    if (typeof window === "undefined") return;
    await navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleJoinAndSync = async (e: FormEvent) => {
    e.preventDefault();
    if (!team || joining) return;
    const name = (joinName.trim() || effectiveDefaultName || "Team Engineer").trim();
    setJoining(true);
    setJoinStatus(null);

    try {
      const progressMap = getAllProgressMap();
      const completedSlugs: string[] = [];
      const scores: number[] = [];

      for (const course of assignedCourses) {
        const comp = computeCourseCompletion(
          course,
          progressMap[course.slug] ?? {
            completedLessonIds: [],
            quizScores: {},
            notesByLesson: {},
            updatedAt: "",
          }
        );
        if (comp.averageQuizScore > 0) scores.push(comp.averageQuizScore);
        if (comp.eligibleForCertificate) completedSlugs.push(course.slug);
      }

      const avgScore =
        scores.length > 0
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 0;

      const res = await fetch(`/api/teams/${encodeURIComponent(team.teamId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: user?.email,
          completedSlugs,
          averageScore: avgScore,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        member?: TeamMemberProgress;
        members?: TeamMemberProgress[];
      };

      const updatedMember: TeamMemberProgress = data.member ?? {
        memberId: `m_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        name,
        email: user?.email,
        completedSlugs,
        averageScore: avgScore,
        lastActiveAt: new Date().toISOString(),
      };

      const mergedMembers = [
        updatedMember,
        ...members.filter((m) => m.name.toLowerCase() !== name.toLowerCase()),
      ];
      setMembersOverride(mergedMembers);
      saveLocalTeamBundle({ team, members: mergedMembers });
      setJoinName("");
      setJoinStatus(`Synced ${name}'s pathway readiness cleanly.`);
    } finally {
      setJoining(false);
    }
  };

  if (!team && !loadedLocal) {
    return (
      <div className="min-h-screen flex flex-col bg-white">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500">
          Loading Team Pathway Workspace...
        </main>
        <Footer />
      </div>
    );
  }

  if (!team) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F9FAFB]">
        <Navbar />
        <main className="flex-1 max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#0B1220]">Team Workspace Not Found</h1>
          <p className="text-sm text-slate-600">
            This shareable team workspace ID is not in cloud storage yet. Launch a new
            assignable pathway directly from Teams &amp; Onboarding.
          </p>
          <Link
            href="/business"
            className="inline-flex h-11 px-6 rounded-full bg-[#0B1220] text-white text-sm font-semibold items-center"
          >
            Go to Veyskill for Teams
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB]">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Header Bar */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <Link
              href="/business"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#4F46E5]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Enterprise &amp; Team Controls
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-bold text-[#4F46E5]">
                <Users className="w-3.5 h-3.5" />
                Live Team Pathway
              </span>
              {team.organizationDomain && (
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-mono-code font-semibold">
                  {team.organizationDomain}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-teal-50 text-[#0D9488] text-xs font-bold">
                Target Mastery &gt;= {team.targetScore}%
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1220] tracking-tight">
              {team.teamName}
            </h1>
            <p className="text-sm text-slate-600">
              Pathway Lead: <strong className="text-[#0B1220]">{team.leadName}</strong> ·{" "}
              {assignedCourses.length} assigned open courses · {members.length} team members
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="btn-press h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied Shareable URL</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Shareable Team URL</span>
                </>
              )}
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assigned Courses & Creator 20% Attribution */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#4F46E5]" />
                  Assigned Curriculum Tracks
                </h2>
                <span className="text-xs text-slate-500 font-medium">
                  Pass quizzes &amp; Concept Defense to certify
                </span>
              </div>

              <div className="space-y-3">
                {assignedCourses.map((course) => {
                  const meta = resolveCreatorAttribution(course);
                  return (
                    <div
                      key={course.slug}
                      className="rounded-2xl border border-slate-200/90 bg-[#F9FAFB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <CreatorAvatar
                          name={course.instructor}
                          avatarUrl={meta.avatarUrl}
                          initials={meta.initials}
                          accentColor={meta.accentColor}
                          sizeClass="h-10 w-10"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#4F46E5]">{course.instructor}</p>
                          <h3 className="font-bold text-sm text-[#0B1220] truncate">
                            {course.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {course.durationHours}h structured · 20% rev pool share (${creatorSharePerSeat}/seat/mo)
                          </p>
                        </div>
                      </div>

                      <Link
                        href={`/learn/${course.slug}`}
                        className="btn-press shrink-0 h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Open Studio</span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <Sparkles className="w-3.5 h-3.5" />
                Creator 20% Attribution Ledger
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                This team pathway streams directly inside official YouTube embeds and directs
                20% of seat revenue cleanly back to{" "}
                <strong>{assignedCourses.map((c) => c.instructor).join(", ")}</strong>.
              </p>
            </section>
          </div>

          {/* Right: Live Member Sync & Leaderboard */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                Join &amp; Sync Engineer Progress
              </h2>

              <form onSubmit={handleJoinAndSync} className="space-y-3">
                <input
                  type="text"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder={effectiveDefaultName || "Engineer full name"}
                  aria-label="Engineer full name"
                  className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                />
                <button
                  type="submit"
                  disabled={joining}
                  className="btn-press w-full h-10 rounded-full bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {joining ? "Syncing Team Progress..." : "Join Team & Sync Local Progress"}
                </button>
                {joinStatus && (
                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {joinStatus}
                  </p>
                )}
              </form>

              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Team Readiness Roster ({members.length})
                </p>
                {members.map((m) => (
                  <div
                    key={m.memberId}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B1220] truncate">{m.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {m.completedSlugs.length}/{assignedCourses.length} tracks certified
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-mono-code font-bold text-[#4F46E5]">
                      {m.averageScore}%
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
