import { DEFAULT_BACKEND_URL, LIMITS, ON_DEVICE_LANGUAGES } from "./constants";
import { BrieflyError } from "./extract";
import { getInstallId } from "./storage";

const GROQ_MODEL = "openai/gpt-oss-120b";
const GEMINI_MODEL = "gemini-flash-latest";

function aiError(code, message, { retryable = true, hint } = {}) {
  const e = new BrieflyError(code, message, hint);
  e.retryable = retryable;
  return e;
}

function httpError(status, provider, detail) {
  if (status === 429)
    return aiError("rate-limit", `${provider} is rate-limited right now.`, {
      hint: "Free tiers allow a limited number of requests per minute. Wait a minute and try again.",
    });
  if (status === 401 || status === 403) return aiError("auth", `${provider} rejected the API key.`, { hint: "Check the key in Settings." });
  if (status === 413) return aiError("too-long", "This content is too long for the AI.", { hint: "Try selecting part of the page instead." });
  return aiError("provider", `${provider} failed to respond (${status}).`, { hint: detail?.slice(0, 200) });
}

async function errorBody(res) {
  try {
    const body = await res.json();
    return { message: body?.error?.message || JSON.stringify(body).slice(0, 300), code: body?.error?.code };
  } catch {
    return { message: "", code: null };
  }
}

async function errorDetail(res) {
  return (await errorBody(res)).message;
}

async function safeFetch(url, init, provider) {
  try {
    return await fetch(url, init);
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    throw aiError("network", `Couldn't reach ${provider}.`, { hint: "Check your internet connection." });
  }
}

/** Parse a Server-Sent-Events response into { event, data } objects. */
async function* readSSE(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop();
    for (const raw of events) {
      let event = "message";
      const data = [];
      for (const line of raw.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
      }
      if (data.length) yield { event, data: data.join("\n") };
    }
  }
}

// ---------------------------------------------------------------------------
// Chrome built-in AI (Gemini Nano, on device)
// ---------------------------------------------------------------------------
const onDeviceOptions = (outLang) => ({
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: [outLang] }],
});

/** "unsupported" | "unavailable" | "downloadable" | "downloading" | "available" */
export async function onDeviceStatus() {
  if (typeof LanguageModel === "undefined") return "unsupported";
  try {
    return await LanguageModel.availability(onDeviceOptions("en"));
  } catch {
    return "unavailable";
  }
}

/** Must be called from a click handler (Chrome requires a user gesture to download the model). */
export async function downloadOnDeviceModel(onProgress, signal) {
  const session = await LanguageModel.create({
    ...onDeviceOptions("en"),
    signal,
    monitor(m) {
      m.addEventListener("downloadprogress", (e) => onProgress?.(e.loaded));
    },
  });
  session.destroy();
}

async function runOnDevice({ messages, language, signal, onText }) {
  const outLang = language && language !== "auto" ? language : "en";
  const initialPrompts = messages.slice(0, -1);
  const last = messages[messages.length - 1];

  let session;
  try {
    session = await LanguageModel.create({ ...onDeviceOptions(outLang), initialPrompts, signal });
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    throw aiError("ondevice", "The on-device model couldn't handle this content.", { hint: String(e?.message || e) });
  }

  try {
    const contextWindow = session.contextWindow ?? session.inputQuota;
    const used = session.contextUsage ?? session.inputUsage ?? 0;
    const needed = (await (session.measureContextUsage ?? session.measureInputUsage)?.call(session, last.content)) ?? last.content.length / 3;
    if (contextWindow && used + needed > contextWindow * 0.9) {
      throw aiError("too-long", "This content is too long for the on-device model.", {
        hint: 'Switch the AI engine to "Auto" or "Cloud" in Settings for long pages.',
      });
    }
    for await (const chunk of session.promptStreaming(last.content, { signal })) onText(chunk);
  } catch (e) {
    if (e?.name === "AbortError" || e instanceof BrieflyError) throw e;
    if (e?.name === "QuotaExceededError")
      throw aiError("too-long", "This content is too long for the on-device model.");
    throw aiError("ondevice", "The on-device model failed.", { hint: String(e?.message || e) });
  } finally {
    session.destroy();
  }
}

// ---------------------------------------------------------------------------
// Cloud: your own keys (direct) and the Briefly backend
// ---------------------------------------------------------------------------
async function runGroq({ messages, key, signal, onText }) {
  const res = await safeFetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: GROQ_MODEL, messages, stream: true, reasoning_effort: "low" }),
      signal,
    },
    "Groq"
  );
  if (!res.ok) throw httpError(res.status, "Groq", await errorDetail(res));
  for await (const { data } of readSSE(res)) {
    if (data === "[DONE]") break;
    try {
      const text = JSON.parse(data).choices?.[0]?.delta?.content;
      if (text) onText(text);
    } catch {
      /* ignore keep-alive lines */
    }
  }
}

export function toGemini(messages, youtubeUrl) {
  const systemParts = [];
  const contents = [];
  for (const m of messages) {
    if (m.role === "system") systemParts.push({ text: m.content });
    else contents.push({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] });
  }
  if (youtubeUrl) contents.find((c) => c.role === "user")?.parts.unshift({ file_data: { file_uri: youtubeUrl } });
  return { contents, ...(systemParts.length ? { systemInstruction: { parts: systemParts } } : {}) };
}

async function runGemini({ messages, youtubeUrl, key, signal, onText }) {
  const res = await safeFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(toGemini(messages, youtubeUrl)),
      signal,
    },
    "Gemini"
  );
  if (!res.ok) throw httpError(res.status, "Gemini", await errorDetail(res));
  for await (const { data } of readSSE(res)) {
    try {
      for (const part of JSON.parse(data).candidates?.[0]?.content?.parts || []) {
        if (part.text && !part.thought) onText(part.text);
      }
    } catch {
      /* ignore */
    }
  }
}

async function runBackend({ messages, youtubeUrl, backendUrl, signal, onText, onMeta }) {
  const res = await safeFetch(
    `${backendUrl.replace(/\/+$/, "")}/api/v2/generate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Briefly-Install": await getInstallId() },
      body: JSON.stringify({ messages, youtube_url: youtubeUrl || undefined }),
      signal,
    },
    "the Briefly server"
  );
  if (!res.ok) {
    const { message: detail, code } = await errorBody(res);
    if (code === "daily_limit")
      throw aiError("daily-limit", detail, {
        retryable: false,
        hint: "To keep going today, add your own free Groq or Gemini key in Settings, or download the on-device AI.",
      });
    const err = httpError(res.status, "Briefly server", detail);
    if (detail) err.message = detail; // the server already sends a friendly message
    throw err;
  }
  for await (const { event, data } of readSSE(res)) {
    if (event === "meta") onMeta?.(JSON.parse(data));
    else if (event === "error") throw aiError("provider", JSON.parse(data).message, { retryable: false });
    else if (event === "done") return;
    else {
      const { t } = JSON.parse(data);
      if (t) onText(t);
    }
  }
}

// ---------------------------------------------------------------------------
// Router with fallback
// ---------------------------------------------------------------------------
const PROVIDER_LABELS = { groq: "Groq", gemini: "Gemini", openrouter: "OpenRouter" };

/**
 * Stream a completion, trying engines in order until one works.
 * Returns { engine, label } describing the engine that answered.
 */
export async function generate({ messages, youtubeUrl, settings, onDevice, signal, onText }) {
  const chars = messages.reduce((n, m) => n + m.content.length, 0);
  const language = settings.language;
  const attempts = [];

  const onDeviceUsable =
    !youtubeUrl &&
    onDevice === "available" &&
    (language === "auto" || ON_DEVICE_LANGUAGES.includes(language));

  if (settings.engine === "ondevice") {
    if (youtubeUrl)
      throw aiError("ondevice", "This video has no transcript, so it needs the cloud AI.", {
        retryable: false,
        hint: 'Switch the AI engine to "Auto" in Settings.',
      });
    if (onDevice !== "available")
      throw aiError("ondevice", "Chrome's on-device AI isn't ready on this device.", {
        retryable: false,
        hint: "Open Settings to check its status or download the model.",
      });
    if (!onDeviceUsable)
      throw aiError("ondevice", "The on-device AI can only write in English, Spanish, Japanese, German or French.", {
        retryable: false,
      });
  }

  if (settings.engine !== "cloud" && onDeviceUsable) {
    attempts.push({ engine: "ondevice", label: "On-device · Gemini Nano", run: (o) => runOnDevice({ ...o, language }) });
  }
  if (settings.engine !== "ondevice") {
    if (settings.groqKey && !youtubeUrl && chars <= LIMITS.groq) {
      attempts.push({ engine: "groq", label: "Groq · your key", run: (o) => runGroq({ ...o, key: settings.groqKey }) });
    }
    if (settings.geminiKey) {
      attempts.push({ engine: "gemini", label: "Gemini · your key", run: (o) => runGemini({ ...o, key: settings.geminiKey }) });
    }
    attempts.push({
      engine: "backend",
      label: "Briefly cloud",
      run: (o) => runBackend({ ...o, backendUrl: settings.backendUrl || DEFAULT_BACKEND_URL }),
    });
  }

  let lastError = null;
  for (const attempt of attempts) {
    let emitted = false;
    let label = attempt.label;
    try {
      await attempt.run({
        messages,
        youtubeUrl,
        signal,
        onText: (t) => {
          emitted = true;
          onText(t);
        },
        onMeta: (meta) => {
          label = `${PROVIDER_LABELS[meta.provider] || meta.provider} · Briefly cloud`;
        },
      });
      return { engine: attempt.engine, label };
    } catch (e) {
      if (e?.name === "AbortError" || signal?.aborted) throw e;
      const err = e instanceof BrieflyError ? e : aiError("provider", String(e?.message || e), { retryable: true });
      if (emitted || err.retryable === false) throw err;
      lastError = err;
    }
  }
  throw lastError || aiError("provider", "No AI engine is available.", { retryable: false });
}
