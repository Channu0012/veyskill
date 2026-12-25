/**
 * Pure, deterministic quiz quality validator, balanced Fisher-Yates shuffler,
 * and exact single/multi-select/scenario grader with concept mastery rollup.
 * Zero server-only imports so unit tests can load it directly.
 */
import type {
  QuizBloomLevel,
  QuizMasteryBreakdown,
  QuizQuestion,
  QuizQuestionOutcome,
  QuizQuestionType,
  SanitizedQuizQuestion,
} from "@/lib/types";

export const QUIZ_PASS_THRESHOLD = 70;
export const DEFAULT_ATTEMPT_QUESTION_COUNT = 7;
export const MAX_ATTEMPT_QUESTION_COUNT = 8;

const BANNED_OPTION_PATTERNS = [
  /\ball of the above\b/i,
  /\bnone of the above\b/i,
  /\bboth [a-d] and [a-d]\b/i,
  /\bplaying the clip muted\b/i,
  /\bskipping straight past\b/i,
  /\bskip note-taking\b/i,
  /\bjump randomly to unrelated\b/i,
  /\bdeleting assertions whenever\b/i,
  /\bignoring warning states\b/i,
];

const BANNED_PROMPT_PATTERNS = [
  /\bwhich next step turns this lesson\b/i,
  /\bwhat best proves you actually understood\b/i,
];

export interface ShuffledAttemptQuestion {
  questionId: string;
  /** Maps displayed option index -> original bank option index */
  optionMap: number[];
  sanitized: SanitizedQuizQuestion;
}

export function getCanonicalCorrectIndices(q: QuizQuestion): number[] {
  if (q.type === "multi" && Array.isArray(q.correctIndices) && q.correctIndices.length >= 2) {
    return Array.from(
      new Set(
        q.correctIndices.filter((i) => Number.isInteger(i) && i >= 0 && i < q.options.length)
      )
    ).sort((a, b) => a - b);
  }
  const idx = Number.isInteger(q.correctIndex) ? q.correctIndex : 0;
  return idx >= 0 && idx < q.options.length ? [idx] : [0];
}

export function normalizeQuestionType(q: QuizQuestion): QuizQuestionType {
  if (q.type === "multi" && getCanonicalCorrectIndices(q).length >= 2) return "multi";
  if (q.type === "scenario" || (q.codeSnippet && q.codeSnippet.trim().length > 0)) {
    return "scenario";
  }
  return "single";
}

export function normalizeBloomLevel(level?: string): QuizBloomLevel {
  if (level === "remember" || level === "apply" || level === "analyze") return level;
  return "apply";
}

/**
 * Deterministic quality gate rejecting low-signal, duplicate, joke,
 * or length-biased questions before caching in `quiz_banks`.
 */
export function isHighQualityQuestion(
  q: QuizQuestion,
  options?: { allowCuratedLegacy?: boolean }
): { ok: true } | { ok: false; reason: string } {
  const prompt = (q.prompt ?? "").trim();
  if (prompt.length < 18 || prompt.length > 420) {
    return { ok: false, reason: "prompt_length" };
  }
  if (!options?.allowCuratedLegacy) {
    for (const pat of BANNED_PROMPT_PATTERNS) {
      if (pat.test(prompt)) return { ok: false, reason: "boilerplate_prompt" };
    }
  }

  if (!Array.isArray(q.options) || q.options.length < 4 || q.options.length > 5) {
    return { ok: false, reason: "option_count" };
  }

  const normalizedOpts = new Set<string>();
  for (const rawOpt of q.options) {
    const opt = (rawOpt ?? "").trim();
    if (opt.length < 2 || opt.length > 260) {
      return { ok: false, reason: "option_length" };
    }
    const sig = opt.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (normalizedOpts.has(sig)) {
      return { ok: false, reason: "duplicate_option" };
    }
    normalizedOpts.add(sig);

    if (!options?.allowCuratedLegacy) {
      for (const pat of BANNED_OPTION_PATTERNS) {
        if (pat.test(opt)) return { ok: false, reason: "banned_distractor" };
      }
    }
  }

  const correctIndices = getCanonicalCorrectIndices(q);
  if (correctIndices.length === 0) {
    return { ok: false, reason: "missing_correct_index" };
  }
  if (q.type === "multi" && correctIndices.length < 2) {
    return { ok: false, reason: "multi_needs_two_correct" };
  }
  if (q.type === "multi" && correctIndices.length >= q.options.length) {
    return { ok: false, reason: "multi_all_correct" };
  }

  // Anti-length-tell check (skip for legacy curated questions or very short tokens)
  if (!options?.allowCuratedLegacy && correctIndices.length === 1) {
    const correctLen = q.options[correctIndices[0]].trim().length;
    const distractorLens = q.options
      .filter((_, i) => i !== correctIndices[0])
      .map((o) => o.trim().length);
    const meanDistractor =
      distractorLens.reduce((a, b) => a + b, 0) / Math.max(1, distractorLens.length);
    if (meanDistractor >= 18 && correctLen > meanDistractor * 2.0) {
      return { ok: false, reason: "length_tell_bias" };
    }
  }

  const explanation = (q.explanation ?? "").trim();
  if (explanation.length < 18) {
    return { ok: false, reason: "missing_explanation" };
  }

  return { ok: true };
}

export function deduplicateQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  const seen = new Set<string>();
  const out: QuizQuestion[] = [];
  for (const q of questions) {
    const sig = q.prompt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .slice(0, 96);
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    out.push(q);
  }
  return out;
}

/** Fisher-Yates shuffle using caller-supplied randomInt (defaults to Math.random). */
export function shuffleIndices(
  length: number,
  randomIntFn?: (max: number) => number
): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  const rand = randomIntFn ?? ((max: number) => Math.floor(Math.random() * max));
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rand(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Selects a balanced attempt set from a module's cached pool.
 * Prioritizes previously missed concepts on retakes and balances Bloom's taxonomy.
 */
export function selectAttemptQuestions(args: {
  pool: QuizQuestion[];
  desiredCount?: number;
  prioritizeConcepts?: string[];
  preferredQuestionIds?: string[];
  randomIntFn?: (max: number) => number;
}): QuizQuestion[] {
  const { pool, prioritizeConcepts = [], preferredQuestionIds = [], randomIntFn } = args;
  if (pool.length === 0) return [];
  const target = Math.min(
    MAX_ATTEMPT_QUESTION_COUNT,
    Math.max(1, Math.min(pool.length, args.desiredCount ?? DEFAULT_ATTEMPT_QUESTION_COUNT))
  );

  // Exact same variation requested (only shuffles order + option mapping)
  if (preferredQuestionIds.length > 0) {
    const byId = new Map(pool.map((q) => [q.id, q]));
    const matched = preferredQuestionIds
      .map((id) => byId.get(id))
      .filter((q): q is QuizQuestion => Boolean(q));
    if (matched.length >= Math.min(3, target)) {
      return shuffleIndices(matched.length, randomIntFn).map((i) => matched[i]);
    }
  }

  const weakSet = new Set(prioritizeConcepts.map((c) => c.toLowerCase()));
  const shuffledPool = shuffleIndices(pool.length, randomIntFn).map((i) => pool[i]);

  const prioritized: QuizQuestion[] = [];
  const rememberBucket: QuizQuestion[] = [];
  const applyBucket: QuizQuestion[] = [];
  const analyzeBucket: QuizQuestion[] = [];

  for (const q of shuffledPool) {
    const tag = (q.conceptTag ?? "").toLowerCase();
    if (tag && weakSet.has(tag)) {
      prioritized.push(q);
      continue;
    }
    const level = normalizeBloomLevel(q.bloomLevel);
    if (level === "remember") rememberBucket.push(q);
    else if (level === "analyze") analyzeBucket.push(q);
    else applyBucket.push(q);
  }

  const chosen: QuizQuestion[] = [];
  const usedIds = new Set<string>();
  const pushUnique = (q?: QuizQuestion) => {
    if (!q || usedIds.has(q.id) || chosen.length >= target) return;
    usedIds.add(q.id);
    chosen.push(q);
  };

  // Up to 3 weak-concept reinforcements on retake
  for (const q of prioritized.slice(0, 3)) pushUnique(q);

  // Target Bloom's mix (~25% remember, ~50% apply, ~25% analyze)
  const applyGoal = Math.ceil(target * 0.5);
  const analyzeGoal = Math.max(1, Math.floor(target * 0.25));
  const rememberGoal = Math.max(1, target - applyGoal - analyzeGoal);

  for (const q of rememberBucket.slice(0, rememberGoal)) pushUnique(q);
  for (const q of applyBucket.slice(0, applyGoal)) pushUnique(q);
  for (const q of analyzeBucket.slice(0, analyzeGoal)) pushUnique(q);

  // Top up from remaining pool in shuffled order
  for (const q of shuffledPool) {
    if (chosen.length >= target) break;
    pushUnique(q);
  }

  return shuffleIndices(chosen.length, randomIntFn).map((i) => chosen[i]);
}

export function buildShuffledAttempt(
  selected: QuizQuestion[],
  randomIntFn?: (max: number) => number
): ShuffledAttemptQuestion[] {
  return selected.map((q) => {
    const optionMap = shuffleIndices(q.options.length, randomIntFn);
    const shuffledOptions = optionMap.map((origIdx) => q.options[origIdx]);
    const type = normalizeQuestionType(q);
    const correctCount = getCanonicalCorrectIndices(q).length;

    const sanitized: SanitizedQuizQuestion = {
      id: q.id,
      type,
      prompt: q.prompt,
      options: shuffledOptions,
      selectCount: type === "multi" ? correctCount : 1,
      ...(q.codeSnippet ? { codeSnippet: q.codeSnippet } : {}),
      ...(q.scenarioLabel ? { scenarioLabel: q.scenarioLabel } : {}),
      conceptTag: (q.conceptTag ?? "Core Concept").trim() || "Core Concept",
      bloomLevel: normalizeBloomLevel(q.bloomLevel),
      ...(q.timestampRef ? { timestampRef: q.timestampRef } : {}),
      ...(q.lessonId ? { lessonId: q.lessonId } : {}),
      ...(q.lessonTitle ? { lessonTitle: q.lessonTitle } : {}),
    };

    return {
      questionId: q.id,
      optionMap,
      sanitized,
    };
  });
}

export interface GradeAttemptResult {
  correctCount: number;
  totalCount: number;
  scorePercent: number;
  passed: boolean;
  masteryBreakdown: QuizMasteryBreakdown[];
  weakestConcepts: { concept: string; timestampRef?: string; lessonId?: string }[];
  missedConcepts: string[];
  outcomes: QuizQuestionOutcome[];
}

/**
 * Grades displayed option indices against the server-stored optionMap
 * and canonical bank answers. Hides full solutions/explanations on fail
 * (returning concept hint + rewatch timestamp only).
 */
export function gradeAttemptResponses(args: {
  bankQuestions: QuizQuestion[];
  attemptItems: { questionId: string; optionMap: number[] }[];
  /** Map of questionId -> displayed selected indices (0-based in shuffled options) */
  responses: Record<string, number[]>;
  passThreshold?: number;
}): GradeAttemptResult {
  const passThreshold = args.passThreshold ?? QUIZ_PASS_THRESHOLD;
  const byId = new Map(args.bankQuestions.map((q) => [q.id, q]));

  let correctCount = 0;
  const conceptStats = new Map<
    string,
    { correct: number; total: number; timestampRef?: string; lessonId?: string }
  >();
  const outcomes: QuizQuestionOutcome[] = [];

  for (const item of args.attemptItems) {
    const q = byId.get(item.questionId);
    if (!q) continue;

    const type = normalizeQuestionType(q);
    const concept = (q.conceptTag ?? "Core Concept").trim() || "Core Concept";
    const bloomLevel = normalizeBloomLevel(q.bloomLevel);
    const canonicalCorrect = getCanonicalCorrectIndices(q).sort((a, b) => a - b);

    const rawSelected = Array.isArray(args.responses[item.questionId])
      ? args.responses[item.questionId]
      : [];
    const validDisplayed = Array.from(
      new Set(
        rawSelected.filter(
          (idx) => Number.isInteger(idx) && idx >= 0 && idx < item.optionMap.length
        )
      )
    ).sort((a, b) => a - b);

    const selectedOrig = validDisplayed
      .map((dispIdx) => item.optionMap[dispIdx])
      .sort((a, b) => a - b);

    const isCorrect =
      type === "multi"
        ? selectedOrig.length === canonicalCorrect.length &&
          selectedOrig.every((val, i) => val === canonicalCorrect[i])
        : selectedOrig.length === 1 && selectedOrig[0] === canonicalCorrect[0];

    if (isCorrect) correctCount += 1;

    const curConcept = conceptStats.get(concept) ?? {
      correct: 0,
      total: 0,
      timestampRef: q.timestampRef,
      lessonId: q.lessonId,
    };
    curConcept.total += 1;
    if (isCorrect) curConcept.correct += 1;
    if (!isCorrect && q.timestampRef) {
      curConcept.timestampRef = q.timestampRef;
      curConcept.lessonId = q.lessonId;
    }
    conceptStats.set(concept, curConcept);

    outcomes.push({
      questionId: q.id,
      prompt: q.prompt,
      type,
      conceptTag: concept,
      bloomLevel,
      selectedIndices: validDisplayed,
      selectedTexts: validDisplayed.map((d) => q.options[item.optionMap[d]] ?? ""),
      isCorrect,
      hint: q.hint,
      timestampRef: q.timestampRef,
      lessonId: q.lessonId,
      lessonTitle: q.lessonTitle,
      // Explanation & exact correct answers are filled after computing pass/fail below
      ...(isCorrect
        ? {
            explanation: q.explanation,
            correctOptions: canonicalCorrect.map((i) => q.options[i]),
          }
        : {}),
    });
  }

  const totalCount = Math.max(1, outcomes.length);
  const scorePercent = Math.round((correctCount / totalCount) * 100);
  const passed = scorePercent >= passThreshold;

  // Reveal full solution & explanation for ALL items once passed (Coursera standard)
  if (passed) {
    for (const outcome of outcomes) {
      if (!outcome.isCorrect) {
        const q = byId.get(outcome.questionId);
        if (q) {
          const canonicalCorrect = getCanonicalCorrectIndices(q);
          outcome.explanation = q.explanation;
          outcome.correctOptions = canonicalCorrect.map((i) => q.options[i]);
        }
      }
    }
  }

  const masteryBreakdown: QuizMasteryBreakdown[] = Array.from(conceptStats.entries())
    .map(([concept, st]) => ({
      concept,
      correct: st.correct,
      total: st.total,
      percent: Math.round((st.correct / Math.max(1, st.total)) * 100),
    }))
    .sort((a, b) => a.percent - b.percent);

  const weakestConcepts = masteryBreakdown
    .filter((m) => m.percent < passThreshold)
    .map((m) => {
      const st = conceptStats.get(m.concept);
      return {
        concept: m.concept,
        timestampRef: st?.timestampRef,
        lessonId: st?.lessonId,
      };
    });

  const missedConcepts = weakestConcepts.map((w) => w.concept);

  return {
    correctCount,
    totalCount: outcomes.length,
    scorePercent,
    passed,
    masteryBreakdown,
    weakestConcepts,
    missedConcepts,
    outcomes,
  };
}
