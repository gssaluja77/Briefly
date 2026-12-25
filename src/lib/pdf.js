// Loaded lazily (dynamic import) only when a PDF is summarized.
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_PAGES = 300;
const MAX_CHARS = 450_000;

export async function extractPdfText(url) {
  const task = getDocument({ url, disableAutoFetch: true });
  const doc = await task.promise;
  try {
    let title = "";
    try {
      const meta = await doc.getMetadata();
      title = meta?.info?.Title || "";
    } catch {
      /* no metadata */
    }

    const pages = Math.min(doc.numPages, MAX_PAGES);
    const parts = [];
    let length = 0;
    let pagesRead = 0;
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : " ");
      }
      text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
      page.cleanup();
      if (text) {
        const part = `[Page ${i}]\n${text}`;
        // Stop at a page boundary, so "read pages 1-N" is exactly true.
        if (parts.length && length + part.length > MAX_CHARS) break;
        parts.push(part);
        length += part.length + 2;
      }
      pagesRead = i;
    }
    return {
      title,
      pages: doc.numPages,
      pagesRead,
      truncated: pagesRead < doc.numPages,
      text: parts.join("\n\n"),
    };
  } finally {
    task.destroy();
  }
}
