// Hands feed images to the beatimg userscript (installed separately) through document events.
// The canvas grid has no <img> tags for beatimg's page scanner to find, so the URLs are sent
// directly, including works that were never scrolled into view.
//
//   pixivutils -> "beatimg:images" detail: JSON { source, urls }
//   beatimg    -> "beatimg:hello"  (just started: resend everything)
//   beatimg    -> "beatimg:need"   (running low: load another feed page)
//
// Details are JSON strings so they cross userscript sandboxes intact.

import { settings } from "./settings.js";

const MAX_URLS = 3000;
const NEED_GAP = 10000;

class BeatBridge {
  constructor() {
    /** @type {string[]} */
    this.urls = [];
    this.seen = new Set();
    /** Set by the visible grid: loads one more feed page */
    this.onNeed = null;
    this._needAt = 0;
    document.addEventListener("beatimg:hello", () => this._send(this.urls));
    document.addEventListener("beatimg:need", () => {
      const now = Date.now();
      if (!settings.beatimgBridge || now - this._needAt < NEED_GAP || this.urls.length >= MAX_URLS) return;
      this._needAt = now;
      this.onNeed?.();
    });
  }

  /** @param {string[]} urls */
  add(urls) {
    const fresh = [];
    for (const u of urls) {
      if (!u || this.seen.has(u)) continue;
      this.seen.add(u);
      this.urls.push(u);
      fresh.push(u);
    }
    while (this.urls.length > MAX_URLS) this.seen.delete(this.urls.shift());
    if (fresh.length) this._send(fresh);
  }

  _send(urls) {
    if (!settings.beatimgBridge || !urls.length) return;
    document.dispatchEvent(new CustomEvent("beatimg:images", {
      detail: JSON.stringify({ source: "pixivutils", urls }),
    }));
  }
}

export const bridge = new BeatBridge();
