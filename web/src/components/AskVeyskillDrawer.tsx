"use client";

import { useRef, useState, type FormEvent } from "react";
import { Clock, Send, X } from "lucide-react";
import { VeyskillAiPrismIcon } from "@/components/VeyskillIcons";
import type {
  ChapterTimestamp,
  QuizQuestion,
  TranscriptSegment,
  TutorMessage,
} from "@/lib/types";

interface AskVeyskillDrawerProps {
  courseTitle: string;
  lessonTitle: string;
  lessonSummary: string;
  chapters: ChapterTimestamp[];
  quiz: QuizQuestion[];
  transcriptSegments?: TranscriptSegment[];
  mode?: "panel" | "drawer";
  isOpen?: boolean;
  onClose?: () => void;
  onJumpToTimeLabel?: (timeLabel: string) => void;
  darkSurface?: boolean;
}

const STARTER_PROMPTS = [
  "Summarize with timestamps",
  "Quiz me right now",
  "What are common mistakes here?",
  "How do I unlock the certificate?",
];

export function AskVeyskillDrawer({
  courseTitle,
  lessonTitle,
  lessonSummary,
  chapters,
  quiz,
  transcriptSegments,
  mode = "panel",
  isOpen = true,
  onClose,
  onJumpToTimeLabel,
  darkSurface = false,
}: AskVeyskillDrawerProps) {
  const [messages, setMessages] = useState<TutorMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Hi! I am your VEYSKILL Study Tutor synced to "${lessonTitle}". Ask me to break down a concept, jump to key timestamps, or test you before you take the graded quiz.`,
      citations: chapters.slice(0, 2).map((c) => c.timeLabel),
      timestamp: "Synced",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const msgCounterRef = useRef(0);

  if (mode === "drawer" && !isOpen) {
    return null;
  }

  const nextId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: TutorMessage = {
      id: nextId("u"),
      role: "user",
      content: trimmed,
      timestamp: "Now",
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai-tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseTitle,
          lessonTitle,
          lessonSummary,
          chapters,
          quiz,
          transcriptSegments,
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        citations?: string[];
        mode?: string;
      };

      const assistantMsg: TutorMessage = {
        id: nextId("a"),
        role: "assistant",
        content:
          data.reply ||
          "Let's focus on the active chapter takeaways above — ask me any question about this module.",
        citations: data.citations ?? [],
        timestamp: data.mode === "gemini-live" || data.mode === "openai-live" ? "Live AI" : "Lesson AI",
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("err"),
          role: "assistant",
          content: "Tutor connection hiccuped cleanly — click any prompt pill to retry.",
          timestamp: "Retry",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const shellClass =
    mode === "drawer"
      ? "fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col"
      : darkSurface
      ? "flex flex-col h-full bg-slate-900 text-slate-100 border border-slate-800 rounded-xl overflow-hidden"
      : "flex flex-col h-full bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden";

  const headerBorder = darkSurface ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-[#F9FAFB]";
  const bubbleAssistant = darkSurface
    ? "bg-slate-800 text-slate-100 border border-slate-700"
    : "bg-slate-50 text-slate-800 border border-slate-200";
  const pillClass = darkSurface
    ? "bg-slate-800 hover:bg-slate-700 text-indigo-300 border-slate-700"
    : "bg-indigo-50/70 hover:bg-indigo-100 text-[#4F46E5] border-indigo-200";

  return (
    <aside aria-label="Veyskill AI Study Tutor" className={shellClass}>
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${headerBorder}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-8 w-8 rounded-lg bg-white border border-indigo-200/80 inline-flex items-center justify-center shrink-0">
            <VeyskillAiPrismIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm truncate">Ask Veyskill AI</h2>
            <p className={`text-[11px] truncate ${darkSurface ? "text-slate-400" : "text-slate-500"}`}>
              Synced to: {lessonTitle}
            </p>
          </div>
        </div>
        {mode === "drawer" && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI tutor drawer"
            className="h-9 w-9 rounded-lg hover:bg-slate-200/70 inline-flex items-center justify-center text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Starter Prompt Pills */}
      <div className={`px-3 py-2.5 border-b flex flex-wrap gap-1.5 ${darkSurface ? "border-slate-800" : "border-slate-100"}`}>
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendMessage(prompt)}
            className={`btn-press px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${pillClass}`}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[260px] max-h-[520px]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                msg.role === "user"
                  ? "bg-[#0B1220] text-white"
                  : bubbleAssistant
              }`}
            >
              {msg.role === "assistant" && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#4F46E5] mb-1">
                  <VeyskillAiPrismIcon className="w-3.5 h-3.5" />
                  <span>VEYSKILL Tutor · {msg.timestamp}</span>
                </div>
              )}
              {msg.content}

              {msg.citations && msg.citations.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200/50 flex flex-wrap gap-1.5">
                  {msg.citations.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onJumpToTimeLabel?.(t)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono-code font-semibold bg-indigo-50 text-[#4F46E5] hover:bg-indigo-100 cursor-pointer"
                    >
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      Jump {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className={`text-xs px-3 py-2 rounded-lg inline-block ${bubbleAssistant}`}>
            Analyzing chapter timestamps...
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className={`p-3 border-t flex items-center gap-2 ${
          darkSurface ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
        }`}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a concept or type quiz answer..."
          aria-label="Ask AI Study Tutor"
          className={`flex-1 h-10 px-3 rounded-lg border text-xs sm:text-sm focus:outline-none focus:border-[#4F46E5] ${
            darkSurface
              ? "bg-slate-800 border-slate-700 text-white placeholder:text-slate-400"
              : "bg-white border-slate-300 text-slate-900 placeholder:text-slate-500"
          }`}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message to tutor"
          className="btn-press h-10 px-3.5 rounded-lg bg-[#0B1220] hover:bg-[#4F46E5] disabled:opacity-50 text-white inline-flex items-center justify-center cursor-pointer"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
