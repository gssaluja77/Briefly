import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageSquare, Square } from "lucide-react";
import Markdown from "./Markdown";
import { Skeleton } from "./ResultCard";

const SUGGESTIONS = {
  youtube: ["What's the main argument?", "What examples are given?", "Which part should I watch?"],
  discussion: ["What's the most common opinion?", "Any strong disagreements?", "Best advice in the thread?"],
  pdf: ["What are the main findings?", "Explain the key terms", "What are the limitations?"],
  default: ["What are the key points?", "Explain this like I'm new to it", "What should I do next?"],
};

export function ChatMessages({ chat, streaming, onSeek }) {
  return (
    <div className="space-y-3">
      {chat.map((m, i) =>
        m.role === "user" ? (
          <div key={i} className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3 py-2 text-[13px] whitespace-pre-wrap text-white shadow-sm">
              {m.content}
            </div>
          </div>
        ) : (
          <div key={i} className="card px-3.5 py-2.5">
            {m.content ? (
              <Markdown text={m.content} onSeek={onSeek} streaming={streaming && i === chat.length - 1} />
            ) : (
              <Skeleton />
            )}
          </div>
        )
      )}
    </div>
  );
}

export function ChatInput({ kind, onAsk, onStop, busy, empty }) {
  const [text, setText] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const send = (q = text) => {
    const question = q.trim();
    if (!question || busy) return;
    onAsk(question);
    setText("");
  };

  return (
    <div className="shrink-0 border-t border-zinc-200/70 bg-zinc-50/90 px-3 pt-2 pb-3 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90">
      {empty && (
        <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
          {(SUGGESTIONS[kind] || SUGGESTIONS.default).map((s) => (
            <button key={s} onClick={() => send(s)} className="chip chip-off">
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-1.5 pl-3 shadow-sm focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-500/15 dark:border-zinc-700 dark:bg-zinc-900">
        <MessageSquare className="mb-2 size-4 shrink-0 text-zinc-400" />
        <textarea
          ref={ref}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Ask a follow-up question…"
          className="max-h-[120px] min-h-[32px] flex-1 resize-none bg-transparent py-1.5 text-[13px] outline-none placeholder:text-zinc-400"
        />
        {busy ? (
          <button onClick={onStop} className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-white dark:bg-zinc-700" title="Stop">
            <Square className="size-3 fill-current" />
          </button>
        ) : (
          <button
            onClick={() => send()}
            disabled={!text.trim()}
            className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-fuchsia-600 text-white transition disabled:opacity-30"
            title="Send"
          >
            <ArrowUp className="size-4" strokeWidth={2.5} />
          </button>
        )}
      </div>
    </div>
  );
}
