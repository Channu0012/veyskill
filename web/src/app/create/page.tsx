import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, CheckCircle2, Layers, ShieldCheck } from "lucide-react";
import { CreateCourseClient } from "@/components/CreateCourseClient";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/JsonLd";
import { getServerSessionPayload } from "@/lib/authSession";
import { absoluteUrl, buildBreadcrumbJsonLd, DEFAULT_OG_IMAGE } from "@/lib/seo";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Convert any public YouTube playlist, long-form lecture, or multi-creator batch of up to 30 videos into a structured course with quizzes, AI Q&A, and a custom cover thumbnail.";

export const metadata: Metadata = {
  title: "Turn Any YouTube Playlist Into a Structured Course",
  description: DESCRIPTION,
  alternates: { canonical: "/create" },
  openGraph: {
    title: "Create Course Studio — YouTube Playlist to Structured Course | Veyskill",
    description: DESCRIPTION,
    url: absoluteUrl("/create"),
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Create Course Studio — YouTube Playlist to Structured Course | Veyskill",
    description: DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

interface CreateCoursePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CreateCoursePage({ searchParams }: CreateCoursePageProps) {
  const session = await getServerSessionPayload();
  if (!session) {
    const sp = await searchParams;
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(sp)) {
      if (typeof val === "string" && val.length > 0) qs.set(key, val);
    }
    const target = qs.toString() ? `/create?${qs.toString()}` : "/create";
    redirect(`/login?next=${encodeURIComponent(target)}`);
  }

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Create Course Studio", path: "/create" },
        ])}
      />
      <div className="bg-white">
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center bg-white text-sm text-slate-600">
              Loading Course Studio...
            </div>
          }
        >
          <CreateCourseClient />
        </Suspense>

        {/* Visible SSR Guide & Common Questions for Learners, Educators, and AI Citations */}
        <section className="border-t border-slate-200/70 bg-[#F8FAFD] py-14 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#4F46E5]">
                How It Works
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#0B1220] tracking-tight">
                Build a distraction-focused course from YouTube in three steps.
              </h2>
              <p className="text-sm sm:text-base text-[#526071] leading-relaxed">
                Paste a public educational playlist, split a multi-hour video into sequential
                chapters, or combine up to 30 videos from different YouTube educators into one
                shared track. Official embeds keep views and channel credit with the creator.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <article className="rounded-2xl bg-white border border-slate-200/85 p-5 space-y-2">
                <Layers className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  1. Paste Playlist, Lecture, or Batch
                </h3>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Veyskill pulls video titles, durations, thumbnails, and creator profile pictures
                  automatically straight from YouTube metadata.
                </p>
              </article>

              <article className="rounded-2xl bg-white border border-slate-200/85 p-5 space-y-2">
                <ShieldCheck className="w-5 h-5 text-[#0D9488]" aria-hidden="true" />
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  2. Automatic Education Screening
                </h3>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  EduGate checks titles, metadata, and categories to filter out songs, movies,
                  vlogs, and entertainment clips so courses stay focused on learning.
                </p>
              </article>

              <article className="rounded-2xl bg-white border border-slate-200/85 p-5 space-y-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  3. Study, Pass Checks &amp; Earn Proof
                </h3>
                <p className="text-xs sm:text-sm text-[#526071] leading-relaxed">
                  Complete modules, score 70% or higher on module checks, ask timestamped AI
                  questions, and unlock a QR-verified certificate when finished.
                </p>
              </article>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2">
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  Can I combine videos from multiple YouTube channels?
                </h3>
                <p className="text-sm text-[#526071] leading-relaxed">
                  Yes. Choose Multi-Creator Batch to combine up to 30 educational videos from
                  different teachers, upload one clean course cover, and credit every contributor
                  with their real profile photo automatically.
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="font-display font-bold text-base text-[#0B1220]">
                  Do YouTube creators still keep their views and ownership?
                </h3>
                <p className="text-sm text-[#526071] leading-relaxed">
                  Yes. Every lesson streams inside YouTube&apos;s official{" "}
                  <code className="font-mono-code text-xs px-1 rounded bg-slate-200/60">
                    youtube-nocookie.com
                  </code>{" "}
                  embed with zero re-hosting, downloading, or mirroring.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs sm:text-sm font-semibold pt-2">
              <Link
                href="/guides/learn-from-youtube-like-coursera"
                className="inline-flex items-center gap-1.5 text-[#4F46E5] hover:underline"
              >
                <span>Read: How to Learn From YouTube Like Coursera</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/compare/veyskill-vs-youtube-playlists-vs-coursera"
                className="inline-flex items-center gap-1.5 text-[#0D9488] hover:underline"
              >
                <span>Compare Veyskill vs YouTube Playlists vs Coursera</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>
      <Footer />
    </>
  );
}
