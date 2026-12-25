# Briefly Privacy Policy

_Last updated: December 26, 2026_

Briefly is a browser extension that summarizes the web page, video, PDF or discussion you are viewing and answers questions about it. It has no accounts, ads or analytics.

## What Briefly reads, and when

Briefly reads the content of a page only when you ask it to: by clicking Summarize, asking a question, or using the right-click menu or keyboard shortcut. While its side panel is open, it also sees the address, title and icon of the current tab so it can show which page you are on. That information stays on your device unless you ask for a summary.

## What is sent, and to whom

When you ask for a summary or an answer, Briefly sends the text of that page (or your selection), its title and address, your question, the current summary and recent chat messages to an AI service. For a YouTube video without a transcript, the video's address is sent instead of its text.

Where it goes depends on the AI engine:

- **On-device AI:** Chrome's built-in model runs on your computer. Nothing is sent.
- **Cloud AI:** the request goes to the Briefly server, hosted on Vercel, which passes it to one of [Groq](https://groq.com/privacy-policy/), [Google Gemini](https://policies.google.com/privacy) or [OpenRouter](https://openrouter.ai/privacy) and the model provider it selects.
- **Your own API key:** the request goes straight from your browser to Groq or Google. If that fails, Briefly falls back to the Briefly server. Your key is never sent to the Briefly server.

Briefly uses free AI services. **Some of them, including the free tier of Google Gemini, may keep what they receive and use it to improve their products, and people may review it.** Please don't use Cloud AI on pages with confidential or sensitive information. Use "On-device only" for those.

The Briefly server does not save page content, questions or summaries.

## Limits and abuse prevention

To share the free service fairly, the Briefly server receives:

- **a random install ID**, created by the extension. It is not linked to your name, email or any account.
- **your IP address**, as with any website.

They are used only to count requests, and the counts expire after about a day. Vercel may also keep standard technical logs for a limited time under [its own policy](https://vercel.com/legal/privacy-policy).

## What stays on your device

Your settings, custom presets, API keys, install ID and up to 150 past summaries with their chats are stored in Chrome's local extension storage. You can delete history at any time in Briefly, and uninstalling Briefly removes everything.

## What Briefly does not do

- It does not sell your data.
- It does not use or share your data for advertising, credit decisions, or anything unrelated to summarizing content and answering your questions.
- It does not track your browsing.

Briefly's use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Changes and contact

Changes to this policy will be posted on this page. For questions, open an issue at https://github.com/gssaluja77/Briefly/issues.
