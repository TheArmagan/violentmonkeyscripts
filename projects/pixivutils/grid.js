// Canvas masonry grid: virtualised tiles, smooth wheel / drag scrolling, infinite loading.

import { Container } from "pixi.js";
import gsap from "gsap";
import { toggleBookmark } from "./api.js";
import { bridge } from "./bridge.js";
import { masterUrl } from "./feeds.js";
import { MasonryLayout } from "./layout.js";
import { HoverInfo, Scrollbar, heartPop } from "./overlay.js";
import { Peek } from "./peek.js";
import { onSettingChange, settings } from "./settings.js";
import { stage } from "./stage.js";
import { PRIO, Tile } from "./tile.js";
import { createToolbar } from "./toolbar.js";
import { toast } from "./ui.js";
import { escapeHTML, parseHTML } from "./utils.js";
import { Viewer } from "./viewer.js";

const MAX_RETRIES = 3;
const SCROLL_TAU = 75; // ms; smoothing time constant of the scroll follow
const HOVER_MAX_SPEED = 1.4; // px/ms; faster than this the hover lift is suppressed
const DRAG_SLOP = 6;
const PEEK_DELAY = 380;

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

    this.layout = new MasonryLayout();
    this.scrollY = 0;
    this.target = 0;
    this.velocity = 0;
    /** @type {Map<number, Tile>} */
    this.tiles = new Map();
    this._pool = [];
    this.hoverIndex = -1;
    this.hiddenIndex = -1;
    this.pointer = { x: -1, y: -1, inside: false, moved: 0 };
    this._needsCull = true;
    this._lastDir = 0;
    this._peekTimer = 0;
    this._overlayKey = "";

    this.root = parseHTML(`
      <div class="pu--root" hidden>
        <div class="pu--canvas-host"></div>
        <div class="pu--status-pill"></div>
      </div>
    `);
    this.host = this.root.querySelector(".pu--canvas-host");
    this.statusEl = this.root.querySelector(".pu--status-pill");
    this.toolbar = createToolbar(this);
    this.root.appendChild(this.toolbar.el);
    this.hoverInfo = new HoverInfo(illust => this.bookmark(illust));
    this.root.appendChild(this.hoverInfo.el);
    this.scrollbar = new Scrollbar({
      onDrag: f => {
        this.target = f * this.maxScroll;
        this.scrollY = this.target;
        this._needsCull = true;
        stage.invalidate();
      },
    });
    this.root.appendChild(this.scrollbar.el);
    document.body.appendChild(this.root);

    this.viewer = new Viewer(this);
    this.peek = new Peek(this);
    this._update = this._update.bind(this);
    this._bindEvents();
    this.updateStatus();
  }

  get maxScroll() {
    return Math.max(0, this.layout.height - stage.height);
  }

  /* ------------------------------------------------------------ lifecycle */

  async show() {
    this.visible = true;
    this.root.hidden = false;
    document.documentElement.classList.add("pu--active");
    bridge.onNeed = () => this.loadMore({ background: true });
    if (!this.items.length && !this.loading) this.loadMore();
    await stage.ready();
    if (!this.visible || this.destroyed) return;
    this._ensureScene();
    const app = stage.app;
    app.stage.addChild(this.gridRoot, this.peek.layer, this.viewer.layer);
    stage.attach(this.host);
    stage.updaters.add(this._update);
    this.relayout(false);
  }

  hide() {
    this.visible = false;
    this.viewer.close(true);
    this.peek.hide(true);
    this._setHover(-1);
    this.root.hidden = true;
    document.documentElement.classList.remove("pu--active");
    if (stage.app && this.gridRoot) {
      stage.updaters.delete(this._update);
      stage.app.stage.removeChildren();
      stage.detach();
    }
  }

  destroy() {
    this.destroyed = true;
    this.hide();
    if (bridge.onNeed) bridge.onNeed = null;
    clearTimeout(this.retryTimer);
    this.ro.disconnect();
    this.offSettings();
    for (const t of this.tiles.values()) t.unbind();
    this.tiles.clear();
    this.gridRoot?.destroy({ children: true });
    this.viewer.destroy();
    this.peek.destroy();
    this.root.remove();
  }

  exit() {
    this.hooks.onExit();
  }

  navigate(url) {
    this.hooks.onNavigate(url);
  }

  _ensureScene() {
    if (this.gridRoot) return;
    this.gridRoot = new Container();
    this.gridLayer = new Container();
    this.gridRoot.addChild(this.gridLayer);
    this.viewer.build();
    this.peek.build();
  }

  /** Esc: peek, then viewer */
  escape() {
    if (this.peek.visible) {
      this.peek.hide();
      return true;
    }
    if (this.viewer.isOpen) {
      this.viewer.close();
      return true;
    }
    return false;
  }

  /* --------------------------------------------------------------- events */

  _bindEvents() {
    let lastW = 0, lastH = 0;
    this.ro = new ResizeObserver(() => {
      const w = this.root.clientWidth, h = this.root.clientHeight;
      if (!w || !h || (w === lastW && h === lastH) || !stage.app) return;
      lastW = w;
      lastH = h;
      stage.resize(w, h);
      this.relayout(false);
      this.viewer.onResize();
    });
    this.ro.observe(this.root);

    this.offSettings = onSettingChange(key => {
      if (key === "cols") this.relayout(true);
      else if (key === "quality") this._rebindAll();
    });

    const host = this.host;
    host.addEventListener("wheel", e => this._onWheel(e), { passive: false });
    this.root.addEventListener("pointermove", e => this._onPointerMove(e));
    host.addEventListener("pointerleave", () => {
      this.pointer.inside = false;
      if (!this.viewer.isOpen) this._setHover(-1);
    });
    host.addEventListener("pointerdown", e => this._onPointerDown(e));
    // Middle button: no autoscroll
    host.addEventListener("mousedown", e => {
      if (e.button === 1) e.preventDefault();
    });
    host.addEventListener("contextmenu", e => {
      if (this.viewer.isOpen) {
        e.preventDefault();
        this.viewer.close();
      }
    });
    this.root.addEventListener("click", e => {
      if (e.target.closest?.(".pu--status-pill .pu--retry-feed")) {
        this.retries = 0;
        this.error = null;
        this.loadMore();
      }
    });
  }

  _onWheel(e) {
    e.preventDefault();
    if (this.viewer.isOpen) {
      this.viewer.onWheel(e);
      return;
    }
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? stage.height : 1;
    this.target = Math.min(this.maxScroll, Math.max(0, this.target + e.deltaY * unit));
    this.peek.hide();
    this.scrollbar.flash();
  }

  _onPointerMove(e) {
    const p = this.pointer;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    p.inside = true;
    this.toolbar.pointerAt(p.y);
    if (e.clientX > stage.width - 24) this.scrollbar.flash();
    if (this.viewer.isOpen) {
      this.viewer.onPointerMove(e);
      return;
    }
    if (this._drag) return;
    if (dx || dy) this._hoverFromPointer(Math.abs(dx) + Math.abs(dy) > 2);
  }

  _onPointerDown(e) {
    if (this.viewer.isOpen) {
      this.viewer.onPointerDown(e);
      return;
    }
    if (e.button !== 0 && e.button !== 1) return;
    const startX = e.clientX, startY = e.clientY, startScroll = this.target;
    const button = e.button;
    let dragging = false;
    let lastY = startY, lastT = performance.now(), vel = 0;
    capture(this.host, e.pointerId);

    const move = ev => {
      const d = Math.abs(ev.clientY - startY) + Math.abs(ev.clientX - startX);
      if (!dragging && button === 0 && d > DRAG_SLOP) {
        dragging = true;
        this._drag = true;
        this.peek.hide();
        this._setHover(-1);
        this.host.classList.add("dragging");
      }
      if (dragging) {
        const now = performance.now();
        const dtm = Math.max(1, now - lastT);
        vel = vel * 0.6 + ((lastY - ev.clientY) / dtm) * 0.4;
        lastY = ev.clientY;
        lastT = now;
        this.target = Math.min(this.maxScroll, Math.max(0, startScroll - (ev.clientY - startY)));
        this.scrollY = this.target;
        this._needsCull = true;
      }
    };
    const up = ev => {
      this.host.removeEventListener("pointermove", move);
      this.host.removeEventListener("pointerup", up);
      this.host.removeEventListener("pointercancel", up);
      if (dragging) {
        this._drag = false;
        this.host.classList.remove("dragging");
        // Fling: keep going in the direction of the drag
        if (performance.now() - lastT < 80) {
          this.target = Math.min(this.maxScroll, Math.max(0, this.target + vel * 320));
        }
        return;
      }
      if (ev.type === "pointercancel") return;
      this._click(ev, button);
    };
    this.host.addEventListener("pointermove", move);
    this.host.addEventListener("pointerup", up);
    this.host.addEventListener("pointercancel", up);
  }

  _click(e, button) {
    const idx = this._indexAt(e.clientX, e.clientY);
    const illust = this.items[idx];
    if (!illust) return;
    if (button === 1) {
      this.bookmark(illust, { x: e.clientX, y: e.clientY });
      return;
    }
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      window.open(`/en/artworks/${illust.id}`, "_blank", "noopener");
      return;
    }
    this.openViewer(idx);
  }

  /* ---------------------------------------------------------------- hover */

  _indexAt(x, y) {
    return this.layout.hit(x, y + this.scrollY);
  }

  _hoverFromPointer(moved) {
    const p = this.pointer;
    if (!p.inside || this._drag || this.viewer.isOpen) return;
    const fast = Math.abs(this.velocity) > HOVER_MAX_SPEED;
    const idx = fast ? -1 : this._indexAt(p.x, p.y);
    const changed = idx !== this.hoverIndex;
    this._setHover(idx);
    const tile = this.tiles.get(idx);
    if (!tile) return;
    if (tile.illust.pageCount > 1) {
      const r = tile.rect;
      tile.setScrub(Math.min(0.999, Math.max(0, (p.x - r.x) / r.w)));
    }
    if (changed && this.peek.visible) this.peek.hide();
    if ((changed || moved) && !this.peek.visible) {
      clearTimeout(this._peekTimer);
      this._peekTimer = setTimeout(() => {
        if (this.hoverIndex === idx && !this.viewer.isOpen && !this._drag) this.peek.show(tile);
      }, PEEK_DELAY);
    }
  }

  _setHover(idx) {
    if (idx === this.hoverIndex) return;
    clearTimeout(this._peekTimer);
    this.tiles.get(this.hoverIndex)?.setHover(false);
    this.hoverIndex = idx;
    const tile = this.tiles.get(idx);
    if (tile) {
      tile.setHover(true);
      this.hoverInfo.show(tile.illust);
      this._overlayKey = "";
    } else {
      this.hoverInfo.hide();
      this.peek.hide();
    }
  }

  onTileScrub(tile) {
    if (this.peek.visible && this.peek.tile === tile) this.peek.syncPage();
  }

  /* --------------------------------------------------------------- frame */

  _update(dt) {
    const prev = this.scrollY;
    const max = this.maxScroll;
    if (this.target > max) this.target = max;
    const diff = this.target - this.scrollY;
    let active = false;
    if (Math.abs(diff) > 0.4) {
      this.scrollY += diff * (1 - Math.exp(-dt / SCROLL_TAU));
      active = true;
    } else if (diff !== 0) {
      this.scrollY = this.target;
      active = true;
    }
    const moved = this.scrollY - prev;
    this.velocity = dt > 0 ? moved / dt : 0;

    if (active || this._needsCull) {
      this._needsCull = false;
      this.gridLayer.y = -Math.round(this.scrollY * stage.dpr) / stage.dpr;
      this._cull();
      this.scrollbar.update(max ? this.scrollY / max : 0, stage.height / this.layout.height);
      if (moved > 2) this.toolbar.autoHide(this.scrollY, 1);
      else if (moved < -2) this.toolbar.autoHide(this.scrollY, -1);
      if (moved && Math.abs(this.velocity) <= HOVER_MAX_SPEED) this._hoverFromPointer(false);
      else if (Math.abs(this.velocity) > HOVER_MAX_SPEED) this._setHover(-1);
      if (this._nearBottom()) this.loadMore();
      active = true;
    } else if (this.hoverIndex >= 0 && Math.abs(this.velocity) === 0 && this.pointer.inside && !this.viewer.isOpen) {
      // Scrolling just settled: give the hover back to whatever is under the pointer
      if (this._indexAt(this.pointer.x, this.pointer.y) !== this.hoverIndex) this._hoverFromPointer(false);
    }
    this._placeOverlay();
    return active;
  }

  _placeOverlay() {
    const tile = this.tiles.get(this.hoverIndex);
    if (!tile || !this.hoverInfo.shown) return;
    const r = this.tileScreenRect(this.hoverIndex);
    const key = `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`;
    if (key === this._overlayKey) return;
    this._overlayKey = key;
    this.hoverInfo.place(r.x, r.y, r.w, r.h);
  }

  _cull() {
    const H = stage.height;
    const top = this.scrollY - H * 0.75, bottom = this.scrollY + H * 1.75;
    const viewTop = this.scrollY, viewBottom = this.scrollY + H;
    const fast = Math.abs(this.velocity) > 3;
    const wanted = new Set();
    this.layout.forRange(top, bottom, i => wanted.add(i));

    for (const [i, tile] of this.tiles) {
      if (wanted.has(i) || i === this.hiddenIndex) continue;
      if (i === this.hoverIndex) this._setHover(-1);
      tile.unbind();
      this._pool.push(tile);
      this.tiles.delete(i);
    }
    for (const i of wanted) {
      const r = this.layout.rects[i];
      const inView = r.y + r.h > viewTop && r.y < viewBottom;
      const prio = inView ? PRIO.visible : fast ? PRIO.far : PRIO.near;
      let tile = this.tiles.get(i);
      if (tile) {
        tile.setPriority(prio);
        continue;
      }
      tile = this._pool.pop() || new Tile(this);
      if (!tile.view.parent) this.gridLayer.addChild(tile.view);
      tile.bind(i, this.items[i], r, prio);
      if (i === this.hiddenIndex) tile.view.visible = false;
      this.tiles.set(i, tile);
    }
    // Keep the hovered tile drawn on top of newly bound ones
    const hovered = this.tiles.get(this.hoverIndex);
    if (hovered) this.gridLayer.addChild(hovered.view);
  }

  _rebindAll() {
    for (const [i, t] of this.tiles) {
      t.unbind();
      this._pool.push(t);
      this.tiles.delete(i);
    }
    this.hoverIndex = -1;
    this._needsCull = true;
  }

  /* -------------------------------------------------------------- layout */

  _cols() {
    if (settings.cols) return settings.cols;
    const w = stage.width || window.innerWidth;
    return Math.max(2, Math.min(8, Math.round(w / 320)));
  }

  relayout(animate) {
    if (!this.gridRoot) return;
    const W = stage.width;
    // Keep the work at the top of the view in place across the change
    let anchor = -1, anchorOffset = 0;
    this.layout.forRange(this.scrollY, this.scrollY + 1, i => {
      if (anchor < 0 || i < anchor) anchor = i;
    });
    if (anchor >= 0) anchorOffset = (this.layout.rects[anchor].y - this.scrollY) / this.layout.rects[anchor].h;

    const old = new Map();
    for (const [i, t] of this.tiles) old.set(i, { ...t.rect });
    if (!this.layout.configure(W, this._cols())) {
      this._needsCull = true;
      return;
    }
    if (anchor >= 0) {
      const r = this.layout.rects[anchor];
      this.scrollY = this.target = Math.min(this.maxScroll, Math.max(0, r.y - anchorOffset * r.h));
    }
    this.gridLayer.y = -this.scrollY;
    this._setHover(-1);
    this._cull();

    const H = stage.height;
    for (const [i, tile] of this.tiles) {
      const to = this.layout.rects[i];
      const from = old.get(i);
      gsap.killTweensOf(tile.rect);
      if (!animate || !from) {
        tile.setRect(to);
        if (animate) {
          tile.view.alpha = 0;
          stage.to(tile.view, { alpha: 1, duration: 0.4, delay: 0.15 });
        }
        continue;
      }
      const proxy = { ...from };
      const dist = Math.abs(to.y - this.scrollY - H / 2) / H;
      tile.setRect(from);
      stage.to(proxy, {
        x: to.x, y: to.y, w: to.w, h: to.h,
        duration: 0.55, ease: "expo.inOut", delay: Math.min(0.15, dist * 0.08),
        onUpdate: () => tile.index === i && tile.setRect(proxy),
        onComplete: () => tile.index === i && tile.setRect(to),
      });
    }
    this._needsCull = true;
    stage.invalidate();
  }

  /** Screen rect of an item, including the hover lift and the grid's depth scale */
  tileScreenRect(i) {
    const r = this.tiles.get(i)?.rect || this.layout.rects[i];
    if (!r) return null;
    const tile = this.tiles.get(i);
    const s = tile ? tile.view.scale.x : 1;
    const g = this.gridRoot;
    const gs = g ? g.scale.x : 1;
    const cx = stage.width / 2, cy = stage.height / 2;
    const w = r.w * s, h = r.h * s;
    const x = r.x + r.w / 2 - w / 2;
    const y = r.y + r.h / 2 - h / 2 - this.scrollY;
    return { x: cx + (x - cx) * gs, y: cy + (y - cy) * gs, w: w * gs, h: h * gs };
  }

  /** Scrolls instantly so item i sits in view (used behind the viewer) */
  ensureVisible(i) {
    const r = this.layout.rects[i];
    if (!r) return;
    const H = stage.height;
    if (r.y >= this.scrollY + 60 && r.y + r.h <= this.scrollY + H) return;
    this.scrollY = this.target = Math.min(this.maxScroll, Math.max(0, r.y + r.h / 2 - H / 2));
    this.gridLayer.y = -this.scrollY;
    this._cull();
    stage.invalidate();
  }

  setHidden(i) {
    const prev = this.tiles.get(this.hiddenIndex);
    if (prev) prev.view.visible = true;
    this.hiddenIndex = i;
    const t = this.tiles.get(i);
    if (t) t.view.visible = false;
    stage.invalidate();
  }

  _nearBottom() {
    return this.layout.height - (this.target + stage.height) < stage.height * 1.5;
  }

  /* ------------------------------------------------------------- loading */

  async loadMore({ background = false } = {}) {
    if (this.loading || this.done || this.destroyed || (!this.visible && !background)) return;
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
        this.retryTimer = setTimeout(() => this.loadMore({ background }), 1000 * 2 ** this.retries);
      } else {
        toast(`Could not load more works: ${e.message}`, "error");
      }
    } finally {
      this.loading = false;
      if (!this.destroyed) {
        this.updateStatus();
        if (!this.error && !this.done && this.visible && this.gridRoot && this._nearBottom()) {
          requestAnimationFrame(() => this.loadMore());
        }
      }
    }
  }

  appendBatch(list) {
    for (const illust of list) {
      this.items.push(illust);
      this.byId.set(illust.id, illust);
      this.layout.append(illust.height / illust.width);
    }
    bridge.add(list.map(masterUrl));
    this.viewer.onItemsAdded();
    this._needsCull = true;
    stage.invalidate();
    this.toolbar.update();
  }

  updateStatus() {
    let html = "";
    if (this.loading) html = `<span class="pu--spinner"></span> Loading`;
    else if (this.error) {
      html = this.retries <= MAX_RETRIES
        ? `Could not load: ${escapeHTML(this.error.message)}. Retrying...`
        : `Could not load: ${escapeHTML(this.error.message)} <button type="button" class="pu--retry-feed">Retry</button>`;
    } else if (this.done && !this.items.length) html = "Nothing here.";
    this.statusEl.innerHTML = html;
    this.statusEl.classList.toggle("on", !!html);
    this.toolbar.update();
  }

  /* ------------------------------------------------------------ bookmark */

  async bookmark(illust, at) {
    if (!illust || illust._busy) return;
    illust._busy = true;
    const before = illust.bookmarked;
    illust.bookmarked = !before;
    this._renderHearts(illust);
    if (at) heartPop(this.root, at.x, at.y, !before);
    illust.bookmarked = before;
    try {
      await toggleBookmark(illust);
    } catch (e) {
      illust.bookmarked = before;
      toast(`Bookmark failed: ${e.message}`, "error");
    } finally {
      illust._busy = false;
      this._renderHearts(illust);
    }
  }

  _renderHearts(illust) {
    for (const t of this.tiles.values()) if (t.illust === illust) t.setBookmarked(illust.bookmarked);
    if (this.hoverInfo.illust === illust) this.hoverInfo.sync();
    this.viewer.syncHeart(illust);
  }

  /* -------------------------------------------------------------- viewer */

  openViewer(i) {
    if (!this.items[i]) return;
    this.peek.hide(true);
    this._setHover(-1);
    clearTimeout(this._peekTimer);
    this.viewer.open(i);
  }
}

function capture(el, id) {
  try { el.setPointerCapture(id); } catch { }
}

