import { NextResponse } from "next/server";
import type { ChapterTimestamp, QuizQuestion, TranscriptSegment } from "@/lib/types";

interface TutorRequestBody {
  courseTitle?: string;
  lessonTitle?: string;
  lessonSummary?: string;
  chapters?: ChapterTimestamp[];
  quiz?: QuizQuestion[];
  transcriptSegments?: TranscriptSegment[];
  message?: string;
  history?: { role: "user" | "assistant"; content: string }[];
}

function buildGroundedReply(payload: TutorRequestBody): {
  reply: string;
  citations: string[];
} {
  const question = (payload.message ?? "").trim();
  const lower = question.toLowerCase();
  const lessonTitle = payload.lessonTitle || payload.courseTitle || "this lesson";
  const chapters = payload.chapters ?? [];
  const quiz = payload.quiz ?? [];
  const summary = payload.lessonSummary || "";

  // 1. Check direct keyword match across chapter labels and takeaways
  const matchedChapters = chapters.filter((ch) => {
    const hay = `${ch.label} ${ch.takeaway}`.toLowerCase();
    return lower
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .some((word) => hay.includes(word));
  });

  if (/quiz|test me|practice|question/i.test(lower) && quiz.length > 0) {
    const sample = quiz[Math.floor(Date.now() / 1000) % quiz.length];
    return {
      reply:
        `Here is a quick readiness check for **${lessonTitle}**:\n\n` +
        `**Question:** ${sample.prompt}\n` +
        sample.options.map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${opt}`).join("\n") +
        `\n\nReply with your letter choice or click the **Quiz** tab when ready. Hint: review timestamp ${sample.timestampRef ?? chapters[0]?.timeLabel ?? "00:00"}.`,
      citations: sample.timestampRef ? [sample.timestampRef] : [],
    };
  }

  if (/^[abcd]$/i.test(lower.trim()) && quiz.length > 0) {
    const letterIndex = lower.trim().toUpperCase().charCodeAt(0) - 65;
    const refQuestion = quiz[0];
    const isCorrect = letterIndex === refQuestion.correctIndex;
    return {
      reply: isCorrect
        ? `Spot on! Option ${lower.trim().toUpperCase()} is right: ${refQuestion.explanation}`
        : `Not quite for the first checkpoint question — the stronger answer is **${String.fromCharCode(
            65 + refQuestion.correctIndex
          )}**. Why: ${refQuestion.explanation}`,
      citations: refQuestion.timestampRef ? [refQuestion.timestampRef] : [],
    };
  }

  if (/summar|tl;dr|key point|takeaway|overview/i.test(lower)) {
    const bulletList = chapters
      .map((c) => `• **[${c.timeLabel}] ${c.label}:** ${c.takeaway}`)
      .join("\n");
    return {
      reply:
        `Here is your structured study brief for **${lessonTitle}**:\n\n` +
        (summary ? `${summary}\n\n` : "") +
        (bulletList || "• Work through the lecture sequentially and pass the module quiz at >= 70% to unlock your certificate."),
      citations: chapters.map((c) => c.timeLabel),
    };
  }

  if (/cert|verif|linkedin|score|pass/i.test(lower)) {
    return {
      reply:
        `To earn a verified VEYSKILL certificate for **${payload.courseTitle ?? lessonTitle}**:\n` +
        `1. Watch or review all module lessons cleanly.\n` +
        `2. Pass each lesson's graded comprehension quiz with **>= 70%**.\n` +
        `3. Claim your credential in **Certificates** — it mints a unique SHA-256 verification fingerprint and 1-click LinkedIn link directly.`,
      citations: [],
    };
  }

  if (matchedChapters.length > 0) {
    const first = matchedChapters[0];
    return {
      reply:
        `Inside **${lessonTitle}**, jump straight to **[${first.timeLabel}] (${first.label})**:\n\n` +
        `${first.takeaway}\n\n` +
        (summary ? `Context: ${summary}` : "") +
        `\n\nWant me to quiz you on this section or simplify an analogy?`,
      citations: matchedChapters.map((c) => c.timeLabel),
    };
  }

  const transcriptSegments = payload.transcriptSegments ?? [];
  const matchedTranscript = transcriptSegments.find((seg) =>
    lower
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .some((word) => seg.text.toLowerCase().includes(word))
  );
  if (matchedTranscript) {
    return {
      reply:
        `Directly from the lecture transcript at **[${matchedTranscript.timeLabel}]** in **${lessonTitle}**:\n\n` +
        `"${matchedTranscript.text}"\n\n` +
        `Notice how this moment anchors the surrounding concept${chapters[0] ? ` (${chapters[0].label})` : ""}. Want a 1-question check on this exact segment?`,
      citations: [matchedTranscript.timeLabel],
    };
  }

  if (quiz.length > 0) {
    const matchedQuiz = quiz.find((q) =>
      lower
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .some((word) => `${q.prompt} ${q.explanation}`.toLowerCase().includes(word))
    );
    if (matchedQuiz) {
      return {
        reply:
          `Great question tied to **${lessonTitle}**:\n\n` +
          `${matchedQuiz.explanation}\n\n` +
          `Revisit timestamp **[${matchedQuiz.timestampRef ?? "00:00"}]** in the player if you'd like to trace the live walkthrough.`,
        citations: matchedQuiz.timestampRef ? [matchedQuiz.timestampRef] : [],
      };
    }
  }

  const anchorChapter = chapters[0];
  return {
    reply:
      `Grounded in **${lessonTitle}**: ${summary || "Let's unpack that concept cleanly."}\n\n` +
      (anchorChapter
        ? `Start by reviewing **[${anchorChapter.timeLabel}] ${anchorChapter.label}** — key takeaway: *${anchorChapter.takeaway}*\n\n`
        : "") +
      `Try asking me:\n• "Summarize this lesson with timestamps"\n• "Quiz me on the hardest concept"\n• "How do I earn the certificate?"`,
    citations: anchorChapter ? [anchorChapter.timeLabel] : [],
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as TutorRequestBody;
    const userMessage = (body.message ?? "").trim();

    if (!userMessage) {
      return NextResponse.json(
        { ok: false, error: "Message cannot be empty." },
        { status: 400 }
      );
    }

    const chapterText = (body.chapters ?? [])
      .map((c) => `[${c.timeLabel}] ${c.label}: ${c.takeaway}`)
      .join("\n");

    const transcriptText = (body.transcriptSegments ?? [])
      .slice(0, 12)
      .map((s) => `[${s.timeLabel}] ${s.text}`)
      .join("\n");

    const systemPrompt = [
      "You are the Veyskill AI Study Tutor inside an intentional structured YouTube learning studio.",
      `Active Course: ${body.courseTitle ?? "VEYSKILL Course"}`,
      `Active Lesson: ${body.lessonTitle ?? "Current Lecture"}`,
      body.lessonSummary ? `Lesson Summary: ${body.lessonSummary}` : "",
      chapterText ? `Verified Chapter Timestamps:\n${chapterText}` : "",
      transcriptText ? `YouTube Lecture Transcript Excerpt:\n${transcriptText}` : "",
      "Respond concisely (under 140 words), cite relevant [MM:SS] timestamps when helpful, never invent fake URLs, and guide the learner Socratic-style.",
    ]
      .filter(Boolean)
      .join("\n");

    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [
                ...(body.history ?? []).slice(-6).map((m) => ({
                  role: m.role === "assistant" ? "model" : "user",
                  parts: [{ text: m.content }],
                })),
                { role: "user", parts: [{ text: userMessage }] },
              ],
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            return NextResponse.json({
              ok: true,
              mode: "gemini-live",
              reply: text,
              citations: [],
            });
          }
        }
      } catch {
        // Fallback transparently to grounded lesson engine
      }
    }

    const openAiKey = process.env.OPENAI_API_KEY;
    if (openAiKey) {
      try {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAiKey}`,
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: systemPrompt },
              ...(body.history ?? []).slice(-6),
              { role: "user", content: userMessage },
            ],
            max_tokens: 300,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: { message?: { content?: string } }[];
          };
          const text = data.choices?.[0]?.message?.content;
          if (text) {
            return NextResponse.json({
              ok: true,
              mode: "openai-live",
              reply: text,
              citations: [],
            });
          }
        }
      } catch {
        // Fallback transparently to grounded lesson engine
      }
    }

    const grounded = buildGroundedReply(body);
    return NextResponse.json({
      ok: true,
      mode: "lesson-grounded-engine",
      reply: grounded.reply,
      citations: grounded.citations,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Tutor request failed",
      },
      { status: 500 }
    );
  }
}
