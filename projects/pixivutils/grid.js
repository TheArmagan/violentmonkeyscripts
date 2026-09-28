// Masonry feed grid: cards, infinite loading, inline expand, bookmarks

import Masonry from "masonry-layout";
import { getPages, toggleBookmark } from "./api.js";
import { masterUrl, thumbUrl } from "./feeds.js";
import { onSettingChange, settings } from "./settings.js";
import { createToolbar } from "./toolbar.js";
import { ICONS, toast } from "./ui.js";
import { escapeHTML, parseHTML } from "./utils.js";
import { Viewer } from "./viewer.js";

const MAX_RATIO = 2.4; // clamp very tall thumbnails (height / width)
const MAX_RETRIES = 3;

export class Grid {
  /**
   * @param {import("./feeds.js").Route} route
   * @param {{ onExit: () => void, onNavigate: (url: string) => void }} hooks
   */
  constructor(route, hooks) {
    this.route = route;
    this.hooks = hooks;
    this.feed = route.create();
    /** @type {import("./feeds.js").Illust[]} */
    this.items = [];
    this.byId = new Map();
    this.loading = false;
    this.done = false;
    this.error = null;
    this.retries = 0;
    this.emptyStreak = 0;
    this.visible = false;
    this.destroyed = false;
    this.selected = null;
    this.sentinelVisible = true;

    this.root = parseHTML(`
      <div class="pu--root">
        <div class="pu--scroller">
          <div class="pu--masonry-grid"><div class="grid-sizer"></div></div>
          <div class="pu--sentinel"></div>
        </div>
      </div>
    `);
    this.scroller = this.root.querySelector(".pu--scroller");
    this.container = this.root.querySelector(".pu--masonry-grid");
    this.sentinel = this.root.querySelector(".pu--sentinel");
    this.toolbar = createToolbar(this);
    this.root.prepend(this.toolbar.el);
    this.viewer = new Viewer(this);
    this.root.appendChild(this.viewer.el);
    document.body.appendChild(this.root);

    this._applyCols();
    this.masonry = new Masonry(this.container, {
      itemSelector: ".grid-item",
      columnWidth: ".grid-sizer",
      percentPosition: true,
      transitionDuration: 0,
      stagger: 0,
      resize: false,
    });

    this._bindEvents();
    this.updateStatus();
  }

  /* ------------------------------------------------------------ lifecycle */

  show() {
    this.visible = true;
    this.root.hidden = false;
    document.documentElement.classList.add("pu--active");
    if (!this.items.length && !this.loading) this.loadMore();
  }

  hide() {
    this.visible = false;
    this.viewer.close();
    this.root.hidden = true;
    document.documentElement.classList.remove("pu--active");
  }

  destroy() {
    this.destroyed = true;
    this.hide();
    clearTimeout(this.retryTimer);
    this.io.disconnect();
    this.ro.disconnect();
    this.offSettings();
    this.masonry.destroy();
    this.root.remove();
  }

  exit() {
    this.hooks.onExit();
  }

  navigate(url) {
    this.hooks.onNavigate(url);
  }

  /* --------------------------------------------------------------- events */

  _bindEvents() {
    this.io = new IntersectionObserver(entries => {
      this.sentinelVisible = entries[entries.length - 1].isIntersecting;
      if (this.sentinelVisible) this.loadMore();
    }, { root: this.scroller, rootMargin: "0px 0px 1600px 0px" });
    this.io.observe(this.sentinel);

    let raf = 0, lastWidth = 0;
    this.ro = new ResizeObserver(() => {
      const w = this.scroller.clientWidth;
      if (!w || w === lastWidth) return;
      lastWidth = w;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        this._applyCols();
        this.masonry.layout();
      });
    });
    this.ro.observe(this.scroller);

    this.offSettings = onSettingChange(key => {
      if (key === "cols") {
        this._applyCols();
        this.masonry.layout();
      } else if (key === "quality") {
        for (const img of this.container.querySelectorAll(".grid-item:not(.grid-item-extra) .card-img img")) {
          const illust = this.byId.get(img.closest(".grid-item").dataset.id);
          if (illust) this._setImg(img, thumbUrl(illust), illust);
        }
      }
    });

    this.container.addEventListener("click", e => this._onClick(e));
    // Real mouse movement moves the selection (scroll-induced events have no movement)
    this.container.addEventListener("mousemove", e => {
      if (!e.movementX && !e.movementY) return;
      const item = e.target.closest(".grid-item");
      if (item) this.select(item, false);
    });
    this.sentinel.addEventListener("click", e => {
      if (e.target.closest(".pu--retry-feed")) {
        this.retries = 0;
        this.error = null;
        this.loadMore();
      }
    });
  }

  _onClick(e) {
    const item = e.target.closest(".grid-item");
    if (!item) return;

    if (e.target.closest(".pu-heart")) {
      e.preventDefault();
      this.bookmark(this.illustOf(item));
      return;
    }
    if (e.target.closest(".pu-expand")) {
      e.preventDefault();
      this.toggleExpand(item);
      return;
    }
    if (e.target.closest(".pu-retry-img")) {
      e.preventDefault();
      const img = item.querySelector(".card-img img");
      item.classList.remove("broken");
      img.src = img.dataset.src;
      return;
    }
    // Plain left click on the image opens the viewer; modified clicks keep link behavior
    const imgLink = e.target.closest(".card-img");
    if (imgLink && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      this.openViewerFor(item);
    }
  }

  /* ------------------------------------------------------------- columns */

  _applyCols() {
    let cols = settings.cols;
    if (!cols) {
      const w = this.scroller.clientWidth || window.innerWidth;
      cols = Math.max(2, Math.min(8, Math.round(w / 320)));
    }
    this.root.style.setProperty("--pu-cols", String(cols));
  }

  /* ------------------------------------------------------------- loading */

  async loadMore() {
    if (this.loading || this.done || this.destroyed || !this.visible) return;
    clearTimeout(this.retryTimer);
    this.loading = true;
    this.error = null;
    this.updateStatus();
    try {
      const list = await this.feed.next();
      if (this.destroyed) return;
      if (list === null) {
        this.done = true;
      } else {
        const fresh = list.filter(i => !this.byId.has(i.id));
        if (fresh.length) {
          this.emptyStreak = 0;
          this.appendBatch(fresh);
        } else if (++this.emptyStreak >= 3) {
          this.done = true;
        }
      }
      this.retries = 0;
    } catch (e) {
      console.error("[pixivutils] feed load failed", e);
      this.error = e;
      if (++this.retries <= MAX_RETRIES) {
        this.retryTimer = setTimeout(() => this.loadMore(), 1000 * 2 ** this.retries);
      } else {
        toast(`Could not load more works: ${e.message}`, "error");
      }
    } finally {
      this.loading = false;
      if (!this.destroyed) {
        this.updateStatus();
        // The observer only fires on changes; keep loading while the sentinel is still near the view
        if (!this.error && !this.done && this.sentinelVisible) requestAnimationFrame(() => this.loadMore());
      }
    }
  }

  appendBatch(list) {
    const frag = document.createDocumentFragment();
    const els = [];
    for (const illust of list) {
      this.items.push(illust);
      this.byId.set(illust.id, illust);
      const el = this._createCard(illust);
      els.push(el);
      frag.appendChild(el);
    }
    this.container.appendChild(frag);
    this.masonry.appended(els);
    this.toolbar.update();
  }

  updateStatus() {
    let html;
    if (this.loading) html = `<span class="pu--spinner"></span> Loading...`;
    else if (this.error) {
      html = this.retries <= MAX_RETRIES
        ? `Could not load: ${escapeHTML(this.error.message)}. Retrying...`
        : `Could not load: ${escapeHTML(this.error.message)} <button type="button" class="pu--retry-feed">Retry</button>`;
    } else if (this.done) html = this.items.length ? `End of feed (${this.items.length} works)` : "Nothing here.";
    else html = "";
    this.sentinel.innerHTML = html;
    this.toolbar.update();
  }

  /* --------------------------------------------------------------- cards */

  _createCard(illust) {
    const multi = illust.pageCount > 1;
    const ratio = Math.min(MAX_RATIO, illust.height / illust.width || 1);
    const href = `/en/artworks/${illust.id}`;
    const el = parseHTML(`
      <div class="grid-item" data-id="${illust.id}">
        <div class="card">
          <a class="card-img" href="${href}" target="_blank" rel="noopener" style="aspect-ratio: 1 / ${ratio.toFixed(4)}">
            <img alt="" loading="lazy" decoding="async">
            <span class="card-broken">Image failed <button type="button" class="pu-retry-img">Retry</button></span>
          </a>
          ${multi ? `<button type="button" class="pu-expand" title="Expand pages inline (E)">${ICONS.pages}<span>${illust.pageCount}</span></button>` : ""}
          ${illust.r18 ? `<span class="card-r18">R-18</span>` : ""}
          <div class="grid-item-info">
            <button type="button" class="pu-heart${illust.bookmarked ? " bookmarked" : ""}" data-id="${illust.id}"
              title="Bookmark (B)" aria-label="Bookmark" aria-pressed="${illust.bookmarked}">${ICONS.heart}</button>
            <div class="grid-item-text">
              <a class="grid-item-title" href="${href}" target="_blank" rel="noopener">${escapeHTML(illust.title)}</a>
              <a class="grid-item-user" href="/en/users/${illust.userId}/artworks" target="_blank" rel="noopener">${escapeHTML(illust.userName)}</a>
            </div>
          </div>
        </div>
      </div>
    `);
    this._setImg(el.querySelector("img"), thumbUrl(illust), illust);
    return el;
  }

  _setImg(img, src, illust) {
    const item = img.closest(".grid-item");
    item?.classList.remove("broken");
    img.classList.remove("loaded");
    img.dataset.src = src;
    img.onload = () => img.classList.add("loaded");
    img.onerror = () => {
      // Size-prefixed thumbnails can be missing; fall back to the plain master image once
      const fallback = illust && masterUrl(illust);
      if (fallback && img.dataset.src !== fallback) {
        img.dataset.src = fallback;
        img.src = fallback;
      } else {
        img.closest(".grid-item")?.classList.add("broken");
      }
    };
    img.src = src;
  }

  illustOf(el) {
    return this.byId.get(el?.dataset.parentId || el?.dataset.id);
  }

  cardFor(illust) {
    return this.container.querySelector(`.grid-item[data-id="${illust.id}"]`);
  }

  /* -------------------------------------------------------------- expand */

  async toggleExpand(item) {
    if (item.classList.contains("grid-item-extra")) item = this.cardFor(this.illustOf(item));
    const illust = this.illustOf(item);
    if (!illust || illust.pageCount < 2 || item.classList.contains("loading")) return;

    if (item.classList.contains("expanded")) {
      const extras = [...this.container.querySelectorAll(`.grid-item-extra[data-parent-id="${illust.id}"]`)];
      if (extras.includes(this.selected)) this.select(item);
      this.masonry.remove(extras);
      item.classList.remove("expanded");
      this.masonry.layout();
      return;
    }

    item.classList.add("expanded", "loading");
    try {
      const pages = await getPages(illust.id);
      if (this.destroyed || !item.isConnected) return;
      const frag = document.createDocumentFragment();
      for (let i = 1; i < pages.length; i++) {
        const pg = pages[i];
        const ratio = Math.min(MAX_RATIO * 1.5, pg.height / pg.width || 1);
        const el = parseHTML(`
          <div class="grid-item grid-item-extra" data-parent-id="${illust.id}" data-page="${i}">
            <div class="card">
              <a class="card-img" href="/en/artworks/${illust.id}#${i + 1}" target="_blank" rel="noopener" style="aspect-ratio: 1 / ${ratio.toFixed(4)}">
                <img alt="" loading="lazy" decoding="async">
                <span class="card-broken">Image failed <button type="button" class="pu-retry-img">Retry</button></span>
              </a>
              <span class="extra-page-label">${i + 1} / ${pages.length}</span>
            </div>
          </div>
        `);
        this._setImg(el.querySelector("img"), pg.regular, null);
        frag.appendChild(el);
      }
      item.after(frag);
      // Items were inserted mid-grid, so Masonry has to re-read the order once
      this.masonry.reloadItems();
      this.masonry.layout();
    } catch (e) {
      item.classList.remove("expanded");
      toast(`Could not load pages: ${e.message}`, "error");
    } finally {
      item.classList.remove("loading");
    }
  }

  /* ------------------------------------------------------------ bookmark */

  async bookmark(illust) {
    if (!illust || illust._busy) return;
    illust._busy = true;
    const before = illust.bookmarked;
    this._renderHearts(illust, !before, true);
    try {
      await toggleBookmark(illust);
    } catch (e) {
      illust.bookmarked = before;
      toast(`Bookmark failed: ${e.message}`, "error");
    } finally {
      illust._busy = false;
      this._renderHearts(illust, illust.bookmarked, false);
    }
  }

  _renderHearts(illust, on, busy) {
    const hearts = this.root.querySelectorAll(`.pu-heart[data-id="${illust.id}"]`);
    for (const h of hearts) {
      h.classList.toggle("bookmarked", on);
      h.classList.toggle("busy", busy);
      h.setAttribute("aria-pressed", String(on));
    }
  }

  /* ----------------------------------------------------------- selection */

  select(el, scroll = true) {
    if (this.selected === el) return;
    this.selected?.classList.remove("selected");
    this.selected = el;
    if (!el) return;
    el.classList.add("selected");
    if (scroll) el.scrollIntoView({ block: "nearest" });
  }

  /** Card the keyboard acts on */
  current() {
    return this.selected?.isConnected ? this.selected : null;
  }

  openViewerFor(item) {
    const illust = this.illustOf(item);
    if (!illust) return;
    this.select(item, false);
    this.viewer.open(this.items.indexOf(illust), Number(item.dataset.page || 0));
  }
}
