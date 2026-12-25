/* global Readability */
// Injected (together with vendor/Readability.js) into the page on demand.
// Defines window.__brieflyExtract(), which returns the readable text of the page.
(() => {
  if (window.__brieflyExtract) return;

  const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,tr,dt,dd,figcaption,br";

  // Convert an HTML fragment to plain text that keeps paragraphs, headings and list items.
  function htmlToText(root) {
    root.querySelectorAll("script,style,noscript,svg,iframe,button,form").forEach((el) => el.remove());
    root.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach((el) => el.prepend("\n## "));
    root.querySelectorAll("li").forEach((el) => el.prepend("- "));
    root.querySelectorAll(BLOCKS).forEach((el) => el.append("\n"));
    return root.textContent;
  }

  function normalize(text) {
    return text
      .replace(/\u00a0/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function fallbackText() {
    const root =
      document.querySelector("main, article, [role='main']") || document.body || document.documentElement;
    // innerText respects CSS visibility, so hidden menus/modals are skipped.
    return root.innerText || "";
  }

  function meta(name) {
    const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return el ? el.getAttribute("content") || "" : "";
  }

  window.__brieflyExtract = function () {
    const result = {
      url: location.href,
      title: meta("og:title") || document.title || location.hostname,
      siteName: meta("og:site_name") || location.hostname.replace(/^www\./, ""),
      byline: "",
      excerpt: meta("description") || meta("og:description"),
      lang: document.documentElement.lang || "",
      contentType: document.contentType,
      text: "",
      method: "readability",
    };

    try {
      if (typeof Readability === "function") {
        const article = new Readability(document.cloneNode(true), { charThreshold: 250 }).parse();
        if (article && article.content) {
          // DOMParser documents are inert: no scripts run and no images load.
          const body = new DOMParser().parseFromString(article.content, "text/html").body;
          const text = normalize(htmlToText(body));
          if (text.length > 250) {
            result.text = text;
            result.title = article.title || result.title;
            result.byline = article.byline || "";
            result.excerpt = article.excerpt || result.excerpt;
          }
        }
      }
    } catch (e) {
      console.debug("[Briefly] Readability failed", e);
    }

    if (!result.text) {
      result.text = normalize(fallbackText());
      result.method = "fallback";
    }
    return result;
  };
})();
