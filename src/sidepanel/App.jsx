import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, MessagesSquare, MousePointerClick, Newspaper, SquarePlay, TextSelect } from "lucide-react";

import Header, { Logo } from "../components/Header";
import PageCard from "../components/PageCard";
import Controls, { availableStyles } from "../components/Controls";
import ResultCard, { ErrorCard } from "../components/ResultCard";
import { ChatInput, ChatMessages } from "../components/Chat";
import { HistoryEntry, HistoryList } from "../components/HistoryView";
import SettingsView from "../components/SettingsView";

import { generate, onDeviceStatus } from "../lib/ai";
import { BrieflyError, extractContent, seekVideo, selectionContent, youTubeId } from "../lib/extract";
import { useActiveTab, useSpeech, useTheme } from "../lib/hooks";
import { baseNameFor, exportEntries } from "../lib/exporters";
import { buildChatMessages, buildSummaryMessages } from "../lib/prompts";
import { getHistoryEntry, loadSettings, saveHistoryEntry, saveSettings } from "../lib/storage";

const toError = (e) =>
  e instanceof BrieflyError
    ? { code: e.code, message: e.message, hint: e.hint }
    : { code: "unknown", message: "Something went wrong.", hint: String(e?.message || e) };

function sourcesFor(tab, source) {
  const list = [];
  if (tab.discussion || source === "selection") {
    list.push(
      tab.kind === "youtube"
        ? { id: "content", label: "Video", Icon: SquarePlay }
        : { id: "content", label: "Page", Icon: Newspaper }
    );
    if (tab.discussion) list.push({ id: "discussion", label: tab.kind === "youtube" ? "Comments" : "Discussion", Icon: MessagesSquare });
    if (source === "selection") list.push({ id: "selection", label: "Selection", Icon: TextSelect });
  }
  return list;
}

function EmptyState({ tab }) {
  // Chrome may leave a suggested shortcut unassigned, and users can change it, so show the real one.
  const [shortcut, setShortcut] = useState("");
  useEffect(() => {
    chrome.commands.getAll().then((all) => setShortcut(all.find((c) => c.name === "summarize-page")?.shortcut || ""));
  }, []);

  const tips = [
    { Icon: SquarePlay, text: "On YouTube, get timestamped summaries. Click a timestamp to jump there." },
    { Icon: MousePointerClick, text: "Select text, right-click and choose “Summarize with Briefly”." },
    {
      Icon: Keyboard,
      text: shortcut
        ? `Press ${shortcut} to summarize the current page instantly.`
        : "Set a keyboard shortcut in Settings to summarize pages instantly.",
    },
  ];
  return (
    <div className="animate-fade-in px-2 pt-4 pb-2 text-center">
      <Logo className="mx-auto size-14" />
      <p className="mt-3 text-sm font-semibold">
        {tab.kind === "youtube" ? "Skip the video, keep the insights" : "Read less, understand more"}
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Pick a style above and hit Summarize. Then ask follow-up questions.</p>
      <ul className="mt-5 space-y-2 text-left">
        {tips.map(({ Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 rounded-xl bg-white/60 p-2.5 text-xs text-zinc-600 ring-1 ring-zinc-200/70 dark:bg-zinc-900/50 dark:text-zinc-400 dark:ring-zinc-800">
            <Icon className="mt-px size-3.5 shrink-0 text-brand-500" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function App() {
  const tab = useActiveTab();
  const [settings, setSettings] = useState(null);
  const [view, setView] = useState({ name: "main" });
  const [source, setSource] = useState("content");
  const [style, setStyle] = useState(null);
  const [onDevice, setOnDevice] = useState("unsupported");
  const [sessions, setSessions] = useState({});
  const [pendingTask, setPendingTask] = useState(null);

  const controllers = useRef({});
  const contents = useRef({}); // sessionKey -> extracted content (kept out of React state; can be large)
  const scrollRef = useRef(null);
  const { speakingId, speak, stop: stopSpeaking } = useSpeech();

  useTheme(settings?.theme || "system");

  // ---- bootstrap ----------------------------------------------------------
  // If the on-device model is still downloading (possibly in Chrome's background), keep checking so it
  // switches on by itself once ready, without reopening the panel.
  useEffect(() => {
    if (onDevice !== "downloadable" && onDevice !== "downloading") return;
    const id = setInterval(() => onDeviceStatus().then(setOnDevice), 15_000);
    return () => clearInterval(id);
  }, [onDevice]);

  useEffect(() => {
    loadSettings().then((s) => {
      setSettings(s);
      setStyle(s.defaultStyle);
    });
    onDeviceStatus().then(setOnDevice);

    const takeTask = (task) => {
      if (task && Date.now() - task.ts < 60_000) setPendingTask(task);
    };
    chrome.storage.session.get("pendingTask").then(({ pendingTask }) => takeTask(pendingTask));
    const onChanged = (changes, area) => {
      if (area === "session" && changes.pendingTask?.newValue) takeTask(changes.pendingTask.newValue);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  const updateSettings = useCallback((next) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  // ---- per page / source sessions ----------------------------------------
  const pageKey = tab?.pageKey || "";
  const sessionKey = `${pageKey}::${source}`;
  const session = sessions[sessionKey] || { status: "idle" };

  const patch = useCallback((key, value) => {
    setSessions((all) => {
      const prev = all[key] || { status: "idle" };
      return { ...all, [key]: { ...prev, ...(typeof value === "function" ? value(prev) : value) } };
    });
  }, []);

  // When the page changes, fall back to a source that page supports.
  useEffect(() => {
    if (!tab) return;
    setSource((s) => (s === "discussion" && !tab.discussion ? "content" : s === "selection" ? "content" : s));
    stopSpeaking();
  }, [pageKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Show the saved summary for this page, if there is one.
  useEffect(() => {
    if (!pageKey || sessions[sessionKey]) return;
    getHistoryEntry(sessionKey).then((entry) => {
      if (!entry) return;
      setSessions((all) =>
        all[sessionKey]
          ? all
          : {
              ...all,
              [sessionKey]: {
                status: "done",
                summary: entry.summary,
                chat: entry.chat || [],
                label: entry.label,
                style: entry.style,
                styleLabel: entry.styleLabel,
                stats: entry.stats,
                title: entry.title,
                transcriptSource: entry.transcriptSource,
                fromHistory: true,
                updatedAt: entry.updatedAt,
              },
            }
      );
    });
  }, [sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const kind = source === "content" ? tab?.kind : source;
  const styles = availableStyles(kind, settings?.customPresets);
  const activeStyle = styles.some((s) => s.id === style) ? style : styles[0]?.id || "concise";
  const styleLabelOf = (id) => styles.find((s) => s.id === id)?.label || availableStyles("youtube", settings?.customPresets).find((s) => s.id === id)?.label || id;

  const persist = useCallback(
    (key, { content, summary, chat, label, style: st, src, transcriptSource }) => {
      saveHistoryEntry({
        key,
        url: content?.url || tab?.url,
        title: content?.title || tab?.title,
        kind: content?.kind || tab?.kind,
        source: src,
        favIconUrl: tab?.favIconUrl,
        style: st,
        styleLabel: styleLabelOf(st),
        summary,
        chat,
        label,
        stats: content?.stats,
        transcriptSource,
      });
    },
    [tab] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ---- summarize ----------------------------------------------------------
  const summarize = useCallback(
    async ({ src = source, content: given, styleId = activeStyle } = {}) => {
      if (!tab || !settings) return;
      const key = `${tab.pageKey}::${src}`;
      // A style picked for another kind of content (e.g. "Chapters" for videos) may not apply here.
      const allowed = availableStyles(src === "content" ? tab.kind : src, settings.customPresets);
      if (!allowed.some((s) => s.id === styleId)) {
        styleId = allowed.some((s) => s.id === settings.defaultStyle) ? settings.defaultStyle : "concise";
      }
      controllers.current[key]?.abort();
      const ctl = new AbortController();
      controllers.current[key] = ctl;
      stopSpeaking();

      patch(key, { status: "extracting", summary: "", error: null, chat: [], label: null, style: styleId, fromHistory: false });
      try {
        let content = given || (src === "selection" ? contents.current[key] : null);
        if (!content) content = await extractContent(tab, src, { language: settings.language });
        if (ctl.signal.aborted) return;
        contents.current[key] = content;
        patch(key, { status: "streaming", stats: content.stats, title: content.title, transcriptSource: content.transcriptSource });

        const messages = buildSummaryMessages({
          content,
          style: styleId,
          language: settings.language,
          customPresets: settings.customPresets,
        });
        let text = "";
        const result = await generate({
          messages,
          youtubeUrl: content.youtubeUrl,
          settings,
          onDevice,
          signal: ctl.signal,
          onText: (chunk) => {
            text += chunk;
            patch(key, { summary: text });
          },
        });
        patch(key, { status: "done", label: result.label, updatedAt: Date.now() });
        if (text.trim()) persist(key, { content, summary: text, chat: [], label: result.label, style: styleId, src, transcriptSource: content.transcriptSource });
      } catch (e) {
        if (e?.name === "AbortError") {
          patch(key, (s) => ({ status: s.summary ? "done" : "idle" }));
          return;
        }
        patch(key, { status: "error", error: toError(e) });
      }
    },
    [tab, settings, source, activeStyle, onDevice, patch, persist, stopSpeaking]
  );

  const stop = () => controllers.current[sessionKey]?.abort();

  // Tasks from the context menu / keyboard shortcut.
  useEffect(() => {
    if (!pendingTask || !tab || !settings || tab.id !== pendingTask.tabId) return;
    setPendingTask(null);
    chrome.storage.session.remove("pendingTask");
    setView({ name: "main" });
    if (pendingTask.type === "selection") {
      setSource("selection");
      summarize({ src: "selection", content: selectionContent(tab, pendingTask.text) });
    } else {
      setSource("content");
      summarize({ src: "content" });
    }
  }, [pendingTask, tab, settings, summarize]);

  // ---- chat ---------------------------------------------------------------
  const ask = async (question) => {
    const key = sessionKey;
    const chatKey = `${key}::chat`;
    const ctl = new AbortController();
    controllers.current[chatKey] = ctl;

    const history = [...(session.chat || []), { role: "user", content: question }];
    patch(key, { chat: [...history, { role: "assistant", content: "" }], chatStatus: "streaming", chatError: null });
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));

    try {
      let content = contents.current[key];
      if (!content) {
        if (source === "selection") throw new BrieflyError("no-content", "Select the text again to ask about it.");
        content = await extractContent(tab, source, { language: settings.language });
        contents.current[key] = content;
      }
      const messages = buildChatMessages({ content, summary: session.summary, chat: history, language: settings.language });
      let text = "";
      await generate({
        messages,
        youtubeUrl: content.youtubeUrl,
        settings,
        onDevice,
        signal: ctl.signal,
        onText: (chunk) => {
          text += chunk;
          patch(key, { chat: [...history, { role: "assistant", content: text }] });
        },
      });
      const chat = [...history, { role: "assistant", content: text }];
      patch(key, { chat, chatStatus: "idle" });
      persist(key, { content, summary: session.summary, chat, label: session.label, style: session.style, src: source, transcriptSource: content.transcriptSource });
    } catch (e) {
      if (e?.name === "AbortError") {
        patch(key, (s) => ({ chatStatus: "idle", chat: (s.chat || []).filter((m) => m.content) }));
        return;
      }
      patch(key, { chat: history, chatStatus: "idle", chatError: toError(e) });
    }
  };

  // ---- actions ------------------------------------------------------------
  const onSeek = useCallback(
    (seconds) => {
      if (tab?.kind === "youtube") seekVideo(tab.id, seconds).catch(() => {});
    },
    [tab]
  );

  const openAt = useCallback(
    (url) => (seconds) => {
      const vid = youTubeId(url);
      if (tab?.kind === "youtube" && tab.pageKey === `yt:${vid}`) return onSeek(seconds);
      chrome.tabs.create({ url: `https://www.youtube.com/watch?v=${vid}&t=${seconds}s` });
    },
    [tab, onSeek]
  );

  const exportSession = (formatId) =>
    exportEntries(
      [
        {
          title: session.title || tab.title,
          url: tab.url,
          kind: tab.kind,
          source,
          style: session.style,
          styleLabel: styleLabelOf(session.style),
          label: session.label,
          updatedAt: session.updatedAt,
          summary: session.summary,
          chat: session.chat,
        },
      ],
      formatId,
      baseNameFor(session.title || tab.title)
    );

  const clearSession = () => {
    stopSpeaking();
    setSessions((all) => {
      const next = { ...all };
      delete next[sessionKey];
      next[sessionKey] = { status: "idle" };
      return next;
    });
  };

  // ---- render -------------------------------------------------------------
  if (!settings || !tab) {
    return <div className="flex h-full items-center justify-center text-zinc-400">Loading…</div>;
  }

  const busy = session.status === "extracting" || session.status === "streaming";
  const hasSummary = session.status === "done" && session.summary;
  const showChat = view.name === "main" && hasSummary && !tab.restricted;

  let body;
  if (view.name === "settings") {
    body = <SettingsView settings={settings} onChange={updateSettings} onDevice={onDevice} setOnDevice={setOnDevice} />;
  } else if (view.name === "history") {
    body = <HistoryList onOpen={(entry) => setView({ name: "entry", entry })} />;
  } else if (view.name === "entry") {
    body = <HistoryEntry entry={view.entry} onSeek={openAt(view.entry.url)} onDeleted={() => setView({ name: "history" })} />;
  } else {
    body = (
      <div className="space-y-3 p-3">
        <PageCard tab={tab} source={source} session={session} sources={sourcesFor(tab, source)} onSource={setSource} />

        {tab.restricted ? (
          <ErrorCard error={{ code: "restricted", message: tab.restricted, hint: "Open any regular web page, YouTube video or PDF to summarize it." }} />
        ) : (
          <>
            <Controls
              kind={kind}
              style={activeStyle}
              onStyle={setStyle}
              language={settings.language}
              onLanguage={(language) => updateSettings({ ...settings, language })}
              customPresets={settings.customPresets}
              busy={busy}
              onSummarize={() => summarize()}
              onStop={stop}
            />

            {session.status === "error" && <ErrorCard error={session.error} onRetry={() => summarize()} />}

            {(busy || hasSummary) && (
              <ResultCard
                session={session}
                styleLabel={styleLabelOf(session.style || activeStyle)}
                onSeek={kind === "youtube" ? onSeek : undefined}
                onRegenerate={() => summarize()}
                onExport={exportSession}
                onClear={clearSession}
                speaking={speakingId === sessionKey}
                onSpeak={() => (speakingId === sessionKey ? stopSpeaking() : speak(sessionKey, session.summary, settings.language))}
              />
            )}

            {session.status === "idle" && <EmptyState tab={tab} />}

            {session.chat?.length > 0 && (
              <ChatMessages chat={session.chat} streaming={session.chatStatus === "streaming"} onSeek={kind === "youtube" ? onSeek : undefined} />
            )}
            {session.chatError && <ErrorCard error={session.chatError} />}
          </>
        )}
      </div>
    );
  }

  const titles = { settings: "Settings", history: "History", entry: "Saved summary" };

  return (
    <div className="flex h-full flex-col">
      <Header
        view={view.name}
        title={titles[view.name]}
        onBack={() => setView(view.name === "entry" ? { name: "history" } : { name: "main" })}
        onHistory={() => setView({ name: "history" })}
        onSettings={() => setView({ name: "settings" })}
        settings={settings}
        onDevice={onDevice}
      />
      <main ref={scrollRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {body}
      </main>
      {showChat && (
        <ChatInput
          kind={kind}
          busy={session.chatStatus === "streaming"}
          empty={!session.chat?.length}
          onAsk={ask}
          onStop={() => controllers.current[`${sessionKey}::chat`]?.abort()}
        />
      )}
    </div>
  );
}
