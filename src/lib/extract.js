import { extractDiscussionInPage, ytExtractInPage, ytSeekInPage } from "./inject";

export class BrieflyError extends Error {
  constructor(code, message, hint) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

const RESTRICTED_PROTOCOLS = ["chrome:", "chrome-extension:", "edge:", "about:", "view-source:", "devtools:", "chrome-untrusted:"];
const RESTRICTED_HOSTS = ["chromewebstore.google.com", "chrome.google.com"];

export function youTubeId(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    if (u.pathname === "/watch") return u.searchParams.get("v");
    return (u.pathname.match(/^\/shorts\/([\w-]{6,})/) || [])[1] || null;
  } catch {
    return null;
  }
}

/** Classify a tab from its URL alone (cheap, no injection). */
export function describeTab(tab) {
  const base = {
    id: tab?.id,
    windowId: tab?.windowId,
    url: tab?.url || "",
    title: tab?.title || "",
    favIconUrl: tab?.favIconUrl || "",
    hostname: "",
    kind: "article",
    pageKey: "",
    discussion: false,
    restricted: null,
  };
  if (!tab?.url) return { ...base, kind: "restricted", restricted: "Open a web page to summarize it." };

  let u;
  try {
    u = new URL(tab.url);
  } catch {
    return { ...base, kind: "restricted", restricted: "This tab has no web page." };
  }
  base.hostname = u.hostname.replace(/^www\./, "");

  if (RESTRICTED_PROTOCOLS.includes(u.protocol) || RESTRICTED_HOSTS.includes(u.hostname)) {
    return {
      ...base,
      kind: "restricted",
      pageKey: tab.url,
      restricted: "Chrome doesn't allow extensions to read this page.",
    };
  }

  const vid = youTubeId(tab.url);
  if (vid) return { ...base, kind: "youtube", pageKey: `yt:${vid}`, discussion: true };

  const isPdf = /\.pdf$/i.test(u.pathname);
  const isReddit = /(^|\.)reddit\.com$/.test(u.hostname) && /\/comments\//.test(u.pathname);
  const isHN = u.hostname === "news.ycombinator.com" && u.pathname === "/item";
  u.hash = "";
  return {
    ...base,
    kind: isPdf ? "pdf" : "article",
    pageKey: u.toString(),
    discussion: isReddit || isHN,
  };
}

const countWords = (text) => (text.match(/\S+/g) || []).length;
const readMinutes = (words) => Math.max(1, Math.round(words / 230));

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

async function run(tabId, options) {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, ...options });
    return res?.result;
  } catch (e) {
    const msg = String(e?.message || e);
    if (/file:\/\/|Cannot access contents of url "file/i.test(msg)) {
      throw new BrieflyError(
        "file-access",
        "Briefly can't read local files yet.",
        'Open chrome://extensions, click "Details" on Briefly and turn on "Allow access to file URLs".'
      );
    }
    if (/Cannot access|cannot be scripted|extensions gallery/i.test(msg)) {
      throw new BrieflyError("restricted", "Chrome doesn't allow extensions to read this page.");
    }
    if (/No tab with id|Frame with ID 0 was removed/i.test(msg)) {
      throw new BrieflyError("tab-gone", "The page changed while reading it.", "Try again.");
    }
    throw new BrieflyError("inject", "Couldn't read this page.", msg);
  }
}

// ---------------------------------------------------------------------------
// Extractors
// ---------------------------------------------------------------------------
async function extractArticle(tab) {
  await run(tab.id, { files: ["vendor/Readability.js", "extractor.js"] });
  const page = await run(tab.id, { func: () => window.__brieflyExtract?.() });
  if (!page) throw new BrieflyError("no-content", "Couldn't read this page.");

  if (page.contentType === "application/pdf") return extractPdf(tab);

  const words = countWords(page.text);
  if (words < 40) {
    throw new BrieflyError(
      "no-content",
      "There isn't enough text on this page to summarize.",
      "If the page is still loading, wait a moment and try again."
    );
  }
  return {
    kind: "article",
    title: page.title || tab.title,
    url: page.url,
    siteName: page.siteName,
    byline: page.byline,
    lang: page.lang,
    text: page.text,
    stats: { words, readMinutes: readMinutes(words) },
  };
}

async function extractPdf(tab) {
  const { extractPdfText } = await import("./pdf.js");
  let pdf;
  try {
    pdf = await extractPdfText(tab.url);
  } catch (e) {
    if (tab.url.startsWith("file:")) {
      throw new BrieflyError(
        "file-access",
        "Briefly can't read local PDF files yet.",
        'Open chrome://extensions, click "Details" on Briefly and turn on "Allow access to file URLs".'
      );
    }
    throw new BrieflyError("pdf", "Couldn't read this PDF.", String(e?.message || e));
  }
  const words = countWords(pdf.text);
  if (words < 20) {
    throw new BrieflyError("no-content", "This PDF has no selectable text.", "Scanned PDFs (images) can't be read yet.");
  }
  return {
    kind: "pdf",
    title: pdf.title || tab.title,
    url: tab.url,
    siteName: new URL(tab.url).hostname || "PDF",
    text: pdf.text,
    stats: { words, readMinutes: readMinutes(words), pages: pdf.pages, pagesRead: pdf.pagesRead, truncated: pdf.truncated },
  };
}

function transcriptToText(segments) {
  // Merge captions into ~30 second blocks so timestamps stay useful but tokens stay low.
  const blocks = [];
  let current = null;
  for (const seg of segments) {
    if (!current || seg.start - current.start >= 30) {
      current = { start: seg.start, parts: [] };
      blocks.push(current);
    }
    current.parts.push(seg.text);
  }
  return blocks.map((b) => `[${formatTime(b.start)}] ${b.parts.join(" ")}`).join("\n");
}

async function extractYouTube(tab, language) {
  const info = await run(tab.id, {
    world: "MAIN",
    func: ytExtractInPage,
    args: [language && language !== "auto" ? language : null],
  });
  if (!info?.videoId) throw new BrieflyError("no-content", "Couldn't find the video on this page.", "Reload the page and try again.");

  const base = {
    kind: "youtube",
    title: info.title,
    url: `https://www.youtube.com/watch?v=${info.videoId}`,
    siteName: info.channel ? `YouTube · ${info.channel}` : "YouTube",
    channel: info.channel,
    videoId: info.videoId,
    description: info.description,
  };

  if (info.segments?.length) {
    const text = transcriptToText(info.segments);
    return {
      ...base,
      text,
      transcriptSource: info.transcriptSource,
      stats: { durationSeconds: info.lengthSeconds, words: countWords(text) },
    };
  }

  // No transcript: let Gemini watch the video itself (cloud only).
  return {
    ...base,
    text: "",
    youtubeUrl: base.url,
    transcriptSource: "none",
    stats: { durationSeconds: info.lengthSeconds },
  };
}

async function extractDiscussion(tab) {
  const d = await run(tab.id, { func: extractDiscussionInPage });
  if (!d?.comments?.length) {
    throw new BrieflyError(
      "no-content",
      "No comments are loaded on this page yet.",
      tab.kind === "youtube" ? "Scroll down to the comments so YouTube loads them, then try again." : undefined
    );
  }
  const lines = d.comments.map((c) => {
    const indent = "  ".repeat(Math.min(c.depth, 6));
    const score = c.score ? ` (${c.score})` : "";
    return `${indent}- ${c.author || "anon"}${score}: ${c.text.replace(/\n+/g, " ")}`;
  });
  const text = (d.post ? `ORIGINAL POST:\n${d.post}\n\n` : "") + `COMMENTS (${d.comments.length}):\n${lines.join("\n")}`;
  return {
    kind: "discussion",
    title: d.title || tab.title,
    url: tab.url,
    siteName: tab.hostname,
    text,
    stats: { comments: d.comments.length, words: countWords(text) },
  };
}

/**
 * Read the content for a tab.
 * @param source "content" | "discussion"
 */
export async function extractContent(tab, source, { language } = {}) {
  if (tab.restricted) throw new BrieflyError("restricted", tab.restricted);
  if (source === "discussion") return extractDiscussion(tab);
  if (tab.kind === "youtube") return extractYouTube(tab, language);
  if (tab.kind === "pdf") return extractPdf(tab);
  return extractArticle(tab);
}

export function selectionContent(tab, text) {
  const words = countWords(text);
  return {
    kind: "selection",
    title: tab.title,
    url: tab.url,
    siteName: tab.hostname,
    text,
    stats: { words, readMinutes: readMinutes(words) },
  };
}

export async function seekVideo(tabId, seconds) {
  await run(tabId, { world: "MAIN", func: ytSeekInPage, args: [seconds] });
}
