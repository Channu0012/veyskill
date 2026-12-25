"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Building2,
  Download,
  ExternalLink,
  Landmark,
  Loader2,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CURATED_COURSES } from "@/data/courses";
import type { InstitutionRecord, UniversityCollegeMirror } from "@/lib/types";

interface UniPayload {
  university: InstitutionRecord;
  colleges: UniversityCollegeMirror[];
  stats: {
    totalColleges: number;
    totalEnrolled: number;
    totalLessonsCompleted: number;
    courseCompletions: number;
    certificatesIssued: number;
    avgPercentComplete: number;
    avgQuizScore: number;
  };
}

export function UniversityDashboardClient({ uniId }: { uniId: string }) {
  const [data, setData] = useState<UniPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add constituent college
  const [showAdd, setShowAdd] = useState(false);
  const [colName, setColName] = useState("");
  const [colEmail, setColEmail] = useState("");
  const [colCoord, setColCoord] = useState("");
  const [colCourses, setColCourses] = useState<string[]>([CURATED_COURSES[0]?.slug || ""]);
  const [adding, setAdding] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Invite existing college
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);

  const loadHub = useCallback(async () => {
    try {
      const res = await fetch(`/api/universities/${encodeURIComponent(uniId)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as UniPayload & { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || "Unable to load university hub.");
        return;
      }
      setData(json);
      setErrorMsg(null);
    } catch {
      setErrorMsg("Network error while loading university hub.");
    } finally {
      setLoading(false);
    }
  }, [uniId]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadHub();
    }, 0);
    return () => clearTimeout(t);
  }, [loadHub]);

  const handleAddCollege = async (e: FormEvent) => {
    e.preventDefault();
    setAdding(true);
    setActionMsg(null);
    try {
      const res = await fetch(`/api/universities/${encodeURIComponent(uniId)}/colleges`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: colName,
          officialEmail: colEmail,
          coordinatorName: colCoord,
          courseSlugs: colCourses.filter(Boolean).slice(0, 3),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setActionMsg(json.error || "Could not provision college.");
        return;
      }
      setColName("");
      setColEmail("");
      setColCoord("");
      setShowAdd(false);
      setActionMsg("Verification email sent to the college coordinator.");
      await loadHub();
    } finally {
      setAdding(false);
    }
  };

  const handleInviteExisting = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setActionMsg(null);
    try {
      const res = await fetch(
        `/api/universities/${encodeURIComponent(uniId)}/link-requests`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ collegeEmail: inviteEmail.trim() }),
        }
      );
      const json = (await res.json()) as { message?: string; error?: string };
      setInviteEmail("");
      setActionMsg(json.message || json.error || "Invite processed.");
    } finally {
      setInviting(false);
    }
  };

  const handleUnlink = async (collegeId: string) => {
    await fetch(
      `/api/universities/${encodeURIComponent(uniId)}/colleges/${encodeURIComponent(collegeId)}`,
      { method: "DELETE" }
    );
    await loadHub();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <Navbar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12">
          <div className="h-32 rounded-3xl bg-white border border-slate-200 animate-pulse" />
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
            <h1 className="font-display text-2xl font-extrabold">University hub unavailable</h1>
            <p className="text-sm text-slate-600">{errorMsg || "Access denied."}</p>
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-[#0B1220] text-white text-xs font-semibold"
            >
              Return to Dashboard
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { university, colleges, stats } = data;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1220]">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-bold uppercase tracking-wider text-[#4F46E5]">
                <Landmark className="w-3.5 h-3.5" />
                University Hub
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Domain Verified
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{university.name}</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {university.city}, {university.state} · {stats.totalColleges} affiliated campuses
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setShowAdd((prev) => !prev)}
              className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Constituent College</span>
            </button>
            <a
              href={`/api/universities/${encodeURIComponent(uniId)}/export`}
              className="btn-press h-10 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Rollup CSV</span>
            </a>
          </div>
        </section>

        {actionMsg && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-900">
            {actionMsg}
          </div>
        )}

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: "Affiliated Colleges", value: stats.totalColleges },
            { label: "Total Students", value: stats.totalEnrolled },
            { label: "Avg Completion", value: `${stats.avgPercentComplete}%` },
            { label: "Certificates Issued", value: stats.certificatesIssued },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {k.label}
              </p>
              <p className="font-display text-3xl font-extrabold mt-1">{k.value}</p>
            </div>
          ))}
        </section>

        {showAdd && (
          <form
            onSubmit={handleAddCollege}
            className="rounded-3xl border border-indigo-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-lg font-bold">Provision New Constituent College</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                required
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="College name"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs"
              />
              <input
                required
                type="email"
                value={colEmail}
                onChange={(e) => setColEmail(e.target.value)}
                placeholder="official@college.edu.in"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs"
              />
              <input
                required
                value={colCoord}
                onChange={(e) => setColCoord(e.target.value)}
                placeholder="Coordinator full name"
                className="h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Assign up to 3 courses ({colCourses.length}/3)
              </p>
              <div className="flex flex-wrap gap-2">
                {CURATED_COURSES.slice(0, 6).map((c) => {
                  const picked = colCourses.includes(c.slug);
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() =>
                        setColCourses((prev) =>
                          prev.includes(c.slug)
                            ? prev.filter((x) => x !== c.slug)
                            : prev.length < 3
                            ? [...prev, c.slug]
                            : prev
                        )
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                        picked
                          ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                          : "bg-white border-slate-200 text-slate-700"
                      }`}
                    >
                      {c.title.slice(0, 32)}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              disabled={adding || colCourses.length === 0}
              className="btn-press h-10 px-5 rounded-full bg-[#0B1220] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {adding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Send Verification Email & Add College</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="min-w-0 lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Affiliated Colleges Rollup</h2>
            {colleges.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2">
                <Building2 className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-bold">No colleges linked yet</p>
                <p className="text-xs text-slate-500">
                  Add a constituent college or send a 1-time affiliation code to link an existing campus.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[10.5px] uppercase tracking-wider text-slate-400">
                      <th className="pb-2.5 pr-3 font-bold">College</th>
                      <th className="pb-2.5 px-3 font-bold">Students</th>
                      <th className="pb-2.5 px-3 font-bold">Completion</th>
                      <th className="pb-2.5 px-3 font-bold">Certs</th>
                      <th className="pb-2.5 pl-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {colleges.map((c) => (
                      <tr key={c.collegeId}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[#0B1220]">{c.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {c.city} · {c.courseSlugs.length}/3 courses · {c.status}
                          </p>
                        </td>
                        <td className="py-3 px-3 font-mono-code font-bold">{c.totalEnrolled}</td>
                        <td className="py-3 px-3 font-mono-code font-semibold">
                          {c.avgPercentComplete}%
                        </td>
                        <td className="py-3 px-3 font-mono-code font-semibold text-emerald-700">
                          {c.certificatesIssued}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <Link
                            href={`/institution/${c.collegeId}`}
                            className="inline-flex items-center gap-1 text-[#4F46E5] font-semibold mr-3 hover:underline"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleUnlink(c.collegeId)}
                            aria-label={`Unlink ${c.name}`}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form
            onSubmit={handleInviteExisting}
            className="min-w-0 lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3 h-fit"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5]">
              <Mail className="w-4 h-4" />
              <span>Link Existing College</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Send a one-time affiliation code (`UNI-XXXXXX`). The college coordinator approves
              the link inside their own dashboard.
            </p>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="placement@existingcollege.edu.in"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs"
            />
            <button
              type="submit"
              disabled={inviting}
              className="btn-press w-full h-10 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold cursor-pointer"
            >
              {inviting ? "Sending..." : "Send Affiliation Code"}
            </button>
          </form>
        </section>
      </main>
      <Footer />
    </div>
  );
}
