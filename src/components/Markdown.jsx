import { memo, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Play } from "lucide-react";

// Matches [4:05] and ranges like [4:05-4:20]. Some models (gpt-oss on Groq) write 【4:05】 instead.
const TIMESTAMP = /[[【]\s*(\d{1,2}(?::\d{2}){1,2})(?:\s*[-–—]\s*\d{1,2}(?::\d{2}){1,2})?\s*[\]】](?!\()/g;

const toSeconds = (ts) => ts.split(":").map(Number).reduce((acc, n) => acc * 60 + n, 0);

/** Turn [4:05] into a link the renderer can make clickable. */
export function linkTimestamps(markdown) {
  return markdown.replace(TIMESTAMP, (_m, ts) => `[${ts}](#t=${toSeconds(ts)})`);
}

function Markdown({ text, onSeek, streaming }) {
  const source = useMemo(() => (onSeek ? linkTimestamps(text) : text), [text, onSeek]);

  const components = useMemo(
    () => ({
      a({ href = "", children }) {
        const match = href.match(/^#t=(\d+)$/);
        if (match) {
          return (
            <button
              type="button"
              onClick={() => onSeek?.(Number(match[1]))}
              className="mx-0.5 inline-flex translate-y-[-1px] items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 align-middle font-mono text-[11px] font-semibold text-brand-700 no-underline ring-1 ring-brand-200 transition hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/30 dark:hover:bg-brand-500/25"
              title="Jump to this moment"
            >
              <Play className="size-2.5 fill-current" />
              {children}
            </button>
          );
        }
        return (
          <a href={href} target="_blank" rel="noreferrer noopener">
            {children}
          </a>
        );
      },
      table({ children }) {
        return (
          <div className="overflow-x-auto">
            <table>{children}</table>
          </div>
        );
      },
    }),
    [onSeek]
  );

  return (
    <div className={`summary-prose ${streaming ? "streaming-caret" : ""}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}

export default memo(Markdown);
