/**
 * Server-only Assessment Bank Generator & Persistent Store.
 *
 * - Generates a 12-15 question Coursera/Google-Skills-caliber pool ONCE per module
 *   using Gemini 2.5 Flash (strict JSON schema) with automatic OpenAI fallback.
 * - Passes every question through `isHighQualityQuestion()` before caching forever
 *   in Firestore `quiz_banks/{bankId}` (Admin SDK only — never exposed to browsers).
 * - Manages `users/{uid}/quiz_attempts/{attemptId}` and `quiz_flags`.
 */
import crypto from "node:crypto";
import { CURATED_COURSES } from "@/data/courses";
import {
  isCircuitOpen,
  MAX_CONCURRENT_LLM,
  recordCircuitOutcome,
  releaseSemaphore,
  tryAcquireSemaphore,
} from "@/lib/capacityControl";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  deduplicateQuestions,
  getCanonicalCorrectIndices,
  isHighQualityQuestion,
  normalizeBloomLevel,
  normalizeQuestionType,
  QUIZ_PASS_THRESHOLD,
} from "@/lib/quizQuality";
import { fetchYoutubeTranscript } from "@/lib/youtubeTranscript";
import type {
  Course,
  Module,
  QuizAttemptSummary,
  QuizBankRecord,
  QuizQuestion,
} from "@/lib/types";

export const QUIZ_BANK_VERSION = 1;

export interface QuizAttemptDoc {
  attemptId: string;
  uid: string;
  courseSlug: string;
  moduleId: string;
  bankId: string;
  bankVersion: number;
  attemptNumber: number;
  items: { questionId: string; optionMap: number[] }[];
  submitted: boolean;
  scorePercent?: number;
  correctCount?: number;
  totalCount?: number;
  passed?: boolean;
  missedConcepts?: string[];
  timeSpentSeconds?: number;
  createdAt: string;
  submittedAt?: string;
  expiresAt: string;
}

export function buildQuizBankId(courseSlug: string, moduleId: string): string {
  const cleanCourse = courseSlug.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 72);
  const cleanMod = moduleId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48);
  return `${cleanCourse}__${cleanMod}`;
}

export function hasLlmQuizKeys(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim());
}

// ---------- In-process fallback for local dev when Admin SDK isn't configured ----------
const localBankCache = new Map<string, QuizBankRecord>();
const localAttemptStore = new Map<string, QuizAttemptDoc>();

function pruneLocalMap<T>(map: Map<string, T>, max = 400): void {
  if (map.size <= max) return;
  const firstKey = map.keys().next().value;
  if (firstKey !== undefined) map.delete(firstKey);
}

// ---------- Grounding Builder ----------

async function buildModuleGrounding(
  course: Course,
  mod: Module
): Promise<{
  hasTranscript: boolean;
  promptContext: string;
  lessonMeta: { lessonId: string; lessonTitle: string; defaultTimestamp: string }[];
}> {
  const sections: string[] = [];
  let hasTranscript = false;
  let fetchedCount = 0;

  const lessonMeta = mod.lessons.map((l) => ({
    lessonId: l.id,
    lessonTitle: l.title,
    defaultTimestamp: l.chapters?.[0]?.timeLabel ?? "00:00",
  }));

  for (const lesson of mod.lessons.slice(0, 6)) {
    let segs = lesson.transcriptSegments ?? [];
    if (segs.length === 0 && fetchedCount < 2 && lesson.youtubeId) {
      fetchedCount += 1;
      try {
        const fetched = await fetchYoutubeTranscript(lesson.youtubeId);
        if (fetched.length > 0) segs = fetched;
      } catch {
        // Non-blocking fallback to chapters & summaries
      }
    }

    const chapterLines = (lesson.chapters ?? [])
      .slice(0, 6)
      .map((c) => `  - [${c.timeLabel}] ${c.label}: ${c.takeaway}`)
      .join("\n");

    let transcriptLines = "";
    if (segs.length > 0) {
      hasTranscript = true;
      const stride = Math.max(1, Math.floor(segs.length / 18));
      transcriptLines = segs
        .filter((_, idx) => idx % stride === 0)
        .slice(0, 18)
        .map((s) => `  [${s.timeLabel}] ${s.text}`)
        .join("\n");
    }

    sections.push(
      [
        `LESSON_ID: ${lesson.id}`,
        `LESSON_TITLE: ${lesson.title}`,
        `SUMMARY: ${lesson.summary}`,
        chapterLines ? `CHAPTERS:\n${chapterLines}` : "",
        transcriptLines ? `TRANSCRIPT_EXCERPTS:\n${transcriptLines}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  const header = [
    `COURSE: ${course.title}`,
    `CATEGORY: ${course.categoryLabel} (${course.level})`,
    `MODULE: ${mod.title}`,
    `MODULE_SUMMARY: ${mod.summary}`,
    `SKILLS: ${(course.skills ?? []).join(", ")}`,
  ].join("\n");

  return {
    hasTranscript,
    promptContext: `${header}\n\n${sections.join("\n\n---\n\n")}`.slice(0, 14_000),
    lessonMeta,
  };
}

interface RawAiQuestion {
  type?: string;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  codeSnippet?: string;
  scenarioLabel?: string;
  conceptTag?: string;
  bloomLevel?: string;
  hint?: string;
  groundingQuote?: string;
  explanation?: string;
  timestampRef?: string;
  lessonId?: string;
}

function normalizeAiQuestions(
  rawList: RawAiQuestion[],
  mod: Module,
  idPrefix: string
): QuizQuestion[] {
  const byLessonId = new Map(mod.lessons.map((l) => [l.id, l]));
  const fallbackLesson = mod.lessons[0];

  const out: QuizQuestion[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const raw = rawList[i];
    if (!raw || typeof raw.prompt !== "string" || !Array.isArray(raw.options)) continue;

    const cleanOptions = raw.options
      .filter((o): o is string => typeof o === "string")
      .map((o) => o.trim())
      .filter(Boolean)
      .slice(0, 5);

    const isMulti =
      raw.type === "multi" &&
      Array.isArray(raw.correctIndices) &&
      raw.correctIndices.length >= 2;
    const correctIndices = isMulti
      ? Array.from(
          new Set(
            (raw.correctIndices ?? []).filter(
              (idx) => Number.isInteger(idx) && idx >= 0 && idx < cleanOptions.length
            )
          )
        ).sort((a, b) => a - b)
      : undefined;
    const correctIndex =
      typeof raw.correctIndex === "number" &&
      raw.correctIndex >= 0 &&
      raw.correctIndex < cleanOptions.length
        ? Math.round(raw.correctIndex)
        : correctIndices?.[0] ?? 0;

    const lesson = (raw.lessonId && byLessonId.get(raw.lessonId)) || fallbackLesson;
    const candidate: QuizQuestion = {
      id: `${idPrefix}-q${i + 1}`,
      type: normalizeQuestionType({
        id: "tmp",
        prompt: raw.prompt,
        options: cleanOptions,
        correctIndex,
        correctIndices,
        codeSnippet: raw.codeSnippet,
        explanation: raw.explanation ?? "",
        type: raw.type === "multi" ? "multi" : raw.type === "scenario" ? "scenario" : "single",
      }),
      prompt: raw.prompt.trim(),
      options: cleanOptions,
      correctIndex,
      ...(correctIndices && correctIndices.length >= 2
        ? { correctIndices, selectCount: correctIndices.length }
        : {}),
      ...(raw.codeSnippet?.trim() ? { codeSnippet: raw.codeSnippet.trim().slice(0, 600) } : {}),
      ...(raw.scenarioLabel?.trim()
        ? { scenarioLabel: raw.scenarioLabel.trim().slice(0, 80) }
        : {}),
      conceptTag: (raw.conceptTag?.trim() || mod.title.split(":")[0] || "Core Concept").slice(0, 48),
      bloomLevel: normalizeBloomLevel(raw.bloomLevel),
      ...(raw.hint?.trim() ? { hint: raw.hint.trim().slice(0, 220) } : {}),
      ...(raw.groundingQuote?.trim()
        ? { groundingQuote: raw.groundingQuote.trim().slice(0, 220) }
        : {}),
      explanation: (raw.explanation ?? "").trim().slice(0, 420),
      timestampRef: raw.timestampRef?.trim() || lesson?.chapters?.[0]?.timeLabel || "00:00",
      lessonId: lesson?.id,
      lessonTitle: lesson?.title,
    };

    const check = isHighQualityQuestion(candidate);
    if (check.ok) {
      out.push(candidate);
    }
  }

  return deduplicateQuestions(out).slice(0, 15);
}

function buildAssessmentPrompt(context: string, targetCount: number): string {
  return `You are a Principal Instructional Designer building a Coursera / Google Cloud Skills Boost-caliber graded module assessment.

Generate EXACTLY ${targetCount} high-rigor, realistic questions STRICTLY grounded in the lesson content below.

CRITICAL QUALITY RULES:
1. Every question MUST test real conceptual understanding, applied problem solving, or edge-case reasoning from THIS module — ZERO generic study-habit questions ("skipping notes", "playing muted", etc.).
2. Mix question types:
   - ~60% "single" (4 plausible options, 1 correctIndex)
   - ~20% "multi" (4 or 5 options, EXACTLY 2 correctIndices — phrased clearly with "(Select all that apply)")
   - ~20% "scenario" (realistic concrete mini-case or short code/formula snippet in codeSnippet + scenarioLabel, 4 options, 1 correctIndex)
3. Balance Bloom's taxonomy across remember (~25%), apply (~50%), analyze (~25%).
4. Distractors MUST be realistic misconceptions of comparable length to the correct answer (NO "all of the above", NO "none of the above", NO "both A and B", NO obvious joke answers).
5. Include for every item:
   - "conceptTag": short 2-4 word topic label (consistent tags across related questions so mastery bars aggregate cleanly!)
   - "hint": concise 1-sentence nudge shown if the learner misses this item (MUST NOT reveal the exact answer text!)
   - "explanation": clear 1-2 sentence explanation of why the answer is right
   - "timestampRef": exact [MM:SS] from the transcript or chapter above
   - "lessonId": matching LESSON_ID from the context above

Respond strictly as JSON with shape:
{ "questions": [ { "type": "single"|"multi"|"scenario", "prompt": string, "options": string[], "correctIndex": number, "correctIndices"?: number[], "codeSnippet"?: string, "scenarioLabel"?: string, "conceptTag": string, "bloomLevel": "remember"|"apply"|"analyze", "hint": string, "explanation": string, "timestampRef": string, "lessonId": string } ] }

MODULE CONTENT:
${context}`;
}

async function generateWithGemini(
  context: string,
  targetCount: number
): Promise<{ questions: RawAiQuestion[]; model: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || isCircuitOpen("llm-quiz-gemini")) return null;
  if (!tryAcquireSemaphore("llm", MAX_CONCURRENT_LLM)) return null;

  const startedAt = Date.now();
  const model = "gemini-2.5-flash";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16_000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: buildAssessmentPrompt(context, targetCount) }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
        cache: "no-store",
      }
    );
    clearTimeout(timer);
    recordCircuitOutcome("llm-quiz-gemini", Date.now() - startedAt, !res.ok);
    if (!res.ok) return null;

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text) as { questions?: RawAiQuestion[] };
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) return null;
    return { questions: parsed.questions, model };
  } catch {
    recordCircuitOutcome("llm-quiz-gemini", Date.now() - startedAt, true);
    return null;
  } finally {
    releaseSemaphore("llm");
  }
}

async function generateWithOpenAi(
  context: string,
  targetCount: number
): Promise<{ questions: RawAiQuestion[]; model: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || isCircuitOpen("llm-quiz-openai")) return null;
  if (!tryAcquireSemaphore("llm", MAX_CONCURRENT_LLM)) return null;

  const startedAt = Date.now();
  const model = "gpt-4o-mini";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16_000);
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You output strictly valid JSON containing Coursera-caliber assessment questions grounded in the provided lecture material.",
          },
          { role: "user", content: buildAssessmentPrompt(context, targetCount) },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);
    recordCircuitOutcome("llm-quiz-openai", Date.now() - startedAt, !res.ok);
    if (!res.ok) return null;

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content;
    if (!text) return null;
    const parsed = JSON.parse(text) as { questions?: RawAiQuestion[] };
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) return null;
    return { questions: parsed.questions, model };
  } catch {
    recordCircuitOutcome("llm-quiz-openai", Date.now() - startedAt, true);
    return null;
  } finally {
    releaseSemaphore("llm");
  }
}

function buildCuratedSeedQuestions(course: Course, mod: Module): QuizQuestion[] {
  const collected: QuizQuestion[] = [];
  for (const lesson of mod.lessons) {
    const concept =
      lesson.chapters?.[0]?.label?.split(" ").slice(0, 3).join(" ") ||
      course.skills?.[0] ||
      "Core Concept";
    for (const q of lesson.quiz ?? []) {
      const canonicalCorrect = getCanonicalCorrectIndices(q);
      const qObj: QuizQuestion = {
        ...q,
        type: normalizeQuestionType(q),
        conceptTag: (q.conceptTag || concept).slice(0, 48),
        bloomLevel: normalizeBloomLevel(q.bloomLevel),
        selectCount: canonicalCorrect.length,
        hint:
          q.hint ||
          `Review "${lesson.title}" around ${q.timestampRef ?? lesson.chapters?.[0]?.timeLabel ?? "the start"} to check this relationship.`,
        lessonId: q.lessonId || lesson.id,
        lessonTitle: q.lessonTitle || lesson.title,
      };
      if (isHighQualityQuestion(qObj, { allowCuratedLegacy: true }).ok) {
        collected.push(qObj);
      }
    }
  }
  return deduplicateQuestions(collected);
}

/**
 * Clean, neutral fallback when NO AI keys are available and course is custom-imported.
 * Uses chapter takeaways with balanced answer rotation (never hardcoded index 0, never joke options).
 */
export function buildStructuredFallbackQuestions(course: Course, mod: Module): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  const skills = course.skills?.length ? course.skills : ["core concepts", "applied practice"];

  mod.lessons.forEach((lesson, lIdx) => {
    const chapters = lesson.chapters ?? [];
    const primarySkill = skills[lIdx % skills.length];

    if (chapters.length >= 2) {
      chapters.slice(0, 2).forEach((ch, cIdx) => {
        const altCh = chapters[(cIdx + 1) % chapters.length];
        const rawOptions = [
          ch.takeaway,
          `Treating "${altCh.label}" as interchangeable with "${ch.label}" without checking assumptions`,
          `Applying ${primarySkill} rules blindly without verifying the constraints introduced in "${ch.label}"`,
          `Stopping after identifying "${ch.label}" without validating how outputs change across inputs`,
        ];
        const rotate = (lIdx + cIdx + 1) % rawOptions.length;
        const rotated = rawOptions.map((_, i) => rawOptions[(i + rawOptions.length - rotate) % rawOptions.length]);
        out.push({
          id: `${lesson.id}-fb-${cIdx + 1}`,
          type: "single",
          prompt: `During "${lesson.title}" at [${ch.timeLabel}] ("${ch.label}"), which statement accurately reflects the key idea?`,
          options: rotated,
          correctIndex: rotate,
          conceptTag: ch.label.split(/\s+/).slice(0, 3).join(" ").slice(0, 42) || primarySkill,
          bloomLevel: cIdx === 0 ? "remember" : "apply",
          hint: `Rewatch "${lesson.title}" around [${ch.timeLabel}] to recall what "${ch.label}" establishes.`,
          explanation: `${ch.label}: ${ch.takeaway}`,
          timestampRef: ch.timeLabel,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
        });
      });
    } else {
      const rawOptions = [
        `Reconstructing the reasoning behind ${primarySkill} and testing boundary cases against the example`,
        `Memorizing surface terminology while keeping inputs fixed to one narrow demonstration`,
        `Treating ${primarySkill} outputs as guaranteed valid without inspecting intermediate states`,
        `Reusing assumptions from unrelated domains without confirming how they apply here`,
      ];
      const rotate = (lIdx + 1) % rawOptions.length;
      const rotated = rawOptions.map((_, i) => rawOptions[(i + rawOptions.length - rotate) % rawOptions.length]);
      out.push({
        id: `${lesson.id}-fb-1`,
        type: "single",
        prompt: `In "${lesson.title}", which approach demonstrates reliable mastery of ${primarySkill}?`,
        options: rotated,
        correctIndex: rotate,
        conceptTag: primarySkill.slice(0, 42),
        bloomLevel: "apply",
        hint: `Revisit the main demonstration in "${lesson.title}" and focus on how assumptions affect results.`,
        explanation: `True mastery of ${primarySkill} comes from rebuilding the mechanism and verifying edge-case behavior.`,
        timestampRef: chapters[0]?.timeLabel ?? "00:00",
        lessonId: lesson.id,
        lessonTitle: lesson.title,
      });
    }
  });

  return deduplicateQuestions(out).slice(0, 12);
}

// ---------- Persistence Helpers (Admin SDK primary) ----------

export async function getCachedQuizBank(bankId: string): Promise<QuizBankRecord | null> {
  const db = await getAdminDb();
  if (db) {
    try {
      const snap = await db.collection("quiz_banks").doc(bankId).get();
      if (snap.exists) {
        return snap.data() as QuizBankRecord;
      }
    } catch (err) {
      console.error("[veyskill] Failed to read quiz_bank:", err);
    }
  }
  return localBankCache.get(bankId) ?? null;
}

export async function saveQuizBank(record: QuizBankRecord): Promise<void> {
  localBankCache.set(record.bankId, record);
  pruneLocalMap(localBankCache, 250);
  const db = await getAdminDb();
  if (db) {
    try {
      await db.collection("quiz_banks").doc(record.bankId).set(record);
    } catch (err) {
      console.error("[veyskill] Failed to save quiz_bank:", err);
    }
  }
}

export async function getOrGenerateModuleQuizBank(
  course: Course,
  mod: Module
): Promise<QuizBankRecord> {
  const bankId = buildQuizBankId(course.slug, mod.id);
  const cached = await getCachedQuizBank(bankId);

  const canUpgradeFallback =
    cached?.groundingSource === "chapters-fallback" && hasLlmQuizKeys();

  if (
    cached &&
    cached.version === QUIZ_BANK_VERSION &&
    cached.questions.length >= 3 &&
    !canUpgradeFallback
  ) {
    return cached;
  }

  const isCurated = CURATED_COURSES.some((c) => c.slug === course.slug);
  const nowIso = new Date().toISOString();
  const targetCount = Math.min(14, Math.max(10, mod.lessons.length * 3));

  let questions: QuizQuestion[] = [];
  let groundingSource: QuizBankRecord["groundingSource"] = "chapters-fallback";
  let modelUsed: string | undefined;

  if (hasLlmQuizKeys()) {
    const grounding = await buildModuleGrounding(course, mod);
    const aiRaw =
      (await generateWithGemini(grounding.promptContext, targetCount)) ??
      (await generateWithOpenAi(grounding.promptContext, targetCount));

    if (aiRaw) {
      const validated = normalizeAiQuestions(aiRaw.questions, mod, bankId);
      if (validated.length >= 5) {
        questions = validated;
        groundingSource = grounding.hasTranscript ? "transcript-ai" : "chapters-ai";
        modelUsed = aiRaw.model;
      }
    }
  }

  // Fallback chain: curated authored bank -> structured chapter bank
  if (questions.length < 4) {
    const curatedSeed = isCurated ? buildCuratedSeedQuestions(course, mod) : [];
    if (curatedSeed.length >= 3) {
      questions = curatedSeed;
      groundingSource = "curated-bank";
    } else {
      const importedSeed = buildCuratedSeedQuestions(course, mod).filter(
        (q) => isHighQualityQuestion(q).ok
      );
      questions =
        importedSeed.length >= 4
          ? importedSeed
          : buildStructuredFallbackQuestions(course, mod);
      groundingSource = "chapters-fallback";
    }
  }

  const record: QuizBankRecord = {
    bankId,
    courseSlug: course.slug,
    moduleId: mod.id,
    moduleTitle: mod.title,
    version: QUIZ_BANK_VERSION,
    groundingSource,
    ...(modelUsed ? { modelUsed } : {}),
    passThreshold: QUIZ_PASS_THRESHOLD,
    questions,
    generatedAt: cached?.generatedAt ?? nowIso,
    updatedAt: nowIso,
  };

  await saveQuizBank(record);
  return record;
}

export async function saveQuizAttempt(doc: QuizAttemptDoc): Promise<boolean> {
  localAttemptStore.set(doc.attemptId, doc);
  pruneLocalMap(localAttemptStore, 600);
  const db = await getAdminDb();
  if (db) {
    try {
      await db
        .collection("users")
        .doc(doc.uid)
        .collection("quiz_attempts")
        .doc(doc.attemptId)
        .set(doc);
      return true;
    } catch (err) {
      console.error("[veyskill] Failed to save quiz_attempt:", err);
      return false;
    }
  }
  return true;
}

export async function getQuizAttempt(
  uid: string,
  attemptId: string
): Promise<QuizAttemptDoc | null> {
  const db = await getAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection("users")
        .doc(uid)
        .collection("quiz_attempts")
        .doc(attemptId)
        .get();
      if (snap.exists) return snap.data() as QuizAttemptDoc;
    } catch (err) {
      console.error("[veyskill] Failed to read quiz_attempt:", err);
    }
  }
  const local = localAttemptStore.get(attemptId);
  return local && local.uid === uid ? local : null;
}

export async function listUserModuleAttempts(
  uid: string,
  courseSlug: string,
  moduleId: string
): Promise<QuizAttemptSummary[]> {
  let docs: QuizAttemptDoc[] = [];
  const db = await getAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection("users")
        .doc(uid)
        .collection("quiz_attempts")
        .where("courseSlug", "==", courseSlug)
        .where("moduleId", "==", moduleId)
        .limit(20)
        .get();
      docs = snap.docs.map((d) => d.data() as QuizAttemptDoc);
    } catch {
      // Fallback gracefully if composite index isn't published yet
      try {
        const allSnap = await db
          .collection("users")
          .doc(uid)
          .collection("quiz_attempts")
          .limit(60)
          .get();
        docs = allSnap.docs
          .map((d) => d.data() as QuizAttemptDoc)
          .filter((a) => a.courseSlug === courseSlug && a.moduleId === moduleId);
      } catch {
        docs = [];
      }
    }
  } else {
    docs = Array.from(localAttemptStore.values()).filter(
      (a) => a.uid === uid && a.courseSlug === courseSlug && a.moduleId === moduleId
    );
  }

  return docs
    .filter((d) => d.submitted && typeof d.scorePercent === "number")
    .sort((a, b) => (b.submittedAt || b.createdAt).localeCompare(a.submittedAt || a.createdAt))
    .slice(0, 8)
    .map((d) => ({
      attemptId: d.attemptId,
      attemptNumber: d.attemptNumber,
      scorePercent: d.scorePercent ?? 0,
      correctCount: d.correctCount ?? 0,
      totalCount: d.totalCount ?? d.items.length,
      passed: Boolean(d.passed),
      submittedAt: d.submittedAt ?? d.createdAt,
      timeSpentSeconds: d.timeSpentSeconds,
      missedConcepts: d.missedConcepts ?? [],
    }));
}

export function createPracticeAttemptId(): string {
  return `prc_${crypto.randomBytes(10).toString("hex")}`;
}

export function createVerifiedAttemptId(): string {
  return `qa_${crypto.randomBytes(12).toString("hex")}`;
}

export async function saveQuizFlag(args: {
  uid?: string;
  courseSlug: string;
  moduleId: string;
  questionId: string;
  reason: "unclear" | "wrong-answer" | "off-topic" | "typo";
  note?: string;
}): Promise<boolean> {
  const flagId = `qf_${crypto.randomBytes(10).toString("hex")}`;
  const payload = {
    flagId,
    uid: args.uid ?? "guest",
    courseSlug: args.courseSlug,
    moduleId: args.moduleId,
    questionId: args.questionId,
    reason: args.reason,
    ...(args.note ? { note: args.note.slice(0, 300) } : {}),
    createdAt: new Date().toISOString(),
  };
  const db = await getAdminDb();
  if (db) {
    try {
      await db.collection("quiz_flags").doc(flagId).set(payload);
      return true;
    } catch (err) {
      console.error("[veyskill] Failed to save quiz_flag:", err);
      return false;
    }
  }
  return true;
}
