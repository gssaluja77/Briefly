// Briefly service worker: opens the side panel and hands tasks to it.

const MENU_PAGE = "briefly-summarize-page";
const MENU_SELECTION = "briefly-summarize-selection";

function setup() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_SELECTION, title: 'Summarize "%s" with Briefly', contexts: ["selection"] });
    chrome.contextMenus.create({ id: MENU_PAGE, title: "Summarize this page with Briefly", contexts: ["page", "frame", "link", "image", "video"] });
  });
}

chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

// Hand a task to the side panel. The panel picks it up from session storage,
// which also works when the panel is opening for the first time.
function queueTask(task) {
  return chrome.storage.session.set({ pendingTask: { ...task, ts: Date.now() } });
}

// sidePanel.open() must run synchronously inside the user gesture, so it is
// called *before* anything that awaits.
function openPanel(tab) {
  return chrome.sidePanel.open({ windowId: tab.windowId }).catch(console.error);
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab) return;
  openPanel(tab);
  if (info.menuItemId === MENU_SELECTION && info.selectionText) {
    queueTask({ type: "selection", tabId: tab.id, text: info.selectionText });
  } else if (info.menuItemId === MENU_PAGE) {
    queueTask({ type: "page", tabId: tab.id });
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (!tab) return;
  openPanel(tab);
  if (command === "summarize-page") queueTask({ type: "page", tabId: tab.id });
});
