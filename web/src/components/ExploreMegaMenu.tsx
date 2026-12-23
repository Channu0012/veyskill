"use client";

import Link from "next/link";

interface ExploreMegaMenuProps {
  open: boolean;
  onClose: () => void;
}

const ROLE_LINKS = [
  { label: "AI Series", href: "/explore?category=ai-ml", isNew: true },
  { label: "AI & LLM Engineer", href: "/explore?q=GPT" },
  { label: "Machine Learning Engineer", href: "/explore?q=Machine+Learning" },
  { label: "Full-Stack Engineer", href: "/explore?q=React" },
  { label: "Data Analyst", href: "/explore?q=Data+Science" },
  { label: "SQL & Database Architect", href: "/explore?q=SQL" },
  { label: "Cloud & DevOps Engineer", href: "/explore?q=Kubernetes" },
  { label: "UI / UX Designer", href: "/explore?q=Figma" },
  { label: "Computer Science Scholar", href: "/explore?q=CS50" },
];

const CATEGORY_LINKS = [
  { label: "Artificial Intelligence", href: "/categories/ai-ml" },
  { label: "Computer Science", href: "/categories/computer-science" },
  { label: "Software Engineering", href: "/categories/software-dev" },
  { label: "Cloud & DevOps", href: "/categories/devops-cloud" },
  { label: "Data Science & SQL", href: "/categories/data-science" },
  { label: "UI / UX & Design", href: "/categories/design-ux" },
  { label: "Digital Marketing & Business", href: "/categories/business-marketing" },
];

const TRACK_LINKS = [
  { label: "Specialization Tracks", href: "/explore?format=Specialization+Track" },
  { label: "Multi-Hour Full Courses", href: "/explore?format=Full+Course" },
  { label: "Beginner Foundations", href: "/explore?level=Beginner" },
  { label: "Intermediate Engineering", href: "/explore?level=Intermediate" },
];

const WORKFLOW_LINKS = [
  { label: "Playlist → Structured Course", href: "/create" },
  { label: "Long Video → Auto-Playlist", href: "/create" },
  { label: "AI Tutor Study Studio", href: "/explore" },
];

const SKILL_LINKS = [
  { label: "Python", href: "/explore?q=Python" },
  { label: "Transformers & GPT", href: "/explore?q=GPT" },
  { label: "JavaScript", href: "/explore?q=JavaScript" },
  { label: "React", href: "/explore?q=React" },
  { label: "Docker", href: "/explore?q=Docker" },
  { label: "Kubernetes", href: "/explore?q=Kubernetes" },
  { label: "SQL", href: "/explore?q=SQL" },
  { label: "Data Structures", href: "/explore?q=Data+Structures" },
  { label: "Figma", href: "/explore?q=Figma" },
];

export function ExploreMegaMenu({ open, onClose }: ExploreMegaMenuProps) {
  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Explore Veyskill catalog menu"
      className="hidden lg:block animate-menu-in absolute left-0 right-0 top-full bg-white/95 backdrop-blur-xl border-b border-slate-200/90 shadow-[0_28px_60px_-14px_rgba(11,18,32,0.14)] z-50"
    >
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-4 gap-8">
          {/* Column 1: Explore roles */}
          <div>
            <h3 className="font-display font-bold text-[13px] text-[#0B1220] mb-3.5">
              Explore roles
            </h3>
            <ul className="space-y-2 text-[13px]">
              {ROLE_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="inline-flex items-center gap-2 text-slate-600 hover:text-[#4F46E5] transition-colors"
                  >
                    <span>{item.label}</span>
                    {item.isNew && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-[#4F46E5]">
                        New
                      </span>
                    )}
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href="/explore"
                  onClick={onClose}
                  className="text-slate-800 underline underline-offset-4 hover:text-[#4F46E5] font-medium"
                >
                  View all
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Explore categories */}
          <div>
            <h3 className="font-display font-bold text-[13px] text-[#0B1220] mb-3.5">
              Explore categories
            </h3>
            <ul className="space-y-2 text-[13px]">
              {CATEGORY_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="text-slate-600 hover:text-[#4F46E5] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href="/explore"
                  onClick={onClose}
                  className="text-slate-800 underline underline-offset-4 hover:text-[#4F46E5] font-medium"
                >
                  View all
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Structured formats + YouTube builders */}
          <div className="space-y-6">
            <div>
              <h3 className="font-display font-bold text-[13px] text-[#0B1220] mb-3.5">
                Structured learning tracks
              </h3>
              <ul className="space-y-2 text-[13px]">
                {TRACK_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      className="text-slate-600 hover:text-[#4F46E5] transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li className="pt-1">
                  <Link
                    href="/explore"
                    onClick={onClose}
                    className="text-slate-800 underline underline-offset-4 hover:text-[#4F46E5] font-medium"
                  >
                    View all
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display font-bold text-[13px] text-[#0B1220] mb-3.5">
                Course &amp; playlist studio
              </h3>
              <ul className="space-y-2 text-[13px]">
                {WORKFLOW_LINKS.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      className="text-slate-600 hover:text-[#0D9488] transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Column 4: Explore trending skills */}
          <div>
            <h3 className="font-display font-bold text-[13px] text-[#0B1220] mb-3.5">
              Explore trending skills
            </h3>
            <ul className="space-y-2 text-[13px]">
              {SKILL_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className="text-slate-600 hover:text-[#4F46E5] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href="/explore"
                  onClick={onClose}
                  className="text-slate-800 underline underline-offset-4 hover:text-[#4F46E5] font-medium"
                >
                  View all
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Coursera-style helper bar */}
        <div className="mt-7 pt-5 border-t border-slate-200 flex items-center gap-2 text-[13px] text-slate-600">
          <span>Not sure where to begin?</span>
          <Link
            href="/explore"
            onClick={onClose}
            className="text-[#0B1220] font-medium underline underline-offset-4 hover:text-[#4F46E5]"
          >
            Browse open courses
          </Link>
          <span>or</span>
          <Link
            href="/create"
            onClick={onClose}
            className="text-[#0D9488] font-semibold underline underline-offset-4 hover:text-[#0F766E]"
          >
            Convert a YouTube playlist →
          </Link>
        </div>
      </div>
    </div>
  );
}
