"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Pencil,
  Play,
  Plus,
  Trash2,
} from "lucide-react";

export interface ParsedNoteEntry {
  index: number;
  timeLabel?: string;
  seconds?: number;
  text: string;
}

function formatSeconds(total: number): string {
  const sec = Math.max(0, Math.floor(total));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function parseTimeLabelToSec(label: string): number {
  const parts = label
    .split(":")
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => !Number.isNaN(n));
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function parseNotesEntries(raw: string): ParsedNoteEntry[] {
  if (!raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const entries: ParsedNoteEntry[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const match = line.match(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$/);
    if (match) {
      entries.push({
        index: entries.length,
        timeLabel: match[1],
        seconds: parseTimeLabelToSec(match[1]),
        text: match[2],
      });
    } else {
      entries.push({
        index: entries.length,
        text: line,
      });
    }
  }
  return entries;
}

function serializeEntries(entries: ParsedNoteEntry[]): string {
  return entries
    .map((e) => (e.timeLabel ? `[${e.timeLabel}] ${e.text.trim()}` : e.text.trim()))
    .filter(Boolean)
    .join("\n");
}

interface StudioNotesPanelProps {
  lessonTitle: string;
  courseTitle: string;
  rawNote: string;
  darkMode: boolean;
  onGetCurrentSeconds: () => number;
  onSeekTo: (seconds: number) => void;
  onChangeNote: (nextRaw: string) => void;
}

export function StudioNotesPanel({
  lessonTitle,
  courseTitle,
  rawNote,
  darkMode,
  onGetCurrentSeconds,
  onSeekTo,
  onChangeNote,
}: StudioNotesPanelProps) {
  const [draft, setDraft] = useState("");
  const [pinTimestamp, setPinTimestamp] = useState<string | null>(null);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [mode, setMode] = useState<"structured" | "notepad">("structured");
  const [copied, setCopied] = useState(false);

  const entries = useMemo(() => parseNotesEntries(rawNote), [rawNote]);

  const handlePinNow = () => {
    const sec = onGetCurrentSeconds();
    setPinTimestamp(formatSeconds(sec));
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const stamped = pinTimestamp ?? formatSeconds(onGetCurrentSeconds());
    const nextEntry: ParsedNoteEntry = {
      index: entries.length,
      timeLabel: stamped,
      seconds: parseTimeLabelToSec(stamped),
      text: clean,
    };
    const nextRaw = serializeEntries([...entries, nextEntry]);
    onChangeNote(nextRaw);
    setDraft("");
    setPinTimestamp(null);
  };

  const handleDelete = (idx: number) => {
    const next = entries.filter((_, i) => i !== idx);
    onChangeNote(serializeEntries(next));
    if (editingIdx === idx) {
      setEditingIdx(null);
      setEditingText("");
    }
  };

  const handleSaveEdit = (idx: number) => {
    const clean = editingText.trim();
    if (!clean) return;
    const next = entries.map((item, i) => (i === idx ? { ...item, text: clean } : item));
    onChangeNote(serializeEntries(next));
    setEditingIdx(null);
    setEditingText("");
  };

  const handleCopyAll = async () => {
    if (!rawNote.trim()) return;
    try {
      await navigator.clipboard.writeText(`# ${lessonTitle}\n\n${rawNote}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportMd = () => {
    if (!rawNote.trim()) return;
    const body = `# ${courseTitle}\n## ${lessonTitle}\n\n${entries
      .map((e) => (e.timeLabel ? `- **[${e.timeLabel}]** ${e.text}` : `- ${e.text}`))
      .join("\n")}\n`;
    const blob = new Blob([body], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeSlug = lessonTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32);
    a.download = `veyskill-notes-${safeSlug || "lesson"}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const borderCls = darkMode ? "border-slate-800" : "border-slate-200/90";
  const subSurface = darkMode ? "bg-slate-950/60" : "bg-[#F8FAFC]";
  const textMain = darkMode ? "text-slate-100" : "text-[#0B1220]";
  const textMuted = darkMode ? "text-slate-400" : "text-slate-500";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <div
            className={`inline-flex p-0.5 rounded-full border text-[11px] font-semibold ${borderCls} ${subSurface}`}
          >
            <button
              type="button"
              onClick={() => setMode("structured")}
              className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                mode === "structured"
                  ? darkMode
                    ? "bg-slate-800 text-white"
                    : "bg-white text-[#0B1220] shadow-xs"
                  : textMuted
              }`}
            >
              Timestamped ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setMode("notepad")}
              className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                mode === "notepad"
                  ? darkMode
                    ? "bg-slate-800 text-white"
                    : "bg-white text-[#0B1220] shadow-xs"
                  : textMuted
              }`}
            >
              Notepad
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Auto-saved
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!rawNote.trim()}
            onClick={() => void handleCopyAll()}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${borderCls} ${subSurface} ${textMain}`}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            disabled={!rawNote.trim()}
            onClick={handleExportMd}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${borderCls} ${subSurface} ${textMain}`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .md</span>
          </button>
        </div>
      </div>

      {mode === "notepad" ? (
        <textarea
          rows={8}
          value={rawNote}
          onChange={(e) => onChangeNote(e.target.value)}
          placeholder="Write key concepts, formulas, code snippets, or takeaways freely..."
          aria-label="Personal lesson study notes"
          className={`w-full p-4 rounded-xl border text-sm leading-relaxed focus:outline-none focus:border-[#4F46E5] ${borderCls} ${subSurface} ${textMain}`}
        />
      ) : (
        <>
          {/* Quick Timestamped Composer */}
          <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={handlePinNow}
              data-testid="pin-timestamp-btn"
              title="Pin current video timestamp"
              className="h-10 px-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-[#4F46E5] text-xs font-mono-code font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{pinTimestamp ?? "Pin time"}</span>
            </button>
            <input
              type="text"
              data-testid="studio-note-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a sharp takeaway or formula and press Enter..."
              className={`flex-1 min-w-0 h-10 px-3.5 rounded-xl border text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5] ${borderCls} ${subSurface} ${textMain}`}
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              data-testid="studio-note-add-btn"
              className="btn-press h-10 px-4 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Note</span>
            </button>
          </form>

          {/* Saved Timestamped Note List */}
          {entries.length === 0 ? (
            <div
              className={`rounded-2xl border border-dashed p-7 text-center space-y-1.5 ${borderCls} ${subSurface}`}
            >
              <FileText className="w-5 h-5 text-slate-400 mx-auto" />
              <p className={`text-xs font-bold ${textMain}`}>No notes for this lesson yet</p>
              <p className={`text-[11px] ${textMuted}`}>
                Click <strong>Pin time</strong> or save any transcript line to jump back to exact moments later.
              </p>
            </div>
          ) : (
            <ul data-testid="studio-notes-list" className="space-y-2">
              {entries.map((entry, idx) => (
                <li
                  key={`${idx}-${entry.timeLabel ?? "note"}`}
                  className={`group rounded-xl border p-3 flex items-start gap-2.5 transition-colors ${borderCls} ${subSurface}`}
                >
                  {entry.timeLabel && typeof entry.seconds === "number" ? (
                    <button
                      type="button"
                      onClick={() => onSeekTo(entry.seconds!)}
                      className="h-6 px-2 rounded-lg bg-indigo-50 hover:bg-[#4F46E5] text-[#4F46E5] hover:text-white font-mono-code text-[11px] font-bold inline-flex items-center gap-1 shrink-0 mt-0.5 cursor-pointer transition-colors"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{entry.timeLabel}</span>
                    </button>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-indigo-400 shrink-0 mt-2 ml-1" />
                  )}

                  {editingIdx === idx ? (
                    <div className="flex-1 min-w-0 flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveEdit(idx);
                          if (e.key === "Escape") setEditingIdx(null);
                        }}
                        className={`flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs ${borderCls} ${
                          darkMode ? "bg-slate-900 text-white" : "bg-white text-[#0B1220]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(idx)}
                        className="h-8 px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <p className={`flex-1 min-w-0 text-xs sm:text-[13px] leading-relaxed ${textMain}`}>
                      {entry.text}
                    </p>
                  )}

                  {editingIdx !== idx && (
                    <div className="flex items-center gap-1 shrink-0 opacity-70 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIdx(idx);
                          setEditingText(entry.text);
                        }}
                        aria-label="Edit note"
                        className="h-7 w-7 rounded-lg hover:bg-slate-200/70 inline-flex items-center justify-center text-slate-500 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(idx)}
                        aria-label="Delete note"
                        className="h-7 w-7 rounded-lg hover:bg-rose-100 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
