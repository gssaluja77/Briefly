import { Globe, Sparkles, Square, Wand2 } from "lucide-react";
import { LANGUAGES, STYLES } from "../lib/constants";

export function availableStyles(kind, customPresets = []) {
  return [
    ...STYLES.filter((s) => !s.only || s.only.includes(kind)),
    ...customPresets.map((p) => ({ id: p.id, label: p.label, hint: "Your preset", custom: true })),
  ];
}

const ACTION_LABEL = {
  youtube: "Summarize video",
  pdf: "Summarize PDF",
  discussion: "Summarize discussion",
  selection: "Summarize selection",
};

export default function Controls({ kind, style, onStyle, language, onLanguage, customPresets, busy, onSummarize, onStop, disabled }) {
  const styles = availableStyles(kind, customPresets);

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 px-0.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">Style</div>
        <div className="flex flex-wrap gap-1.5">
          {styles.map((s) => (
            <button
              key={s.id}
              onClick={() => onStyle(s.id)}
              title={s.hint}
              className={`chip ${style === s.id ? "chip-on" : "chip-off"}`}
            >
              {s.custom && <Wand2 className="size-3" />}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label className="relative flex h-10 shrink-0 items-center" title="Output language">
          <Globe className="pointer-events-none absolute left-2.5 size-3.5 text-zinc-400" />
          <select
            value={language}
            onChange={(e) => onLanguage(e.target.value)}
            className="h-10 max-w-[8.5rem] appearance-none rounded-xl border border-zinc-200 bg-white pr-3 pl-7 text-xs font-medium text-zinc-700 outline-none focus:border-brand-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.code === "auto" ? "Auto language" : l.label}
              </option>
            ))}
          </select>
        </label>

        {busy ? (
          <button key="stop" onClick={onStop} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-800 px-4 text-sm font-semibold text-white transition hover:bg-zinc-700 dark:bg-zinc-700 dark:hover:bg-zinc-600">
            <Square className="size-3.5 fill-current" />
            Stop
          </button>
        ) : (
          <button key="go" onClick={onSummarize} disabled={disabled} className="btn-primary h-10 flex-1">
            <Sparkles className="size-4" />
            {ACTION_LABEL[kind] || "Summarize page"}
          </button>
        )}
      </div>
    </div>
  );
}
