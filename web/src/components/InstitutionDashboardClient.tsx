"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  Landmark,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CourseThumb, InstitutionCoursePicker } from "@/components/InstitutionCoursePicker";
import { subscribeInstitutionActivity } from "@/lib/cloudClient";
import type { InstitutionCatalogItem } from "@/lib/institutionServer";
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
  photoUrl?: string;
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

type RosterSort = "progress" | "quiz" | "certs";

export function InstitutionDashboardClient({
  instId,
  initialCourses,
}: {
  instId: string;
  initialCourses: InstitutionCatalogItem[];
}) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  // Roster search (debounced + AbortController) + sort + pagination
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<RosterSort>("progress");
  const [loadingMore, setLoadingMore] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Edit / Swap Courses modal drawer
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapSlugs, setSwapSlugs] = useState<string[]>([]);
  const [savingSwap, setSavingSwap] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);

  // Inline coordinator settings
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [targetScore, setTargetScore] = useState<number>(75);
  const [shareEmails, setShareEmails] = useState<boolean>(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // QR poster modal
  const [posterOpen, setPosterOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // University link form
  const [affCode, setAffCode] = useState("");
  const [affBusy, setAffBusy] = useState(false);
  const [affStatus, setAffStatus] = useState<string | null>(null);
  const [brokenPhotos, setBrokenPhotos] = useState<Record<string, true>>({});

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Debounce roster search input (250ms)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadDashboard = useCallback(
    async (opts?: { q?: string; sort?: RosterSort; page?: number; append?: boolean }) => {
      const q = opts?.q ?? debouncedSearch;
      const sort = opts?.sort ?? sortBy;
      const page = opts?.page ?? 1;
      const append = Boolean(opts?.append);

      if (!append) {
        abortRef.current?.abort();
        abortRef.current = new AbortController();
      } else {
        setLoadingMore(true);
      }

      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        params.set("sort", sort);
        params.set("page", String(page));
        params.set("limit", "25");

        const res = await fetch(
          `/api/institutions/${encodeURIComponent(instId)}?${params.toString()}`,
          {
            cache: "no-store",
            signal: append ? undefined : abortRef.current?.signal,
          }
        );
        const json = (await res.json()) as DashboardPayload & {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !json.ok) {
          setErrorMsg(json.error || "Unable to load institutional dashboard.");
          return;
        }
        setData((prev) => {
          if (append && prev) {
            const seen = new Set(prev.members.map((m) => m.memberDocId));
            const merged = [...prev.members];
            for (const m of json.members) {
              if (!seen.has(m.memberDocId)) merged.push(m);
            }
            return { ...json, members: merged };
          }
          return json;
        });
        setTargetScore(json.institution.targetScore ?? 75);
        setShareEmails(Boolean(json.institution.shareStudentContactsWithUniversity));
        setErrorMsg(null);
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setErrorMsg("Network error while loading dashboard.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [instId, debouncedSearch, sortBy]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
    }, 0);
    return () => window.clearTimeout(t);
  }, [debouncedSearch, sortBy, loadDashboard]);

  // Real-time refresh only for coordinators / university viewers
  useEffect(() => {
    if (!data || data.role === "student") return;
    return subscribeInstitutionActivity(instId, () => {
      void loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
    });
  }, [data, instId, loadDashboard, debouncedSearch, sortBy]);

  useEffect(() => {
    if (!data?.institution?.joinCode || typeof window === "undefined") return;
    const url = `${window.location.origin}/join/${data.institution.joinCode}`;
    void import("qrcode")
      .then((QR) => QR.toDataURL(url, { width: 280, margin: 1 }))
      .then(setQrDataUrl)
      .catch(() => {});
  }, [data?.institution?.joinCode]);

  const perCourseAvg = useMemo(() => {
    if (!data) return new Map<string, number>();
    const map = new Map<string, number>();
    for (const c of data.assignedCourses) {
      let sum = 0;
      let count = 0;
      for (const m of data.members) {
        const cp = m.courseProgress?.[c.slug];
        if (cp) {
          sum += cp.percentComplete ?? 0;
          count += 1;
        }
      }
      map.set(c.slug, count > 0 ? Math.round(sum / count) : 0);
    }
    return map;
  }, [data]);

  const handleCopyJoinLink = async () => {
    if (!data?.institution?.joinCode || typeof window === "undefined") return;
    const url = `${window.location.origin}/join/${data.institution.joinCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showToast("Student join link copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyCourseLink = async (slug: string) => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/learn/${slug}`);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1600);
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
      if (res.ok) {
        showToast("New join code generated. Old links stopped working.");
        await loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
      }
    } finally {
      setRotating(false);
    }
  };

  const handleOpenSwap = () => {
    if (!data) return;
    setSwapSlugs(data.assignedCourses.map((c) => c.slug));
    setSwapError(null);
    setSwapOpen(true);
  };

  const handleSaveSwap = async () => {
    if (swapSlugs.length === 0) {
      setSwapError("Tick at least 1 verified course (up to 3 maximum).");
      return;
    }
    setSavingSwap(true);
    setSwapError(null);
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(instId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", courseSlugs: swapSlugs }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        recomputedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setSwapError(json.error || "Could not update courses right now.");
        return;
      }
      setSwapOpen(false);
      showToast(
        `Courses updated (${swapSlugs.length}/3)${
          json.recomputedCount ? ` · recomputed ${json.recomputedCount} learners` : ""
        }.`
      );
      await loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
    } catch {
      setSwapError("Network error while saving course selection.");
    } finally {
      setSavingSwap(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(instId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          targetScore,
          shareStudentContactsWithUniversity: shareEmails,
        }),
      });
      if (res.ok) {
        showToast("Workspace settings saved.");
        setSettingsOpen(false);
        await loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
      }
    } finally {
      setSavingSettings(false);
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
      const json = (await res.json()) as {
        ok?: boolean;
        parentUniversityName?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setAffStatus(json.error || "Could not link to university.");
        return;
      }
      setAffStatus(`Linked under ${json.parentUniversityName || "university"}!`);
      setAffCode("");
      await loadDashboard({ q: debouncedSearch, sort: sortBy, page: 1 });
    } finally {
      setAffBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <Navbar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="h-28 rounded-3xl bg-white border border-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
          <div className="h-64 rounded-3xl bg-white border border-slate-200 animate-pulse" />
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

  const { institution, assignedCourses, stats, members, role, topLearners, pagination } = data;
  const joinUrl =
    typeof window !== "undefined" && institution.joinCode
      ? `${window.location.origin}/join/${institution.joinCode}`
      : `/join/${institution.joinCode}`;
  const isAdmin = role === "admin";
  const TypeIcon = institution.type === "coaching" ? Users : GraduationCap;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Join ${institution.name} on Veyskill to complete your assigned courses and earn QR-verified certificates: ${joinUrl}`
  )}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />

      {/* Printable QR Poster Mode */}
      {posterOpen && isAdmin && institution.joinCode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Printable cohort QR poster"
          data-testid="qr-poster-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="print-only-full w-full max-w-md rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-5 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setPosterOpen(false)}
              aria-label="Close poster preview"
              className="no-print absolute top-4 right-4 h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#4F46E5]">
                Scan to Enroll · Veyskill
              </p>
              <h2 className="font-display text-2xl font-extrabold text-[#0B1220]">
                {institution.name}
              </h2>
              <p className="text-xs text-slate-500">
                {institution.city}, {institution.state} · {assignedCourses.length} assigned courses
              </p>
            </div>
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`QR code to join ${institution.name}`}
                className="w-56 h-56 mx-auto rounded-2xl border border-slate-200 p-2 bg-white"
              />
            )}
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-mono-code font-bold text-[#0B1220]">
              Code: {institution.joinCode}
            </div>
            <p className="text-[11px] text-slate-500 break-all">{joinUrl}</p>
            <div className="no-print flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Poster</span>
              </button>
              <button
                type="button"
                onClick={() => setPosterOpen(false)}
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Swap Courses Modal Drawer */}
      {swapOpen && isAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit assigned courses"
          data-testid="course-swap-modal"
          className="no-print fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h2 className="font-display text-xl font-extrabold text-[#0B1220]">
                  Edit Assigned Courses
                </h2>
                <p className="text-xs text-slate-500">
                  Student completion scores recompute automatically after saving.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapOpen(false)}
                aria-label="Close course picker"
                className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <InstitutionCoursePicker
              courses={initialCourses}
              selectedSlugs={swapSlugs}
              onChange={(next) => {
                setSwapError(null);
                setSwapSlugs(next);
              }}
              onCapHit={(msg) => setSwapError(msg)}
              compact
              maxListHeightClass="max-h-[340px]"
            />

            {swapError && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {swapError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSwapOpen(false)}
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingSwap || swapSlugs.length === 0}
                onClick={handleSaveSwap}
                data-testid="save-course-swap-btn"
                className="btn-press h-10 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-55 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingSwap && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Courses ({swapSlugs.length}/3)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="no-print flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {toastMsg && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between gap-2"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {toastMsg}
            </span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              aria-label="Dismiss message"
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Header Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-[0_18px_50px_-24px_rgba(11,18,32,0.1)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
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
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied!" : "Copy Join Link"}</span>
              </button>
              <a
                href={`/api/institutions/${encodeURIComponent(instId)}/export`}
                className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </a>
              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                aria-expanded={settingsOpen}
                className="btn-press h-10 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            </div>
          )}
        </section>

        {/* Inline Coordinator Settings Strip */}
        {isAdmin && settingsOpen && (
          <section className="rounded-3xl border border-indigo-200 bg-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <label className="flex items-center gap-2 font-semibold text-[#0B1220]">
                <span>Target Quiz Score:</span>
                <input
                  type="number"
                  min={70}
                  max={100}
                  value={targetScore}
                  onChange={(e) =>
                    setTargetScore(Math.max(70, Math.min(100, Number(e.target.value) || 75)))
                  }
                  className="w-16 h-8 px-2 rounded-lg border border-slate-200 bg-[#F8FAFC] font-mono-code text-center"
                />
                <span className="text-slate-500">%</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={shareEmails}
                  onChange={(e) => setShareEmails(e.target.checked)}
                  className="accent-[#4F46E5]"
                />
                <span>Share student emails with parent University</span>
              </label>
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSaveSettings}
              className="btn-press h-9 px-5 rounded-full bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
            >
              {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Settings</span>
            </button>
          </section>
        )}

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
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1220] tabular-nums">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500">{kpi.sub}</p>
              </div>
            ))}
          </section>
        )}

        {/* Assigned Courses with Thumbnails + Cohort Avg Progress & Share Toolkit */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className={`min-w-0 ${isAdmin ? "lg:col-span-8" : "lg:col-span-12"} rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Assigned Courses ({assignedCourses.length}/3)
                </h2>
                <p className="text-xs text-slate-500">
                  Cohort completion averages update automatically as students learn.
                </p>
              </div>
              {isAdmin && institution.type !== "university" && (
                <button
                  type="button"
                  onClick={handleOpenSwap}
                  data-testid="open-course-swap-btn"
                  className="btn-press h-8 px-3.5 rounded-full border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[#4F46E5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit / Swap Courses</span>
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {assignedCourses.map((c, idx) => {
                const selfProg = data.self?.courseProgress?.[c.slug];
                const avgPct = perCourseAvg.get(c.slug) ?? 0;
                const displayPct = role === "student" ? selfProg?.percentComplete ?? 0 : avgPct;
                return (
                  <div
                    key={c.slug}
                    className="group rounded-2xl border border-slate-200 hover:border-[#4F46E5]/50 bg-[#F8FAFC] overflow-hidden flex flex-col transition-colors"
                  >
                    <Link href={`/learn/${c.slug}`} className="relative aspect-video bg-slate-200 block overflow-hidden">
                      <CourseThumb
                        item={{ thumbnailUrl: c.thumbnailUrl, title: c.title }}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-200"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0B1220]/78 text-white text-[10px] font-mono-code font-bold">
                        #{idx + 1}
                      </span>
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-[#0B1220]/78 text-white text-[10px] font-mono-code font-bold">
                        {c.durationHours}h
                      </span>
                    </Link>

                    <div className="p-3 flex-1 flex flex-col gap-2.5">
                      <div className="min-w-0">
                        <Link
                          href={`/learn/${c.slug}`}
                          className="text-xs font-bold text-[#0B1220] group-hover:text-[#4F46E5] line-clamp-2"
                        >
                          {c.title}
                        </Link>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {c.totalLessons} lessons · {c.categoryLabel}
                        </p>
                      </div>

                      <div className="mt-auto space-y-1.5">
                        <div className="flex justify-between text-[10px] font-semibold text-slate-600 tabular-nums">
                          <span>{role === "student" ? "Your progress" : "Cohort avg"}</span>
                          <span>{displayPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#4F46E5] rounded-full transition-[width] duration-300"
                            style={{ width: `${displayPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <Link
                            href={`/learn/${c.slug}`}
                            className="text-[11px] font-bold text-[#4F46E5] hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleCopyCourseLink(c.slug)}
                            className="text-[11px] font-semibold text-slate-500 hover:text-[#0B1220] cursor-pointer"
                          >
                            {copiedSlug === c.slug ? "Copied!" : "Copy link"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isAdmin && (
            <div className="min-w-0 lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Student Join Link</h2>
                <span className="font-mono-code text-[11px] font-bold text-[#4F46E5] bg-indigo-50 px-2 py-0.5 rounded-md">
                  {institution.joinCode}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {qrDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPosterOpen(true)}
                    title="Click to enlarge & print QR poster"
                    className="shrink-0 rounded-xl border border-slate-200 p-1 hover:border-[#4F46E5] cursor-pointer transition-colors"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="Student cohort QR join code"
                      className="w-22 h-22 rounded-lg"
                    />
                  </button>
                )}
                <div className="min-w-0 space-y-2">
                  <p className="text-[11px] font-mono-code text-slate-600 break-all bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5">
                    {joinUrl}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-press h-7 px-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setPosterOpen(true)}
                      data-testid="open-qr-poster-btn"
                      className="btn-press h-7 px-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print QR</span>
                    </button>
                    <button
                      type="button"
                      disabled={rotating}
                      onClick={handleRotateCode}
                      className="h-7 px-2 rounded-full text-[10px] font-semibold text-slate-600 hover:text-[#4F46E5] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${rotating ? "animate-spin" : ""}`} />
                      <span>Rotate</span>
                    </button>
                  </div>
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

        {/* Roster & Top Learners */}
        {role !== "student" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="min-w-0 lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold">Student Progress Roster</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full bg-slate-100 p-0.5 border border-slate-200/80">
                    {(
                      [
                        { id: "progress", label: "Progress" },
                        { id: "quiz", label: "Quiz Avg" },
                        { id: "certs", label: "Certs" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortBy(opt.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                          sortBy === opt.id
                            ? "bg-white text-[#0B1220] shadow-xs"
                            : "text-slate-500 hover:text-[#0B1220]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      data-testid="roster-search-input"
                      placeholder="Filter students..."
                      className="w-full h-9 pl-9 pr-3 rounded-full border border-slate-200 bg-[#F8FAFC] text-xs focus:bg-white focus:border-[#4F46E5] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {members.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2">
                  <Users className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-[#0B1220]">
                    {debouncedSearch ? "No matching students" : "No students enrolled yet"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {debouncedSearch
                      ? "Try clearing your search filter."
                      : "Share your join link, WhatsApp message, or QR poster — enrolled learners appear here live."}
                  </p>
                </div>
              ) : (
                <>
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
                                <span className="font-mono-code font-bold text-slate-700 w-9 text-right tabular-nums">
                                  {m.percentComplete}%
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono-code font-semibold text-slate-700 tabular-nums">
                              {m.averageQuizScore > 0 ? `${m.averageQuizScore}%` : "—"}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              {m.certificatesCount > 0 ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold tabular-nums">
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

                  {pagination?.hasMore && (
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() =>
                        void loadDashboard({
                          q: debouncedSearch,
                          sort: sortBy,
                          page: pagination.page + 1,
                          append: true,
                        })
                      }
                      className="btn-press w-full h-9 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#0B1220] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>
                        Load more students ({pagination.total - members.length} remaining)
                      </span>
                    </button>
                  )}
                </>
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
                        <span className="font-mono-code font-extrabold text-slate-500 w-5 shrink-0">
                          #{entry.rank}
                        </span>
                        <span className="h-7 w-7 rounded-full overflow-hidden bg-indigo-100 text-[#4F46E5] font-display font-extrabold text-[11px] inline-flex items-center justify-center shrink-0">
                          {entry.photoUrl && !brokenPhotos[entry.uid] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={entry.photoUrl}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenPhotos((prev) => ({ ...prev, [entry.uid]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            entry.publicName.slice(0, 1).toUpperCase()
                          )}
                        </span>
                        <span className="font-semibold text-[#0B1220] truncate">
                          {entry.publicName}
                        </span>
                      </div>
                      <span className="font-mono-code font-bold text-[#4F46E5] shrink-0 tabular-nums">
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
