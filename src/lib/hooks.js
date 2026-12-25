import { useCallback, useEffect, useRef, useState } from "react";
import { describeTab } from "./extract";

/** The active tab of the window this side panel lives in, kept up to date. */
export function useActiveTab() {
  const [tab, setTab] = useState(null);
  const windowId = useRef(null);

  const refresh = useCallback(async () => {
    if (windowId.current == null) return;
    const [t] = await chrome.tabs.query({ active: true, windowId: windowId.current });
    setTab(describeTab(t));
  }, []);

  useEffect(() => {
    chrome.windows.getCurrent().then((w) => {
      windowId.current = w.id;
      refresh();
    });
    const onActivated = (info) => info.windowId === windowId.current && refresh();
    const onUpdated = (_id, change, t) => {
      if (t.active && t.windowId === windowId.current && (change.url || change.title || change.status || change.favIconUrl))
        refresh();
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [refresh]);

  return tab;
}

/** Strip Markdown so text-to-speech reads naturally. */
export function plainText(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\[(\d{1,2}(?::\d{2}){1,2})\]\([^)]*\)/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+(\[[ x]\]\s*)?/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_`~>|]/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Read text aloud with the browser's free Web Speech API. */
export function useSpeech() {
  const [speakingId, setSpeakingId] = useState(null);

  const stop = useCallback(() => {
    speechSynthesis.cancel();
    setSpeakingId(null);
  }, []);

  const speak = useCallback((id, markdown, lang) => {
    speechSynthesis.cancel();
    // Chrome stops long utterances after ~15s, so queue sentence-sized chunks.
    const chunks = plainText(markdown).match(/[^.!?\n]+[.!?]*\s*|\n/g)?.reduce((acc, s) => {
      const last = acc[acc.length - 1];
      if (last && last.length + s.length < 220) acc[acc.length - 1] = last + s;
      else acc.push(s);
      return acc;
    }, []) || [];
    const parts = chunks.map((c) => c.trim()).filter(Boolean);
    if (!parts.length) return;
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      if (lang && lang !== "auto") u.lang = lang;
      u.rate = 1.05;
      if (i === parts.length - 1) u.onend = () => setSpeakingId(null);
      u.onerror = () => setSpeakingId(null);
      speechSynthesis.speak(u);
    });
    setSpeakingId(id);
  }, []);

  useEffect(() => () => speechSynthesis.cancel(), []);
  return { speakingId, speak, stop };
}

/** Apply the light/dark theme to <html>. */
export function useTheme(theme) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme !== "light" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
}

export function timeAgo(ts) {
  if (!ts) return "";
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(ts).toLocaleDateString();
}

