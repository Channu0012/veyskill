import { FEATURED_CREATORS } from "@/data/creators";
import type { Course } from "@/lib/types";

export interface SiteSearchCourseHit {
  kind: "course";
  course: Course;
  score: number;
  matchHint: string;
}

export interface SiteSearchLessonHit {
  kind: "lesson";
  courseSlug: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  instructor: string;
  score: number;
  matchHint: string;
}

export interface SiteSearchCreatorHit {
  kind: "creator";
  name: string;
  specialty: string;
  href: string;
  score: number;
}

export interface SiteSearchActionHit {
  kind: "destination";
  title: string;
  subtitle: string;
  href: string;
  score: number;
}

export interface SiteSearchResults {
  courses: SiteSearchCourseHit[];
  lessons: SiteSearchLessonHit[];
  creators: SiteSearchCreatorHit[];
  destinations: SiteSearchActionHit[];
  looksLikeYoutubeUrl: boolean;
}

const SITE_DESTINATIONS = [
  {
    title: "Create Course — Import Playlist or Long Lecture",
    subtitle: "Convert any YouTube playlist (?list=...) or multi-hour lecture into structured modules",
    href: "/create",
    keywords: ["create", "playlist", "import", "convert", "youtube", "split", "build", "url", "link"],
  },
  {
    title: "Explore Structured Open Catalog",
    subtitle: "Filter courses by role, category, difficulty, duration, or skill",
    href: "/explore",
    keywords: ["explore", "catalog", "all", "browse", "filter", "courses", "tracks"],
  },
  {
    title: "Credential Vault & SHA-256 Verification",
    subtitle: "Inspect earned open certificates or verify a credential ID",
    href: "/certificates",
    keywords: ["certificate", "verify", "credential", "sha-256", "badge", "linkedin"],
  },
  {
    title: "Veyskill for Teams & ROI Calculator",
    subtitle: "Enterprise upskilling metrics and team compliance tracking",
    href: "/business",
    keywords: ["business", "teams", "enterprise", "pricing", "roi", "monetization", "company"],
  },
];

export function scoreTextMatch(haystack: string, tokens: string[]): number {
  const lower = haystack.toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (!tok) continue;
    if (lower === tok) score += 45;
    else if (lower.startsWith(tok)) score += 30;
    else if (lower.includes(` ${tok}`)) score += 22;
    else if (lower.includes(tok)) score += 14;
  }
  return score;
}

export function searchEntireSite(
  rawQuery: string,
  allCourses: Course[],
  limits = { courses: 6, lessons: 5, creators: 4, destinations: 2 }
): SiteSearchResults {
  const q = rawQuery.trim();
  const lowerQ = q.toLowerCase();
  const looksLikeYoutubeUrl =
    /youtube\.com|youtu\.be|list=PL|[a-zA-Z0-9_-]{11}/i.test(q) &&
    (q.includes("http") || q.includes("youtube") || q.includes("youtu.be") || q.includes("list="));

  if (!q) {
    return {
      courses: allCourses.slice(0, limits.courses).map((course) => ({
        kind: "course",
        course,
        score: 1,
        matchHint: course.instructor,
      })),
      lessons: [],
      creators: [],
      destinations: SITE_DESTINATIONS.slice(0, 2).map((d) => ({
        kind: "destination",
        title: d.title,
        subtitle: d.subtitle,
        href: d.href,
        score: 1,
      })),
      looksLikeYoutubeUrl: false,
    };
  }

  const tokens = lowerQ.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) tokens.push(lowerQ);

  // 1. Courses deep score (including outcomes, skills, category, modules)
  const courses: SiteSearchCourseHit[] = [];
  for (const course of allCourses) {
    let score = 0;
    let matchHint = course.instructor;

    score += scoreTextMatch(course.title, tokens) * 2;
    score += scoreTextMatch(course.instructor, tokens) * 1.6;
    score += scoreTextMatch(course.categoryLabel, tokens) * 1.4;

    for (const skill of course.skills) {
      const s = scoreTextMatch(skill, tokens);
      if (s > 0) {
        score += s * 1.5;
        matchHint = `Skill: ${skill}`;
      }
    }

    const subScore = scoreTextMatch(course.subtitle, tokens);
    if (subScore > 0) score += subScore * 0.8;

    for (const mod of course.modules) {
      const mScore = scoreTextMatch(mod.title, tokens);
      if (mScore > 0) {
        score += mScore;
        matchHint = mod.title;
      }
      for (const lesson of mod.lessons) {
        const lScore = scoreTextMatch(lesson.title, tokens);
        if (lScore > 0) {
          score += lScore * 0.9;
          matchHint = `Lesson: ${lesson.title}`;
        }
        for (const ch of lesson.chapters) {
          const cScore = scoreTextMatch(`${ch.label} ${ch.takeaway}`, tokens);
          if (cScore > 0) {
            score += cScore * 0.6;
            matchHint = `[${ch.timeLabel}] ${ch.label}`;
          }
        }
      }
    }

    if (score > 0) {
      courses.push({ kind: "course", course, score, matchHint });
    }
  }
  courses.sort((a, b) => b.score - a.score);

  // 2. Direct Lesson & Chapter Timestamp Hits
  const lessons: SiteSearchLessonHit[] = [];
  for (const course of allCourses) {
    for (const mod of course.modules) {
      for (const lesson of mod.lessons) {
        let lScore = scoreTextMatch(lesson.title, tokens) * 1.5;
        let matchHint = `${course.title}`;

        for (const ch of lesson.chapters) {
          const chScore = scoreTextMatch(`${ch.label} ${ch.takeaway}`, tokens);
          if (chScore > 0) {
            lScore += chScore;
            matchHint = `Chapter [${ch.timeLabel}]: ${ch.label}`;
          }
        }

        if (lScore > 0) {
          lessons.push({
            kind: "lesson",
            courseSlug: course.slug,
            courseTitle: course.title,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            instructor: course.instructor,
            score: lScore,
            matchHint,
          });
        }
      }
    }
  }
  lessons.sort((a, b) => b.score - a.score);

  // 3. Creators / Educators Hits
  const creators: SiteSearchCreatorHit[] = [];
  for (const cr of FEATURED_CREATORS) {
    const cScore =
      scoreTextMatch(cr.name, tokens) * 1.8 +
      scoreTextMatch(cr.specialty, tokens) +
      scoreTextMatch(cr.bio, tokens) * 0.5;
    if (cScore > 0) {
      creators.push({
        kind: "creator",
        name: cr.name,
        specialty: cr.specialty,
        href: `/explore?q=${encodeURIComponent(cr.name.split(" ")[0])}`,
        score: cScore,
      });
    }
  }
  creators.sort((a, b) => b.score - a.score);

  // 4. Platform Action / Page Hits
  const destinations: SiteSearchActionHit[] = [];
  for (const d of SITE_DESTINATIONS) {
    let dScore = scoreTextMatch(d.title, tokens) + scoreTextMatch(d.subtitle, tokens) * 0.6;
    for (const kw of d.keywords) {
      if (tokens.some((tok) => kw.includes(tok) || tok.includes(kw))) {
        dScore += 18;
      }
    }
    if (dScore > 0) {
      destinations.push({
        kind: "destination",
        title: d.title,
        subtitle: d.subtitle,
        href: d.href,
        score: dScore,
      });
    }
  }
  destinations.sort((a, b) => b.score - a.score);

  return {
    courses: courses.slice(0, limits.courses),
    lessons: lessons.slice(0, limits.lessons),
    creators: creators.slice(0, limits.creators),
    destinations: destinations.slice(0, limits.destinations),
    looksLikeYoutubeUrl,
  };
}
