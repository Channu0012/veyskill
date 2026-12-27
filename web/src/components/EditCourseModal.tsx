"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Save, X } from "lucide-react";
import { SUPPORTED_COURSE_LANGUAGES } from "@/lib/languageDetect";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

interface EditCourseModalProps {
  course: Course;
  onClose: () => void;
  onSaved: (updated: Course) => void;
}

export function EditCourseModal({ course, onClose, onSaved }: EditCourseModalProps) {
  const [title, setTitle] = useState(course.title);
  const [subtitle, setSubtitle] = useState(course.subtitle ?? "");
  const [category, setCategory] = useState<CategoryId>(course.category);
  const [level, setLevel] = useState<DifficultyLevel>(course.level);
  const [languageCode, setLanguageCode] = useState(course.languageCode ?? "en");
  const [thumbnailUrl, setThumbnailUrl] = useState(
    course.coverThumbnailUrl && !course.coverThumbnailUrl.startsWith("data:")
      ? course.coverThumbnailUrl
      : ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const prevFocused =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const container = formRef.current;
    const focusTimer = setTimeout(() => {
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      focusables[0]?.focus();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
      if (prevFocused && typeof prevFocused.focus === "function") {
        setTimeout(() => prevFocused.focus(), 0);
      }
    };
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(course.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          subtitle: subtitle.trim(),
          category,
          level,
          languageCode,
          ...(thumbnailUrl.trim() ? { thumbnailUrl: thumbnailUrl.trim() } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        course?: Course;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.course) {
        setError(data.error || "Could not save changes right now.");
        return;
      }
      onSaved(data.course);
    } catch {
      setError("Network error while saving course edits. Please retry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-course-modal-title"
      data-testid="edit-course-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-[0_32px_80px_-24px_rgba(11,18,32,0.3)] p-6 space-y-4 animate-companion-pop"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="edit-course-modal-title"
              className="font-display font-extrabold text-lg sm:text-xl text-[#0B1220]"
            >
              Edit Course
            </h2>
            <p className="text-xs text-slate-600">
              Updates sync in real time across Veyskill.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit dialog"
            className="h-8 w-8 rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="edit-course-title"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Course Title
            </label>
            <input
              id="edit-course-title"
              data-testid="edit-course-title-input"
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 bg-[#F9FAFB] text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-course-subtitle"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Short Description
            </label>
            <textarea
              id="edit-course-subtitle"
              rows={2}
              maxLength={400}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-[#F9FAFB] text-xs sm:text-sm text-[#0B1220] focus:bg-white focus:outline-none focus:border-[#4F46E5] resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="edit-course-category"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Topic
              </label>
              <select
                id="edit-course-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-[#F9FAFB] text-xs font-medium text-[#0B1220]"
              >
                <option value="ai-ml">AI &amp; ML</option>
                <option value="computer-science">Computer Science</option>
                <option value="software-dev">Software Dev</option>
                <option value="devops-cloud">Cloud &amp; DevOps</option>
                <option value="data-science">Data &amp; SQL</option>
                <option value="design-ux">UI/UX &amp; Design</option>
                <option value="business-marketing">Business</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-course-level"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Level
              </label>
              <select
                id="edit-course-level"
                value={level}
                onChange={(e) => setLevel(e.target.value as DifficultyLevel)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-[#F9FAFB] text-xs font-medium text-[#0B1220]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-course-lang"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Language
              </label>
              <select
                id="edit-course-lang"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-[#F9FAFB] text-xs font-medium text-[#0B1220]"
              >
                {SUPPORTED_COURSE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {course.isMultiCreator && (
            <div>
              <label
                htmlFor="edit-course-thumb"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Optional Cover Image URL (https://)
              </label>
              <input
                id="edit-course-thumb"
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="Leave blank to keep current cover"
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-[#F9FAFB] text-xs text-[#0B1220] placeholder:text-slate-500 focus:bg-white focus:outline-none focus:border-[#4F46E5]"
              />
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            data-testid="edit-course-save-btn"
            className="btn-press h-9 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{saving ? "Saving..." : "Save Changes"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
