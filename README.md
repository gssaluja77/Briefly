# Briefly

AI summaries of web pages, YouTube videos, PDFs and discussions, right in Chrome's side panel. Free and open source.

![screenshot](public/screenshot.png)

## Features

- **Side panel** that stays open while you browse and follows the active tab
- **Clean extraction** with Mozilla Readability, so menus, ads and footers are left out
- **YouTube:** transcript-based summaries with **clickable timestamps** that jump the video to that moment, a *Chapters* style, and a fallback for videos without captions
- **PDFs** (via pdf.js) and **discussions** (Reddit, Hacker News, YouTube comments)
- **Follow-up chat:** ask questions about the page or video
- **Styles:** Concise, Balanced, Detailed, Bullets, Key takeaways, Action items, ELI5, Pros & cons, plus your own **custom presets**
- **Any output language**, **read aloud**, **copy**, **export to Markdown**
- **History:** every summary is saved locally and searchable; reopening a page shows its saved summary
- **Right-click → "Summarize with Briefly"** for selected text
- Shortcuts: `Alt+B` opens the panel, `Alt+Shift+B` summarizes the page
- Light and dark themes

## AI engines (all free)

1. **On-device:** Chrome's built-in Gemini Nano (Chrome 138+, on capable hardware). Private and works offline.
2. **Your own keys (optional):** free Groq or Gemini keys entered in Settings. Requests go straight to that provider.
3. **Briefly cloud:** the [backend](https://github.com/gssaluja77/Briefly-Backend), which chains free providers with automatic fallback.

In "Auto" mode Briefly uses on-device AI when it's ready and the content fits, and the cloud otherwise.

## Development

```bash
npm install
npm run build     # outputs the extension to dist/
npm run lint
```

Load it in Chrome: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the `dist` folder. After each rebuild, click the reload icon on the Briefly card.

### Project layout

```
public/manifest.json        MV3 manifest (side panel, commands, permissions)
public/extractor.js         Injected into pages; runs Readability (copied to dist/vendor)
src/background.js           Service worker: panel behaviour, context menu, shortcuts
src/sidepanel/App.jsx       Side panel app (state, summarize, chat)
src/lib/extract.js          Page/YouTube/PDF/discussion extraction
src/lib/inject.js           Functions injected into pages (YouTube transcript, comments, seek)
src/lib/ai.js               Engine router: on-device → own keys → backend, all streaming
src/lib/prompts.js          Prompt templates
src/components/             UI components (Tailwind CSS)
```

## Privacy

See [PRIVACY.md](PRIVACY.md).
