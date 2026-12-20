"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LogIn,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { resolveCourseCreators } from "@/data/creators";
import { useVeyskillAuth } from "@/lib/authContext";
import { subscribeTeamActivity } from "@/lib/cloudClient";
import type { SanitizedTeamPayload } from "@/lib/teamServer";
import type { Course } from "@/lib/types";

interface TeamWorkspaceClientProps {
  teamId: string;
  inviteParam?: string;
  initialData: SanitizedTeamPayload | null;
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function TeamWorkspaceClient({
  teamId,
  inviteParam,
  initialData,
}: TeamWorkspaceClientProps) {
  const router = useRouter();
  const { user } = useVeyskillAuth();

  const [data, setData] = useState<SanitizedTeamPayload | null>(initialData);
  const [inviteInput, setInviteInput] = useState(inviteParam ?? "");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  // Manager settings form state
  const [editDueDate, setEditDueDate] = useState(initialData?.team.dueDate ?? "");
  const [editTargetScore, setEditTargetScore] = useState(initialData?.team.targetScore ?? 80);

  const fetchLatest = useCallback(
    async (overrideInvite?: string) => {
      const code = (overrideInvite ?? inviteInput).trim();
      const qs = code ? `?invite=${encodeURIComponent(code)}` : "";
      try {
        const res = await fetch(`/api/teams/${encodeURIComponent(teamId)}${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as { ok?: boolean } & SanitizedTeamPayload;
        if (json.ok && json.team) {
          setData({
            team: json.team,
            members: json.members,
            memberCount: json.memberCount,
            viewerRole: json.viewerRole,
            isJoined: json.isJoined,
            inviteValid: json.inviteValid,
            canJoin: json.canJoin,
            domainAllowed: json.domainAllowed,
            assignedCourses: json.assignedCourses,
          });
          setEditDueDate(json.team.dueDate ?? "");
          setEditTargetScore(json.team.targetScore ?? 80);
        }
      } catch {
        // Non-blocking refresh
      }
    },
    [teamId, inviteInput]
  );

  // Real-time Firebase RTDB refresh when any member joins/syncs/updates
  useEffect(() => {
    if (!data?.team.teamId) return;
    const unsubscribe = subscribeTeamActivity(data.team.teamId, () => {
      void fetchLatest();
    });
    return unsubscribe;
  }, [data?.team.teamId, fetchLatest]);

  const team = data?.team ?? null;
  const members = useMemo(() => data?.members ?? [], [data?.members]);
  const assignedCourses = useMemo(() => data?.assignedCourses ?? [], [data?.assignedCourses]);
  const isOwner = data?.viewerRole === "owner";
  const isJoined = Boolean(data?.isJoined);
  const canViewRoster = isOwner || isJoined || Boolean(data?.inviteValid && members.length > 0);

  const [isOverdue, setIsOverdue] = useState(false);
  const dueDateValue = team?.dueDate ?? "";

  useEffect(() => {
    const t = setTimeout(() => {
      if (!dueDateValue) {
        setIsOverdue(false);
        return;
      }
      const end = new Date(`${dueDateValue}T23:59:59`);
      setIsOverdue(!Number.isNaN(end.getTime()) && end.getTime() < Date.now());
    }, 0);
    return () => clearTimeout(t);
  }, [dueDateValue]);

  const kpis = useMemo(() => {
    const count = members.length;
    const avgPercent =
      count > 0
        ? Math.round(
            members.reduce((sum, m) => sum + (m.percentComplete ?? 0), 0) / count
          )
        : 0;
    const certifiedTotal = members.reduce(
      (sum, m) => sum + (m.completedSlugs?.length ?? 0),
      0
    );
    const totalPossible = count * assignedCourses.length;
    const scoredMembers = members.filter(
      (m) => typeof m.averageScore === "number" && m.averageScore > 0
    );
    const avgScore =
      scoredMembers.length > 0
        ? Math.round(
            scoredMembers.reduce((sum, m) => sum + (m.averageScore ?? 0), 0) /
              scoredMembers.length
          )
        : 0;
    const poolSharePerSeat =
      assignedCourses.length > 0
        ? Math.round((3.6 / assignedCourses.length) * 100) / 100
        : 0;

    return { avgPercent, certifiedTotal, totalPossible, avgScore, poolSharePerSeat };
  }, [members, assignedCourses.length]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined" || !team) return "";
    const origin = window.location.origin;
    const code = isOwner ? team.inviteCode : inviteInput.trim();
    return code
      ? `${origin}/team/${team.teamId}?invite=${encodeURIComponent(code)}`
      : `${origin}/team/${team.teamId}`;
  }, [team, isOwner, inviteInput]);

  const handleCopyInvite = async () => {
    if (!shareUrl || typeof navigator === "undefined") return;
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleJoinOrSync = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!team || busyAction) return;
    if (!user) {
      const nextUrl = `/team/${team.teamId}${inviteInput.trim() ? `?invite=${encodeURIComponent(inviteInput.trim())}` : ""}`;
      router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
      return;
    }
    setBusyAction("sync");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/teams/${encodeURIComponent(team.teamId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inviteCode: inviteInput.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
      } & Partial<SanitizedTeamPayload>;
      if (!res.ok || !json.ok || !json.team) {
        setErrorMsg(json.error || "Unable to sync verified progress right now.");
        return;
      }
      setData({
        team: json.team,
        members: json.members ?? [],
        memberCount: json.memberCount ?? 0,
        viewerRole: json.viewerRole ?? "member",
        isJoined: Boolean(json.isJoined),
        inviteValid: Boolean(json.inviteValid),
        canJoin: Boolean(json.canJoin),
        domainAllowed: Boolean(json.domainAllowed),
        assignedCourses: json.assignedCourses ?? assignedCourses,
      });
      setStatusMsg("Verified progress synced directly from your Veyskill account.");
    } catch {
      setErrorMsg("Network error while syncing progress.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleOwnerPatch = async (
    actionKey: string,
    payload: Record<string, unknown>,
    successText: string
  ) => {
    if (!team || busyAction) return;
    setBusyAction(actionKey);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/teams/${encodeURIComponent(team.teamId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
      } & Partial<SanitizedTeamPayload>;
      if (!res.ok || !json.ok || !json.team) {
        setErrorMsg(json.error || "Unable to update team settings.");
        return;
      }
      setData({
        team: json.team,
        members: json.members ?? members,
        memberCount: json.memberCount ?? data?.memberCount ?? 0,
        viewerRole: json.viewerRole ?? "owner",
        isJoined: Boolean(json.isJoined),
        inviteValid: Boolean(json.inviteValid),
        canJoin: Boolean(json.canJoin),
        domainAllowed: Boolean(json.domainAllowed),
        assignedCourses: json.assignedCourses ?? assignedCourses,
      });
      if (json.team.inviteCode) {
        setInviteInput(json.team.inviteCode);
      }
      setStatusMsg(successText);
    } catch {
      setErrorMsg("Network error while saving settings.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    if (!team || busyAction) return;
    setBusyAction(`rm-${memberId}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(
        `/api/teams/${encodeURIComponent(team.teamId)}?memberId=${encodeURIComponent(memberId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        setErrorMsg(json?.error || "Could not remove member.");
        return;
      }
      setStatusMsg(`Removed ${name} from the pathway.`);
      await fetchLatest();
    } finally {
      setBusyAction(null);
    }
  };

  const handleArchiveTeam = async () => {
    if (!team || busyAction) return;
    setBusyAction("archive");
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/teams/${encodeURIComponent(team.teamId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        setErrorMsg(json?.error || "Could not archive workspace.");
        return;
      }
      router.push("/business");
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = () => {
    if (!isOwner || !team) return;
    const header = [
      "Name",
      "Email",
      "Role",
      "Completed Lessons",
      "Total Lessons",
      "Completion %",
      "Certified Tracks",
      "Assigned Tracks",
      "Verified Avg Quiz %",
      "Meets Target",
      "Last Active",
    ];
    const rows = members.map((m) => [
      m.name,
      m.email ?? "",
      m.role ?? "member",
      m.completedLessons ?? 0,
      m.totalLessons ?? 0,
      m.percentComplete ?? 0,
      m.completedSlugs?.length ?? 0,
      assignedCourses.length,
      m.averageScore ?? 0,
      (m.averageScore ?? 0) >= team.targetScore ? "Yes" : "No",
      m.lastActiveAt ?? "",
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map(escapeCsvCell).join(","))
      .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${team.teamId}-readiness-report.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!team) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F9FAFB]">
        <Navbar />
        <main className="flex-1 max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <h1 className="text-2xl font-bold text-[#0B1220]">Team Workspace Not Found</h1>
          <p className="text-sm text-slate-600">
            This team pathway is archived or the link is invalid. Launch a new 5-seat starter
            pathway from Veyskill for Teams.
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

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Header */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <Link
              href="/business"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#4F46E5]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Veyskill for Teams
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-bold text-[#4F46E5]">
                <Users className="w-3.5 h-3.5" />
                {isOwner ? "Owner Console" : isJoined ? "Team Member" : "Starter Pathway"}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-mono-code font-semibold">
                {data?.memberCount ?? members.length}/{team.seatLimit ?? 5} seats
              </span>
              {team.organizationDomain && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-mono-code font-semibold">
                  <Lock className="w-3 h-3" />@{team.organizationDomain}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-teal-50 text-[#0D9488] text-xs font-bold">
                Target &gt;= {team.targetScore}%
              </span>
              {team.dueDate && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    isOverdue
                      ? "bg-rose-50 text-rose-700 border border-rose-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  Due {team.dueDate}
                  {isOverdue ? " · Overdue" : ""}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1220] tracking-tight">
              {team.teamName}
            </h1>
            <p className="text-sm text-slate-600">
              Pathway Lead: <strong className="text-[#0B1220]">{team.leadName}</strong> ·{" "}
              {assignedCourses.length} verified{" "}
              {assignedCourses.length === 1 ? "course" : "courses"} · Live RTDB updates
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="btn-press h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-teal-300" />
                      <span>Copied Invite Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Invite Link</span>
                    </>
                  )}
                </button>
              </>
            )}
            {!isOwner && (
              <button
                type="button"
                onClick={() => void fetchLatest()}
                className="btn-press h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </section>

        {/* Feedback banners */}
        {statusMsg && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        {/* KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Seats Used
            </p>
            <p className="font-display font-extrabold text-2xl text-[#0B1220] tabular-nums mt-1">
              {data?.memberCount ?? members.length}/{team.seatLimit ?? 5}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Avg Completion
            </p>
            <p className="font-display font-extrabold text-2xl text-[#4F46E5] tabular-nums mt-1">
              {canViewRoster ? `${kpis.avgPercent}%` : "Private"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tracks Certified
            </p>
            <p className="font-display font-extrabold text-2xl text-[#0D9488] tabular-nums mt-1">
              {canViewRoster ? `${kpis.certifiedTotal}/${kpis.totalPossible}` : "Private"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Creator Pool / Track
            </p>
            <p className="font-display font-extrabold text-2xl text-[#0B1220] tabular-nums mt-1">
              ${kpis.poolSharePerSeat.toFixed(2)}
              <span className="text-xs font-normal text-slate-500">/seat</span>
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assigned Courses (Curated + Cloud EduGate-verified) */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#4F46E5]" />
                  Assigned Curriculum ({assignedCourses.length})
                </h2>
                <span className="text-xs text-slate-500 font-medium">
                  Scores verify server-side
                </span>
              </div>

              <div className="space-y-3">
                {assignedCourses.map((course) => {
                  const rowCreators = resolveCourseCreators({
                    slug: course.slug,
                    title: course.title,
                    subtitle: "",
                    category: "software-dev",
                    categoryLabel: course.categoryLabel,
                    instructor: course.instructor,
                    creatorHandle: course.creatorHandle,
                    creatorAvatarUrl: course.creatorAvatarUrl,
                    creatorProfiles: course.creatorProfiles,
                    partnerBadge: "",
                    level: "Beginner",
                    format: "Full Course",
                    durationHours: course.durationHours,
                    thumbnailUrl: course.thumbnailUrl,
                    primaryYoutubeId: course.primaryYoutubeId,
                    skills: [],
                    outcomes: [],
                    prerequisites: [],
                    modules: [],
                  } as Course);
                  return (
                    <div
                      key={course.slug}
                      className="rounded-2xl border border-slate-200/90 bg-[#F9FAFB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CreatorAvatarStack
                          creators={rowCreators}
                          sizeClass="h-9 w-9 text-[10px]"
                          maxVisible={3}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#4F46E5] truncate">
                            {course.instructor}
                          </p>
                          <h3 className="font-bold text-sm text-[#0B1220] truncate">
                            {course.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {course.durationHours}h · {course.totalLessons || "Structured"} lessons
                            {course.isCustomImported ? " · Verified Edu Import" : ""}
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

            {/* Owner Management Settings Card */}
            {isOwner && (
              <section
                data-testid="team-owner-controls"
                className="rounded-3xl border border-slate-200 bg-white p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                    Owner Controls
                  </h2>
                  {team.inviteCode && (
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-mono-code font-bold text-[#4F46E5]">
                      Code: {team.inviteCode}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="edit-due-date"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Target Deadline
                    </label>
                    <input
                      id="edit-due-date"
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-target-score"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Target Quiz Mastery ({editTargetScore}%)
                    </label>
                    <input
                      id="edit-target-score"
                      type="range"
                      min={70}
                      max={100}
                      step={5}
                      value={editTargetScore}
                      onChange={(e) => setEditTargetScore(Number(e.target.value))}
                      className="w-full accent-[#4F46E5] h-10 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void handleOwnerPatch(
                        "save-meta",
                        { dueDate: editDueDate || null, targetScore: editTargetScore },
                        "Updated team deadline and target mastery score."
                      )
                    }
                    className="btn-press h-9 px-4 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Schedule
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void handleOwnerPatch(
                        "peer-privacy",
                        { showPeerScores: !team.showPeerScores },
                        !team.showPeerScores
                          ? "Peers can now view quiz percentages."
                          : "Quiz percentages hidden from peers (owner-only)."
                      )
                    }
                    className="btn-press h-9 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {team.showPeerScores ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#4F46E5]" />
                        <span>Peer Scores: On</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                        <span>Peer Scores: Hidden</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void handleOwnerPatch(
                        "rotate",
                        { rotateInviteCode: true },
                        "Rotated invite code — old invite links no longer grant access."
                      )
                    }
                    className="btn-press h-9 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1220] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Rotate Invite Code</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">
                    Archiving removes this pathway from active views and frees your starter slot.
                  </p>
                  {confirmArchive ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmArchive(false)}
                        className="h-8 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === "archive"}
                        onClick={() => void handleArchiveTeam()}
                        className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {busyAction === "archive" ? "Archiving..." : "Confirm Archive"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmArchive(true)}
                      className="h-8 px-3 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive Pathway</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <Sparkles className="w-3.5 h-3.5" />
                Creator 20% Attribution Pool
              </div>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Playback runs exclusively inside official YouTube embeds. On paid Teams Pro
                subscriptions, 20% of collected net seat revenue accrues to{" "}
                <strong>{assignedCourses.map((c) => c.instructor).join(", ")}</strong>.
              </p>
            </section>
          </div>

          {/* Right: Verified Join / Sync + Privacy-Safe Roster */}
          <div className="lg:col-span-5 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                {isJoined ? "Sync Verified Progress" : "Join Team Pathway"}
              </h2>

              {!user ? (
                <div className="rounded-2xl bg-indigo-50/60 border border-indigo-200 p-4 space-y-3">
                  <p className="text-xs text-[#0B1220] leading-relaxed">
                    Sign in with Google or email to verify your identity and automatically sync
                    your real quiz &amp; certificate progress.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleJoinOrSync()}
                    className="btn-press w-full h-10 rounded-full bg-[#4F46E5] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In to Join</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleJoinOrSync} className="space-y-3">
                  {!isOwner && !isJoined && (
                    <div>
                      <label
                        htmlFor="invite-code-input"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Invite Code
                      </label>
                      <input
                        id="invite-code-input"
                        type="text"
                        value={inviteInput}
                        onChange={(e) => setInviteInput(e.target.value)}
                        placeholder="Paste invite code from your team lead"
                        className="w-full h-10 px-3.5 rounded-full border border-slate-200 bg-[#F9FAFB] text-sm font-mono-code focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="btn-press w-full h-10 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {busyAction === "sync"
                      ? "Verifying on Server..."
                      : isJoined
                      ? "Re-Sync My Verified Progress"
                      : "Join & Sync Verified Progress"}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Progress is read directly from your signed-in Veyskill cloud account — manual
                    score editing is disabled.
                  </p>
                </form>
              )}

              {/* Roster */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Readiness Roster ({data?.memberCount ?? members.length})
                  </p>
                  {isOwner && (
                    <span className="text-[10.5px] font-semibold text-[#0D9488]">
                      Owner View (Emails Visible)
                    </span>
                  )}
                </div>

                {!canViewRoster ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center space-y-1">
                    <Lock className="w-4 h-4 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-[#0B1220]">
                      Private Member Roster
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Open this workspace with a valid invite link or sign in as the owner to
                      view member readiness.
                    </p>
                  </div>
                ) : (
                  members.map((m) => {
                    const meetsTarget =
                      typeof m.averageScore === "number" && m.averageScore >= team.targetScore;
                    const isSelf = Boolean(user?.uid && m.uid === user.uid);
                    return (
                      <div
                        key={m.memberId}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-[#0B1220] truncate">
                              {m.name}
                              {isSelf ? " (You)" : ""}
                            </p>
                            {m.role === "owner" && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-[9.5px] font-bold text-[#4F46E5]">
                                Owner
                              </span>
                            )}
                          </div>
                          {isOwner && m.email && (
                            <p className="text-[10.5px] text-slate-400 truncate">{m.email}</p>
                          )}
                          <p className="text-[11px] text-slate-500">
                            {m.completedSlugs?.length ?? 0}/{assignedCourses.length} certified ·{" "}
                            {m.percentComplete ?? 0}% lessons
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {typeof m.averageScore === "number" ? (
                            <span
                              className={`px-2.5 py-1 rounded-full border text-xs font-mono-code font-bold ${
                                meetsTarget
                                  ? "bg-teal-50 border-teal-200 text-[#0D9488]"
                                  : "bg-white border-slate-200 text-[#4F46E5]"
                              }`}
                            >
                              {m.averageScore}%
                            </span>
                          ) : (
                            <span className="px-2 py-1 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-400">
                              Hidden
                            </span>
                          )}
                          {isOwner && m.role !== "owner" && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => void handleRemoveMember(m.memberId, m.name)}
                              aria-label={`Remove ${m.name}`}
                              className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
