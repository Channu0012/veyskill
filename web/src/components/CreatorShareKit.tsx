"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Link2, MessageSquareText, Sparkles } from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import { triggerCompanionEvent } from "@/lib/activity";
import type { Course } from "@/lib/types";

interface CreatorShareKitProps {
  courses: Course[];
}

export function CreatorShareKit({ courses }: CreatorShareKitProps) {
  const [selectedInput, setSelectedInput] = useState("");
  const [channelDisplayName, setChannelDisplayName] = useState("");
  const [copiedKey, setCopiedKey] = useState<"link" | "desc" | null>(null);

  const normalized = selectedInput.trim();
  const matchedCourse = useMemo(() => {
    const lowerName = channelDisplayName.trim().toLowerCase();
    if (normalized) {
      const lower = normalized.toLowerCase();
      const byUrl = courses.find(
        (c) =>
          c.slug.toLowerCase() === lower ||
          lower.includes(`/courses/${c.slug.toLowerCase()}`) ||
          c.verifiedYoutubeUrl?.toLowerCase() === lower
      );
      if (byUrl) return byUrl;
    }
    if (lowerName.length >= 3) {
      return (
        courses.find(
          (c) =>
            c.instructor.toLowerCase().includes(lowerName) ||
            c.creatorProfiles?.some((p) => p.name.toLowerCase().includes(lowerName))
        ) ?? null
      );
    }
    return null;
  }, [normalized, channelDisplayName, courses]);

  const matchedAvatarUrl = useMemo(() => {
    const lowerName = channelDisplayName.trim().toLowerCase();
    if (lowerName.length >= 2) {
      for (const c of courses) {
        const hit = c.creatorProfiles?.find((p) =>
          p.name.toLowerCase().includes(lowerName)
        );
        if (hit?.avatarUrl) return hit.avatarUrl;
      }
    }
    return matchedCourse?.creatorAvatarUrl;
  }, [channelDisplayName, courses, matchedCourse]);

  const shareUrl = useMemo(() => {
    if (matchedCourse) {
      return `https://veyskill.in/courses/${matchedCourse.slug}`;
    }
    if (normalized && /youtube\.com|youtu\.be/i.test(normalized)) {
      return `https://veyskill.in/create?url=${encodeURIComponent(normalized)}`;
    }
    return "https://veyskill.in/create";
  }, [matchedCourse, normalized]);

  const creatorLabel =
    channelDisplayName.trim() || matchedCourse?.instructor || "Your Channel";

  const descriptionSnippet = useMemo(() => {
    const titleLine = matchedCourse
      ? `Study "${matchedCourse.title}" in structured chapters`
      : "Study this series in structured chapters";
    return `${titleLine} — with timestamped notes, AI Q&A, graded module checks, an orange daily streak tracker, and a QR-verified certificate.\n\nAll videos play via official YouTube embeds so every view & subscription stays on ${creatorLabel}.\n\nStart studying: ${shareUrl}`;
  }, [matchedCourse, creatorLabel, shareUrl]);

  const copyText = async (key: "link" | "desc", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      triggerCompanionEvent("heart", "Copied! Share with learners");
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback ignored cleanly
    }
  };

  return (
    <section
      id="share-kit"
      className="py-14 bg-white border-b border-slate-100"
      aria-label="Creator self-promotion share kit"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Copy + Inputs */}
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 border border-orange-200/80 text-[11px] font-bold uppercase tracking-[0.14em] text-orange-700">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Creator Share Kit
            </span>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tracking-tight">
              Your lessons stay yours. Give viewers a calmer classroom.
            </h2>
            <p className="text-sm text-[#526071] leading-relaxed">
              Great YouTube educators already do the hard work of teaching clearly. Paste your
              playlist or video link below to generate a clean Veyskill study link and pinned
              comment you can share with your audience — views, credit, and subscribers never
              leave your channel.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="share-kit-url"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Your YouTube Playlist or Video URL
              </label>
              <input
                id="share-kit-url"
                type="text"
                value={selectedInput}
                onChange={(e) => setSelectedInput(e.target.value)}
                placeholder="https://www.youtube.com/playlist?list=..."
                className="w-full h-11 px-4 rounded-2xl border border-slate-200 bg-[#F8FAFD] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </div>

            <div>
              <label
                htmlFor="share-kit-name"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Channel Display Name (optional)
              </label>
              <input
                id="share-kit-name"
                type="text"
                value={channelDisplayName}
                onChange={(e) => setChannelDisplayName(e.target.value)}
                placeholder="e.g. Your Channel Name"
                className="w-full h-11 px-4 rounded-2xl border border-slate-200 bg-[#F8FAFD] text-sm focus:bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/85 bg-[#F8FAFD] p-3.5 flex items-center gap-3">
            <CreatorAvatar
              name={creatorLabel}
              avatarUrl={matchedAvatarUrl}
              sizeClass="h-9 w-9 text-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Learner View Credit Badge
              </p>
              <p className="text-sm font-bold text-[#0B1220] truncate">
                Taught by {creatorLabel} · Official YouTube Embed
              </p>
            </div>
          </div>
        </div>

        {/* Right: Ready-to-Paste Share Link + YouTube Description */}
        <div className="lg:col-span-6 space-y-4">
          <div className="vey-card rounded-3xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1220]">
                <Link2 className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                Shareable Study Link
              </span>
              <button
                type="button"
                onClick={() => void copyText("link", shareUrl)}
                className="btn-press h-8 px-3 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === "link" ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
            <code className="block w-full rounded-xl bg-[#F8FAFD] border border-slate-200 px-3.5 py-2.5 text-xs font-mono-code text-slate-700 break-all">
              {shareUrl}
            </code>
          </div>

          <div className="vey-card rounded-3xl p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1220]">
                <MessageSquareText className="w-4 h-4 text-orange-500" aria-hidden="true" />
                YouTube Description / Pinned Comment
              </span>
              <button
                type="button"
                onClick={() => void copyText("desc", descriptionSnippet)}
                className="btn-press h-8 px-3 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === "desc" ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] overflow-hidden rounded-xl bg-[#F8FAFD] border border-slate-200 p-4 text-xs leading-relaxed text-slate-700 font-sans">
              {descriptionSnippet}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
