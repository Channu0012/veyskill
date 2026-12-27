"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  clearCompanionSnooze,
  companionChoiceToAsset,
  getCompanionAutoEnabled,
  getCompanionCadence,
  getCompanionChoice,
  getCompanionSnoozeUntilMs,
  getCompanionSoundEnabled,
  getLearnerGender,
  setCompanionAutoEnabled,
  setCompanionCadence,
  setCompanionChoice,
  setCompanionSoundEnabled,
  setLearnerGender,
  triggerCompanionEvent,
  type CompanionAction,
  type CompanionCadenceMode,
} from "@/lib/activity";
import { useVeyskillAuth } from "@/lib/authContext";
import { eraseAllLocalVeyskillData, openCookieSettingsModal } from "@/lib/consent";
import { setLearnerName } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { CompanionChoice, LearnerGender, VeyskillUser } from "@/lib/types";

const BOY_CLIPS: { id: CompanionAction; label: string }[] = [
  { id: "welcome", label: "Wave & Cheer" },
  { id: "focus", label: "Laptop & Thumbs-up" },
  { id: "create", label: "Typing & Cubes" },
  { id: "search", label: "Magnifying Glass" },
  { id: "thinking", label: "Idea Lightbulb" },
  { id: "quiz", label: "Checkmark Jump" },
  { id: "reading", label: "Headphones Notes" },
  { id: "celebrate", label: "Red Heart Wink" },
  { id: "heart-hands", label: "Heart Hands" },
  { id: "cheer", label: "Clap Wave" },
  { id: "water", label: "Water Reminder" },
  { id: "certificate", label: "Gold Diploma" },
  { id: "checkin", label: "Smartwatch" },
  { id: "angry", label: "Cute Angry" },
  { id: "missyou", label: "Miss You" },
];

const GIRL_CLIPS: { id: CompanionAction; label: string }[] = [
  { id: "welcome", label: "Wave" },
  { id: "focus", label: "Laptop & Wave" },
  { id: "create", label: "Laptop Thinking" },
  { id: "search", label: "Magnifying Glass" },
  { id: "reading", label: "Headphones Notes" },
  { id: "thinking", label: "Idea Lightbulb" },
  { id: "thumbsup", label: "Thumbs-up Wink" },
  { id: "certificate", label: "Gold Diploma" },
  { id: "coffee", label: "Coffee Sip" },
  { id: "celebrate", label: "Heart Cheer" },
  { id: "kiss", label: "Flying Kiss" },
  { id: "water", label: "Water Reminder" },
  { id: "angry", label: "Cute Angry" },
  { id: "missyou", label: "Miss You" },
];

export function DashboardSettingsPanel() {
  const router = useRouter();
  const rev = useStorageRevision();
  const {
    user,
    anonymousRank,
    activeAffiliations,
    applyAuthenticatedUser,
    toggleAnonymousRank,
    signOut,
  } = useVeyskillAuth();

  const [hasPassword, setHasPassword] = useState(false);
  const [nameEdit, setNameEdit] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [privacyFeedback, setPrivacyFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [securityFeedback, setSecurityFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [previewGenderTab, setPreviewGenderTab] = useState<"boy" | "girl">("boy");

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

  const studyBuddyState = useMemo(() => {
    if (rev < 0) {
      return {
        choice: "off" as CompanionChoice,
        learnerGender: "neutral" as LearnerGender,
        autoEnabled: true,
        snoozed: false,
        cadence: "charming" as CompanionCadenceMode,
        soundEnabled: true,
      };
    }
    return {
      choice: (getCompanionChoice() ?? "off") as CompanionChoice,
      learnerGender: getLearnerGender(),
      autoEnabled: getCompanionAutoEnabled(),
      snoozed: getCompanionSnoozeUntilMs() > 0,
      cadence: getCompanionCadence(),
      soundEnabled: getCompanionSoundEnabled(),
    };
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
          text: data.error || "Could not update your settings right now.",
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
        text: "Profile and sign-in details saved.",
      });
    } catch {
      setSecurityFeedback({
        ok: false,
        text: "Network issue while saving settings. Please try again.",
      });
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleExportAccountData = async () => {
    if (!user || exportingData) return;
    setExportingData(true);
    setPrivacyFeedback(null);
    try {
      const res = await fetch("/api/account/export", { cache: "no-store" });
      if (!res.ok) {
        let errText = "Could not export your account data right now.";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errText = errJson.error;
        } catch {
          // Ignore non-JSON error body
        }
        setPrivacyFeedback({ ok: false, text: errText });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "veyskill-account-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setPrivacyFeedback({
        ok: true,
        text: "Your account export (veyskill-account-export.json) has been downloaded.",
      });
    } catch {
      setPrivacyFeedback({
        ok: false,
        text: "Network issue while exporting your data. Please try again.",
      });
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user || deletingAccount) return;
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setPrivacyFeedback({
        ok: false,
        text: "Type DELETE to confirm permanent account deletion.",
      });
      return;
    }
    setDeletingAccount(true);
    setPrivacyFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPrivacyFeedback({
          ok: false,
          text: data.error || "Could not delete your account right now.",
        });
        return;
      }
      eraseAllLocalVeyskillData();
      await signOut();
      router.push("/");
    } catch {
      setPrivacyFeedback({
        ok: false,
        text: "Network issue while deleting your account. Please try again.",
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT: Profile, Password & Sign Out */}
      <div className="lg:col-span-6 space-y-6">
        <section className="vey-card rounded-3xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-xl bg-indigo-50 text-[#4F46E5] inline-flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1220]">
                  Profile &amp; Security
                </h2>
                <p className="text-xs text-slate-500">
                  Your certificate name and sign-in credentials
                </p>
              </div>
            </div>
            {user && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 shrink-0">
                {user.provider === "google-oauth" ? "Google" : "Email"}
              </span>
            )}
          </div>

          {user ? (
            <form onSubmit={handleSaveSecurity} className="space-y-4">
              <div className="flex items-center gap-3 rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-3.5">
                <span className="h-11 w-11 rounded-full bg-indigo-50 text-[#4F46E5] font-display font-bold text-sm inline-flex items-center justify-center overflow-hidden ring-1 ring-slate-200 shrink-0">
                  {user.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.photoUrl}
                      alt={user.displayName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    (user.displayName || user.email || "L").slice(0, 1).toUpperCase()
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-bold text-sm text-[#0B1220] truncate">
                    {user.displayName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="dash-display-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Full name (appears on certificates)
                </label>
                <input
                  id="dash-display-name"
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
                    htmlFor="dash-current-pw"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Current password (only to change it)
                  </label>
                  <input
                    id="dash-current-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Leave blank to keep current password"
                    className="w-full h-10 px-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="dash-new-pw"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {hasPassword
                    ? "New password (optional, 8+ chars)"
                    : "Add backup email password (optional, 8+ chars)"}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="dash-new-pw"
                    type="password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Use 8 or more characters"
                    className="w-full h-10 pl-9 pr-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFB] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
                  />
                </div>
              </div>

              {securityFeedback && (
                <p
                  role="status"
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
                className="btn-press w-full h-10 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {savingSecurity ? "Saving..." : "Save changes"}
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFD] p-5 space-y-3">
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                Sign in to save your certificate name, keep your streak backed up across devices,
                and join the live rankings board.
              </p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/login?next=/dashboard?tab=settings"
                  className="btn-press h-9 px-4 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </Link>
                <Link
                  href="/signup?next=/dashboard?tab=settings"
                  className="btn-press h-9 px-4 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1220] text-xs font-semibold inline-flex items-center"
                >
                  Create account
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* Privacy & Session Controls */}
        <section className="vey-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-teal-50 text-[#0D9488] inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-[#0B1220]">
                Privacy &amp; Session
              </h2>
              <p className="text-xs text-slate-500">
                Control visibility, browser storage, and sign-in state
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {user && (
              <button
                type="button"
                onClick={() => void toggleAnonymousRank(!anonymousRank)}
                data-testid="settings-anonymous-toggle"
                className="w-full rounded-2xl border border-slate-200 bg-[#F8FAFD] hover:border-slate-300 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#0B1220]">
                    Hide name on public rankings
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {anonymousRank
                      ? "Showing as anonymous learner ID"
                      : "Showing your display name on leaderboard"}
                  </p>
                </div>
                {anonymousRank ? (
                  <EyeOff className="w-4 h-4 text-[#4F46E5] shrink-0" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={openCookieSettingsModal}
              className="w-full rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#0B1220]">
                  Cookie &amp; storage preferences
                </span>
              </div>
              <span className="text-xs font-semibold text-[#4F46E5]">Manage</span>
            </button>

            <Link
              href="/privacy"
              className="w-full rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#0B1220]"
            >
              <span>Privacy Policy &amp; local data erasure</span>
              <span className="text-slate-500">Open →</span>
            </Link>

            {user && (
              <>
                <button
                  type="button"
                  disabled={exportingData}
                  onClick={() => void handleExportAccountData()}
                  data-testid="settings-export-data-btn"
                  className="w-full rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Download className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#0B1220]">
                      {exportingData ? "Preparing data export..." : "Download my data (JSON)"}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[#4F46E5]">Export</span>
                </button>

                {!deleteConfirmOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmOpen(true);
                      setPrivacyFeedback(null);
                    }}
                    data-testid="settings-delete-account-open-btn"
                    className="w-full rounded-2xl border border-rose-200/80 bg-rose-50/50 hover:bg-rose-50 px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <Trash2 className="w-4 h-4 text-rose-600" aria-hidden="true" />
                      <span className="text-xs font-semibold text-rose-800">
                        Delete account permanently
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-rose-700">Delete</span>
                  </button>
                ) : (
                  <div
                    data-testid="settings-delete-account-confirm-box"
                    className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1 text-xs text-rose-900">
                        <p className="font-bold">Confirm permanent account deletion</p>
                        <p className="text-rose-800 leading-relaxed">
                          This permanently deletes your profile, progress, rankings, and local
                          browser storage. Type <strong>DELETE</strong> below to continue.
                        </p>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="Type DELETE to confirm"
                      aria-label="Type DELETE to confirm account deletion"
                      data-testid="settings-delete-confirm-input"
                      className="w-full h-9 px-3 rounded-xl border border-rose-200 bg-white text-xs text-[#0B1220] placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirmOpen(false);
                          setDeleteConfirmText("");
                          setPrivacyFeedback(null);
                        }}
                        className="h-8 px-3.5 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => void handleDeleteAccount()}
                        data-testid="settings-delete-account-confirm-btn"
                        className="btn-press h-8 px-4 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {deletingAccount ? "Deleting..." : "Confirm delete"}
                      </button>
                    </div>
                  </div>
                )}

                {privacyFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-semibold flex items-center gap-1.5 ${
                      privacyFeedback.ok ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {privacyFeedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{privacyFeedback.text}</span>
                  </p>
                )}

                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleSignOut}
                  data-testid="dashboard-signout-btn"
                  className="btn-press w-full h-10 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer mt-2"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>{signingOut ? "Signing out..." : "Sign out"}</span>
                </button>
              </>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT: Momo & Mili Companion Controls + Real 3D Preview Studio */}
      <div className="lg:col-span-6">
        <section className="vey-card rounded-3xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-base sm:text-lg text-[#0B1220]">
                Momo &amp; Mili
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Pick <strong className="text-[#0B1220]">Momo</strong> or{" "}
                <strong className="text-[#0B1220]">Mili</strong> — anyone of any gender can pick
                either friendly study companion, or turn it Off anytime.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200/70 text-[10.5px] font-bold text-rose-600 shrink-0">
              Lovely 3–13m
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
            {(
              [
                { id: "momo" as const, legacyId: "boy" as const, label: "Momo" },
                { id: "mili" as const, legacyId: "girl" as const, label: "Mili" },
                { id: "off" as const, legacyId: "unspecified" as const, label: "Off" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`account-gender-${opt.legacyId}`}
                onClick={() => {
                  setCompanionChoice(opt.id);
                  if (opt.id === "off") {
                    setCompanionAutoEnabled(false);
                  } else {
                    setCompanionAutoEnabled(true);
                    clearCompanionSnooze();
                    const assetGender = opt.id === "momo" ? "boy" : "girl";
                    setPreviewGenderTab(assetGender);
                    triggerCompanionEvent("welcome", undefined, {
                      force: true,
                      genderOverride: assetGender,
                    });
                  }
                }}
                className={`btn-press h-10 rounded-xl border cursor-pointer transition-colors ${
                  studyBuddyState.choice === opt.id
                    ? "bg-[#0B1220] border-[#0B1220] text-white"
                    : "bg-[#F9FAFB] border-slate-200 text-slate-600 hover:border-orange-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {companionChoiceToAsset(studyBuddyState.choice) !== "hidden" && (
            <div className="rounded-2xl bg-[#F8FAFD] border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-[#0B1220]">How should they address you?</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "neutral" as const, label: "Neutral" },
                      { id: "female" as const, label: "She / Her" },
                      { id: "male" as const, label: "He / Him" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-testid={`buddy-address-${g.id}`}
                      onClick={() => {
                        setLearnerGender(g.id);
                        const asset = companionChoiceToAsset(studyBuddyState.choice);
                        if (asset !== "hidden") {
                          triggerCompanionEvent("welcome", undefined, {
                            force: true,
                            genderOverride: asset,
                          });
                        }
                      }}
                      className={`btn-press h-8 rounded-xl border font-semibold cursor-pointer transition-colors ${
                        studyBuddyState.learnerGender === g.id
                          ? "bg-[#0B1220] border-[#0B1220] text-white"
                          : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <p className="font-semibold text-[#0B1220]">Appearance timing</p>
                {studyBuddyState.snoozed && (
                  <button
                    type="button"
                    onClick={() => {
                      clearCompanionSnooze();
                      setCompanionAutoEnabled(true);
                    }}
                    className="text-[11px] font-bold text-orange-600 hover:underline cursor-pointer"
                  >
                    Resume from snooze
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: "charming" as const, label: "Lovely", sub: "3–13m varied" },
                    { id: "active" as const, label: "Active", sub: "10m / 25m" },
                    { id: "calm" as const, label: "Calm", sub: "20m / 45m" },
                    { id: "milestones" as const, label: "Milestones", sub: "No auto" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`buddy-cadence-${m.id}`}
                    onClick={() => {
                      clearCompanionSnooze();
                      setCompanionAutoEnabled(true);
                      setCompanionCadence(m.id);
                    }}
                    className={`btn-press px-2 py-2 rounded-xl border text-center cursor-pointer transition-colors ${
                      studyBuddyState.cadence === m.id
                        ? "bg-white border-[#4F46E5] text-[#0B1220] shadow-xs"
                        : "bg-transparent border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <span className="block font-bold text-[11px]">{m.label}</span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">{m.sub}</span>
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B1220]">Entrance sound</p>
                  <p className="text-[11px] text-slate-500">Soft chime when Momo or Mili appears</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={studyBuddyState.soundEnabled}
                  data-testid="buddy-sound-toggle"
                  onClick={() => setCompanionSoundEnabled(!studyBuddyState.soundEnabled)}
                  className={`btn-press h-8 px-3 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                    studyBuddyState.soundEnabled
                      ? "bg-[#0B1220] border-[#0B1220] text-white"
                      : "bg-white border-slate-200 text-slate-500 hover:border-slate-300"
                  }`}
                >
                  {studyBuddyState.soundEnabled ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Off</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Real 3D Videos Preview Studio */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Preview all 3D clips
              </span>
              <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
                {(["boy", "girl"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    data-testid={`studio-tab-${g}`}
                    onClick={() => setPreviewGenderTab(g)}
                    className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                      previewGenderTab === g
                        ? "bg-white text-[#0B1220] shadow-xs"
                        : "text-slate-500 hover:text-[#0B1220]"
                    }`}
                  >
                    {g === "boy" ? "Momo" : "Mili"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(previewGenderTab === "boy" ? BOY_CLIPS : GIRL_CLIPS).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`preview-action-${item.id}`}
                  onClick={() =>
                    triggerCompanionEvent(item.id, undefined, {
                      force: true,
                      genderOverride: previewGenderTab,
                    })
                  }
                  className="btn-press px-3 py-1.5 rounded-full bg-[#F8FAFD] hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-[11px] font-semibold text-slate-700 hover:text-orange-700 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Verified Institutional Affiliations */}
        <section
          data-testid="settings-institutional-affiliations"
          className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1220]">
                Verified Institutional Affiliations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Colleges, universities, coaching institutes, and teams linked to your account.
              </p>
            </div>
            <Link
              href="/institutions/onboarding"
              className="text-xs font-semibold text-[#4F46E5] hover:underline shrink-0"
            >
              Register →
            </Link>
          </div>
          {activeAffiliations.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-4">
              No active institutional affiliations yet. Join through your coordinator&apos;s invite link or register an institution.
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeAffiliations.map((aff) => (
                <Link
                  key={aff.id}
                  href={aff.dashboardHref}
                  className="rounded-2xl border border-slate-200 hover:border-indigo-200 bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B1220] truncate">{aff.name}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {aff.type} · Role: {aff.role}
                      {aff.parentUniversityName ? ` · ${aff.parentUniversityName}` : ""}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 shrink-0">
                    {aff.verificationBadge === "domain-verified"
                      ? "Domain Verified"
                      : aff.kind === "team"
                      ? "Active Team"
                      : "Verified Email"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}