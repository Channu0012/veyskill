"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Loader2, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { CreatorAvatarStack } from "@/components/CreatorAvatarStack";
import { getAllLessonsCount } from "@/data/courses";
import { resolveCourseCreators } from "@/data/creators";
import { formatTotalMinutesExact } from "@/lib/youtubeLongSplitter";
import type { Course } from "@/lib/types";

interface CreatedCourseSmallCardProps {
  course: Course;
  deleting?: boolean;
  onEdit: (course: Course) => void;
  onDelete: (slug: string) => void;
}

export function CreatedCourseSmallCard({
  course,
  deleting = false,
  onEdit,
  onDelete,
}: CreatedCourseSmallCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const creators = resolveCourseCreators(course);
  const lessonCount = getAllLessonsCount(course);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <article
      data-testid={`created-small-card-${course.slug}`}
      className="group relative rounded-2xl bg-white border border-slate-200/90 hover:border-[#4F46E5]/45 p-2.5 flex items-center gap-3 shadow-[0_6px_20px_-16px_rgba(11,18,32,0.18)] transition-[border-color,box-shadow] duration-150"
    >
      <Link
        href={`/courses/${course.slug}`}
        className="flex items-center gap-3 min-w-0 flex-1"
      >
        <div className="w-22 sm:w-24 aspect-video rounded-xl overflow-hidden bg-slate-100 shrink-0 border border-slate-200/60">
          <Image
            src={course.thumbnailUrl}
            alt={course.title}
            width={160}
            height={90}
            unoptimized
            className="w-full h-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-display font-bold text-xs sm:text-[13px] leading-snug text-[#0B1220] group-hover:text-[#4F46E5] line-clamp-2 transition-colors">
            {course.title}
          </h3>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 min-w-0">
            <CreatorAvatarStack
              creators={creators}
              sizeClass="h-4 w-4 text-[7px]"
              maxVisible={3}
            />
            <span className="truncate tabular-nums">
              {formatTotalMinutesExact(course.totalMinutes, course.durationHours)}
              {lessonCount > 0 ? ` · ${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}` : ""}
            </span>
          </div>
        </div>
      </Link>

      {/* 3-Dots Action Menu (Edit / Delete) */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          data-testid={`course-menu-btn-${course.slug}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Course actions for ${course.title}`}
          onClick={() => {
            setMenuOpen((prev) => !prev);
            setConfirmDelete(false);
          }}
          className="h-8 w-8 rounded-full text-slate-400 hover:text-[#0B1220] hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer transition-colors"
        >
          <MoreVertical className="w-4 h-4" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            data-testid={`course-menu-popover-${course.slug}`}
            className="animate-menu-in origin-top-right absolute right-0 top-9 w-36 rounded-xl bg-white border border-slate-200/95 shadow-[0_18px_40px_-14px_rgba(11,18,32,0.22)] p-1.5 z-30 space-y-0.5"
          >
            {confirmDelete ? (
              <div className="p-1.5 space-y-2">
                <p className="text-[11px] font-bold text-rose-700 leading-tight">
                  Delete course?
                </p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={deleting}
                    data-testid={`confirm-delete-${course.slug}`}
                    onClick={() => {
                      setMenuOpen(false);
                      setConfirmDelete(false);
                      onDelete(course.slug);
                    }}
                    className="flex-1 h-7 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {deleting ? <Loader2 className="w-3 h-3 animate-spin" /> : "Yes"}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 h-7 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 cursor-pointer"
                  >
                    No
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`edit-course-btn-${course.slug}`}
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(course);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-[#0B1220] hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`delete-course-btn-${course.slug}`}
                  onClick={() => setConfirmDelete(true)}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
