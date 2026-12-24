/**
 * Multi-signal deterministic language detector for YouTube courses.
 * Combines official YouTube audio/caption codes, Unicode script density,
 * explicit language phrasing, and romanized Hinglish/Indic educational cues.
 */

export interface DetectedLanguage {
  language: string;
  languageCode: string;
  source: "youtube-audio" | "captions" | "title-phrase" | "unicode-script" | "romanized-cue" | "default";
}

const CODE_TO_LANGUAGE: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  kn: "Kannada",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  mr: "Marathi",
  bn: "Bengali",
  gu: "Gujarati",
  pa: "Punjabi",
  ur: "Urdu",
  es: "Spanish",
  fr: "French",
  de: "German",
  pt: "Portuguese",
  ar: "Arabic",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  ru: "Russian",
  it: "Italian",
  nl: "Dutch",
  tr: "Turkish",
  vi: "Vietnamese",
  id: "Indonesian",
  pl: "Polish",
};

export const SUPPORTED_COURSE_LANGUAGES: { code: string; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "kn", label: "Kannada" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "ml", label: "Malayalam" },
  { code: "mr", label: "Marathi" },
  { code: "bn", label: "Bengali" },
  { code: "gu", label: "Gujarati" },
  { code: "pa", label: "Punjabi" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "pt", label: "Portuguese" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ar", label: "Arabic" },
];

function normalizeLangCode(raw?: string | null): string | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  return CODE_TO_LANGUAGE[base] ? base : null;
}

export function resolveLanguageLabel(code: string): string {
  const base = code.trim().toLowerCase().split(/[-_]/)[0];
  return CODE_TO_LANGUAGE[base] ?? "English";
}

const SCRIPT_RULES: { code: string; regex: RegExp }[] = [
  { code: "kn", regex: /[\u0C80-\u0CFF]/g },
  { code: "ta", regex: /[\u0B80-\u0BFF]/g },
  { code: "te", regex: /[\u0C00-\u0C7F]/g },
  { code: "ml", regex: /[\u0D00-\u0D7F]/g },
  { code: "bn", regex: /[\u0980-\u09FF]/g },
  { code: "gu", regex: /[\u0A80-\u0AFF]/g },
  { code: "pa", regex: /[\u0A00-\u0A7F]/g },
  { code: "hi", regex: /[\u0900-\u097F]/g }, // Devanagari (Marathi checked separately below)
  { code: "ja", regex: /[\u3040-\u30FF]/g },
  { code: "ko", regex: /[\uAC00-\uD7AF]/g },
  { code: "zh", regex: /[\u4E00-\u9FFF]/g },
  { code: "ar", regex: /[\u0600-\u06FF]/g },
  { code: "ru", regex: /[\u0400-\u04FF]/g },
];

const EXPLICIT_PHRASE_RULES: { code: string; regex: RegExp }[] = [
  {
    code: "hi",
    regex:
      /\b(?:in\s+hindi|hindi\s+(?:full\s+)?(?:course|tutorial|playlist|lecture|me|mein)|hinglish|full\s+course\s+hindi)\b|[\[(]\s*hindi\s*[\])]|हिंदी\s*में/i,
  },
  {
    code: "kn",
    regex: /\b(?:in\s+kannada|kannada\s+(?:full\s+)?(?:course|tutorial|lecture|class))\b|[\[(]\s*kannada\s*[\])]/i,
  },
  {
    code: "ta",
    regex: /\b(?:in\s+tamil|tamil\s+(?:full\s+)?(?:course|tutorial|lecture|class))\b|[\[(]\s*tamil\s*[\])]/i,
  },
  {
    code: "te",
    regex: /\b(?:in\s+telugu|telugu\s+(?:full\s+)?(?:course|tutorial|lecture|class))\b|[\[(]\s*telugu\s*[\])]/i,
  },
  {
    code: "ml",
    regex: /\b(?:in\s+malayalam|malayalam\s+(?:full\s+)?(?:course|tutorial|lecture))\b|[\[(]\s*malayalam\s*[\])]/i,
  },
  {
    code: "mr",
    regex: /\b(?:in\s+marathi|marathi\s+(?:full\s+)?(?:course|tutorial|lecture))\b|[\[(]\s*marathi\s*[\])]|मराठी\s*मध्ये/i,
  },
  {
    code: "bn",
    regex: /\b(?:in\s+bengali|in\s+bangla|bangla\s+(?:full\s+)?(?:course|tutorial))\b|[\[(]\s*(?:bengali|bangla)\s*[\])]/i,
  },
  {
    code: "gu",
    regex: /\b(?:in\s+gujarati|gujarati\s+(?:full\s+)?(?:course|tutorial))\b|[\[(]\s*gujarati\s*[\])]/i,
  },
  {
    code: "pa",
    regex: /\b(?:in\s+punjabi|punjabi\s+(?:full\s+)?(?:course|tutorial))\b|[\[(]\s*punjabi\s*[\])]/i,
  },
  {
    code: "es",
    regex: /\b(?:en\s+español|curso\s+completo|para\s+principiantes|aprende\s+[a-z]+|in\s+spanish)\b/i,
  },
  {
    code: "fr",
    regex: /\b(?:en\s+français|cours\s+complet|pour\s+débutants|apprendre\s+[a-z]+|in\s+french)\b/i,
  },
  {
    code: "de",
    regex: /\b(?:auf\s+deutsch|komplettkurs|für\s+anfänger|in\s+german)\b/i,
  },
  {
    code: "pt",
    regex: /\b(?:em\s+português|curso\s+completo\s+de|para\s+iniciantes|in\s+portuguese)\b/i,
  },
  {
    code: "ja",
    regex: /\b(?:in\s+japanese|入門|完全解説|初心者向け)\b/i,
  },
  {
    code: "ko",
    regex: /\b(?:in\s+korean|완전\s*정복|입문|기초\s*강의)\b/i,
  },
  {
    code: "ur",
    regex: /\b(?:in\s+urdu|urdu\s+(?:full\s+)?(?:course|tutorial))\b|[\[(]\s*urdu\s*[\])]/i,
  },
];

// Romanized Hinglish / Indic educational phrasing (requires >=2 hits so English titles aren't misclassified)
const HINGLISH_MARKERS =
  /\b(?:kaise|sikhe|seekhe|sikhiye|pura|poora|ek\s+hi\s+video|ek\s+shot|samjhe|samjhiye|hindi\s+me|kya\s+hai|shuru\s+se|bilkul\s+basic|aasan\s+bhasha|bhasha\s+mein|liye)\b/gi;

export interface DetectLanguageInput {
  title: string;
  description?: string;
  channelName?: string;
  audioLanguageCode?: string | null;
  captionLanguageCode?: string | null;
  transcriptSample?: string;
}

export function detectCourseLanguage(input: DetectLanguageInput): DetectedLanguage {
  const titleAndChannel = `${input.title || ""} ${input.channelName || ""}`;
  const descSample = (input.description || "").slice(0, 600);
  const fullText = `${titleAndChannel} ${descSample} ${(input.transcriptSample || "").slice(0, 400)}`;

  // 1. Explicit language phrase in title wins first for bilingual channels (e.g., "Python Full Course in Hindi")
  for (const rule of EXPLICIT_PHRASE_RULES) {
    if (rule.regex.test(titleAndChannel)) {
      return {
        language: CODE_TO_LANGUAGE[rule.code],
        languageCode: rule.code,
        source: "title-phrase",
      };
    }
  }

  // 2. Official YouTube audio language metadata (when present and valid)
  const audioCode = normalizeLangCode(input.audioLanguageCode);
  if (audioCode) {
    return {
      language: CODE_TO_LANGUAGE[audioCode],
      languageCode: audioCode,
      source: "youtube-audio",
    };
  }

  // 3. Explicit language phrase in description (only when audio language missing)
  for (const rule of EXPLICIT_PHRASE_RULES) {
    if (rule.regex.test(descSample)) {
      return {
        language: CODE_TO_LANGUAGE[rule.code],
        languageCode: rule.code,
        source: "title-phrase",
      };
    }
  }

  // 4. Native Unicode script character density across title + transcript + description
  let bestScript: { code: string; count: number } | null = null;
  for (const rule of SCRIPT_RULES) {
    const matches = fullText.match(rule.regex);
    const count = matches ? matches.length : 0;
    if (count >= 3 && (!bestScript || count > bestScript.count)) {
      bestScript = { code: rule.code, count };
    }
  }
  if (bestScript) {
    const code =
      bestScript.code === "hi" && /\bmarathi\b|मराठी|मध्ये|शिका/i.test(fullText)
        ? "mr"
        : bestScript.code;
    return {
      language: CODE_TO_LANGUAGE[code],
      languageCode: code,
      source: "unicode-script",
    };
  }

  // 5. Caption track language code (if non-English or confirmed English)
  const captionCode = normalizeLangCode(input.captionLanguageCode);
  if (captionCode) {
    return {
      language: CODE_TO_LANGUAGE[captionCode],
      languageCode: captionCode,
      source: "captions",
    };
  }

  // 6. Romanized Hinglish cue density
  const hinglishHits = fullText.match(HINGLISH_MARKERS) ?? [];
  if (new Set(hinglishHits.map((m) => m.toLowerCase())).size >= 2) {
    return {
      language: "Hindi",
      languageCode: "hi",
      source: "romanized-cue",
    };
  }

  return {
    language: "English",
    languageCode: "en",
    source: "default",
  };
}

/**
 * Pick dominant language across a batch of videos (e.g., 4 Hindi + 1 English -> Hindi).
 */
export function pickDominantLanguage(
  detected: DetectedLanguage[]
): DetectedLanguage {
  if (detected.length === 0) {
    return { language: "English", languageCode: "en", source: "default" };
  }
  const counts = new Map<string, { item: DetectedLanguage; count: number }>();
  for (const d of detected) {
    const prev = counts.get(d.languageCode);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(d.languageCode, { item: d, count: 1 });
    }
  }
  const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count);
  return sorted[0].item;
}
