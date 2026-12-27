"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowUpToLine,
  Clock,
  Layers,
  Plus,
  Scissors,
  Trash2,
} from "lucide-react";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import {
  buildPartsFromMarkers,
  formatDurationBadge,
  formatSecondsCompact,
  normalizePartBoundaries,
  parseDescriptionChapters,
  parseTimeInputToSeconds,
  type ChapterSourceKind,
  type LongVideoChapterMarker,
  type LongVideoPartDraft,
} from "@/lib/youtubeLongSplitter";

export interface InspectedLongVideo {
  videoId: string;
  title: string;
  authorName: string;
  authorUrl: string;
  authorAvatarUrl?: string;
  thumbnailUrl: string;
  durationSeconds: number;
  durationLabel: string;
  durationUnavailable?: boolean;
  chapterSource: ChapterSourceKind;
  markers: LongVideoChapterMarker[];
  transcriptCount: number;
}

type SplitPreset = "official" | "15" | "25" | "45" | "custom";

interface LongVideoSplitterProps {
  video: InspectedLongVideo;
  parts: LongVideoPartDraft[];
  groupIntoModules: boolean;
  onPartsChange: (next: LongVideoPartDraft[]) => void;
  onGroupChange: (next: boolean) => void;
  onVideoUpdated: (next: InspectedLongVideo) => void;
  onResetVideo: () => void;
}

const SLICE_COLORS = [
  "bg-[#4F46E5]",
  "bg-[#0D9488]",
  "bg-[#0B1220]",
  "bg-indigo-400",
  "bg-teal-500",
];

function getSourceMeta(source: ChapterSourceKind, markerCount: number): {
  label: string;
  tone: string;
} {
  if (source === "youtube-chapters") {
    return {
      label: `${markerCount} YouTube chapters`,
      tone: "bg-teal-50 text-[#0D9488] border-teal-200/70",
    };
  }
  if (source === "description-timestamps") {
    return {
      label: `${markerCount} description timestamps`,
      tone: "bg-indigo-50 text-[#4F46E5] border-indigo-200/70",
    };
  }
  if (source === "transcript-topics") {
    return {
      label: `${markerCount} transcript topic cuts`,
      tone: "bg-amber-50 text-amber-700 border-amber-200/70",
    };
  }
  return {
    label: "Even study sections",
    tone: "bg-slate-100 text-slate-600 border-slate-200",
  };
}

export function LongVideoSplitter({
  video,
  parts,
  groupIntoModules,
  onPartsChange,
  onGroupChange,
  onVideoUpdated,
  onResetVideo,
}: LongVideoSplitterProps) {
  const hasRealMarkers = video.markers.length >= 2;
  const [preset, setPreset] = useState<SplitPreset>(hasRealMarkers ? "official" : "25");
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [addingCut, setAddingCut] = useState(false);
  const [newCutTime, setNewCutTime] = useState("");
  const [newCutTitle, setNewCutTitle] = useState("");
  const [cutError, setCutError] = useState<string | null>(null);
  const [editingTimeIdx, setEditingTimeIdx] = useState<number | null>(null);
  const [editingTimeVal, setEditingTimeVal] = useState("");
  const [showPasteChapters, setShowPasteChapters] = useState(Boolean(video.durationUnavailable));
  const [manualDurationInput, setManualDurationInput] = useState(
    video.durationSeconds > 60 ? formatSecondsCompact(video.durationSeconds) : ""
  );
  const [pastedTimestamps, setPastedTimestamps] = useState("");

  const sourceMeta = getSourceMeta(video.chapterSource, video.markers.length);
  const safeTotal = Math.max(60, video.durationSeconds || 60);
  const selectedPart = parts[Math.min(activeIdx, Math.max(0, parts.length - 1))];

  const handleApplyPastedChapters = () => {
    const parsedDuration = parseTimeInputToSeconds(manualDurationInput);
    const roughTotal =
      parsedDuration && parsedDuration >= 120
        ? parsedDuration
        : video.durationSeconds > 60
        ? video.durationSeconds
        : 0;

    const extracted = parseDescriptionChapters(
      pastedTimestamps,
      roughTotal > 0 ? roughTotal : 36000
    );
    const inferredTotal =
      roughTotal > 0
        ? roughTotal
        : extracted.length > 0
        ? Math.max(extracted[extracted.length - 1].startSeconds + 600, 1200)
        : 0;

    if (inferredTotal < 120) {
      setCutError("Enter the video length (e.g. 2:46:15) or paste timestamps from its YouTube description.");
      return;
    }

    setCutError(null);
    const finalMarkers =
      extracted.length >= 2
        ? parseDescriptionChapters(pastedTimestamps, inferredTotal)
        : video.markers;

    const nextVideo: InspectedLongVideo = {
      ...video,
      durationSeconds: inferredTotal,
      durationLabel: formatSecondsCompact(inferredTotal),
      durationUnavailable: false,
      chapterSource: finalMarkers.length >= 2 ? "description-timestamps" : "even-slices",
      markers: finalMarkers,
    };
    onVideoUpdated(nextVideo);
    const nextParts = normalizePartBoundaries(
      buildPartsFromMarkers(
        inferredTotal,
        finalMarkers,
        finalMarkers.length >= 2 ? "official" : "25",
        "Lesson"
      ),
      inferredTotal
    );
    setPreset(finalMarkers.length >= 2 ? "official" : "25");
    onPartsChange(nextParts);
    setActiveIdx(0);
    setShowPasteChapters(false);
  };

  const applyPreset = (target: "official" | "15" | "25" | "45") => {
    setPreset(target);
    setCutError(null);
    const next = buildPartsFromMarkers(safeTotal, video.markers, target, "Lesson");
    onPartsChange(normalizePartBoundaries(next, safeTotal));
    setActiveIdx(0);
  };

  const handleTitleChange = (idx: number, value: string) => {
    const next = parts.map((p, i) => (i === idx ? { ...p, title: value } : p));
    setPreset("custom");
    onPartsChange(next);
  };

  const commitStartTimeEdit = (idx: number) => {
    if (idx === 0) {
      setEditingTimeIdx(null);
      return;
    }
    const parsed = parseTimeInputToSeconds(editingTimeVal);
    if (parsed === null || parsed < 20 || parsed >= safeTotal - 20) {
      setCutError(`Enter a valid timestamp between 00:20 and ${formatSecondsCompact(safeTotal - 20)}.`);
      setEditingTimeIdx(null);
      return;
    }
    setCutError(null);
    setPreset("custom");
    const updated = parts.map((p, i) => (i === idx ? { ...p, startSeconds: parsed } : p));
    onPartsChange(normalizePartBoundaries(updated, safeTotal));
    setEditingTimeIdx(null);
  };

  const handleSplitInHalf = (idx: number) => {
    const target = parts[idx];
    if (!target) return;
    const span = target.endSeconds - target.startSeconds;
    if (span < 240) {
      setCutError("Only parts 4 minutes or longer can be split in half.");
      return;
    }
    setCutError(null);
    setPreset("custom");
    const midpoint = Math.floor((target.startSeconds + target.endSeconds) / 2);
    const first: LongVideoPartDraft = {
      ...target,
      title: target.title.replace(/\s*\(Part [12]\)$/i, ""),
      endSeconds: midpoint,
    };
    const second: LongVideoPartDraft = {
      id: `split-${Date.now()}-${midpoint}`,
      title: `${target.title.replace(/\s*\(Part [12]\)$/i, "")} (Part 2)`,
      startSeconds: midpoint,
      endSeconds: target.endSeconds,
    };
    const next = [...parts.slice(0, idx), first, second, ...parts.slice(idx + 1)];
    onPartsChange(normalizePartBoundaries(next, safeTotal));
    setActiveIdx(idx + 1);
  };

  const handleMergeWithPrev = (idx: number) => {
    if (idx <= 0 || parts.length <= 1) return;
    setCutError(null);
    setPreset("custom");
    const prev = parts[idx - 1];
    const curr = parts[idx];
    const merged: LongVideoPartDraft = {
      ...prev,
      endSeconds: curr.endSeconds,
      subChapters: [
        ...(prev.subChapters ?? [{ title: prev.title, startSeconds: prev.startSeconds }]),
        ...(curr.subChapters ?? [{ title: curr.title, startSeconds: curr.startSeconds }]),
      ],
    };
    const next = [...parts.slice(0, idx - 1), merged, ...parts.slice(idx + 1)];
    onPartsChange(normalizePartBoundaries(next, safeTotal));
    setActiveIdx(idx - 1);
  };

  const handleRemovePart = (idx: number) => {
    if (parts.length <= 1) return;
    setCutError(null);
    setPreset("custom");
    const next = parts.filter((_, i) => i !== idx);
    onPartsChange(normalizePartBoundaries(next, safeTotal));
    setActiveIdx(Math.max(0, idx - 1));
  };

  const handleAddCutPoint = () => {
    const sec = parseTimeInputToSeconds(newCutTime);
    if (sec === null || sec < 20 || sec >= safeTotal - 20) {
      setCutError(`Enter a timestamp like 18:30 or 1:12:00 (between 00:20 and ${formatSecondsCompact(safeTotal - 20)}).`);
      return;
    }
    if (parts.some((p) => Math.abs(p.startSeconds - sec) < 20)) {
      setCutError("There is already a cut point within 20 seconds of that timestamp.");
      return;
    }
    setCutError(null);
    setPreset("custom");
    const added: LongVideoPartDraft = {
      id: `cut-${Date.now()}-${sec}`,
      title: newCutTitle.trim() || `Lesson at ${formatSecondsCompact(sec)}`,
      startSeconds: sec,
      endSeconds: safeTotal,
    };
    const next = normalizePartBoundaries([...parts, added], safeTotal);
    onPartsChange(next);
    const createdIdx = next.findIndex((p) => p.startSeconds === sec);
    if (createdIdx >= 0) setActiveIdx(createdIdx);
    setNewCutTime("");
    setNewCutTitle("");
    setAddingCut(false);
  };

  return (
    <div className="space-y-5" data-testid="long-video-splitter">
      {/* Compact Video Header — Official YouTube Thumbnail (no upload button) */}
      <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/90 p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
        <div className="w-full sm:w-36 aspect-video rounded-xl overflow-hidden bg-slate-200 shrink-0 border border-slate-200">
          <Image
            src={video.thumbnailUrl}
            alt={video.title}
            width={288}
            height={162}
            unoptimized
            className="w-full h-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 ${sourceMeta.tone}`}>
              <Scissors className="w-3 h-3" aria-hidden="true" />
              {sourceMeta.label}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-mono-code font-medium text-slate-600 inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {video.durationLabel}
            </span>
            {video.transcriptCount > 0 && (
              <span className="text-[11px] text-slate-500 font-medium">
                · {video.transcriptCount} captions synced
              </span>
            )}
          </div>
          <h3 className="font-display font-bold text-sm sm:text-base text-[#0B1220] line-clamp-2 leading-snug">
            {video.title}
          </h3>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
              <CreatorAvatar
                name={video.authorName}
                avatarUrl={video.authorAvatarUrl}
                sizeClass="h-5 w-5 text-[9px]"
              />
              <span className="truncate font-medium">{video.authorName}</span>
            </div>
            <button
              type="button"
              onClick={onResetVideo}
              className="text-xs font-semibold text-slate-500 hover:text-[#0B1220] shrink-0 cursor-pointer"
            >
              Change link
            </button>
          </div>
        </div>
      </div>

      {/* Split Strategy Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Split pacing presets">
          {hasRealMarkers && (
            <button
              type="button"
              onClick={() => applyPreset("official")}
              className={`h-8 px-3 rounded-full text-xs font-semibold border transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer ${
                preset === "official"
                  ? "bg-[#0B1220] text-white border-[#0B1220]"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#0B1220]"
              }`}
            >
              Auto Chapters
            </button>
          )}
          {(["15", "25", "45"] as const).map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => applyPreset(mins)}
              className={`h-8 px-3 rounded-full text-xs font-semibold border transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer tabular-nums ${
                preset === mins
                  ? "bg-[#0B1220] text-white border-[#0B1220]"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#0B1220]"
              }`}
            >
              {mins} min
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            setShowPasteChapters((v) => !v);
            setCutError(null);
          }}
          className="h-8 px-3 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>Paste timestamps</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAddingCut((v) => !v);
            setCutError(null);
          }}
          className="h-8 px-3 rounded-full border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-50 text-[#4F46E5] text-xs font-semibold inline-flex items-center gap-1 transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add cut point</span>
        </button>
      </div>

      {/* Honest fallback / quick paste for YouTube description timestamps & exact length */}
      {showPasteChapters && (
        <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 space-y-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-[#0B1220]">
              {video.durationUnavailable
                ? "Add video length or paste YouTube description timestamps"
                : "Import timestamps from YouTube description"}
            </p>
            <p className="text-[11px] text-slate-600">
              Copy lines like <span className="font-mono-code">0:00 Intro</span>,{" "}
              <span className="font-mono-code">12:30 Setup</span> straight from YouTube to generate exact lessons immediately.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={manualDurationInput}
              onChange={(e) => setManualDurationInput(e.target.value)}
              placeholder="Video length (e.g. 2:46:15)"
              aria-label="Total video length"
              className="sm:w-44 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-code text-[#0B1220] focus:outline-none focus:border-[#0D9488]"
            />
            <button
              type="button"
              onClick={handleApplyPastedChapters}
              className="h-9 px-4 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer active:scale-[0.97]"
            >
              Apply Chapters
            </button>
          </div>
          <textarea
            value={pastedTimestamps}
            onChange={(e) => setPastedTimestamps(e.target.value)}
            rows={4}
            placeholder={"0:00 Intro & Overview\n09:45 Core Concepts\n24:10 Live Walkthrough\n58:00 Wrap Up"}
            aria-label="Paste YouTube description timestamps"
            className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-code text-[#0B1220] focus:outline-none focus:border-[#0D9488]"
          />
        </div>
      )}

      {/* Inline Add Cut Point Row */}
      {addingCut && (
        <div className="rounded-xl bg-indigo-50/50 border border-indigo-200/80 p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
          <input
            type="text"
            value={newCutTime}
            onChange={(e) => setNewCutTime(e.target.value)}
            placeholder="Time (e.g. 24:30)"
            aria-label="New cut timestamp"
            className="sm:w-32 h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs font-mono-code text-[#0B1220] focus:outline-none focus:border-[#4F46E5]"
          />
          <input
            type="text"
            value={newCutTitle}
            onChange={(e) => setNewCutTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCutPoint();
              }
            }}
            placeholder="Lesson title (optional)"
            aria-label="New lesson title"
            className="flex-1 h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs text-[#0B1220] focus:outline-none focus:border-[#4F46E5]"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleAddCutPoint}
              className="h-9 px-3.5 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer active:scale-[0.97]"
            >
              Insert
            </button>
            <button
              type="button"
              onClick={() => setAddingCut(false)}
              className="h-9 px-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {cutError && (
        <p role="alert" className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {cutError}
        </p>
      )}

      {parts.length > 0 && (
        <>
          {/* Visual Proportional Chapter Timeline Bar */}
          <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span className="font-mono-code">00:00</span>
          <span className="truncate px-2 text-slate-700 font-semibold">
            {selectedPart
              ? `${selectedPart.title} · ${formatSecondsCompact(selectedPart.startSeconds)}–${formatSecondsCompact(selectedPart.endSeconds)}`
              : ""}
          </span>
          <span className="font-mono-code">{video.durationLabel}</span>
        </div>

        <div
          className="h-8 w-full rounded-xl bg-slate-100 p-1 flex gap-0.5 overflow-hidden border border-slate-200/80"
          role="list"
          aria-label="Proportional chapter timeline"
        >
          {parts.map((part, idx) => {
            const span = Math.max(1, part.endSeconds - part.startSeconds);
            const pct = (span / safeTotal) * 100;
            const isActive = idx === activeIdx;
            const color = SLICE_COLORS[idx % SLICE_COLORS.length];
            return (
              <button
                key={part.id}
                type="button"
                role="listitem"
                onClick={() => setActiveIdx(idx)}
                title={`${idx + 1}. ${part.title} (${formatSecondsCompact(part.startSeconds)}–${formatSecondsCompact(part.endSeconds)})`}
                style={{ width: `${Math.max(pct, 2.2)}%` }}
                className={`h-full rounded-md transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer ${color} ${
                  isActive ? "opacity-100 ring-2 ring-[#0B1220]/30 ring-offset-1" : "opacity-65 hover:opacity-95"
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Editable Divided Lessons List */}
      <div className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden divide-y divide-slate-100 max-h-[26rem] overflow-y-auto">
        {parts.map((part, idx) => {
          const isSelected = idx === activeIdx;
          const durSec = Math.max(20, part.endSeconds - part.startSeconds);
          const canSplit = durSec >= 240;
          const subCount = part.subChapters?.length ?? 0;

          return (
            <div
              key={part.id}
              onClick={() => setActiveIdx(idx)}
              className={`px-3 sm:px-4 py-2.5 flex items-center gap-2.5 sm:gap-3 transition-colors duration-150 ${
                isSelected ? "bg-indigo-50/45" : "hover:bg-slate-50/80"
              }`}
            >
              <span className="w-6 text-[11px] font-mono-code font-semibold text-slate-400 shrink-0 tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>

              {/* Editable Start Time */}
              {editingTimeIdx === idx && idx > 0 ? (
                <input
                  type="text"
                  autoFocus
                  value={editingTimeVal}
                  onChange={(e) => setEditingTimeVal(e.target.value)}
                  onBlur={() => commitStartTimeEdit(idx)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitStartTimeEdit(idx);
                    }
                    if (e.key === "Escape") {
                      setEditingTimeIdx(null);
                    }
                  }}
                  aria-label={`Edit start timestamp for lesson ${idx + 1}`}
                  className="w-16 h-7 px-1.5 rounded-md border border-[#4F46E5] bg-white text-[11px] font-mono-code font-semibold text-[#0B1220] shrink-0 focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (idx === 0) return;
                    setEditingTimeIdx(idx);
                    setEditingTimeVal(formatSecondsCompact(part.startSeconds));
                  }}
                  title={idx === 0 ? "Starts at beginning" : "Click to adjust cut timestamp"}
                  className={`w-16 h-7 px-1.5 rounded-md text-[11px] font-mono-code font-semibold shrink-0 tabular-nums text-left ${
                    idx === 0
                      ? "bg-slate-100 text-slate-500 cursor-default"
                      : "bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-[#4F46E5] cursor-pointer"
                  }`}
                >
                  {formatSecondsCompact(part.startSeconds)}
                </button>
              )}

              {/* Editable Title */}
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <input
                  type="text"
                  value={part.title}
                  onChange={(e) => handleTitleChange(idx, e.target.value)}
                  aria-label={`Lesson ${idx + 1} title`}
                  className="w-full min-w-0 bg-transparent text-xs sm:text-sm font-semibold text-[#0B1220] focus:outline-none focus:bg-white focus:px-2 focus:py-0.5 focus:rounded-md focus:ring-1 focus:ring-[#4F46E5]"
                />
                {subCount > 1 && (
                  <span className="hidden sm:inline-flex text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                    {subCount} topics
                  </span>
                )}
              </div>

              {/* Duration */}
              <span className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0 w-11 text-right">
                {formatDurationBadge(durSec)}
              </span>

              {/* Quick Cut Actions */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={!canSplit}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSplitInHalf(idx);
                  }}
                  title="Split lesson in half"
                  aria-label={`Split lesson ${idx + 1} in half`}
                  className="h-7 w-7 rounded-lg hover:bg-white hover:border hover:border-slate-200 text-slate-400 hover:text-[#4F46E5] disabled:opacity-25 inline-flex items-center justify-center cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMergeWithPrev(idx);
                    }}
                    title="Merge with previous lesson"
                    aria-label={`Merge lesson ${idx + 1} with previous`}
                    className="h-7 w-7 rounded-lg hover:bg-white hover:border hover:border-slate-200 text-slate-400 hover:text-[#0D9488] inline-flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUpToLine className="w-3.5 h-3.5" />
                  </button>
                )}
                {parts.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemovePart(idx);
                    }}
                    title="Remove this cut"
                    aria-label={`Remove lesson ${idx + 1}`}
                    className="h-7 w-7 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Grouping Control */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Layers className="w-3.5 h-3.5 text-[#4F46E5]" />
          <strong className="text-[#0B1220] tabular-nums">{parts.length}</strong> structured lessons ·{" "}
          <span className="tabular-nums">{formatDurationBadge(safeTotal)}</span> total · official thumbnail
          {parts.length > 8 && (
            <span className="text-slate-400 font-normal">· scroll list for all cuts</span>
          )}
        </span>

        {parts.length >= 6 && (
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
            <input
              type="checkbox"
              checked={groupIntoModules}
              onChange={(e) => onGroupChange(e.target.checked)}
              className="rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
            />
            Group into modules
          </label>
        )}
      </div>
        </>
      )}
    </div>
  );
}
