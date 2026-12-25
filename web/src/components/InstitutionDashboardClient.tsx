"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GraduationCap,
  Landmark,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { subscribeInstitutionActivity } from "@/lib/cloudClient";
import type {
  InstitutionCourseSummary,
  InstitutionMemberRecord,
  InstitutionRecord,
  InstitutionStatsSummary,
} from "@/lib/types";

interface TopLearnerItem {
  rank: number;
  uid: string;
  publicName: string;
  totalXp: number;
  completedLessons: number;
  certificatesCount: number;
}

interface DashboardPayload {
  role: "admin" | "university-viewer" | "student";
  institution: InstitutionRecord;
  assignedCourses: InstitutionCourseSummary[];
  stats?: InstitutionStatsSummary;
  members: InstitutionMemberRecord[];
  self?: InstitutionMemberRecord;
  topLearners: TopLearnerItem[];
  pagination?: { page: number; pageSize: number; total: number; hasMore: boolean };
}

export function InstitutionDashboardClient({ instId }: { instId: string }) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [affCode, setAffCode] = useState("");
  const [affBusy, setAffBusy] = useState(false);
  const [affStatus, setAffStatus] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (q = "") => {
      try {
        const res = await fetch(
          `/api/institutions/${encodeURIComponent(instId)}${q ? `?q=${encodeURIComponent(q)}` : ""}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as DashboardPayload & { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          setErrorMsg(json.error || "Unable to load institutional dashboard.");
          return;
        }
        setData(json);
        setErrorMsg(null);
      } catch {
        setErrorMsg("Network error while loading dashboard.");
      } finally {
        setLoading(false);
      }
    },
    [instId]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard]);

  // Real-time refresh only for coordinators / university viewers
  useEffect(() => {
    if (!data || data.role === "student") return;
    return subscribeInstitutionActivity(instId, () => {
      void loadDashboard(searchTerm);
    });
  }, [data, instId, loadDashboard, searchTerm]);

  useEffect(() => {
    if (!data?.institution?.joinCode || typeof window === "undefined") return;
    const url = `${window.location.origin}/join/${data.institution.joinCode}`;
    void import("qrcode")
      .then((QR) => QR.toDataURL(url, { width: 160, margin: 1 }))
      .then(setQrDataUrl)
      .catch(() => {});
  }, [data?.institution?.joinCode]);

  const handleCopyJoinLink = async () => {
    if (!data?.institution?.joinCode || typeof window === "undefined") return;
    const url = `${window.location.origin}/join/${data.institution.joinCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleRotateCode = async () => {
    if (rotating) return;
    setRotating(true);
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(instId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate-join-code" }),
      });
      if (res.ok) await loadDashboard(searchTerm);
    } finally {
      setRotating(false);
    }
  };

  const handleAcceptUniversity = async (e: FormEvent) => {
    e.preventDefault();
    if (affBusy || !affCode.trim()) return;
    setAffBusy(true);
    setAffStatus(null);
    try {
      const res = await fetch(
        `/api/institutions/${encodeURIComponent(instId)}/accept-university`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ affiliationCode: affCode.trim().toUpperCase() }),
        }
      );
      const json = (await res.json()) as { ok?: boolean; parentUniversityName?: string; error?: string };
      if (!res.ok || !json.ok) {
        setAffStatus(json.error || "Could not link to university.");
        return;
      }
      setAffStatus(`Linked under ${json.parentUniversityName || "university"}!`);
      setAffCode("");
      await loadDashboard(searchTerm);
    } finally {
      setAffBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <Navbar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 space-y-6">
          <div className="h-28 rounded-3xl bg-white border border-slate-200 animate-pulse" />
          <div className="grid sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-20">
          <div className="max-w-md w-full rounded-3xl border border-slate-200 bg-white p-8 text-center space-y-4">
            <h1 className="font-display text-2xl font-extrabold">Dashboard unavailable</h1>
            <p className="text-sm text-slate-600">{errorMsg || "Access denied."}</p>
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#0B1220] text-white text-xs font-semibold"
            >
              Go to Student Dashboard
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { institution, assignedCourses, stats, members, role, topLearners } = data;
  const joinUrl =
    typeof window !== "undefined" && institution.joinCode
      ? `${window.location.origin}/join/${institution.joinCode}`
      : `/join/${institution.joinCode}`;
  const isAdmin = role === "admin";
  const TypeIcon = institution.type === "coaching" ? Users : GraduationCap;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Header Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-[0_18px_50px_-24px_rgba(11,18,32,0.1)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
                <TypeIcon className="w-3.5 h-3.5" />
                <span>{institution.type}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {institution.verificationBadge === "domain-verified"
                    ? "Domain Verified"
                    : "Verified Email"}
                </span>
              </span>
              {institution.parentUniversityName && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                  <Landmark className="w-3 h-3" />
                  <span>{institution.parentUniversityName}</span>
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
              {institution.name}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {institution.city}, {institution.state} · {assignedCourses.length}/3 courses assigned
            </p>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied Join Link" : "Copy Student Join Link"}</span>
              </button>
              <a
                href={`/api/institutions/${encodeURIComponent(instId)}/export`}
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </a>
            </div>
          )}
        </section>

        {/* Coordinator KPI Row */}
        {role !== "student" && stats && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { label: "Enrolled Students", value: stats.totalEnrolled, sub: `${stats.activeLast7d} active (7d)` },
              { label: "Avg Completion", value: `${stats.avgPercentComplete}%`, sub: `${stats.courseCompletions} course finishes` },
              { label: "Avg Quiz Score", value: stats.avgQuizScore > 0 ? `${stats.avgQuizScore}%` : "—", sub: `${stats.totalLessonsCompleted} lessons done` },
              { label: "Certificates Issued", value: stats.certificatesIssued, sub: "QR SHA-256 verified" },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-1"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {kpi.label}
                </p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1220]">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500">{kpi.sub}</p>
              </div>
            ))}
          </section>
        )}

        {/* Courses + Share Link / QR */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`min-w-0 ${isAdmin ? "lg:col-span-8" : "lg:col-span-12"} rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4`}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                Assigned Courses ({assignedCourses.length}/3)
              </h2>
              {isAdmin && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Max 3 tracks per workspace
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {assignedCourses.map((c) => {
                const selfProg = data.self?.courseProgress?.[c.slug];
                return (
                  <Link
                    key={c.slug}
                    href={`/learn/${c.slug}`}
                    className="group rounded-2xl border border-slate-200 hover:border-[#4F46E5]/50 bg-[#F8FAFC] p-3 flex flex-col gap-2.5 transition-colors"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.thumbnailUrl}
                      alt=""
                      className="w-full aspect-video rounded-xl object-cover bg-slate-200"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B1220] group-hover:text-[#4F46E5] line-clamp-2">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {c.totalLessons} lessons · {c.durationHours}h
                      </p>
                    </div>
                    {selfProg && (
                      <div className="mt-auto space-y-1">
                        <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                          <span>{selfProg.percentComplete}% complete</span>
                          {selfProg.completed && <span className="text-emerald-600">Done</span>}
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#4F46E5] rounded-full"
                            style={{ width: `${selfProg.percentComplete}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {isAdmin && (
            <div className="min-w-0 lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold">Student Join Link</h2>
              <div className="flex items-center gap-3">
                {qrDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt="Student cohort QR join code"
                    className="w-24 h-24 rounded-xl border border-slate-200 shrink-0"
                  />
                )}
                <div className="min-w-0 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Code: <span className="font-mono-code text-[#0B1220]">{institution.joinCode}</span>
                  </p>
                  <p className="text-[11px] font-mono-code text-slate-600 break-all bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5">
                    {joinUrl}
                  </p>
                  <button
                    type="button"
                    disabled={rotating}
                    onClick={handleRotateCode}
                    className="text-[11px] font-semibold text-slate-600 hover:text-[#4F46E5] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${rotating ? "animate-spin" : ""}`} />
                    <span>Rotate code</span>
                  </button>
                </div>
              </div>

              {institution.type === "college" && !institution.parentUniversityId && (
                <form
                  onSubmit={handleAcceptUniversity}
                  className="pt-4 border-t border-slate-100 space-y-2"
                >
                  <label className="text-xs font-bold text-[#0B1220] block">
                    Link under a University
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={affCode}
                      onChange={(e) => setAffCode(e.target.value.toUpperCase())}
                      placeholder="UNI-XXXXXX"
                      className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-mono-code"
                    />
                    <button
                      type="submit"
                      disabled={affBusy}
                      className="btn-press h-9 px-3 rounded-xl bg-[#0B1220] text-white text-xs font-semibold cursor-pointer"
                    >
                      {affBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Link"}
                    </button>
                  </div>
                  {affStatus && (
                    <p className="text-[11px] font-semibold text-indigo-700">{affStatus}</p>
                  )}
                </form>
              )}
            </div>
          )}
        </section>

        {/* Roster & Institution Top Learners */}
        {role !== "student" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="min-w-0 lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold">Student Progress Roster</h2>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      void loadDashboard(e.target.value);
                    }}
                    placeholder="Filter by student name..."
                    className="w-full h-9 pl-9 pr-3 rounded-full border border-slate-200 bg-[#F8FAFC] text-xs"
                  />
                </div>
              </div>

              {members.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2">
                  <Users className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-[#0B1220]">No students enrolled yet</p>
                  <p className="text-xs text-slate-500">
                    Share your join link or QR code above — every learner who signs in appears here automatically.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10.5px] uppercase tracking-wider text-slate-400">
                        <th className="pb-2.5 pr-3 font-bold">Student</th>
                        <th className="pb-2.5 px-3 font-bold">Progress</th>
                        <th className="pb-2.5 px-3 font-bold">Quiz Avg</th>
                        <th className="pb-2.5 pl-3 font-bold text-right">Certificates</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.map((m) => (
                        <tr key={m.memberDocId}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#0B1220]">{m.name}</p>
                            {m.email && <p className="text-[11px] text-slate-500">{m.email}</p>}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 min-w-[110px]">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full bg-[#4F46E5] rounded-full"
                                  style={{ width: `${m.percentComplete}%` }}
                                />
                              </div>
                              <span className="font-mono-code font-bold text-slate-700 w-9 text-right">
                                {m.percentComplete}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono-code font-semibold text-slate-700">
                            {m.averageQuizScore > 0 ? `${m.averageQuizScore}%` : "—"}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {m.certificatesCount > 0 ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                <Award className="w-3.5 h-3.5" />
                                {m.certificatesCount}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="min-w-0 lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                <h2 className="font-display text-lg font-bold">Top Learners</h2>
              </div>
              {topLearners.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Real rankings appear automatically as enrolled students complete lectures and assessments.
                </p>
              ) : (
                <ol className="space-y-2.5">
                  {topLearners.slice(0, 10).map((entry) => (
                    <li
                      key={entry.uid}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-[#F8FAFC] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-code font-extrabold text-slate-500 w-5">
                          #{entry.rank}
                        </span>
                        <span className="font-semibold text-[#0B1220] truncate">
                          {entry.publicName}
                        </span>
                      </div>
                      <span className="font-mono-code font-bold text-[#4F46E5] shrink-0">
                        {entry.totalXp} XP
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {role === "admin" && institution.parentUniversityId && (
                <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Syncing rollup to {institution.parentUniversityName}</span>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
