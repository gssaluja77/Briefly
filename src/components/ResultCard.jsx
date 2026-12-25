import { useState } from "react";
import { AlertTriangle, Check, Cloud, Copy, Cpu, RefreshCw, Square, Trash2, Volume2 } from "lucide-react";
import Markdown from "./Markdown";
import { timeAgo } from "../lib/hooks";
import ExportMenu from "./ExportMenu";

export function Skeleton() {
  return (
    <div className="space-y-2.5 py-1" aria-label="Loading">
      <div className="skeleton h-3.5 w-11/12" />
      <div className="skeleton h-3.5 w-full" />
      <div className="skeleton h-3.5 w-4/5" />
      <div className="skeleton h-3.5 w-full" />
      <div className="skeleton h-3.5 w-2/3" />
    </div>
  );
}

export function ErrorCard({ error, onRetry }) {
  return (
    <div className="animate-fade-in rounded-2xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/10">
      <div className="flex gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-amber-900 dark:text-amber-200">{error.message}</p>
          {error.hint && <p className="mt-1 text-xs break-words text-amber-800/80 dark:text-amber-200/70">{error.hint}</p>}
          {onRetry && error.code !== "restricted" && error.code !== "daily-limit" && (
            <button onClick={onRetry} className="btn-ghost mt-2.5 border-amber-300 text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:text-amber-200 dark:hover:bg-amber-500/15">
              <RefreshCw className="size-3" /> Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionButton({ onClick, title, children, active }) {
  return (
    <button onClick={onClick} title={title} className={`icon-btn ${active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300" : ""}`}>
      {children}
    </button>
  );
}

export function EngineBadge({ label }) {
  if (!label) return null;
  const Icon = label.startsWith("On-device") ? Cpu : Cloud;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
      <Icon className="size-3" />
      {label}
    </span>
  );
}

/** Shown when a long PDF was only partly read, so a partial summary isn't mistaken for a complete one. */
export function PartialNotice({ stats }) {
  if (!stats?.truncated) return null;
  return (
    <div role="note" className="flex gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
      <AlertTriangle className="mt-px size-3.5 shrink-0" />
      <span>
        <strong>Partial summary.</strong>{" "}
        {stats.pagesRead
          ? `This PDF is too long to read in full. Only pages 1–${stats.pagesRead} of ${stats.pages} were included.`
          : "This PDF is too long to read in full, so the last part was not included."}
      </span>
    </div>
  );
}

export default function ResultCard({ session, styleLabel, onSeek, onRegenerate, onExport, onClear, speaking, onSpeak }) {
  const [copied, setCopied] = useState(false);
  const { status, summary = "", label, fromHistory, updatedAt } = session;
  const streaming = status === "streaming";
  const waiting = status === "extracting" || (streaming && !summary);
  const done = status === "done" && summary;

  const copy = async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="card animate-fade-in overflow-hidden">
      <div className="flex items-center gap-2 border-b border-zinc-100 px-3.5 py-2 dark:border-zinc-800">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{styleLabel}</span>
        {waiting && (
          <span className="text-[11px] text-zinc-400">{status === "extracting" ? "Reading content…" : "Thinking…"}</span>
        )}
        {fromHistory && updatedAt && <span className="text-[11px] text-zinc-400">Saved {timeAgo(updatedAt)}</span>}
        <span className="ml-auto">
          <EngineBadge label={label} />
        </span>
      </div>

      <PartialNotice stats={session.stats} />

      <div className="px-3.5 py-3">{waiting ? <Skeleton /> : <Markdown text={summary} onSeek={onSeek} streaming={streaming} />}</div>

      {done && (
        <div className="flex items-center gap-0.5 border-t border-zinc-100 px-2 py-1 dark:border-zinc-800">
          <ActionButton onClick={copy} title="Copy">
            {copied ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
          </ActionButton>
          <ActionButton onClick={onSpeak} title={speaking ? "Stop reading" : "Read aloud"} active={speaking}>
            {speaking ? <Square className="size-3.5 fill-current" /> : <Volume2 className="size-4" />}
          </ActionButton>
          <ExportMenu onExport={onExport} title="Export" />
          <ActionButton onClick={onRegenerate} title="Regenerate">
            <RefreshCw className="size-4" />
          </ActionButton>
          <div className="ml-auto" />
          <ActionButton onClick={onClear} title="Clear">
            <Trash2 className="size-4" />
          </ActionButton>
        </div>
      )}
    </div>
  );
}
