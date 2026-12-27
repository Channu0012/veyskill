"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Clock, MessageSquare, RotateCcw, X } from "lucide-react";
import { useVeyskillAuth } from "@/lib/authContext";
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
          className="px-1.5 py-0.5 rounded-md bg-slate-200/70 font-mono-code text-[0.88em]"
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
      <p key={`ln-${i}`} className="leading-[1.6]">
        {renderInlineMarkdown(line, `m-${i}`)}
      </p>
    );
  });
}

const STARTER_PROMPTS = [
  "Summarize with timestamps",
  "Explain this step by step",
  "Quiz me with a practice question",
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
  mode = "drawer",
  isOpen = true,
  onClose,
  onJumpToTimeLabel,
  darkSurface = false,
}: AskVeyskillDrawerProps) {
  const { user } = useVeyskillAuth();
  const [hydratedTranscript, setHydratedTranscript] = useState<TranscriptSegment[]>(
    transcriptSegments ?? []
  );
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const msgCounterRef = useRef(0);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user) return;
    if (mode === "drawer" && !isOpen) return;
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
  }, [user, mode, isOpen, youtubeId, startSeconds, endSeconds, transcriptSegments]);

  useEffect(() => {
    if (mode !== "drawer" || !isOpen || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, isOpen, onClose]);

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
            const line = frame.split("\n").find((l) => l.startsWith("data: "));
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
                            evt.mode === "tutor-live" ? "Live AI" : "Lesson AI",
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
                    "Ask any question about this lesson and I'll walk through it step by step.",
                  citations: data.citations ?? [],
                  followUps: data.followUps ?? [],
                  timestamp:
                    data.mode === "tutor-live" ? "Live AI" : "Lesson AI",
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

  const surfaceBg = darkSurface ? "bg-[#0F172A] text-slate-100 border-slate-800" : "bg-white text-[#0B1220] border-slate-200";
  const muted = darkSurface ? "text-slate-400" : "text-slate-500";

  const panelContent = (
    <aside
      aria-label="Veyskill AI Study Tutor"
      className={
        mode === "drawer"
          ? `fixed inset-x-0 bottom-0 sm:inset-x-auto sm:top-0 sm:right-0 z-50 w-full sm:max-w-[400px] h-[60vh] sm:h-full rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l shadow-[0_-12px_48px_-12px_rgba(11,18,32,0.28)] sm:shadow-[0_24px_80px_-20px_rgba(11,18,32,0.28)] flex flex-col ${surfaceBg}`
          : `flex flex-col h-full border rounded-2xl overflow-hidden shadow-[0_14px_36px_-24px_rgba(11,18,32,0.16)] ${surfaceBg}`
      }
    >
      {/* Clean Minimal Header */}
      <div
        className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
          darkSurface ? "border-slate-800" : "border-slate-100"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`h-8 w-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
              darkSurface
                ? "bg-slate-800 text-slate-200"
                : "bg-slate-100 text-[#0B1220]"
            }`}
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-sm tracking-tight">Veyskill AI</h2>
            <p className={`text-[11px] truncate ${muted}`}>{lessonTitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              aria-label="Clear chat"
              title="New conversation"
              className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                darkSurface ? "text-slate-400 hover:bg-slate-800" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI tutor drawer"
              className={`h-8 w-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                darkSurface ? "text-slate-400 hover:bg-slate-800" : "text-slate-500 hover:bg-slate-100 hover:text-[#0B1220]"
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center gap-6 py-8">
            <div className="space-y-1.5">
              <p className="font-display font-bold text-lg tracking-tight">
                Stuck on something?
              </p>
              <p className={`text-xs sm:text-sm leading-relaxed ${muted}`}>
                Ask anything about this lesson and jump straight to the exact timestamp where it&apos;s explained.
              </p>
            </div>

            <div className="space-y-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] cursor-pointer ${
                    darkSurface
                      ? "bg-slate-800/50 border-slate-700 hover:border-slate-500 text-slate-200"
                      : "bg-[#F8FAFC] border-slate-200/90 hover:bg-white hover:border-[#4F46E5]/50 text-[#0B1220]"
                  }`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              {msg.role === "user" ? (
                <div
                  className={`max-w-[85%] rounded-2xl rounded-br-sm px-4 py-2.5 text-sm leading-relaxed ${
                    darkSurface ? "bg-white text-[#0B1220]" : "bg-[#0B1220] text-white"
                  }`}
                >
                  {msg.content}
                </div>
              ) : (
                <div className="w-full space-y-2.5 text-sm">
                  <div className="space-y-1">
                    {msg.content ? (
                      renderFormattedMessage(msg.content)
                    ) : (
                      <span className={`text-xs ${muted}`}>Thinking...</span>
                    )}
                  </div>

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.citations.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onJumpToTimeLabel?.(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono-code font-semibold bg-indigo-50 text-[#4F46E5] hover:bg-indigo-100 cursor-pointer transition-colors"
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>{t}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          disabled={loading}
                          onClick={() => void sendMessage(f)}
                          className={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer transition-colors ${
                            darkSurface
                              ? "border-slate-700 text-slate-300 hover:border-slate-500"
                              : "border-slate-200 text-slate-600 hover:border-[#4F46E5] hover:text-[#4F46E5]"
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Sleek Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className={`p-4 border-t ${darkSurface ? "border-slate-800" : "border-slate-100"}`}
      >
        <div
          className={`rounded-2xl border p-1.5 pl-4 flex items-center gap-2 transition-[border-color,background-color] duration-150 ${
            darkSurface
              ? "bg-slate-900 border-slate-700 focus-within:border-indigo-400"
              : "bg-[#F8FAFC] border-slate-200 focus-within:bg-white focus-within:border-[#4F46E5]"
          }`}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this lesson..."
            aria-label="Ask AI Study Tutor"
            className="flex-1 h-9 bg-transparent text-sm placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message to tutor"
            className={`h-8 w-8 rounded-full inline-flex items-center justify-center shrink-0 transition-[background-color,opacity,transform] duration-150 active:scale-[0.94] cursor-pointer disabled:cursor-not-allowed ${
              input.trim() && !loading
                ? "bg-[#0B1220] hover:bg-[#4F46E5] text-white"
                : darkSurface
                ? "bg-slate-800 text-slate-500"
                : "bg-slate-200 text-slate-400"
            }`}
          >
            <ArrowUp className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );

  if (mode === "drawer") {
    return (
      <>
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-[#0B1220]/25 backdrop-blur-[2px]"
        />
        {panelContent}
      </>
    );
  }

  return panelContent;
}
