import { DEFAULT_BACKEND_URL, HISTORY_LIMIT } from "./constants";

export const DEFAULT_SETTINGS = {
  engine: "auto", // "auto" | "cloud" | "ondevice"
  language: "auto",
  defaultStyle: "concise",
  theme: "system", // "system" | "light" | "dark"
  groqKey: "",
  geminiKey: "",
  backendUrl: DEFAULT_BACKEND_URL,
  customPresets: [], // [{ id, label, instruction }]
};

export async function loadSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

export async function saveSettings(settings) {
  await chrome.storage.local.set({ settings });
}

/**
 * A random ID for this installation, sent to the Briefly server so it can apply a fair daily limit.
 * It's anonymous: it identifies an install, not a person, and is removed when the extension is uninstalled.
 */
export async function getInstallId() {
  const { installId } = await chrome.storage.local.get("installId");
  if (installId) return installId;
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ installId: id });
  return id;
}

// ---------------------------------------------------------------------------
// History: one entry per page + source (latest summary wins), newest first.
// ---------------------------------------------------------------------------
export async function loadHistory() {
  const { history } = await chrome.storage.local.get("history");
  return Array.isArray(history) ? history : [];
}

export async function getHistoryEntry(key) {
  return (await loadHistory()).find((h) => h.key === key) || null;
}

export async function saveHistoryEntry(entry) {
  const history = (await loadHistory()).filter((h) => h.key !== entry.key);
  history.unshift({ ...entry, updatedAt: Date.now() });
  await chrome.storage.local.set({ history: history.slice(0, HISTORY_LIMIT) });
}

export async function deleteHistoryEntry(key) {
  const history = (await loadHistory()).filter((h) => h.key !== key);
  await chrome.storage.local.set({ history });
}

export async function clearHistory() {
  await chrome.storage.local.set({ history: [] });
}

// Clean up the single-summary storage used by v1.x.
chrome.storage.local.remove(["lastSummary", "lastType"]).catch(() => {});
