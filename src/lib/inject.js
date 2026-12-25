// Functions injected into web pages with chrome.scripting.executeScript({ func }).
// They are serialized with Function.prototype.toString(), so each one must be
// completely self-contained: no imports and no references to outer variables.

/**
 * Runs in the page's MAIN world on youtube.com/watch.
 * Returns video metadata plus a timestamped transcript when one can be found.
 */
export async function ytExtractInPage(preferredLang) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const url = new URL(location.href);
  const videoId = url.searchParams.get("v") || (url.pathname.match(/^\/shorts\/([\w-]{6,})/) || [])[1] || null;

  // 1. Player response for the video that is *currently* playing (YouTube is a single-page app).
  const getPlayerResponse = () => {
    let r = null;
    try {
      r = document.getElementById("movie_player")?.getPlayerResponse?.() || null;
    } catch {
      /* ignore */
    }
    if (!r || r.videoDetails?.videoId !== videoId) r = window.ytInitialPlayerResponse || null;
    return r && r.videoDetails?.videoId === videoId ? r : null;
  };
  let pr = getPlayerResponse();
  for (let i = 0; i < 20 && !pr; i++) {
    await sleep(250); // the player may still be loading
    pr = getPlayerResponse();
  }

  const details = pr?.videoDetails || {};
  const info = {
    videoId,
    title:
      details.title ||
      document.querySelector("h1.ytd-watch-metadata, #title h1")?.textContent?.trim() ||
      document.title.replace(/ - YouTube$/, ""),
    channel: details.author || document.querySelector("#owner #channel-name a, ytd-channel-name a")?.textContent?.trim() || "",
    lengthSeconds: Number(details.lengthSeconds) || Math.round(document.querySelector("video")?.duration || 0),
    description: details.shortDescription || "",
    isLive: Boolean(details.isLiveContent && details.isLive),
    segments: [],
    transcriptSource: null,
    transcriptLang: null,
  };

  const parseTs = (s) =>
    s
      .trim()
      .split(":")
      .map(Number)
      .reduce((acc, n) => acc * 60 + (Number.isFinite(n) ? n : 0), 0);

  // 2. Caption tracks (fast, no UI involved).
  const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  if (tracks.length) {
    const lang = (preferredLang || navigator.language || "en").slice(0, 2);
    const score = (t) =>
      (t.languageCode?.startsWith(lang) ? 4 : 0) + (t.kind !== "asr" ? 2 : 0) + (t.languageCode?.startsWith("en") ? 1 : 0);
    const track = [...tracks].sort((a, b) => score(b) - score(a))[0];
    try {
      const capUrl = new URL(track.baseUrl, location.origin);
      capUrl.searchParams.set("fmt", "json3");
      const res = await fetch(capUrl.toString(), { credentials: "include" });
      const body = res.ok ? await res.text() : "";
      if (body) {
        const json = JSON.parse(body);
        info.segments = (json.events || [])
          .filter((e) => e.segs)
          .map((e) => ({
            start: (e.tStartMs || 0) / 1000,
            text: e.segs.map((s) => s.utf8 || "").join("").replace(/\s+/g, " ").trim(),
          }))
          .filter((s) => s.text);
        if (info.segments.length) {
          info.transcriptSource = track.kind === "asr" ? "auto-captions" : "captions";
          info.transcriptLang = track.languageCode || null;
        }
      }
    } catch {
      /* fall through to the transcript panel */
    }
  }

  // 3. Fallback: open YouTube's own "Show transcript" panel and read it.
  if (!info.segments.length) {
    const readPanel = () =>
      [...document.querySelectorAll("ytd-transcript-segment-renderer, transcript-segment-view-model")]
        .map((el) => {
          const ts = el.querySelector(
            ".segment-timestamp, [class*='imestamp']:not([class*='A11y']):not([class*='a11y'])"
          )?.textContent;
          const tx = el.querySelector(".segment-text, span[role='text'], [class*='egmentText']")?.textContent;
          return ts && tx ? { start: parseTs(ts), text: tx.replace(/\s+/g, " ").trim() } : null;
        })
        .filter((s) => s && s.text);

    let segments = readPanel();
    if (!segments.length) {
      const findButton = () =>
        document.querySelector("ytd-video-description-transcript-section-renderer button") ||
        [...document.querySelectorAll("button")].find((b) =>
          /transcript/i.test(b.getAttribute("aria-label") || b.textContent || "")
        );
      let button = findButton();
      if (!button) {
        document.querySelector("#description-inline-expander #expand, tp-yt-paper-button#expand")?.click();
        await sleep(500);
        button = findButton();
      }
      if (button) {
        button.click();
        for (let i = 0; i < 50 && !segments.length; i++) {
          await sleep(300);
          segments = readPanel();
        }
        // Put the page back the way it was: close the panel we opened.
        // It's labelled "Close transcript", or just "Close" when the panel also has a Chapters tab.
        const labelled = (root, re) =>
          [...(root?.querySelectorAll("button") || [])].find((b) => re.test((b.getAttribute("aria-label") || "").trim()));
        const openPanel = document
          .querySelector("transcript-segment-view-model, ytd-transcript-segment-renderer")
          ?.closest("ytd-engagement-panel-section-list-renderer");
        const close = labelled(openPanel, /^close\b/i) || labelled(document, /close transcript/i);
        close?.click();
      }
    }
    if (segments.length) {
      info.segments = segments;
      info.transcriptSource = "transcript-panel";
    }
  }

  return info;
}

/** MAIN world: jump the YouTube player to `seconds` and play. */
export function ytSeekInPage(seconds) {
  const video = document.querySelector("video");
  if (!video) return false;
  video.currentTime = seconds;
  video.play?.();
  return true;
}

/** ISOLATED world: read the discussion (Reddit, Hacker News, YouTube comments) that is loaded on the page. */
export function extractDiscussionInPage() {
  const host = location.hostname;
  const clean = (s) => (s || "").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  const out = { site: host, title: document.title, post: "", comments: [] };

  if (host.endsWith("reddit.com")) {
    const post = document.querySelector("shreddit-post");
    if (post) {
      out.title = post.getAttribute("post-title") || out.title;
      out.post = clean(post.querySelector("[slot='text-body']")?.innerText);
      document.querySelectorAll("shreddit-comment").forEach((c) => {
        const text = clean(c.querySelector(":scope > [slot='comment']")?.innerText);
        if (text)
          out.comments.push({
            author: c.getAttribute("author") || "",
            score: c.getAttribute("score") || "",
            depth: Number(c.getAttribute("depth")) || 0,
            text,
          });
      });
    } else {
      // old.reddit.com
      out.title = document.querySelector("a.title")?.textContent || out.title;
      out.post = clean(document.querySelector(".expando .md")?.innerText);
      document.querySelectorAll(".commentarea .comment").forEach((c) => {
        const text = clean(c.querySelector(":scope > .entry .md")?.innerText);
        if (text)
          out.comments.push({
            author: c.querySelector(":scope > .entry .author")?.textContent || "",
            score: c.querySelector(":scope > .entry .score.unvoted")?.textContent || "",
            depth: (() => {
              let d = 0;
              for (let p = c.parentElement; p; p = p.parentElement) if (p.classList.contains("comment")) d++;
              return d;
            })(),
            text,
          });
      });
    }
  } else if (host === "news.ycombinator.com") {
    out.title = document.querySelector(".titleline > a")?.textContent || out.title;
    out.post = clean(document.querySelector(".toptext")?.innerText);
    document.querySelectorAll("tr.athing.comtr").forEach((row) => {
      const text = clean(row.querySelector(".commtext")?.innerText);
      if (text)
        out.comments.push({
          author: row.querySelector(".hnuser")?.textContent || "",
          score: "",
          depth: Number(row.querySelector("td.ind")?.getAttribute("indent")) || 0,
          text,
        });
    });
  } else if (host.endsWith("youtube.com")) {
    out.title = document.querySelector("h1.ytd-watch-metadata")?.textContent?.trim() || out.title;
    document.querySelectorAll("ytd-comment-thread-renderer").forEach((thread) => {
      thread.querySelectorAll("#content-text").forEach((el, i) => {
        const root = el.closest("ytd-comment-view-model, ytd-comment-renderer");
        const text = clean(el.innerText);
        if (text)
          out.comments.push({
            author: clean(root?.querySelector("#author-text")?.innerText),
            score: clean(root?.querySelector("#vote-count-middle")?.innerText),
            depth: i === 0 ? 0 : 1,
            text,
          });
      });
    });
  }
  return out;
}
