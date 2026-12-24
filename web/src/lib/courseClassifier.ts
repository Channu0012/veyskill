import type { CategoryId, DifficultyLevel } from "@/lib/types";

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  "ai-ml": "AI & Deep Learning",
  "computer-science": "Computer Science",
  "software-dev": "Software Engineering",
  "devops-cloud": "Cloud & DevOps",
  "data-science": "Data & SQL",
  "design-ux": "UI/UX & Product Design",
  "business-marketing": "Digital Marketing & Business",
};

const CATEGORY_PATTERNS: { id: CategoryId; terms: RegExp }[] = [
  {
    id: "ai-ml",
    terms:
      /\b(neural\s*networks?|gpt|llms?|large\s+language|makemore|micrograd|backprop(?:agation)?|transformers?|self-attention|machine\s+learning|deep\s+learning|artificial\s+intelligence|gen\s*ai|generative\s+ai|rag\b|langchain|pytorch|tensorflow|scikit-?learn|computer\s+vision|nlp\b|hugging\s*face|fine-?tun(?:e|ing)|diffusion|mlops|reinforcement\s+learning|prompt\s+engineering|openai\s+api)\b/gi,
  },
  {
    id: "devops-cloud",
    terms:
      /\b(docker|kubernetes|k8s|devops|aws\b|amazon\s+web\s+services|azure|gcp\b|google\s+cloud|terraform|ansible|jenkins|ci\/cd|github\s+actions|helm|prometheus|grafana|linux\s+(?:admin|course|tutorial|command)|nginx|cloud\s+computing|saa-c03|az-900|cka\b|serverless|microservices\s+deployment)\b/gi,
  },
  {
    id: "data-science",
    terms:
      /\b(sql\b|postgresql|mysql|sqlite|bigquery|snowflake|data\s+science|data\s+analytics?|data\s+analysis|data\s+engineering|pandas|numpy|matplotlib|seaborn|power\s+bi|tableau|looker|excel\s+(?:course|tutorial|formulas|pivot|dashboard)|statistics|probability|regression|time\s+series|etl\b|airflow|dbt\b|spark\b)\b/gi,
  },
  {
    id: "design-ux",
    terms:
      /\b(figma|ui\/ux|ux\s+design|ui\s+design|product\s+design|graphic\s+design|wirefram(?:e|ing)|prototyp(?:e|ing)|design\s+system|typography|color\s+theory|user\s+research|accessibility|photoshop|illustrator|indesign|canva\s+(?:course|tutorial)|framer|webflow|blender|after\s+effects|premiere\s+pro|davinci\s+resolve|video\s+editing)\b/gi,
  },
  {
    id: "business-marketing",
    terms:
      /\b(digital\s+marketing|seo\b|search\s+engine\s+optimization|google\s+ads|meta\s+ads|facebook\s+ads|social\s+media\s+marketing|email\s+marketing|content\s+marketing|copywriting|sales\s+funnel|product\s+management|project\s+management|pmp\b|agile|scrum|jira|finance|accounting|bookkeeping|financial\s+modeling|economics|microeconomics|macroeconomics|cfa\b|business\s+strategy|startup\s+fundraising|entrepreneurship|mba\b)\b/gi,
  },
  {
    id: "computer-science",
    terms:
      /\b(algorithms?|data\s+structures?|dsa\b|leetcode|dynamic\s+programming|graph\s+theory|trees?\s+and\s+graphs|big\s+o|complexity|cs50|computer\s+science|operating\s+systems?|compilers?|computer\s+networks?|dbms\b|computer\s+architecture|discrete\s+math|calculus|linear\s+algebra|differential\s+equations|quantum\s+computing|gate\s+cs|memory\s+management|c\s+programming|assembly)\b/gi,
  },
  {
    id: "software-dev",
    terms:
      /\b(web\s+development|full\s*-?stack|frontend|backend|javascript|typescript|react(?:\.?js)?|next\.?js|vue(?:\.?js)?|angular|svelte|node\.?js|express|python\s+(?:full|complete|course|tutorial|programming|for)|java\b|spring\s*boot|golang|go\s+lang|rust\b|c\+\+|c#|dotnet|\.net|kotlin|swift|flutter|dart|react\s+native|django|flask|fastapi|php|laravel|ruby\s+on\s+rails|graphql|rest\s+api|html|css|tailwind|git\s+and\s+github|system\s+design|software\s+engineering|clean\s+code|testing|playwright|jest)\b/gi,
  },
];

export interface ClassifyCourseInput {
  title: string;
  playlistTitle?: string;
  description?: string;
  tags?: string[];
  topicCategories?: string[];
  transcriptSample?: string;
  authorName?: string;
  explicitCategory?: CategoryId;
  explicitLevel?: DifficultyLevel;
}

export interface ClassifiedCourseMeta {
  category: CategoryId;
  categoryLabel: string;
  topicConfidence: number;
  level: DifficultyLevel;
  levelSource: "explicit" | "title-signal" | "description-signal" | "default";
  certificateTitle: string;
  skills: string[];
}

function countUniqueHits(text: string, regex: RegExp): number {
  if (!text) return 0;
  const fresh = new RegExp(regex.source, "gi");
  const hits = text.match(fresh);
  if (!hits) return 0;
  return new Set(hits.map((h) => h.toLowerCase().trim())).size;
}

export function classifyCourseMetadata(input: ClassifyCourseInput): ClassifiedCourseMeta {
  const title = (input.title || "").trim();
  const playlistTitle = (input.playlistTitle || "").trim();
  const description = (input.description || "").slice(0, 1200);
  const tagsText = (input.tags ?? []).join(" ");
  const topicsText = (input.topicCategories ?? [])
    .map((u) => u.split("/").pop()?.replace(/_/g, " ") ?? "")
    .join(" ");
  const transcriptSample = (input.transcriptSample || "").slice(0, 800);

  let category: CategoryId = input.explicitCategory ?? "software-dev";
  let topicConfidence = input.explicitCategory ? 100 : 35;

  if (!input.explicitCategory) {
    const scores: { id: CategoryId; score: number }[] = CATEGORY_PATTERNS.map((def) => {
      const score =
        countUniqueHits(title, def.terms) * 4.2 +
        countUniqueHits(playlistTitle, def.terms) * 3.2 +
        countUniqueHits(tagsText, def.terms) * 2.0 +
        countUniqueHits(topicsText, def.terms) * 2.4 +
        countUniqueHits(description, def.terms) * 1.4 +
        countUniqueHits(transcriptSample, def.terms) * 0.9;
      return { id: def.id, score };
    }).sort((a, b) => b.score - a.score);

    if (scores[0].score > 0) {
      category = scores[0].id;
      const runnerUp = scores[1]?.score ?? 0;
      const dominance = scores[0].score / Math.max(1, scores[0].score + runnerUp);
      topicConfidence = Math.min(99, Math.max(48, Math.round(52 + dominance * 38 + Math.min(9, scores[0].score))));
    }
  }

  // Auto-detect difficulty level
  let level: DifficultyLevel = input.explicitLevel ?? "Beginner";
  let levelSource: ClassifiedCourseMeta["levelSource"] = input.explicitLevel ? "explicit" : "default";

  if (!input.explicitLevel) {
    const combinedTitle = `${title} ${playlistTitle}`;
    const advRe =
      /\b(advanced|internals|under\s+the\s+hood|distributed\s+systems|kernel|compiler\s+design|production\s+scal(?:e|ing)|optimization|mastering|deep\s+dive|from\s+zero\s+to\s+gpt|research\s+paper|implementing\s+.+\s+from\s+scratch|architecture\s+patterns|staff\s+engineer|phd|graduate)\b/i;
    const interRe =
      /\b(intermediate|hands-?on\s+project|real-?world|production|microservices|system\s+design|rest\s+api|full[\s-]?stack\s+app|beyond\s+basics|part\s+[2-9]|deep\s+learning|transformers?|kubernetes|terraform|dynamic\s+programming)\b/i;
    const begRe =
      /\b(for\s+beginners|beginner|101|from\s+scratch|basics|fundamentals|introduction\s+to|intro\s+to|getting\s+started|zero\s+to\s+hero|crash\s+course|first\s+steps|absolute\s+beginner|learn\s+\w+\s+in\s+\d+)\b/i;

    if (begRe.test(combinedTitle)) {
      level = "Beginner";
      levelSource = "title-signal";
    } else if (advRe.test(combinedTitle)) {
      level = "Advanced";
      levelSource = "title-signal";
    } else if (interRe.test(combinedTitle)) {
      level = "Intermediate";
      levelSource = "title-signal";
    } else if (advRe.test(description)) {
      level = "Advanced";
      levelSource = "description-signal";
    } else if (interRe.test(description)) {
      level = "Intermediate";
      levelSource = "description-signal";
    } else {
      level = "Beginner";
      levelSource = "default";
    }
  }

  const certificateTitle = buildCleanCertificateTitle(title, input.authorName);
  const skills = buildSmartSkills(title, input.tags ?? [], category);

  return {
    category,
    categoryLabel: CATEGORY_LABELS[category],
    topicConfidence,
    level,
    levelSource,
    certificateTitle,
    skills,
  };
}

/**
 * Strip YouTube clickbait, emojis, year tags, "100% FREE", trailing channel pipes,
 * and excessive casing so diplomas look crisp and institutional.
 */
export function buildCleanCertificateTitle(rawTitle: string, authorName?: string): string {
  let clean = (rawTitle || "")
    // Remove emojis & dingbats safely
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\[[^\]]*(?:202\d|free|new|hindi|english|tamil|telugu|kannada|one\s*shot|updated|latest|hd|4k)[^\]]*\]/gi, "")
    .replace(/\([^)]*(?:free|updated|202\d|one\s*shot|full\s*hd|4k|hours?)[^)]*\)/gi, "")
    .replace(/\b(?:100%|completely)?\s*free\b/gi, "")
    .replace(/\bin\s+one\s+video\b|\bin\s+1\s+shot\b|\bone\s+shot\b/gi, "")
    .replace(/\b(?:202[3-9]|2030)\s*(?:edition|roadmap|guide)?\b/gi, "")
    .replace(/\s*\|\s*[^|]+$/g, (tail) => {
      if (authorName && tail.toLowerCase().includes(authorName.split(" ")[0].toLowerCase())) {
        return "";
      }
      return tail.length <= 28 ? "" : tail;
    })
    .replace(/[🔥⚡🚀💯✅🎯📚💻✨]+/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-–—:|•·]+|[\s\-–—:|•·]+$/g, "")
    .trim();

  if (!clean) clean = (rawTitle || "Structured YouTube Course").trim();

  // Convert SHOUTING ALL-CAPS titles into clean Title Case while preserving acronyms
  const letters = clean.replace(/[^A-Za-z]/g, "");
  const upperRatio = letters.length > 0 ? (clean.match(/[A-Z]/g)?.length ?? 0) / letters.length : 0;
  if (upperRatio > 0.72 && clean.length > 10) {
    const keepUpper = new Set(["AI", "ML", "LLM", "LLMS", "GPT", "SQL", "AWS", "GCP", "API", "CSS", "HTML", "UI", "UX", "DSA", "CS50", "SEO", "MBA", "PMP", "CFA", "CKA", "K8S", "DBMS", "NLP", "RAG", "CLI", "OOP"]);
    clean = clean
      .toLowerCase()
      .split(" ")
      .map((w, i) => {
        const up = w.toUpperCase();
        if (keepUpper.has(up)) return up;
        if (i > 0 && ["a", "an", "the", "of", "and", "in", "to", "for", "with", "on"].includes(w)) return w;
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(" ");
  }

  return clean.slice(0, 92);
}

const DEFAULT_SKILLS_BY_CATEGORY: Record<CategoryId, string[]> = {
  "ai-ml": ["Model Intuition", "Training Loops", "Transformers", "Evaluation"],
  "computer-science": ["Algorithms", "Data Structures", "Complexity", "Problem Solving"],
  "software-dev": ["Architecture", "APIs", "Debugging", "Clean Code"],
  "devops-cloud": ["Containers", "Orchestration", "Cloud Deployment", "Reliability"],
  "data-science": ["Data Analysis", "SQL Queries", "Statistics", "Visualization"],
  "design-ux": ["Visual Hierarchy", "User Flows", "Accessibility", "Design Systems"],
  "business-marketing": ["SEO Strategy", "Analytics", "Campaign Growth", "Positioning"],
};

const SKILL_STOPWORDS = new Set([
  "the", "and", "for", "with", "full", "course", "complete", "tutorial", "beginners",
  "beginner", "intro", "introduction", "zero", "hero", "learn", "from", "scratch",
  "hindi", "english", "kannada", "tamil", "telugu", "malayalam", "marathi", "free",
  "part", "video", "lecture", "class", "series", "hours", "hour", "mins", "shot",
  "roadmap", "guide", "playlist", "updated", "new", "edition", "all", "you", "need",
  "know", "step", "crash", "masterclass", "bootcamp", "code", "how", "build", "make",
]);

function buildSmartSkills(title: string, tags: string[], category: CategoryId): string[] {
  const titleTokens = title
    .split(/[\s|–—:\-\[\]()/,]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && w.length <= 22 && /^[A-Za-z0-9+#.]+$/.test(w))
    .filter((w) => !/^\d+$/.test(w) && !SKILL_STOPWORDS.has(w.toLowerCase()))
    .slice(0, 4);

  const tagTokens = tags
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && t.length <= 20 && /^[A-Za-z0-9+#.\s-]+$/.test(t))
    .filter((t) => !SKILL_STOPWORDS.has(t.toLowerCase()))
    .slice(0, 3);

  const merged = Array.from(
    new Set([
      ...titleTokens,
      ...tagTokens,
      ...DEFAULT_SKILLS_BY_CATEGORY[category],
    ])
  );
  return merged.slice(0, 6);
}
