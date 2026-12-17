"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  Loader2,
  Play,
  ShieldCheck,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CreatorAvatar } from "@/components/CreatorAvatar";
import {
  VeyskillAiPrismIcon,
  VeyskillCredentialCrestIcon,
  VeyskillPlayOrbIcon,
  VeyskillSplitTimelineIcon,
} from "@/components/VeyskillIcons";
import { getAllLessonsCount } from "@/data/courses";
import { resolveCreatorAttribution } from "@/data/creators";
import { getCustomCourses, saveCustomCourse } from "@/lib/storage";
import { useStorageRevision } from "@/lib/useStorage";
import type { CategoryId, Course, DifficultyLevel } from "@/lib/types";

const SAMPLE_IMPORTS = [
  {
    label: "Playlist · Karpathy Neural Nets (10 Videos)",
    url: "https://www.youtube.com/playlist?list=PLAqhIrjkxbuWI23v9cThsA9GvCAUhRvKZ",
  },
  {
    label: "Long Lecture · Docker 3-Hr Auto-Split",
    url: "https://www.youtube.com/watch?v=3c-iBn73dDE",
  },
  {
    label: "Deep Dive · Build GPT 2-Hr Auto-Split",
    url: "https://www.youtube.com/watch?v=kCc8FmEb1nY",
  },
];

const BUILD_STAGES = [
  "Connecting to official YouTube metadata...",
  "Reading playlist episodes or lecture chapters...",
  "Structuring modules, quizzes & creator credit...",
];

function CreateCourseInner({ initialUrl }: { initialUrl: string }) {
  const rev = useStorageRevision();
  const [url, setUrl] = useState(initialUrl);
  const [category, setCategory] = useState<CategoryId | "">("");
  const [level, setLevel] = useState<DifficultyLevel>("Beginner");
  const [loading, setLoading] = useState(false);
  const [buildStepIdx, setBuildStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [importMeta, setImportMeta] = useState<{
    importType?: string;
    episodeCount?: number;
    moduleCount?: number;
  } | null>(null);
  const [createdCourse, setCreatedCourse] = useState<Course | null>(null);
  const savedCustomCourses = rev >= 0 ? getCustomCourses() : [];
  const createdCreator = createdCourse ? resolveCreatorAttribution(createdCourse) : null;

  const trimmedUrl = url.trim();
  const detectedModeLabel = !trimmedUrl
    ? null
    : trimmedUrl.includes("list=")
    ? "Playlist URL Detected"
    : /youtube\.com|youtu\.be|^[a-zA-Z0-9_-]{11}$/.test(trimmedUrl)
    ? "Video Ready (Auto-splits if >= 35m)"
    : null;

  const handleBuildCourse = async (e: FormEvent, overrideUrl?: string) => {
    e.preventDefault();
    const targetUrl = (overrideUrl ?? url).trim();
    if (!targetUrl) {
      setError("Paste a public YouTube playlist URL or video link above.");
      return;
    }

    setLoading(true);
    setBuildStepIdx(0);
    setError(null);

    const stepTimer1 = setTimeout(() => setBuildStepIdx(1), 650);
    const stepTimer2 = setTimeout(() => setBuildStepIdx(2), 1400);

    try {
      const res = await fetch("/api/youtube/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetUrl,
          category: category || undefined,
          level,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        importType?: string;
        episodeCount?: number;
        moduleCount?: number;
        course?: Course;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.course) {
        setError(data.error || "Unable to fetch metadata from YouTube.");
        setLoading(false);
        return;
      }

      saveCustomCourse(data.course);
      setCreatedCourse(data.course);
      setImportMeta({
        importType: data.importType,
        episodeCount: data.episodeCount,
        moduleCount: data.moduleCount,
      });
    } catch {
      setError("Network timeout while reaching YouTube metadata. Please retry.");
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1220]">
      <Navbar />

      <main className="relative flex-1 overflow-hidden">
        <div aria-hidden="true" className="hero-grid-bg pointer-events-none absolute inset-0" />
        <div
          aria-hidden="true"
          className="animate-aurora pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[44rem] rounded-full bg-indigo-400/10 blur-3xl"
        />

        <div className="relative max-w-4xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          {/* Luminous Prism Focused Builder Card */}
          <section className="prism-ring-border rounded-[2rem] apple-glass border border-slate-200/90 p-6 sm:p-10 space-y-6">
          <div className="space-y-3 text-center max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#4F46E5] shadow-2xs">
              <VeyskillSplitTimelineIcon className="w-4 h-4" />
              <span>Simple Course &amp; Playlist Studio</span>
            </div>
            <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#0B1220] tracking-tight">
              Create a Structured Course in One Paste
            </h1>
            <p className="text-sm sm:text-base text-[#526071]">
              Drop any YouTube playlist or multi-hour lecture URL. Veyskill handles episode
              splitting, creator attribution, AI context, and quizzes cleanly.
            </p>
          </div>

          <form onSubmit={(e) => void handleBuildCourse(e)} className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-2 shadow-xs flex flex-col sm:flex-row gap-2 focus-within:border-[#4F46E5] focus-within:ring-2 focus-within:ring-indigo-500/15">
              <div className="flex-1 flex items-center gap-2.5 pl-3">
                <VeyskillPlayOrbIcon className="w-5 h-5 shrink-0" />
                <input
                  type="text"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Paste YouTube playlist (?list=...) or video URL..."
                  aria-label="YouTube Playlist or Video URL"
                  className="w-full h-11 bg-transparent text-sm text-[#0B1220] placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-press h-11 px-6 rounded-xl bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-70 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Building...</span>
                  </>
                ) : (
                  <>
                    <VeyskillAiPrismIcon className="w-4 h-4" />
                    <span>Create Course</span>
                  </>
                )}
              </button>
            </div>

            {/* Subtle Options Row + Live Mode Detection */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryId | "")}
                  aria-label="Course category override"
                  className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                >
                  <option value="">Topic: Auto-Detect</option>
                  <option value="ai-ml">AI &amp; Deep Learning</option>
                  <option value="computer-science">Computer Science</option>
                  <option value="software-dev">Software Engineering</option>
                  <option value="devops-cloud">Cloud &amp; DevOps</option>
                  <option value="data-science">Data &amp; SQL</option>
                  <option value="design-ux">UI/UX &amp; Design</option>
                </select>

                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as DifficultyLevel)}
                  aria-label="Difficulty level"
                  className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#4F46E5]"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>

                {detectedModeLabel && (
                  <span className="px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0D9488]">
                    {detectedModeLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Big-Company Multi-Stage Loading Indicator */}
            {loading && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl bg-white border border-indigo-200 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[#4F46E5]">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    {BUILD_STAGES[buildStepIdx]}
                  </span>
                  <span className="font-mono-code">{Math.round(((buildStepIdx + 1) / 3) * 100)}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#4F46E5] to-[#0EA597] transition-all duration-500"
                    style={{ width: `${Math.round(((buildStepIdx + 1) / 3) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Quick Try Examples */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs">
              <span className="font-semibold text-slate-500">Quick test:</span>
              {SAMPLE_IMPORTS.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setUrl(item.url);
                    void handleBuildCourse({ preventDefault: () => {} } as FormEvent, item.url);
                  }}
                  className="btn-press px-3 py-1.5 rounded-full bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-[#4F46E5] font-medium cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium"
              >
                {error}
              </div>
            )}
          </form>
        </section>

        {/* Architectural How-It-Splits Visual Showcase when no course generated yet */}
        {!createdCourse && !loading && (
          <section className="rounded-3xl bg-[#F9FAFB] border border-slate-200/80 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5">
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-xs">
                <Image
                  src="/showcase/banner-splitter-architecture.jpg"
                  alt="Veyskill course splitter prism architecture"
                  width={480}
                  height={270}
                  loading="eager"
                  unoptimized
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="md:col-span-7 space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488]">
                <VeyskillCredentialCrestIcon className="w-4 h-4" />
                <span>Automated Decomposition &amp; Creator Credit</span>
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#0B1220]">
                Playlists keep sequence. Marathon videos split cleanly.
              </h2>
              <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                Any video &gt;= 35 minutes is partitioned into ~20-minute interactive chapters with
                auto-advancing transitions, AI explanations, and full YouTuber attribution.
              </p>
            </div>
          </section>
        )}

        {/* Live Generated Course Preview */}
        {createdCourse && (
          <section
            aria-label="Generated structured course preview"
            className="animate-fade-up rounded-3xl bg-white border-2 border-[#0D9488]/40 p-6 sm:p-8 shadow-sm space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {importMeta?.importType === "playlist"
                    ? `Playlist Imported · ${importMeta.episodeCount} Episodes Across ${importMeta.moduleCount} Modules`
                    : importMeta?.importType === "long-video-playlist"
                    ? `Long Lecture Auto-Split · ${importMeta.episodeCount} Sequential Study Parts`
                    : "Structured Course Ready"}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
                Creator Credited
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-5 relative aspect-video rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                <Image
                  src={createdCourse.thumbnailUrl}
                  alt={createdCourse.title}
                  width={480}
                  height={270}
                  loading="eager"
                  unoptimized
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="md:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-[#4F46E5]">
                    {createdCourse.categoryLabel}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#0D9488] inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {getAllLessonsCount(createdCourse)} Parts
                  </span>
                </div>

                <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
                  {createdCourse.title}
                </h2>
                <div className="flex items-center gap-2.5 text-sm text-[#526071]">
                  {createdCreator && (
                    <CreatorAvatar
                      name={createdCreator.name}
                      avatarUrl={createdCreator.avatarUrl}
                      initials={createdCreator.initials}
                      accentColor={createdCreator.accentColor}
                      sizeClass="h-7 w-7 text-[10px]"
                    />
                  )}
                  <p>
                    Creator: <strong className="text-[#0B1220]">{createdCourse.instructor}</strong> ·{" "}
                    Auto-play &amp; 3s countdown active
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F9FAFB] border border-slate-200/80 p-3.5 space-y-2 max-h-44 overflow-y-auto">
                  {createdCourse.modules.map((mod) => (
                    <div key={mod.id} className="text-xs">
                      <p className="font-bold text-[#0B1220]">{mod.title}</p>
                      <ul className="mt-1 space-y-1 text-slate-600 pl-2">
                        {mod.lessons.map((l) => (
                          <li key={l.id} className="truncate">
                            • {l.title} ({l.durationMinutes} min)
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex flex-wrap gap-3">
                  <Link
                    href={`/learn/${createdCourse.slug}`}
                    className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
                  >
                    <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                    <span>Start Watching Now</span>
                  </Link>
                  <Link
                    href={`/courses/${createdCourse.slug}`}
                    className="btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
                  >
                    <span>View Syllabus</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Saved Custom Courses */}
        {savedCustomCourses.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-display font-bold text-lg text-[#0B1220]">
              Your Created Courses ({savedCustomCourses.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedCustomCourses.map((c) => (
                <Link
                  key={c.slug}
                  href={`/learn/${c.slug}`}
                  className="card-lift rounded-2xl bg-[#F9FAFB] hover:bg-white border border-slate-200 p-4 flex items-center gap-4 hover:border-[#4F46E5]/40"
                >
                  <Image
                    src={c.thumbnailUrl}
                    alt={c.title}
                    width={112}
                    height={63}
                    unoptimized
                    className="w-24 aspect-video object-cover rounded-lg bg-slate-100 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm text-[#0B1220] line-clamp-2">
                      {c.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {c.instructor} · {getAllLessonsCount(c)} parts
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export function CreateCourseClient() {
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") ?? "";
  return <CreateCourseInner key={initialUrl} initialUrl={initialUrl} />;
}
