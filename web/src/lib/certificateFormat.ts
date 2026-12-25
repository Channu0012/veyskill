import type { Course, IssuedCertificate } from "@/lib/types";

export const CERT_TEMPLATE_PATH = "/certificates/veyskill-certificate-template.jpg";
export const CERT_TEMPLATE_WIDTH = 2000;
export const CERT_TEMPLATE_HEIGHT = 1414;
export const SHORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const CURATED_CERTIFICATE_TITLES: Record<string, string> = {
  "deep-learning-llms-zero-to-gpt": "Deep Learning & Large Language Models",
  "cs50-computer-science-foundations": "Computer Science Foundations (CS50)",
  "python-and-machine-learning-track": "Python & Applied Machine Learning",
  "full-stack-react-javascript": "Full-Stack JavaScript & React",
  "cloud-native-docker-kubernetes": "Docker & Kubernetes Engineering",
  "data-science-sql-analytics": "Data Science & Relational SQL",
  "product-ui-ux-figma-systems": "UI/UX & Product Design Systems",
  "data-structures-algorithms-interview": "Data Structures & Algorithms",
};

const KNOWN_ACRONYMS = new Set([
  "AI",
  "ML",
  "DL",
  "LLM",
  "LLMS",
  "GPT",
  "NLP",
  "SQL",
  "NOSQL",
  "AWS",
  "GCP",
  "API",
  "REST",
  "DSA",
  "CS",
  "CS50",
  "UI",
  "UX",
  "HTML",
  "CSS",
  "JS",
  "TS",
  "PHP",
  "OOP",
  "C++",
  "CI",
  "CD",
  "SRE",
  "SEO",
  "DBMS",
  "OS",
  "GPU",
  "RAG",
  "CUDA",
  "HTTP",
  "JWT",
  "DOM",
  "SVG",
  "BI",
  "MBA",
]);

const MINOR_WORDS = new Set(["and", "of", "the", "in", "on", "to", "for", "with", "at", "by", "from"]);

const PLACEHOLDER_NAMES = new Set([
  "open scholar",
  "your name",
  "your full name",
  "learner",
  "student",
  "user",
  "guest",
  "test user",
  "anonymous",
]);

/**
 * Checks whether a candidate display name is missing, generic, an email address,
 * or simply the local-part prefix of an email (e.g. "channupatil01" from channupatil01@gmail.com).
 */
export function isInvalidCertificateName(name?: string | null, email?: string | null): boolean {
  const clean = (name ?? "").trim();
  if (clean.length < 2 || clean.length > 80) return true;
  if (clean.includes("@")) return true;

  const lower = clean.toLowerCase();
  if (PLACEHOLDER_NAMES.has(lower)) return true;

  // Reject pure digits / punctuation
  if (!/[a-zA-Z\u00C0-\u024F\u0900-\u0D7F]/.test(clean)) return true;

  if (email && email.includes("@")) {
    const emailPrefix = email.split("@")[0].trim().toLowerCase();
    const compactName = lower.replace(/[^a-z0-9]/g, "");
    const compactPrefix = emailPrefix.replace(/[^a-z0-9]/g, "");
    if (lower === emailPrefix || (compactPrefix.length >= 3 && compactName === compactPrefix)) {
      return true;
    }
  }

  return false;
}

export function normalizeCertificateName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, 80);
}

function smartWordCase(word: string, index: number): string {
  if (!word) return word;
  // Preserve slash-compounds like UI/UX or CI/CD
  if (word.includes("/")) {
    return word
      .split("/")
      .map((part, i) => smartWordCase(part, i === 0 ? index : 1))
      .join("/");
  }
  const stripped = word.replace(/[()[\],.:;!?]/g, "");
  const upper = stripped.toUpperCase();
  if (KNOWN_ACRONYMS.has(upper)) {
    return word.replace(stripped, upper);
  }
  // Preserve intentional camelCase / tech branding (e.g. PyTorch, JavaScript, TypeScript, Next.js, Node.js)
  if (/^(JavaScript|TypeScript|PyTorch|TensorFlow|PostgreSQL|MySQL|MongoDB|GraphQL|Next\.js|Node\.js|React\.js|Vue\.js|FastAPI|LangChain|DevOps|GitHub|WordPress|AutoCAD|MATLAB|PowerBI|BigQuery|OpenAI|iOS|macOS)$/i.test(stripped)) {
    const exactMap: Record<string, string> = {
      javascript: "JavaScript",
      typescript: "TypeScript",
      pytorch: "PyTorch",
      tensorflow: "TensorFlow",
      postgresql: "PostgreSQL",
      mysql: "MySQL",
      mongodb: "MongoDB",
      graphql: "GraphQL",
      "next.js": "Next.js",
      "node.js": "Node.js",
      "react.js": "React.js",
      "vue.js": "Vue.js",
      fastapi: "FastAPI",
      langchain: "LangChain",
      devops: "DevOps",
      github: "GitHub",
      wordpress: "WordPress",
      autocad: "AutoCAD",
      matlab: "MATLAB",
      powerbi: "PowerBI",
      bigquery: "BigQuery",
      openai: "OpenAI",
      ios: "iOS",
      macos: "macOS",
    };
    return word.replace(stripped, exactMap[stripped.toLowerCase()] ?? stripped);
  }
  const lower = word.toLowerCase();
  if (index > 0 && MINOR_WORDS.has(lower)) {
    return lower;
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * Turns raw, noisy YouTube course titles or channel-heavy strings into
 * a clean, executive course name fit for an official credential.
 */
export function formatCertificateTitle(
  rawTitle: string,
  options?: { slug?: string; instructor?: string; categoryLabel?: string }
): string {
  if (options?.slug && CURATED_CERTIFICATE_TITLES[options.slug]) {
    return CURATED_CERTIFICATE_TITLES[options.slug];
  }

  let cleaned = (rawTitle || "").trim();

  // Strip emojis, pictographs, and decorative symbols
  cleaned = cleaned
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " ")
    .replace(/#[a-zA-Z0-9_]+/g, " ");

  // Remove bracketed / parenthetical duration & clickbait tags
  cleaned = cleaned
    .replace(/\[[^\]]*(?:course|tutorial|beginner|hour|hrs?|min|hindi|english|tamil|telugu|kannada|updated|latest|new|playlist|series|part|episode|ep|lec|lecture|20\d\d|complete|master|bootcamp|crash|one\s*shot|zero\s*to\s*hero|step\s*by\s*step|fre[e])[^\]]*\]/gi, " ")
    .replace(/\([^)]*(?:full\s*course|tutorial|hour|hrs?|min|hindi|english|tamil|telugu|kannada|updated|20\d\d|crash\s*course|one\s*shot|zero\s*to\s*hero|in\s+\d+)[^)]*\)/gi, " ")
    .replace(/\[([^\]]+)\]/g, " $1 ");

  // Split off trailing channel / brand suffixes after pipe, bullet, or spaced dash
  const segments = cleaned
    .split(/\s*[|•·—–]\s*|\s+-\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length > 1) {
    const instLower = (options?.instructor ?? "").toLowerCase();
    const meaningful = segments.filter((seg) => {
      const s = seg.toLowerCase();
      if (instLower && (s === instLower || (s.length >= 4 && instLower.includes(s)))) {
        return false;
      }
      if (/^(full\s*(course|video|tutorial|playlist)|crash\s*course|one\s*shot|beginners?\s*(guide|tutorial)?|zero\s*to\s*hero|in\s+hindi|in\s+english|hindi|english|20\d\d|updated|complete\s*(course|guide|tutorial)|spelled\s*out|from\s*scratch|part\s*\d+|episode\s*\d+|lecture\s*\d+|tutorial)$/i.test(s)) {
        return false;
      }
      if (/^by\s+/i.test(s) || /^with\s+/i.test(s)) {
        return false;
      }
      return true;
    });
    cleaned = meaningful[0] ?? segments[0];
  }

  // Strip instructor attribution tails ("... by Bro Code", "... with Nana")
  if (options?.instructor) {
    const primaryCreator = options.instructor.split(/[,&]/)[0]?.trim();
    if (primaryCreator && primaryCreator.length >= 3) {
      const escaped = primaryCreator.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      cleaned = cleaned.replace(new RegExp(`\\s*(?:by|with|from)?\\s*${escaped}\\s*$`, "i"), "");
    }
  }

  // Strip noisy YouTube course boilerplate phrases while preserving core subject
  cleaned = cleaned
    .replace(/\blet['’]?s\s+build\b/gi, "Building")
    .replace(/\bin\s+code\b/gi, " ")
    .replace(/\bspelled\s+out\b/gi, " ")
    .replace(/\bfor\s+(?:absolute\s+|complete\s+)?beginners?\b/gi, " ")
    .replace(/\bfrom\s+(?:scratch|zero\s+to\s+(?:hero|pro|advanced|mastery|expert|job[\s-]*ready))\b/gi, " ")
    .replace(/\bzero\s+to\s+(?:hero|pro|advanced|mastery|expert|gpt|production)\b/gi, " ")
    .replace(/\b(?:complete|full|ultimate|comprehensive|mega|total)\s+(?:course|tutorial|playlist|series|guide|bootcamp|one\s*shot)\b/gi, " ")
    .replace(/\b(?:full\s*course|crash\s*course|one\s*shot|tutorial|video|series|playlist|explained|step\s+by\s+step|hands[\s-]*on)\b/gi, " ")
    .replace(/\bin\s+(?:hindi|english|tamil|telugu|kannada|malayalam|bengali|marathi|punjabi|urdu)\b/gi, " ")
    .replace(/\bin\s+\d+(?:\.\d+)?\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?)\b/gi, " ")
    .replace(/\b(?:202[0-9]|203[0-9])\b/g, " ")
    .replace(/\b(?:edition|updated|latest|new|official|pro|masterclass)\b/gi, " ");

  // Strip leading filler words ("Complete SQL...", "Learn Python...")
  cleaned = cleaned
    .replace(/^(?:complete|full|ultimate|comprehensive|mega|total|learn|master)\s+/i, "")
    .replace(/\s*[,.;:]\s*(?=[,.;:]|$)/g, " ")
    .replace(/^[\s:.,;\-–—&]+|[\s:.,;\-–—&]+$/g, "")
    .replace(/:\s+/g, ": ")
    .replace(/\s+/g, " ")
    .trim();

  // If stripping was too aggressive (e.g. title was just "Full Course"), fall back neatly
  if (cleaned.length < 3 || cleaned.split(/\s+/).length === 0) {
    if (options?.categoryLabel && options.categoryLabel.trim().length >= 3) {
      return options.categoryLabel.trim();
    }
    cleaned = (rawTitle || "Applied Engineering Course").replace(/\s+/g, " ").trim();
  }

  // Convert colon subtitle gracefully if too long
  if (cleaned.length > 52 && cleaned.includes(":")) {
    const first = cleaned.split(":")[0].trim();
    if (first.length >= 6) cleaned = first;
  }

  // Apply clean Title Case preserving acronyms & brand names
  const words = cleaned.split(" ").filter(Boolean);
  let formatted = words.map((w, i) => smartWordCase(w, i)).join(" ");

  // Clamp gracefully at a word boundary
  if (formatted.length > 56) {
    const cut = formatted.slice(0, 56);
    const lastSpace = cut.lastIndexOf(" ");
    formatted = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut).replace(/[\s,&:\-–—]+$/, "");
  }

  // Ensure single-word subjects read like a dignified certificate course
  if (formatted.split(/\s+/).length === 1 && formatted.length <= 16) {
    return `${formatted} Foundations`;
  }

  return formatted;
}

export function getCertificateDisplayTitle(cert: Pick<IssuedCertificate, "certificateTitle" | "courseTitle" | "courseSlug" | "instructor">): string {
  if (cert.certificateTitle && cert.certificateTitle.trim().length >= 3) {
    return cert.certificateTitle.trim();
  }
  return formatCertificateTitle(cert.courseTitle, {
    slug: cert.courseSlug,
    instructor: cert.instructor,
  });
}

export function generateShortCodeFromSeed(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  let code = "";
  let x = (h1 >>> 0) ^ (h2 >>> 0);
  let y = (h2 >>> 0) + (h1 >>> 0);
  for (let i = 0; i < 6; i++) {
    const idx = ((i % 2 === 0 ? x : y) + i * 7) % SHORT_CODE_ALPHABET.length;
    code += SHORT_CODE_ALPHABET[Math.abs(idx)];
    x = Math.imul(x ^ (x >>> 13), 0x5bd1e995) >>> 0;
    y = Math.imul(y ^ (y >>> 15), 0x27d4eb2d) >>> 0;
  }
  return code;
}

export function getCertificateShortCode(cert: Pick<IssuedCertificate, "shortCode" | "certId" | "sha256Hash">): string {
  if (cert.shortCode && /^[A-HJ-NP-Z2-9]{6,8}$/.test(cert.shortCode)) {
    return cert.shortCode;
  }
  return generateShortCodeFromSeed(`${cert.certId}|${cert.sha256Hash}`);
}

export function buildShortVerifyUrl(
  cert: Pick<IssuedCertificate, "shortCode" | "certId" | "sha256Hash">,
  origin = "https://veyskill.in"
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  // Encode direct /verify/<certId> so every QR scan resolves in O(1) directly from the public ledger
  return `${cleanOrigin}/verify/${encodeURIComponent(cert.certId)}`;
}

export function buildShortVerifyLabel(
  cert: Pick<IssuedCertificate, "shortCode" | "certId" | "sha256Hash">
): string {
  return `veyskill.in/verify/${cert.certId}`;
}

export function formatIssuedDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function buildLinkedInCertUrl(
  cert: IssuedCertificate,
  shareUrl: string
): string {
  const issueDate = new Date(cert.issuedAt);
  const year = Number.isNaN(issueDate.getTime()) ? new Date().getFullYear() : issueDate.getFullYear();
  const month = Number.isNaN(issueDate.getTime()) ? new Date().getMonth() + 1 : issueDate.getMonth() + 1;
  const cleanTitle = getCertificateDisplayTitle(cert);

  return `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME&name=${encodeURIComponent(
    cleanTitle
  )}&organizationName=Veyskill&issueYear=${year}&issueMonth=${month}&certId=${encodeURIComponent(
    cert.certId
  )}&certUrl=${encodeURIComponent(shareUrl)}`;
}

export function buildCourseCertificateTitle(course: Pick<Course, "slug" | "title" | "instructor" | "categoryLabel">): string {
  return formatCertificateTitle(course.title, {
    slug: course.slug,
    instructor: course.instructor,
    categoryLabel: course.categoryLabel,
  });
}

function formatSkillsPhrase(skills?: string[]): string {
  const clean = (skills ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 3);
  if (clean.length === 0) return "core concepts, practical execution, and applied problem-solving";
  if (clean.length === 1) return `${clean[0]} and applied problem-solving`;
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean[0]}, ${clean[1]}, and ${clean[2]}`;
}

/**
 * Generates an authoritative, human-written Google-Career-Certificate-caliber
 * citation sentence for both the rendered credential and public verification page.
 */
export function buildCertificateAchievementStatement(
  cert: Pick<
    IssuedCertificate,
    "skills" | "totalHours" | "averageScore" | "assessmentMethod" | "institutionName"
  >
): string {
  const skillsPhrase = formatSkillsPhrase(cert.skills);
  const hours = Math.max(1, Math.round(Number(cert.totalHours) || 1));
  const score = Math.max(70, Math.min(100, Math.round(Number(cert.averageScore) || 70)));
  const evalPhrase =
    cert.assessmentMethod === "checkpoints-plus-defense"
      ? "assessed quizzes & concept defense"
      : "structured lessons & assessed quizzes";
  const cohortTail = cert.institutionName ? ` · Cohort: ${cert.institutionName}` : "";
  return `demonstrating verified proficiency in ${skillsPhrase} across ${hours} ${
    hours === 1 ? "hour" : "hours"
  } of ${evalPhrase} (${score}% Mastery)${cohortTail}.`;
}

export function buildPublicVerificationSummary(
  cert: Pick<
    IssuedCertificate,
    | "learnerName"
    | "certificateTitle"
    | "courseTitle"
    | "courseSlug"
    | "instructor"
    | "skills"
    | "totalHours"
    | "averageScore"
    | "assessmentMethod"
    | "institutionName"
  >
): string {
  const title = getCertificateDisplayTitle(cert);
  const achievement = buildCertificateAchievementStatement(cert);
  return `This certifies that ${cert.learnerName} has successfully completed ${title}, ${achievement}`;
}
