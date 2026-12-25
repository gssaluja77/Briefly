import { Clock, FileText, Globe, Lock, MessagesSquare, Newspaper, SquarePlay, TextSelect } from "lucide-react";
import { formatTime } from "../lib/extract";

export const KIND_META = {
  article: { label: "Article", Icon: Newspaper },
  youtube: { label: "Video", Icon: SquarePlay },
  pdf: { label: "PDF", Icon: FileText },
  discussion: { label: "Discussion", Icon: MessagesSquare },
  selection: { label: "Selection", Icon: TextSelect },
  restricted: { label: "Unavailable", Icon: Lock },
};

export function Favicon({ src, kind, className = "size-9" }) {
  const { Icon } = KIND_META[kind] || KIND_META.article;
  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800`}
    >
      {src && !src.startsWith("chrome") ? (
        <img src={src} alt="" className="size-5" onError={(e) => (e.currentTarget.style.display = "none")} />
      ) : (
        <Icon className="size-[18px] text-zinc-400" />
      )}
    </div>
  );
}

const TRANSCRIPT_LABEL = {
  captions: "captions",
  "auto-captions": "auto-captions",
  "transcript-panel": "transcript",
  none: "no transcript · AI watches the video",
};

function statsLine(kind, stats, transcriptSource) {
  if (!stats) return null;
  const parts = [];
  if (kind === "youtube") {
    if (stats.durationSeconds) parts.push(`${formatTime(stats.durationSeconds)} video`);
    if (transcriptSource) parts.push(TRANSCRIPT_LABEL[transcriptSource] || transcriptSource);
  } else if (kind === "discussion") {
    parts.push(`${stats.comments} comments loaded`);
  } else {
    if (stats.readMinutes) parts.push(`${stats.readMinutes} min read`);
    if (stats.words) parts.push(`${stats.words.toLocaleString()} words`);
    if (stats.pages) parts.push(`${stats.pages} pages`);
  }
  return parts.join(" · ");
}

export default function PageCard({ tab, source, session, sources, onSource }) {
  const kind = source === "content" ? tab.kind : source;
  const meta = KIND_META[kind] || KIND_META.article;
  const line = statsLine(kind, session?.stats, session?.transcriptSource);

  return (
    <div className="card animate-fade-in p-3">
      <div className="flex gap-3">
        <Favicon src={tab.favIconUrl} kind={tab.kind} />
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 text-[13.5px] font-semibold leading-snug" title={tab.title}>
            {session?.title || tab.title || "Untitled page"}
          </h1>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-1.5 py-0.5 font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              <meta.Icon className="size-3" />
              {meta.label}
            </span>
            {tab.hostname && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <Globe className="size-3 shrink-0" />
                <span className="truncate">{tab.hostname}</span>
              </span>
            )}
          </div>
          {line && (
            <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-zinc-500 dark:text-zinc-400">
              <Clock className="size-3" />
              {line}
            </div>
          )}
        </div>
      </div>

      {sources.length > 1 && (
        <div className="mt-3 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/80">
          {sources.map((s) => (
            <button
              key={s.id}
              onClick={() => onSource(s.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                source === s.id
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <s.Icon className="size-3.5" />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
