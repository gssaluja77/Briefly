import { LIMITS, languageName } from "./constants";

const FORMAT_RULES = `Respond only with the requested output itself: no greetings, no preamble such as "Here is a summary", and no closing remarks.
Formatting:
- Use clean Markdown.
- **Bold** key terms, names, numbers and the most important takeaway so the text is easy to scan.
- Use ### headers only when the output has distinct sections.
- Keep bullet lists tidy; nest only where it helps.
- Never invent facts that are not in the content.`;

const STYLE_PROMPTS = {
  concise: "Write a polished, concise summary in exactly one paragraph (under 100 words). Bold the single most important takeaway.",
  balanced:
    "Write a balanced, high-level summary of 200–300 words in 2–3 short paragraphs. Bold the most significant facts or themes. It should be more informative than a snippet but quicker to read than a full report.",
  detailed:
    "Write a comprehensive, well-structured summary of 500–700 words. Organize it with ### headers for the different themes and bold the key concepts.",
  bullets:
    "Summarize in a structured note-taking style: bold category headers with concise bullet points and sub-bullets for supporting details.",
  chapters:
    "Break the video into its natural chapters, in order. For each chapter write a line `### [timestamp] Chapter title` followed by 1–3 bullets on what is covered. Start with a one-sentence **TL;DW** before the first chapter.",
  takeaways:
    "List the 5–8 most important takeaways as a numbered list. Each item: a short **bold headline** followed by one sentence of explanation.",
  actions:
    "Extract the concrete, actionable steps a reader could take, as a Markdown checklist (`- [ ] ...`), grouped under ### headers if there are distinct areas. If the content contains no actionable advice, say so in one sentence and give a 2-sentence summary instead.",
  eli5:
    "Explain the content as if to a curious 10-year-old: simple words, short sentences, a helpful everyday analogy, and no jargon (or explain any jargon you must use). Keep it under 200 words.",
  proscons:
    "Present the content's main arguments as ### Pros and ### Cons bullet lists (or ### Strengths / ### Weaknesses if more fitting), then finish with a short ### Verdict paragraph.",
};

const KIND_INTRO = {
  article: "The content is the main text of a web page.",
  pdf: "The content is the text of a PDF document; [Page N] markers show page boundaries.",
  selection: "The content is a passage of text the user selected on a web page.",
  discussion:
    "The content is an online discussion thread (an original post followed by comments, indented by reply depth, with scores where available). Focus on the main viewpoints, points of agreement and disagreement, the most insightful or upvoted contributions and the overall sentiment, instead of summarizing each comment.",
  youtube:
    "The content is the transcript of a YouTube video. Each line starts with a [m:ss] or [h:mm:ss] timestamp. When you refer to a specific moment or section, cite its timestamp in square brackets exactly as written in the transcript, e.g. [4:05], so the user can jump to it.",
  youtubeVideo:
    "The attached YouTube video has no transcript, so watch/listen to it directly. When you refer to a specific moment or section, cite its timestamp in square brackets, e.g. [4:05], so the user can jump to it.",
};

function languageRule(language) {
  return language && language !== "auto"
    ? `Write the entire response in ${languageName(language)}.`
    : "Write the response in the same language as the content.";
}

/** Keep the beginning and the end of very long content. */
export function truncate(text, max) {
  if (text.length <= max) return { text, truncated: false };
  const head = Math.floor(max * 0.8);
  const tail = max - head;
  return {
    text: `${text.slice(0, head)}\n\n[… ${(text.length - max).toLocaleString()} characters omitted …]\n\n${text.slice(-tail)}`,
    truncated: true,
  };
}

function contentBlock(content, maxChars) {
  const header = [
    `Title: ${content.title || "Untitled"}`,
    content.siteName && `Source: ${content.siteName}`,
    content.url && `URL: ${content.url}`,
    content.byline && `Author: ${content.byline}`,
    content.stats?.truncated &&
      `Note: only pages 1-${content.stats.pagesRead} of ${content.stats.pages} are included below. Do not guess what happens in the missing pages or present this as covering the whole document.`,
  ]
    .filter(Boolean)
    .join("\n");

  if (content.youtubeUrl) {
    const desc = content.description ? `\n\nVideo description:\n${content.description.slice(0, 3000)}` : "";
    return `${header}${desc}`;
  }

  let body = content.text;
  if (content.kind === "youtube" && content.description) {
    body = `Video description:\n${content.description.slice(0, 3000)}\n\nTranscript:\n${content.text}`;
  }
  const { text } = truncate(body, maxChars);
  return `${header}\n\n<content>\n${text}\n</content>`;
}

function kindIntro(content) {
  if (content.kind === "youtube" && content.youtubeUrl) return KIND_INTRO.youtubeVideo;
  return KIND_INTRO[content.kind] || KIND_INTRO.article;
}

export function styleInstruction(styleId, customPresets = []) {
  const custom = customPresets.find((p) => p.id === styleId);
  if (custom) return custom.instruction;
  return STYLE_PROMPTS[styleId] || STYLE_PROMPTS.concise;
}

/** Messages for a summary. */
export function buildSummaryMessages({ content, style, language, customPresets, maxChars = LIMITS.cloud }) {
  const system = [
    "You are Briefly, an expert at summarizing content clearly and accurately.",
    kindIntro(content),
    FORMAT_RULES,
    languageRule(language),
  ].join("\n\n");

  const user = `Task: ${styleInstruction(style, customPresets)}\n\n${contentBlock(content, maxChars)}`;
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/** Messages for a follow-up question about the same content. */
export function buildChatMessages({ content, summary, chat, language, maxChars = LIMITS.pageChat }) {
  const system = [
    "You are Briefly, a helpful assistant that answers questions about the content below.",
    kindIntro(content),
    "Answer using the content first. If the answer is not in the content, say so clearly, then you may add general knowledge, labelled as such. Match the length to the question: a sentence or two for simple questions, a fuller answer when asked to explain or compare. If the user asks for a specific length, follow it. Use Markdown and bold key facts.",
    languageRule(language),
    contentBlock(content, maxChars),
  ].join("\n\n");

  const messages = [{ role: "system", content: system }];
  if (summary) {
    messages.push({ role: "user", content: "Summarize this for me." });
    messages.push({ role: "assistant", content: summary });
  }
  // Keep the last 10 exchanges.
  for (const m of chat.slice(-20)) {
    if (m.content) messages.push({ role: m.role, content: m.content });
  }
  return messages;
}
