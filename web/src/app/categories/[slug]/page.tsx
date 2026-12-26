import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, CheckCircle2, Layers } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { CourseCard } from "@/components/CourseCard";
import { JsonLd } from "@/components/JsonLd";
import { CATEGORIES, CURATED_COURSES } from "@/data/courses";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  DEFAULT_OG_IMAGE,
} from "@/lib/seo";
import { listCloudCourses } from "@/lib/serverFirestoreRest";
import type { Course } from "@/lib/types";

export const revalidate = 120;

const SUBJECT_CATEGORIES = CATEGORIES.filter((c) => c.id !== "all");

export function generateStaticParams() {
  return SUBJECT_CATEGORIES.map((cat) => ({ slug: cat.id }));
}

const CATEGORY_COPY: Record<
  string,
  {
    intro: string;
    outcomes: string[];
    whoFor: string;
  }
> = {
  "ai-ml": {
    intro:
      "Structured YouTube courses covering neural network foundations, backpropagation, transformers, and practical large language model engineering — organized into modules with graded checks.",
    outcomes: [
      "Understand gradient descent, tensors, and attention mechanisms step by step",
      "Follow multi-hour university and practitioner lectures without losing progress",
      "Verify comprehension through module quizzes and timestamped Q&A",
    ],
    whoFor: "Students, software engineers, and career switchers moving into applied AI.",
  },
  "computer-science": {
    intro:
      "University-grade computer science foundations, memory models, data structures, and algorithm problem solving curated from public YouTube lectures into focused tracks.",
    outcomes: [
      "Build core intuition for algorithms, complexity, and systems thinking",
      "Prepare systematically for technical interviews with sequential checkpoints",
      "Retain concepts using timestamped notes tied directly to each lecture",
    ],
    whoFor: "CS undergraduates, self-taught developers, and interview candidates.",
  },
  "software-dev": {
    intro:
      "Practical software engineering courses covering modern JavaScript, React, Java, APIs, and production architecture — streamed through official YouTube embeds with zero clutter.",
    outcomes: [
      "Progress cleanly from language fundamentals to full-stack applications",
      "Avoid scattered tutorial tabs with chapter-by-chapter tracking",
      "Earn QR-verified completion records after finishing graded checks",
    ],
    whoFor: "Aspiring web and backend engineers building real project fluency.",
  },
  "devops-cloud": {
    intro:
      "Hands-on Docker, Kubernetes, container orchestration, and cloud infrastructure lectures organized into structured study modules with creator attribution intact.",
    outcomes: [
      "Learn containers, networking, and cluster operations in logical sequence",
      "Split long multi-hour DevOps crash courses into manageable study segments",
      "Track team readiness cleanly with optional Veyskill for Teams pathways",
    ],
    whoFor: "Backend developers, SREs, and engineering teams leveling up infrastructure skills.",
  },
  "data-science": {
    intro:
      "Structured SQL, relational modeling, exploratory analysis, and statistical reasoning courses curated from respected YouTube educators with module quizzes built in.",
    outcomes: [
      "Practice query logic, aggregation, and statistical intuition systematically",
      "Use timestamped notes to bookmark complex SQL joins and formulas",
      "Test retention after each section before moving forward",
    ],
    whoFor: "Analysts, business graduates, and engineers adding data fluency.",
  },
  "design-ux": {
    intro:
      "Product design, UI/UX systems, wireframing, and Figma workflow courses distilled from public educator tutorials into a calm, distraction-reduced learning workspace.",
    outcomes: [
      "Master visual hierarchy, component systems, and responsive layout craft",
      "Follow complete design walkthroughs sequentially without recommendation noise",
      "Build verifiable study records alongside your design portfolio",
    ],
    whoFor: "Product designers, frontend engineers, and founders sharpening UI taste.",
  },
  "business-marketing": {
    intro:
      "Structured digital marketing, SEO, content strategy, and analytics courses built from public YouTube training playlists — screened automatically by EduGate for educational focus.",
    outcomes: [
      "Study SEO, paid acquisition, and analytics funnels in clear module order",
      "Review key frameworks using active-recall quizzes after each section",
      "Convert any additional marketing playlist into a personal course track",
    ],
    whoFor: "Marketing learners, agency interns, founders, and small business operators.",
  },
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const cat = SUBJECT_CATEGORIES.find((c) => c.id === slug);
  if (!cat) {
    return {
      title: "Category Not Found",
      robots: { index: false, follow: false },
    };
  }
  const title = `${cat.label} Courses From YouTube`;
  const description = `${cat.description}. Browse structured ${cat.label} playlists with official YouTube embeds, AI Q&A, module quizzes, and QR-verified certificates.`;
  const canonicalPath = `/categories/${cat.id}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title: `${title} | Veyskill`,
      description,
      url: absoluteUrl(canonicalPath),
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | Veyskill`,
      description,
      images: [DEFAULT_OG_IMAGE.url],
    },
  };
}

export default async function CategoryHubPage({ params }: PageProps) {
  const { slug } = await params;
  const cat = SUBJECT_CATEGORIES.find((c) => c.id === slug);
  if (!cat) notFound();

  const cloudCourses = await listCloudCourses();
  const bySlug = new Map<string, Course>();
  for (const c of [...CURATED_COURSES, ...cloudCourses]) {
    if (!c?.slug || bySlug.has(c.slug)) continue;
    if (c.status === "deleted" || c.eduGate?.verdict === "blocked") continue;
    if (/^(guard-test|qa-test|test-)/i.test(c.slug)) continue;
    if (c.category === cat.id) {
      bySlug.set(c.slug, {
        ...c,
        modules: c.modules.map((m) => ({
          ...m,
          lessons: m.lessons.map((l) => {
            const { transcriptSegments: _t, ...rest } = l;
            void _t;
            return rest;
          }),
        })),
      });
    }
  }
  const courses = Array.from(bySlug.values());
  const copy = CATEGORY_COPY[cat.id];
  const siblingCategories = SUBJECT_CATEGORIES.filter((c) => c.id !== cat.id);

  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          buildCollectionPageJsonLd({
            name: `${cat.label} Courses on Veyskill`,
            description: copy?.intro ?? cat.description,
            path: `/categories/${cat.id}`,
            courses,
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Explore Courses", path: "/explore" },
            { name: cat.label, path: `/categories/${cat.id}` },
          ]),
        ]}
      />

      <Navbar />

      <main className="flex-1">
        <section className="vey-hero-canvas relative overflow-hidden border-b border-slate-200/60 py-12 sm:py-16">
          <div aria-hidden="true" className="vey-dot-field pointer-events-none absolute inset-0" />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <Link href="/explore" className="hover:text-[#4F46E5] font-medium">
                Explore
              </Link>
              <span>/</span>
              <span className="font-semibold text-[#4F46E5]">{cat.label}</span>
            </nav>

            <div className="max-w-3xl space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                Subject Hub · {courses.length} {courses.length === 1 ? "Course" : "Courses"}
              </p>
              <h1 className="font-display font-extrabold text-3xl sm:text-5xl leading-[1.08] tracking-tight text-[#0B1220]">
                {cat.label} Courses From YouTube
              </h1>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                {copy?.intro ?? cat.description}
              </p>
            </div>

            {copy && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2">
                {copy.outcomes.map((item) => (
                  <div
                    key={item}
                    className="rounded-2xl bg-white/90 border border-slate-200/80 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
          {courses.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((course) => (
                <CourseCard key={course.slug} course={course} />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl bg-[#F8FAFD] border border-slate-200 p-10 text-center space-y-4">
              <BookOpen className="w-7 h-7 text-[#4F46E5] mx-auto" aria-hidden="true" />
              <h2 className="font-display font-bold text-xl text-[#0B1220]">
                No courses published in {cat.label} yet
              </h2>
              <p className="text-sm text-[#526071] max-w-md mx-auto">
                Paste a public educational YouTube playlist or lecture into Create Course Studio to
                build the first structured track here.
              </p>
              <Link
                href="/create"
                className="btn-press inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
              >
                <span>Create Course</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Cross-link strip to sibling subject hubs + Create CTA */}
          <div className="vey-card rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
                Explore Other Subject Hubs
              </p>
              <div className="flex flex-wrap gap-2">
                {siblingCategories.map((sib) => (
                  <Link
                    key={sib.id}
                    href={`/categories/${sib.id}`}
                    className="btn-press px-3.5 py-1.5 rounded-full border border-slate-200 bg-[#F8FAFD] hover:bg-indigo-50 hover:border-[#4F46E5]/40 text-xs font-semibold text-slate-700 hover:text-[#4F46E5]"
                  >
                    {sib.label}
                  </Link>
                ))}
              </div>
            </div>
            <Link
              href="/create"
              className="btn-press shrink-0 inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
            >
              <span>Import {cat.shortLabel} Playlist</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
