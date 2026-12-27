import { FEATURED_CREATORS, resolveCourseCreators } from "@/data/creators";
import {
  isConsentCategoryAllowed,
  readConsentStorage,
  removeConsentStorage,
  writeConsentStorage,
} from "@/lib/consent";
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
  timeLabel?: string;
}

export interface SiteSearchCreatorHit {
  kind: "creator";
  name: string;
  specialty: string;
  avatarUrl?: string;
  courseCount: number;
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
  didYouMean: string | null;
  totalCounts: {
    courses: number;
    lessons: number;
    creators: number;
    destinations: number;
  };
}

export const POPULAR_SEARCH_TOPICS = [
  "AI & ML",
  "Docker",
  "Python",
  "Java",
  "SQL",
  "React",
] as const;

export const SITE_DESTINATIONS = [
  {
    title: "Create Course — Import Playlist or Lecture",
    subtitle: "Convert a YouTube playlist, long lecture, or creator batch into structured modules",
    href: "/create",
    keywords: [
      "create",
      "playlist",
      "import",
      "convert",
      "youtube",
      "split",
      "build",
      "url",
      "link",
      "batch",
    ],
  },
  {
    title: "Explore Structured Catalog",
    subtitle: "Browse verified courses by topic, creator, or skill",
    href: "/explore",
    keywords: ["explore", "catalog", "all", "browse", "filter", "courses", "tracks"],
  },
  {
    title: "Credential Vault & Verification",
    subtitle: "Inspect earned certificates or verify a SHA-256 credential ID",
    href: "/certificates",
    keywords: ["certificate", "cert", "verify", "credential", "sha-256", "badge", "linkedin"],
  },
  {
    title: "Veyskill for Teams",
    subtitle: "Assign skill pathways and monitor completion across cohorts",
    href: "/business",
    keywords: ["business", "teams", "enterprise", "cohort", "company", "organization", "roi"],
  },
  {
    title: "Dashboard, Rankings & Settings",
    subtitle: "Track your streak, orange heatmap, live rank, Momo & Mili, and account settings",
    href: "/dashboard",
    keywords: ["dashboard", "account", "profile", "settings", "rank", "ranking", "leaderboard", "streak", "xp", "momo", "mili"],
  },
];

const SYNONYM_MAP: Record<string, string[]> = {
  ai: ["artificial intelligence", "neural", "llm", "gpt", "deep learning", "transformer"],
  ml: ["machine learning", "scikit", "neural", "ai"],
  dl: ["deep learning", "neural", "autograd", "backpropagation"],
  llm: ["language model", "gpt", "transformer", "ai"],
  gpt: ["transformer", "llm", "neural"],
  js: ["javascript", "react", "node", "frontend"],
  ts: ["typescript", "javascript", "react"],
  py: ["python"],
  k8s: ["kubernetes", "docker", "container", "devops"],
  devops: ["docker", "kubernetes", "cloud", "ci", "cd", "container"],
  docker: ["container", "devops", "kubernetes"],
  db: ["sql", "database", "postgres"],
  sql: ["database", "data", "query"],
  ds: ["data science", "python", "sql", "machine learning"],
  dsa: ["algorithms", "data structures", "computer science", "cs50"],
  cs: ["computer science", "algorithms", "cs50"],
  web: ["react", "javascript", "frontend", "html", "css", "web development"],
  frontend: ["react", "javascript", "ui", "ux", "web"],
  backend: ["java", "node", "python", "sql", "api", "docker"],
  ui: ["design", "figma", "ux"],
  ux: ["design", "figma", "ui"],
  design: ["figma", "ui", "ux", "product design"],
  cert: ["certificate", "credential", "verify"],
  certificate: ["credential", "verify", "badge"],
  seo: ["digital marketing", "marketing"],
  marketing: ["digital marketing", "seo"],
};

const RECENT_SEARCHES_KEY = "veyskill_recent_searches_v1";
const MAX_RECENT_SEARCHES = 6;

export function getRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  if (!isConsentCategoryAllowed("personalization")) return [];
  try {
    const raw = readConsentStorage(RECENT_SEARCHES_KEY, "personalization");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length >= 2)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  if (typeof window === "undefined") return [];
  if (!isConsentCategoryAllowed("personalization")) return [];
  const clean = query.trim().replace(/\s+/g, " ").slice(0, 80);
  if (clean.length < 2 || isYoutubeSearchInput(clean)) return getRecentSearches();
  const next = [
    clean,
    ...getRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    writeConsentStorage(
      RECENT_SEARCHES_KEY,
      JSON.stringify(next),
      "personalization"
    );
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  if (typeof window === "undefined") return [];
  const next = getRecentSearches().filter(
    (item) => item.toLowerCase() !== query.trim().toLowerCase()
  );
  try {
    writeConsentStorage(
      RECENT_SEARCHES_KEY,
      JSON.stringify(next),
      "personalization"
    );
  } catch {
    // Ignore
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === "undefined") return;
  try {
    removeConsentStorage(RECENT_SEARCHES_KEY, "personalization");
  } catch {
    // Ignore
  }
}

export function isYoutubeSearchInput(rawQuery: string): boolean {
  const q = rawQuery.trim();
  if (!q) return false;
  return (
    /(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(q) ||
    /(?:^|[?&])list=(?:PL|UU|FL|OL|RD)[a-zA-Z0-9_-]{8,}/i.test(q)
  );
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s+#.-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeQuery(raw: string): string[] {
  const norm = normalizeText(raw).replace(/[+#.-]+/g, " ");
  const parts = norm
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (parts.length > 0) return Array.from(new Set(parts)).slice(0, 8);
  const single = norm.trim();
  return single ? [single] : [];
}

/**
 * Bounded Damerau-Levenshtein distance with early exit.
 * Treats adjacent character swaps (e.g. "dokcer" -> "docker") as distance 1.
 */
function damerauDistanceWithin(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0)
  );
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;

  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[lenA][lenB];
}

function findFuzzyWordMatch(token: string, words: string[]): { word: string; dist: number } | null {
  if (token.length < 4) return null;
  const maxDist = token.length >= 6 ? 2 : 1;
  let best: { word: string; dist: number } | null = null;
  for (const word of words) {
    if (word.length < 3 || Math.abs(word.length - token.length) > maxDist) continue;
    const dist = damerauDistanceWithin(token, word, maxDist);
    if (dist <= maxDist && (!best || dist < best.dist)) {
      best = { word, dist };
      if (dist === 1) break;
    }
  }
  return best;
}

function expandSynonyms(tokens: string[]): string[] {
  const out = new Set<string>();
  for (const tok of tokens) {
    const syns = SYNONYM_MAP[tok];
    if (!syns) continue;
    for (const s of syns) {
      if (!tokens.includes(s)) out.add(s);
    }
  }
  return Array.from(out).slice(0, 10);
}

interface ScoreDetails {
  score: number;
  matchedTokens: Set<string>;
  fuzzyCorrections: Map<string, string>;
}

function scoreField(
  rawText: string,
  phrase: string,
  tokens: string[],
  synonyms: string[]
): ScoreDetails {
  const matchedTokens = new Set<string>();
  const fuzzyCorrections = new Map<string, string>();
  const text = normalizeText(rawText);
  if (!text) return { score: 0, matchedTokens, fuzzyCorrections };

  let score = 0;

  if (phrase.length >= 3) {
    if (text === phrase) score += 80;
    else if (text.startsWith(phrase)) score += 52;
    else if (text.includes(` ${phrase}`)) score += 38;
    else if (text.includes(phrase)) score += 26;
  }

  const words = text.split(/[\s+#.-]+/).filter(Boolean);

  for (const tok of tokens) {
    if (!tok) continue;
    if (words.includes(tok)) {
      score += 42;
      matchedTokens.add(tok);
    } else if (words.some((w) => w.startsWith(tok))) {
      score += 30;
      matchedTokens.add(tok);
    } else if (text.includes(tok)) {
      score += 18;
      matchedTokens.add(tok);
    } else {
      const fuzzy = findFuzzyWordMatch(tok, words);
      if (fuzzy) {
        score += fuzzy.dist === 1 ? 22 : 14;
        matchedTokens.add(tok);
        fuzzyCorrections.set(tok, fuzzy.word);
      }
    }
  }

  if (score === 0 && synonyms.length > 0) {
    for (const syn of synonyms) {
      if (text.includes(syn)) {
        score += 12;
        break;
      }
    }
  } else if (synonyms.length > 0) {
    for (const syn of synonyms) {
      if (text.includes(syn)) {
        score += 6;
        break;
      }
    }
  }

  return { score, matchedTokens, fuzzyCorrections };
}

export function scoreTextMatch(haystack: string, tokens: string[]): number {
  const phrase = tokens.join(" ");
  return scoreField(haystack, phrase, tokens, []).score;
}

export function getHighlightParts(
  text: string,
  rawQuery: string
): { text: string; highlight: boolean }[] {
  if (!text) return [];
  const cleanQ = rawQuery.trim();
  if (!cleanQ || cleanQ.length < 2 || isYoutubeSearchInput(cleanQ)) {
    return [{ text, highlight: false }];
  }

  const tokens = tokenizeQuery(cleanQ)
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length);
  if (tokens.length === 0) return [{ text, highlight: false }];

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const segments = text.split(regex);
  return segments
    .filter((seg) => seg.length > 0)
    .map((seg) => ({
      text: seg,
      highlight: tokens.some((tok) => seg.toLowerCase() === tok.toLowerCase()),
    }));
}

interface DynamicCreatorEntry {
  name: string;
  specialty: string;
  avatarUrl?: string;
  courseCount: number;
  searchBlob: string;
}

function buildDynamicCreators(allCourses: Course[]): DynamicCreatorEntry[] {
  const byKey = new Map<string, DynamicCreatorEntry>();

  for (const fc of FEATURED_CREATORS) {
    const key = fc.name.toLowerCase();
    byKey.set(key, {
      name: fc.name,
      specialty: fc.specialty,
      avatarUrl: fc.avatarUrl,
      courseCount: 0,
      searchBlob: `${fc.name} ${fc.handleLabel} ${fc.specialty} ${fc.bio}`,
    });
  }

  for (const course of allCourses) {
    const badges = resolveCourseCreators(course);
    for (const badge of badges) {
      const cleanName = badge.name.trim();
      if (!cleanName) continue;
      const lowerName = cleanName.toLowerCase();

      // Match existing featured creator loosely so we don't duplicate Andrej Karpathy
      let targetKey: string | undefined;
      for (const k of byKey.keys()) {
        if (
          k === lowerName ||
          (lowerName.length >= 5 && k.includes(lowerName)) ||
          (k.length >= 5 && lowerName.includes(k))
        ) {
          targetKey = k;
          break;
        }
      }

      if (targetKey) {
        const entry = byKey.get(targetKey)!;
        entry.courseCount += 1;
        if (!entry.avatarUrl && badge.avatarUrl) entry.avatarUrl = badge.avatarUrl;
        if (!entry.searchBlob.toLowerCase().includes(course.categoryLabel.toLowerCase())) {
          entry.searchBlob += ` ${course.categoryLabel}`;
        }
      } else {
        byKey.set(lowerName, {
          name: cleanName,
          specialty: course.categoryLabel,
          avatarUrl: badge.avatarUrl,
          courseCount: 1,
          searchBlob: `${cleanName} ${course.categoryLabel} ${course.title} ${(course.skills ?? []).join(" ")}`,
        });
      }
    }
  }

  return Array.from(byKey.values());
}

export function searchEntireSite(
  rawQuery: string,
  allCourses: Course[],
  limits = { courses: 6, lessons: 5, creators: 4, destinations: 2 }
): SiteSearchResults {
  const q = rawQuery.trim();
  const looksLikeYoutubeUrl = isYoutubeSearchInput(q);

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
      didYouMean: null,
      totalCounts: {
        courses: allCourses.length,
        lessons: 0,
        creators: 0,
        destinations: SITE_DESTINATIONS.length,
      },
    };
  }

  // When a YouTube link is pasted, keep results focused on converting it cleanly
  if (looksLikeYoutubeUrl) {
    return {
      courses: [],
      lessons: [],
      creators: [],
      destinations: [],
      looksLikeYoutubeUrl: true,
      didYouMean: null,
      totalCounts: {
        courses: 0,
        lessons: 0,
        creators: 0,
        destinations: 0,
      },
    };
  }

  const phrase = normalizeText(q);
  const tokens = tokenizeQuery(q);
  const synonyms = expandSynonyms(tokens);
  const correctionVotes = new Map<string, Map<string, number>>();
  const exactMatchedTokens = new Set<string>();

  const recordCorrections = (map: Map<string, string>) => {
    for (const [tok, word] of map.entries()) {
      if (!correctionVotes.has(tok)) correctionVotes.set(tok, new Map());
      const votes = correctionVotes.get(tok)!;
      votes.set(word, (votes.get(word) ?? 0) + 1);
    }
  };

  // 1. Courses deep ranking (phrase, title, instructor, category, skills, modules, lessons, chapters)
  const courses: SiteSearchCourseHit[] = [];
  for (const course of allCourses) {
    let score = 0;
    let matchHint = course.instructor;
    const matched = new Set<string>();
    const hasExactTokenMatch = new Set<string>();

    const titleRes = scoreField(course.title, phrase, tokens, synonyms);
    if (titleRes.score > 0) {
      score += titleRes.score * 2.2;
      titleRes.matchedTokens.forEach((t) => {
        matched.add(t);
        if (!titleRes.fuzzyCorrections.has(t)) {
          hasExactTokenMatch.add(t);
          exactMatchedTokens.add(t);
        }
      });
      recordCorrections(titleRes.fuzzyCorrections);
    }

    const instRes = scoreField(course.instructor, phrase, tokens, []);
    if (instRes.score > 0) {
      score += instRes.score * 1.75;
      instRes.matchedTokens.forEach((t) => {
        matched.add(t);
        if (!instRes.fuzzyCorrections.has(t)) {
          hasExactTokenMatch.add(t);
          exactMatchedTokens.add(t);
        }
      });
      recordCorrections(instRes.fuzzyCorrections);
      matchHint = `Creator: ${course.instructor}`;
    }

    const catRes = scoreField(course.categoryLabel, phrase, tokens, synonyms);
    if (catRes.score > 0) {
      score += catRes.score * 1.35;
      catRes.matchedTokens.forEach((t) => {
        matched.add(t);
        if (!catRes.fuzzyCorrections.has(t)) {
          hasExactTokenMatch.add(t);
          exactMatchedTokens.add(t);
        }
      });
      recordCorrections(catRes.fuzzyCorrections);
    }

    for (const skill of course.skills ?? []) {
      const sRes = scoreField(skill, phrase, tokens, synonyms);
      if (sRes.score > 0) {
        score += sRes.score * 1.5;
        sRes.matchedTokens.forEach((t) => {
          matched.add(t);
          if (!sRes.fuzzyCorrections.has(t)) {
            hasExactTokenMatch.add(t);
            exactMatchedTokens.add(t);
          }
        });
        recordCorrections(sRes.fuzzyCorrections);
        if (titleRes.score === 0) matchHint = `Skill: ${skill}`;
      }
    }

    const subRes = scoreField(course.subtitle ?? "", phrase, tokens, synonyms);
    if (subRes.score > 0) {
      score += subRes.score * 0.75;
      subRes.matchedTokens.forEach((t) => {
        matched.add(t);
        if (!subRes.fuzzyCorrections.has(t)) exactMatchedTokens.add(t);
      });
      recordCorrections(subRes.fuzzyCorrections);
    }

    for (const mod of course.modules ?? []) {
      const mRes = scoreField(mod.title, phrase, tokens, []);
      if (mRes.score > 0) {
        score += mRes.score * 0.9;
        mRes.matchedTokens.forEach((t) => matched.add(t));
        if (titleRes.score === 0) matchHint = mod.title;
      }
      for (const lesson of mod.lessons ?? []) {
        const lRes = scoreField(lesson.title, phrase, tokens, []);
        if (lRes.score > 0) {
          score += lRes.score * 0.85;
          lRes.matchedTokens.forEach((t) => matched.add(t));
          if (titleRes.score === 0) matchHint = `Lesson: ${lesson.title}`;
        }
        for (const ch of lesson.chapters ?? []) {
          const cRes = scoreField(`${ch.label} ${ch.takeaway}`, phrase, tokens, []);
          if (cRes.score > 0) {
            score += cRes.score * 0.55;
            cRes.matchedTokens.forEach((t) => matched.add(t));
            if (titleRes.score === 0) matchHint = `[${ch.timeLabel}] ${ch.label}`;
          }
        }
      }
    }

    if (score > 0) {
      // Big coverage reward when all typed terms match
      if (tokens.length > 1 && matched.size === tokens.length) {
        score *= 1.45;
      } else if (tokens.length > 1) {
        score *= 0.65 + 0.35 * (matched.size / tokens.length);
      }
      if (hasExactTokenMatch.size > 0) score += 20;
      courses.push({ kind: "course", course, score, matchHint });
    }
  }
  courses.sort((a, b) => b.score - a.score);

  // 2. Direct Lesson & Chapter Timestamp Hits
  const lessons: SiteSearchLessonHit[] = [];
  for (const course of allCourses) {
    for (const mod of course.modules ?? []) {
      for (const lesson of mod.lessons ?? []) {
        const lRes = scoreField(lesson.title, phrase, tokens, []);
        let lScore = lRes.score * 1.5;
        let matchHint = course.title;
        let timeLabel: string | undefined;

        for (const ch of lesson.chapters ?? []) {
          const chRes = scoreField(`${ch.label} ${ch.takeaway}`, phrase, tokens, []);
          if (chRes.score > 0) {
            lScore += chRes.score;
            matchHint = `${course.title} · ${ch.label}`;
            timeLabel = ch.timeLabel;
          }
        }

        if (lScore > 0) {
          lessons.push({
            kind: "lesson",
            courseSlug: course.slug,
            courseTitle: course.title,
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            instructor: lesson.authorName || course.instructor,
            score: lScore,
            matchHint,
            timeLabel,
          });
        }
      }
    }
  }
  lessons.sort((a, b) => b.score - a.score);

  // 3. Dynamic Creators Index (featured + live course creators)
  const dynamicCreators = buildDynamicCreators(allCourses);
  const creators: SiteSearchCreatorHit[] = [];
  for (const cr of dynamicCreators) {
    const nameRes = scoreField(cr.name, phrase, tokens, []);
    const specRes = scoreField(cr.searchBlob, phrase, tokens, synonyms);
    const cScore = nameRes.score * 2.1 + specRes.score * 0.65;
    if (cScore >= 24) {
      recordCorrections(nameRes.fuzzyCorrections);
      const qTarget = cr.name.replace(/\s*\([^)]*\)\s*/g, "").trim();
      creators.push({
        kind: "creator",
        name: cr.name,
        specialty: cr.specialty,
        avatarUrl: cr.avatarUrl,
        courseCount: cr.courseCount,
        href: `/explore?q=${encodeURIComponent(qTarget)}`,
        score: cScore,
      });
    }
  }
  creators.sort((a, b) => b.score - a.score);

  // 4. Platform Destinations
  const destinations: SiteSearchActionHit[] = [];
  for (const d of SITE_DESTINATIONS) {
    const titleRes = scoreField(d.title, phrase, tokens, []);
    const subRes = scoreField(d.subtitle, phrase, tokens, []);
    let dScore = titleRes.score + subRes.score * 0.6;
    for (const kw of d.keywords) {
      if (tokens.some((tok) => kw === tok || (tok.length >= 3 && kw.startsWith(tok)))) {
        dScore += 22;
      }
    }
    if (dScore >= 20) {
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

  // Compute smart "Did you mean" correction only for tokens that had ZERO exact matches anywhere
  let didYouMean: string | null = null;
  if (correctionVotes.size > 0) {
    const correctedWords = tokens.map((tok) => {
      if (exactMatchedTokens.has(tok)) return tok;
      const votes = correctionVotes.get(tok);
      if (!votes) return tok;
      let winner = tok;
      let bestCount = 0;
      for (const [candidate, count] of votes.entries()) {
        if (count > bestCount) {
          winner = candidate;
          bestCount = count;
        }
      }
      return winner;
    });
    const candidatePhrase = correctedWords.join(" ");
    if (candidatePhrase.toLowerCase() !== phrase.toLowerCase()) {
      didYouMean = candidatePhrase;
    }
  }

  return {
    courses: courses.slice(0, limits.courses),
    lessons: lessons.slice(0, limits.lessons),
    creators: creators.slice(0, limits.creators),
    destinations: destinations.slice(0, limits.destinations),
    looksLikeYoutubeUrl,
    didYouMean,
    totalCounts: {
      courses: courses.length,
      lessons: lessons.length,
      creators: creators.length,
      destinations: destinations.length,
    },
  };
}
