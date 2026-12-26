import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award, CheckCircle2, Code2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { ReadingProgressRail } from "@/components/MotionPrimitives";
import {
  absoluteUrl,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  DEFAULT_OG_IMAGE,
} from "@/lib/seo";

const TITLE = "Free DSA Roadmap: C++ & Python With Certificate";
const DESCRIPTION =
  "Follow a practical C++ or Python Data Structures & Algorithms (DSA) roadmap from public YouTube courses with graded quizzes and QR-verified certificates.";
const PATH = "/guides/free-dsa-course-cpp-python-roadmap";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    type: "article",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    url: absoluteUrl(PATH),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | Veyskill`,
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

const ROADMAP = [
  {
    phase: "Weeks 1–2",
    title: "Language Fluency & Complexity Analysis",
    detail:
      "C++ learners: vectors, references, STL containers (map, set, priority_queue), and fast I/O. Python learners: lists, dicts, heapq, collections.deque, and recursion limits. Learn Big-O time and space complexity before memorizing patterns.",
  },
  {
    phase: "Weeks 3–4",
    title: "Arrays, Strings, Hashing & Two Pointers",
    detail:
      "Master prefix sums, sliding windows, binary search on answer, sorting invariants, and hash-map lookup trade-offs. Write every solution from memory 24 hours after watching the lecture.",
  },
  {
    phase: "Weeks 5–6",
    title: "Linked Lists, Stacks, Queues & Recursion",
    detail:
      "Practice pointer reversals, fast/slow cycle detection, monotonic stacks, expression evaluation, and backtracking templates (subsets, permutations, N-Queens).",
  },
  {
    phase: "Weeks 7–8",
    title: "Trees, BSTs, Heaps & Graphs",
    detail:
      "Build deep intuition for DFS/BFS traversals, lowest common ancestor, topological sort, Dijkstra's shortest path, Union-Find (DSU), and minimum spanning trees.",
  },
  {
    phase: "Weeks 9–10",
    title: "Dynamic Programming & Mock Interview Loops",
    detail:
      "Move systematically from recursion → memoization → tabulation → space optimization across 1D DP, knapsack, grid paths, LCS/LIS, and interval problems. Finish with timed dry runs and graded module checks.",
  },
];

export default function FreeDsaRoadmapPage() {
  return (
    <div className="min-h-screen flex flex-col vey-page-shell text-[#0B1220]">
      <JsonLd
        data={[
          buildArticleJsonLd({
            headline: TITLE,
            description: DESCRIPTION,
            path: PATH,
            datePublished: "2026-12-26",
            dateModified: "2026-12-26",
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Learning Guides", path: "/guides" },
            { name: "Free DSA Course Roadmap (C++ & Python)", path: PATH },
          ]),
        ]}
      />

      <Navbar />
      <ReadingProgressRail />

      <main className="flex-1">
        <article className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
          <header className="space-y-4">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-600">
              <Link href="/" className="hover:text-[#4F46E5] font-medium">
                Home
              </Link>
              <span>/</span>
              <Link href="/guides" className="hover:text-[#4F46E5] font-medium">
                Guides
              </Link>
              <span>/</span>
              <span className="text-slate-500">DSA Roadmap</span>
            </nav>

            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              C++ &amp; Python Interview Prep
            </p>

            <h1 className="font-display font-extrabold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-[#0B1220]">
              Free DSA Course Roadmap in C++ &amp; Python (With Certificate)
            </h1>

            <p className="text-base sm:text-lg text-[#334155] leading-relaxed font-medium">
              <strong>Quick answer:</strong> pick one language (<strong>C++</strong> for STL speed
              and competitive programming, or <strong>Python</strong> for fast coding interviews and
              AI/ML), follow one structured YouTube DSA course without switching playlists, pass
              graded checks after every module, and unlock a QR-verified completion certificate on
              Veyskill.
            </p>
          </header>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              C++ vs Python for a DSA Course — Which Should You Choose?
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="vey-card rounded-2xl p-5 space-y-2">
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  Choose DSA with C++ if…
                </h3>
                <ul className="space-y-1.5 text-sm text-[#526071] list-disc pl-4">
                  <li>You are targeting campus placements or competitive programming (Codeforces, ICPC).</li>
                  <li>You want explicit practice with pointers, memory layout, and STL containers.</li>
                  <li>Your college curriculum already tests C or C++.</li>
                </ul>
              </div>
              <div className="vey-card rounded-2xl p-5 space-y-2">
                <h3 className="font-display font-bold text-base text-[#0D9488]">
                  Choose DSA with Python if…
                </h3>
                <ul className="space-y-1.5 text-sm text-[#526071] list-disc pl-4">
                  <li>You want concise, readable syntax during 45-minute live technical interviews.</li>
                  <li>You already study Python for backend, data science, or AI/ML roles.</li>
                  <li>You prefer focusing directly on algorithm logic over boilerplate types.</li>
                </ul>
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0B1220]">
              10-Week Structured DSA Study Plan
            </h2>
            <ol className="space-y-3.5">
              {ROADMAP.map((step) => (
                <li key={step.phase} className="vey-card rounded-2xl p-5 flex items-start gap-3">
                  <CheckCircle2
                    className="w-5 h-5 text-[#4F46E5] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                      {step.phase}
                    </p>
                    <h3 className="font-display font-bold text-base text-[#0B1220]">
                      {step.title}
                    </h3>
                    <p className="text-sm text-[#526071] leading-relaxed">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="vey-card rounded-3xl p-6 sm:p-8 space-y-4 border-indigo-200/80 bg-indigo-50/35">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5]">
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>How the Free Completion Certificate Works</span>
            </div>
            <h2 className="font-display font-bold text-xl text-[#0B1220]">
              Earn a QR-verified non-academic completion record — not a paywalled PDF
            </h2>
            <p className="text-sm text-[#526071] leading-relaxed">
              On Veyskill, completion certificates unlock only after you finish every lesson in the
              track and score <strong>70% or higher</strong> on server-graded module assessments.
              Each diploma includes your confirmed name, clean course title, completion date,
              SHA-256 verification digest, and a scannable QR link employers can inspect anytime.
              (Note: Veyskill certificates verify course completion, not accredited university
              degrees.)
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/courses/data-structures-algorithms-interview"
                className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full bg-[#0B1220] hover:bg-[#4F46E5] text-white text-sm font-semibold"
              >
                <span>Start Structured DSA Track</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/create"
                className="btn-press inline-flex items-center gap-2 h-11 px-5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1220] text-sm font-semibold"
              >
                <span>Import Your Own C++ / Python DSA Playlist</span>
              </Link>
            </div>
          </section>

          <section className="space-y-3 border-t border-slate-200 pt-6">
            <h2 className="font-display font-bold text-lg text-[#0B1220]">
              Continue Exploring on Veyskill
            </h2>
            <div className="flex flex-wrap gap-2.5 text-xs font-semibold">
              <Link
                href="/categories/computer-science"
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5]/50 hover:text-[#4F46E5]"
              >
                Computer Science Hub
              </Link>
              <Link
                href="/categories/ai-ml"
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5]/50 hover:text-[#4F46E5]"
              >
                AI &amp; ML Hub
              </Link>
              <Link
                href="/categories/software-dev"
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5]/50 hover:text-[#4F46E5]"
              >
                Software Engineering Hub
              </Link>
              <Link
                href="/guides/verifiable-learning-certificates"
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5]/50 hover:text-[#4F46E5]"
              >
                Verifiable Certificates Guide
              </Link>
            </div>
          </section>
        </article>
      </main>

      <Footer />
    </div>
  );
}
