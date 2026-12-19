"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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
  youtubeId?: string;
  startSeconds?: number;
  endSeconds?: number;
  chapters: ChapterTimestamp[];
  quiz: QuizQuestion[];
  transcriptSegments?: TranscriptSegment[];
  mode?: "panel" | "drawer";
  isOpen?: boolean;
  onClose?: () => void;
  onJumpToTimeLabel?: (timeLabel: string) => void;
  darkSurface?: boolean;
}

function renderInlineMarkdown(line: string, keyPrefix: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-inherit">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1 py-0.5 rounded bg-slate-200/70 font-mono-code text-[0.9em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

function renderFormattedMessage(content: string) {
  return content.split("\n").map((line, i) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={`sp-${i}`} className="h-2" />;
    }
    return (
      <p key={`ln-${i}`} className="leading-relaxed">
        {renderInlineMarkdown(line, `m-${i}`)}
      </p>
    );
  });
}

const STARTER_PROMPTS = [
  "Summarize with timestamps",
  "Quiz me right now",
  "What are common mistakes here?",
  "Explain this step by step",
];

export function AskVeyskillDrawer({
  courseTitle,
  lessonTitle,
  lessonSummary,
  youtubeId,
  startSeconds,
  endSeconds,
  chapters,
  quiz,
  transcriptSegments,
  mode = "panel",
  isOpen = true,
  onClose,
  onJumpToTimeLabel,
  darkSurface = false,
}: AskVeyskillDrawerProps) {
  const [hydratedTranscript, setHydratedTranscript] = useState<TranscriptSegment[]>(
    transcriptSegments ?? []
  );
  const [messages, setMessages] = useState<TutorMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Synced to "${lessonTitle}". Ask a concept question, paste code or an error you hit, or try a quick quiz check.`,
      citations: chapters.slice(0, 2).map((c) => c.timeLabel),
      timestamp: "Ready",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const msgCounterRef = useRef(0);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if ((transcriptSegments?.length ?? 0) > 0 || !youtubeId) return;
    let active = true;
    const params = new URLSearchParams({ videoId: youtubeId });
    if (typeof startSeconds === "number" && startSeconds > 0) {
      params.set("startSeconds", String(startSeconds));
    }
    if (typeof endSeconds === "number") {
      params.set("endSeconds", String(endSeconds));
    }
    fetch(`/api/youtube/transcript?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { segments?: TranscriptSegment[] } | null) => {
        if (active && Array.isArray(data?.segments) && data.segments.length > 0) {
          setHydratedTranscript(data.segments);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [youtubeId, startSeconds, endSeconds, transcriptSegments]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, loading]);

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
    const assistantMsgId = nextId("a");

    setMessages([
      ...nextHistory,
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        citations: [],
        followUps: [],
        timestamp: "Thinking",
      },
    ]);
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
          youtubeId,
          startSeconds,
          endSeconds,
          chapters,
          quiz,
          transcriptSegments:
            hydratedTranscript.length > 0 ? hydratedTranscript : transcriptSegments,
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          stream: true,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;
            try {
              const evt = JSON.parse(line.slice(6)) as {
                delta?: string;
                done?: boolean;
                mode?: string;
                citations?: string[];
                followUps?: string[];
              };
              const deltaText = evt.delta;
              if (deltaText) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: `${m.content}${deltaText}` }
                      : m
                  )
                );
              }
              if (evt.done) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          citations: evt.citations ?? [],
                          followUps: evt.followUps ?? [],
                          timestamp:
                            evt.mode === "gemini-live" || evt.mode === "openai-live"
                              ? "Live AI"
                              : "Lesson AI",
                        }
                      : m
                  )
                );
              }
            } catch {
              // Ignore malformed partial SSE frame
            }
          }
        }
      } else {
        const data = (await res.json()) as {
          ok?: boolean;
          reply?: string;
          citations?: string[];
          followUps?: string[];
          mode?: string;
        };

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content:
                    data.reply ||
                    "Ask any question about this lecture and I'll walk through it step by step.",
                  citations: data.citations ?? [],
                  followUps: data.followUps ?? [],
                  timestamp:
                    data.mode === "gemini-live" || data.mode === "openai-live"
                      ? "Live AI"
                      : "Lesson AI",
                }
              : m
          )
        );
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? {
                ...m,
                content: "Connection interrupted — send your question again to retry.",
                timestamp: "Retry",
              }
            : m
        )
      );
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

  const headerBorder = darkSurface
    ? "border-slate-800 bg-slate-900"
    : "border-slate-200 bg-[#F9FAFB]";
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
      <div
        className={`px-3 py-2.5 border-b flex flex-wrap gap-1.5 ${
          darkSurface ? "border-slate-800" : "border-slate-100"
        }`}
      >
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
      <div className="flex-1 overflow-y-auto p-3.5 pb-4 space-y-3 min-h-[240px] max-h-[480px]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                msg.role === "user" ? "bg-[#0B1220] text-white" : bubbleAssistant
              }`}
            >
              {msg.role === "assistant" && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#4F46E5] mb-1">
                  <VeyskillAiPrismIcon className="w-3.5 h-3.5" />
                  <span>VEYSKILL Tutor · {msg.timestamp}</span>
                </div>
              )}
              <div className="space-y-0.5">
                {msg.content
                  ? renderFormattedMessage(msg.content)
                  : msg.role === "assistant"
                  ? "Reading lecture notes..."
                  : ""}
              </div>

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

              {msg.role === "assistant" && msg.followUps && msg.followUps.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.followUps.map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendMessage(f)}
                      className="px-2 py-0.5 rounded-full border border-slate-200 bg-white hover:border-[#4F46E5] text-[11px] font-medium text-slate-600 hover:text-[#4F46E5] cursor-pointer"
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={feedEndRef} />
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
          placeholder="Ask a question, paste code, or type A/B/C/D..."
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
