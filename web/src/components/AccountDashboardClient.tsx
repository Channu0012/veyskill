"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Cloud,
  KeyRound,
  Layers,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useVeyskillAuth } from "@/components/AuthProvider";
import {
  computeCourseCompletion,
  getAllAvailableCourses,
  getAllProgressMap,
  getCustomCourses,
  getEarnedCertificates,
  setLearnerName,
} from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { VeyskillUser } from "@/lib/types";

export function AccountDashboardClient() {
  const rev = useStorageRevision();
  const { user, authLoading, cloudSyncing, applyAuthenticatedUser, signOut } =
    useVeyskillAuth();

  const [hasPassword, setHasPassword] = useState<boolean>(false);
  const [nameEdit, setNameEdit] = useState<string>("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/auth/session?details=1", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasPassword?: boolean; user?: VeyskillUser | null } | null) => {
        if (active && data?.user) {
          setHasPassword(Boolean(data.hasPassword));
          setNameEdit((prev) => prev || data.user?.displayName || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const dashboardData = useMemo(() => {
    if (rev < 0) {
      return {
        inProgress: [],
        customCourses: [],
        certificates: [],
      };
    }

    const allCourses = getAllAvailableCourses();
    const progressMap = getAllProgressMap();
    const customCourses = getCustomCourses();
    const certificates = getEarnedCertificates();

    const inProgress = Object.entries(progressMap)
      .map(([slug, prog]) => {
        const course = allCourses.find((c) => c.slug === slug);
        if (!course) return null;
        const completion = computeCourseCompletion(course, prog);
        if (
          completion.completedLessons === 0 &&
          Object.keys(prog.quizScores).length === 0
        ) {
          return null;
        }
        return { course, progress: prog, completion };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort(
        (a, b) =>
          new Date(b.progress.updatedAt).getTime() -
          new Date(a.progress.updatedAt).getTime()
      );

    return { inProgress, customCourses, certificates };
  }, [rev]);

  const handleSaveSecurity = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || savingSecurity) return;
    setSavingSecurity(true);
    setSecurityFeedback(null);

    try {
      const cleanName = nameEdit.trim() || user.displayName;
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: cleanName,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: VeyskillUser;
        hasPassword?: boolean;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setSecurityFeedback({
          ok: false,
          text: data.error || "Unable to update profile & security settings.",
        });
        return;
      }

      setLearnerName(data.user.displayName);
      setHasPassword(Boolean(data.hasPassword));
      setCurrentPassword("");
      setNewPassword("");
      await applyAuthenticatedUser(data.user);
      setSecurityFeedback({
        ok: true,
        text: "Saved certificate display name & security settings to Firestore.",
      });
    } catch {
      setSecurityFeedback({
        ok: false,
        text: "Network error saving account settings.",
      });
    } finally {
      setSavingSecurity(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-[#0B1220]">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Identity Header Card */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          {authLoading ? (
            <p className="text-sm text-slate-500">Checking active session...</p>
          ) : user ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-full bg-indigo-50 text-[#4F46E5] flex items-center justify-center text-lg font-extrabold overflow-hidden ring-2 ring-indigo-100 shrink-0">
                  {user.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.photoUrl}
                      alt={user.displayName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    user.displayName.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[11px] font-bold text-[#4F46E5]">
                      <ShieldCheck className="w-3 h-3" />
                      {user.provider === "google-oauth"
                        ? "Google Cloud OAuth"
                        : "Verified Email Account"}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-bold text-[#0D9488]">
                      <Cloud className="w-3 h-3" />
                      {cloudSyncing ? "Syncing..." : "Firestore Connected"}
                    </span>
                  </div>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] truncate">
                    {user.displayName}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 truncate">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link
                  href="/create"
                  className="btn-press h-10 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Create Course</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="h-10 px-4 rounded-full border border-slate-300 bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                  <UserCheck className="w-3.5 h-3.5" />
                  Local Browser Session
                </span>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220]">
                  Sign in to sync your learning across devices
                </h1>
                <p className="text-sm text-slate-600 max-w-2xl">
                  Your local study notes, quizzes, and certificates automatically merge into
                  Cloud Firestore the moment you sign in with Google or Email.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 shrink-0">
                <Link
                  href="/login?next=/account"
                  className="btn-press h-11 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold inline-flex items-center"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup?next=/account"
                  className="btn-press h-11 px-5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold inline-flex items-center"
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: IN-PROGRESS COURSES & CUSTOM PLAYLISTS */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#0B1220] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#4F46E5]" />
                  Active Learning Progress ({dashboardData.inProgress.length})
                </h2>
                <Link
                  href="/explore"
                  className="text-xs font-semibold text-[#4F46E5] hover:underline"
                >
                  Explore Catalog →
                </Link>
              </div>

              {dashboardData.inProgress.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F9FAFB] p-6 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Start watching any course or playlist to track completion checkpoints here.
                  </p>
                  <Link
                    href="/explore"
                    className="inline-flex h-9 px-4 rounded-full bg-[#0B1220] text-white text-xs font-semibold items-center"
                  >
                    Browse Verified Courses
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {dashboardData.inProgress.map(({ course, completion }) => (
                    <div
                      key={course.slug}
                      className="rounded-2xl border border-slate-200 bg-[#F9FAFB] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-[#4F46E5]">
                          {course.instructor}
                        </p>
                        <h3 className="font-bold text-sm text-[#0B1220] truncate">
                          {course.title}
                        </h3>
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span>
                            {completion.completedLessons}/{completion.totalLessons} lessons
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-[#0D9488]">
                            {completion.percentComplete}% complete
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-[#4F46E5] rounded-full transition-all"
                            style={{ width: `${completion.percentComplete}%` }}
                          />
                        </div>
                      </div>

                      <Link
                        href={`/learn/${course.slug}`}
                        className="btn-press shrink-0 h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Resume Studio</span>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Imported Courses & Earned Certificates */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#0B1220] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#0D9488]" />
                    My Created Courses
                  </h3>
                  <span className="text-xs font-bold text-slate-500">
                    {dashboardData.customCourses.length}
                  </span>
                </div>
                {dashboardData.customCourses.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Convert any YouTube playlist or long lecture on Create Course.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {dashboardData.customCourses.slice(0, 4).map((c) => (
                      <li key={c.slug}>
                        <Link
                          href={`/learn/${c.slug}`}
                          className="font-semibold text-[#4F46E5] hover:underline block truncate"
                        >
                          {c.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-[#0B1220] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#4F46E5]" />
                    Earned Credentials
                  </h3>
                  <Link
                    href="/certificates"
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Vault →
                  </Link>
                </div>
                {dashboardData.certificates.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Pass lesson checkpoints &amp; Concept Defense to mint verified certificates.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {dashboardData.certificates.slice(0, 4).map((cert) => (
                      <li key={cert.certId}>
                        <Link
                          href={cert.verifyPath}
                          className="font-semibold text-[#0D9488] hover:underline block truncate"
                        >
                          {cert.courseTitle} ({cert.averageScore}%)
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT: ACCOUNT SECURITY & PASSWORD LINKING */}
          <div className="lg:col-span-5">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#4F46E5]" />
                <h2 className="font-display font-bold text-lg text-[#0B1220]">
                  Profile &amp; Account Security
                </h2>
              </div>

              {user ? (
                <form onSubmit={handleSaveSecurity} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="acc-display-name"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Certificate &amp; Display Name
                    </label>
                    <input
                      id="acc-display-name"
                      type="text"
                      required
                      minLength={2}
                      value={nameEdit || user.displayName}
                      onChange={(e) => setNameEdit(e.target.value)}
                      className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                    />
                  </div>

                  {hasPassword && (
                    <div>
                      <label
                        htmlFor="acc-current-pw"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Current Password (Required only to change password)
                      </label>
                      <input
                        id="acc-current-pw"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Leave blank if keeping existing password"
                        className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="acc-new-pw"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {hasPassword
                        ? "New Password (Optional, min. 8 chars)"
                        : "Add Backup Email Password (Optional, min. 8 chars)"}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="acc-new-pw"
                        type="password"
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enable dual Google + Email login"
                        className="w-full h-10 pl-9 pr-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                      />
                    </div>
                  </div>

                  {securityFeedback && (
                    <p
                      className={`text-xs font-semibold flex items-center gap-1.5 ${
                        securityFeedback.ok ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {securityFeedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      <span>{securityFeedback.text}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={savingSecurity}
                    className="btn-press w-full h-10 rounded-full bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingSecurity ? "Saving Security Changes..." : "Save Profile & Password"}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with Google or create an Email account to manage your synced
                  certificate identity and backup sign-in credentials.
                </p>
              )}
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
