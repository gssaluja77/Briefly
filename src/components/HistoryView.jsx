import { useEffect, useMemo, useState } from "react";
import { ExternalLink, History as HistoryIcon, Search, Trash2 } from "lucide-react";
import { clearHistory, deleteHistoryEntry, loadHistory } from "../lib/storage";
import { timeAgo } from "../lib/hooks";
import { baseNameFor, exportEntries } from "../lib/exporters";
import ExportMenu from "./ExportMenu";
import { Favicon, KIND_META } from "./PageCard";
import Markdown from "./Markdown";
import { ChatMessages } from "./Chat";
import { EngineBadge, PartialNotice } from "./ResultCard";


export function HistoryList({ onOpen }) {
  const [items, setItems] = useState(null);
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    loadHistory().then(setItems);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!items) return [];
    if (!q) return items;
    return items.filter((h) => `${h.title} ${h.url} ${h.summary}`.toLowerCase().includes(q));
  }, [items, query]);

  const remove = async (key) => {
    await deleteHistoryEntry(key);
    setItems((list) => list.filter((h) => h.key !== key));
  };

  if (!items) return null;

  return (
    <div className="space-y-3 p-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
        <input className="input pl-9" placeholder="Search summaries…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>

      {!items.length && (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-zinc-500">
          <HistoryIcon className="size-8 text-zinc-300 dark:text-zinc-700" />
          <p className="text-sm">No summaries yet.</p>
          <p className="text-xs text-zinc-400">Everything you summarize is saved here, on this device only.</p>
        </div>
      )}

      <ul className="space-y-1.5">
        {filtered.map((h) => {
          const Meta = KIND_META[h.kind] || KIND_META.article;
          return (
            <li key={h.key} className="group card flex cursor-pointer items-center gap-3 p-2.5 transition hover:border-brand-300 dark:hover:border-brand-500/40" onClick={() => onOpen(h)}>
              <Favicon src={h.favIconUrl} kind={h.kind} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{h.title}</p>
                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-zinc-500">
                  <Meta.Icon className="size-3 shrink-0" />
                  {h.styleLabel || h.style} · {timeAgo(h.updatedAt)}
                  {h.chat?.length ? ` · ${Math.ceil(h.chat.length / 2)} Q&A` : ""}
                </p>
              </div>
              <button
                className="icon-btn opacity-0 group-hover:opacity-100"
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  remove(h.key);
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>

      {items.length > 0 && (
        <div className="flex justify-center gap-2 pt-2">
          <ExportMenu
            className="btn-ghost"
            label={query.trim() ? `Export ${filtered.length} results` : "Export all"}
            title="Export your summaries"
            onExport={(f) => exportEntries(filtered, f, `briefly-history-${new Date().toISOString().slice(0, 10)}`)}
          />
          <button
            className={`btn-ghost ${confirmClear ? "border-red-300 text-red-600 dark:border-red-500/40 dark:text-red-400" : ""}`}
            onClick={async () => {
              if (!confirmClear) return setConfirmClear(true);
              await clearHistory();
              setItems([]);
              setConfirmClear(false);
            }}
          >
            <Trash2 className="size-3.5" />
            {confirmClear ? "Click again to delete everything" : "Clear history"}
          </button>
        </div>
      )}
    </div>
  );
}

export function HistoryEntry({ entry, onSeek, onDeleted }) {
  return (
    <div className="space-y-3 p-3">
      <div className="card p-3">
        <div className="flex gap-3">
          <Favicon src={entry.favIconUrl} kind={entry.kind} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[13.5px] leading-snug font-semibold">{entry.title}</p>
            <p className="mt-1 truncate text-xs text-zinc-500">{entry.url}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <a href={entry.url} target="_blank" rel="noreferrer" className="btn-ghost">
            <ExternalLink className="size-3.5" /> Open page
          </a>
          <ExportMenu className="btn-ghost" label="Export" onExport={(f) => exportEntries([entry], f, baseNameFor(entry.title))} />
          <button
            className="btn-ghost"
            onClick={async () => {
              await deleteHistoryEntry(entry.key);
              onDeleted();
            }}
          >
            <Trash2 className="size-3.5" /> Delete
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-zinc-100 px-3.5 py-2 dark:border-zinc-800">
          <span className="text-xs font-semibold">{entry.styleLabel || entry.style}</span>
          <span className="text-[11px] text-zinc-400">{timeAgo(entry.updatedAt)}</span>
          <span className="ml-auto">
            <EngineBadge label={entry.label} />
          </span>
        </div>
        <PartialNotice stats={entry.stats} />
        <div className="px-3.5 py-3">
          <Markdown text={entry.summary} onSeek={entry.kind === "youtube" ? onSeek : undefined} />
        </div>
      </div>

      {entry.chat?.length > 0 && <ChatMessages chat={entry.chat} onSeek={entry.kind === "youtube" ? onSeek : undefined} />}
    </div>
  );
}
