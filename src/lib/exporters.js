// Export one or many summaries as Markdown, JSON, CSV or an Excel spreadsheet (.xlsx).

export const EXPORT_FORMATS = [
  { id: "md", label: "Markdown", ext: "md" },
  { id: "xlsx", label: "Excel spreadsheet", ext: "xlsx" },
  { id: "csv", label: "CSV", ext: "csv" },
  { id: "json", label: "JSON", ext: "json" },
];

const KIND_LABELS = { article: "Article", youtube: "YouTube video", pdf: "PDF", discussion: "Discussion", selection: "Selection" };

/** Pair up chat messages as [{ question, answer }]. */
function qaPairs(chat = []) {
  const pairs = [];
  for (const m of chat) {
    if (m.role === "user") pairs.push({ question: m.content, answer: "" });
    else if (pairs.length && !pairs[pairs.length - 1].answer) pairs[pairs.length - 1].answer = m.content;
  }
  return pairs;
}

/** A flat, format-independent view of a summary entry. */
function toRecord(entry) {
  return {
    title: entry.title || "",
    url: entry.url || "",
    type: KIND_LABELS[entry.source === "selection" ? "selection" : entry.kind] || entry.kind || "",
    style: entry.styleLabel || entry.style || "",
    engine: entry.label || "",
    date: entry.updatedAt ? new Date(entry.updatedAt) : new Date(),
    summary: entry.summary || "",
    qa: qaPairs(entry.chat),
  };
}

export function entryToMarkdown(entry) {
  const r = toRecord(entry);
  const qa = r.qa.map((p) => `**Q:** ${p.question}\n\n${p.answer}`).join("\n\n");
  return `# ${r.title}\n\nSource: ${r.url}\n\n## Summary (${r.style})\n\n${r.summary}\n${qa ? `\n## Q&A\n\n${qa}\n` : ""}`;
}

function toJson(records) {
  const out = records.map((r) => ({ ...r, date: r.date.toISOString() }));
  return JSON.stringify(out.length === 1 ? out[0] : out, null, 2);
}

// Spreadsheet apps run cells that start with these as formulas; prefix them so a page title can't.
function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+@\t\r]/.test(s) || /^-[^\s]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const COLUMNS = ["Title", "URL", "Type", "Style", "AI engine", "Date", "Summary", "Q&A"];

function toCsv(records) {
  const rows = records.map((r) => [
    r.title,
    r.url,
    r.type,
    r.style,
    r.engine,
    r.date.toISOString(),
    r.summary,
    r.qa.map((p) => `Q: ${p.question}\nA: ${p.answer}`).join("\n\n"),
  ]);
  // The BOM makes Excel open the file as UTF-8, so non-English text displays correctly.
  return "﻿" + [COLUMNS, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

// Excel cells hold at most 32,767 characters.
const fit = (s) => (s.length > 32000 ? `${s.slice(0, 32000)}…` : s);

async function toXlsx(records) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const header = (labels) => labels.map((value) => ({ value, fontWeight: "bold", backgroundColor: "#EEF0FF" }));
  const text = (value, extra) => ({ value: fit(value), type: String, alignVertical: "top", ...extra });

  const summaries = [
    header(COLUMNS.slice(0, 7)),
    ...records.map((r) => [
      text(r.title, { wrap: true }),
      text(r.url),
      text(r.type),
      text(r.style),
      text(r.engine),
      { value: r.date, type: Date, format: "yyyy-mm-dd hh:mm", alignVertical: "top" },
      text(r.summary, { wrap: true }),
    ]),
  ];
  const sheets = [
    {
      sheet: "Summaries",
      data: summaries,
      columns: [{ width: 36 }, { width: 40 }, { width: 14 }, { width: 14 }, { width: 22 }, { width: 17 }, { width: 90 }],
      stickyRowsCount: 1,
    },
  ];

  const qaRows = records.flatMap((r) => r.qa.map((p) => [text(r.title, { wrap: true }), text(p.question, { wrap: true }), text(p.answer, { wrap: true })]));
  if (qaRows.length) {
    sheets.push({
      sheet: "Q&A",
      data: [header(["Title", "Question", "Answer"]), ...qaRows],
      columns: [{ width: 36 }, { width: 40 }, { width: 90 }],
      stickyRowsCount: 1,
    });
  }
  return writeExcelFile(sheets).toBlob();
}

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const baseNameFor = (title) => (title || "briefly").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "briefly";

/** Download `entries` (one or many history-style entries) in the chosen format. */
export async function exportEntries(entries, formatId, baseName) {
  const format = EXPORT_FORMATS.find((f) => f.id === formatId) || EXPORT_FORMATS[0];
  const records = entries.map(toRecord);
  const filename = `${baseName}.${format.ext}`;

  if (format.id === "md") {
    return download(filename, new Blob([entries.map(entryToMarkdown).join("\n\n---\n\n")], { type: "text/markdown" }));
  }
  if (format.id === "json") return download(filename, new Blob([toJson(records)], { type: "application/json" }));
  if (format.id === "csv") return download(filename, new Blob([toCsv(records)], { type: "text/csv;charset=utf-8" }));
  return download(filename, await toXlsx(records));
}
