// One card on the canvas grid. Pooled: bind() to an illust, unbind() when it scrolls away.

import { BitmapText, Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import gsap from "gsap";
import { getPages } from "./api.js";
import { masterUrl, thumbUrl } from "./feeds.js";
import { bucketFor, loader } from "./loader.js";
import { Corners, layoutShadow, makeShadow, solid, stage } from "./stage.js";

const BG = 0x0a0a0a;
const PLACEHOLDER = 0x161616;
export const HOVER_SCALE = 1.035;

export const PRIO = { viewer: 100, peek: 90, page: 85, hover: 80, visible: 50, near: 20, far: 5 };

/** A sprite whose texture is cropped like CSS `object-fit: cover` (top-aligned for tall works) */
class CoverSprite extends Sprite {
  constructor() {
    super(Texture.EMPTY);
    this.full = null;
    this._view = null;
    this.boxW = 0;
    this.boxH = 0;
  }

  setFull(tex) {
    this.full = tex;
    this._crop();
  }

  setBox(w, h) {
    if (w === this.boxW && h === this.boxH) return;
    this.boxW = w;
    this.boxH = h;
    this._crop();
  }

  _crop() {
    const tex = this.full;
    if (!tex || tex.destroyed || !this.boxW) {
      this._swap(Texture.EMPTY);
      return;
    }
    const tw = tex.frame.width, th = tex.frame.height;
    const boxAspect = this.boxH / this.boxW;
    const texAspect = th / tw;
    let frame = null;
    if (texAspect > boxAspect * 1.01) frame = new Rectangle(0, 0, tw, Math.max(1, tw * boxAspect));
    else if (texAspect < boxAspect * 0.99) {
      const fw = Math.max(1, th / boxAspect);
      frame = new Rectangle((tw - fw) / 2, 0, fw, th);
    }
    this._swap(frame ? new Texture({ source: tex.source, frame }) : tex, !!frame);
    this.width = this.boxW;
    this.height = this.boxH;
  }

  _swap(tex, owned = false) {
    const old = this._view;
    this.texture = tex;
    this._view = owned ? tex : null;
    old?.destroy(false);
  }

  clear() {
    this.full = null;
    this._swap(Texture.EMPTY);
    this.alpha = 0;
  }
}

export class Tile {
  /** @param {import("./grid.js").Grid} grid */
  constructor(grid) {
    this.grid = grid;
    this.view = new Container();
    this.shadow = makeShadow();
    this.bg = solid(PLACEHOLDER);
    this.thumb = new CoverSprite();
    this.hd = new CoverSprite();
    this.pageSprite = new CoverSprite();
    this.badges = new Container();
    this.bar = new Graphics();
    this.corners = new Corners(BG);
    this.view.addChild(this.shadow, this.bg, this.thumb, this.hd, this.pageSprite, this.badges, this.bar, this.corners);

    this.heartBadge = new Sprite(stage.textures.heart);
    this.heartBadge.width = this.heartBadge.height = 20;
    this.pill = new Container();
    this.pillBg = new Graphics();
    this.pillText = new BitmapText({ text: "", style: { fontFamily: "Arial", fontSize: 11, fontWeight: "bold", fill: 0xffffff } });
    this.pill.addChild(this.pillBg, this.pillText);
    this.r18 = new Container();
    const r18bg = new Graphics().roundRect(0, 0, 34, 17, 4).fill({ color: 0xd6345a });
    const r18t = new BitmapText({ text: "R-18", style: { fontFamily: "Arial", fontSize: 10, fontWeight: "bold", fill: 0xffffff } });
    r18t.position.set(5, 3);
    this.r18.addChild(r18bg, r18t);
    this.badges.addChild(this.heartBadge, this.pill, this.r18);

    this.index = -1;
    this.illust = null;
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
    this.hovered = false;
    this.page = 0;
    this.pages = null;
    this._thumbH = null;
    this._hdH = null;
    this._pageH = new Map();
    this._thumbBucket = 0;
    this._stale = [];
    this._fallback = false;
    this._hdTimer = 0;
    this._token = 0;
  }

  /* ------------------------------------------------------------ binding */

  bind(index, illust, rect, prio) {
    this.index = index;
    this.illust = illust;
    this._token++;
    this.view.visible = true;
    this.view.alpha = 1;
    this.view.scale.set(1);
    this.shadow.alpha = 0;
    this.thumb.clear();
    this.hd.clear();
    this.pageSprite.clear();
    this.bar.clear();
    this.page = 0;
    this.pages = null;
    this._fallback = false;
    this._thumbBucket = 0;
    this.setRect(rect);
    this._badges();
    this._loadThumb(prio);
  }

  unbind() {
    this._token++;
    clearTimeout(this._hdTimer);
    gsap.killTweensOf([this.view.scale, this.shadow, this.thumb, this.hd, this.pageSprite, this.view]);
    this._thumbH?.release();
    this._hdH?.release();
    for (const h of this._stale) h.release();
    this._stale = [];
    for (const h of this._pageH.values()) h.release();
    this._pageH.clear();
    this._thumbH = this._hdH = null;
    this.thumb.clear();
    this.hd.clear();
    this.pageSprite.clear();
    this.hovered = false;
    this.index = -1;
    this.illust = null;
    this.view.visible = false;
  }

  setRect(r) {
    this.rect = { x: r.x, y: r.y, w: r.w, h: r.h };
    const { w, h } = this.rect;
    this.view.pivot.set(w / 2, h / 2);
    this.view.position.set(r.x + w / 2, r.y + h / 2);
    this.bg.width = w;
    this.bg.height = h;
    this.thumb.setBox(w, h);
    this.hd.setBox(w, h);
    this.pageSprite.setBox(w, h);
    this.corners.layout(w, h);
    layoutShadow(this.shadow, 0, 0, w, h);
    this._layoutBadges();
    if (this.hovered && this.pages) this._drawBar();
    // Grown past the decoded size: ask for a sharper thumbnail
    if (this.illust && bucketFor(w * stage.dpr) > this._thumbBucket && this._thumbBucket) this._loadThumb(PRIO.visible);
  }

  setPriority(p) {
    this._thumbH?.setPriority(p);
  }

  /* ------------------------------------------------------------ images */

  _loadThumb(prio) {
    const illust = this.illust;
    const url = this._fallback ? masterUrl(illust) : thumbUrl(illust);
    const w = this.rect.w * stage.dpr;
    const token = this._token;
    // The previous (smaller) thumbnail stays on screen until the new one arrives
    if (this._thumbH) this._stale.push(this._thumbH);
    let sync = true;
    this._thumbBucket = bucketFor(w);
    this._thumbH = loader.use(url, w, prio, tex => {
      if (token !== this._token) return;
      this._dropStale();
      this.thumb.setFull(tex);
      if (sync || this.thumb.alpha > 0) {
        this.thumb.alpha = 1;
      } else {
        stage.to(this.thumb, { alpha: 1, duration: 0.3, ease: "power2.out" });
      }
      stage.invalidate();
    }, () => {
      if (token !== this._token) return;
      // Size-prefixed thumbnails can be missing; fall back to the master image once
      if (!this._fallback && masterUrl(illust) !== url) {
        this._fallback = true;
        this._loadThumb(prio);
      }
    });
    sync = false;
  }

  _dropStale() {
    const list = this._stale;
    this._stale = [];
    if (list.length) queueMicrotask(() => list.forEach(h => h.release()));
  }

  /** Full-detail version for the hovered size */
  _loadHD() {
    if (this._hdH || !this.illust) return;
    const url = masterUrl(this.illust);
    const w = this.rect.w * HOVER_SCALE * stage.dpr * 1.25;
    if (url === this._thumbH?.rec.url && bigger(this._thumbBucket, bucketFor(w))) return;
    const token = this._token;
    this._hdH = loader.use(url, w, PRIO.hover, tex => {
      if (token !== this._token) return;
      this.hd.setFull(tex);
      stage.to(this.hd, { alpha: 1, duration: 0.25, ease: "power1.out" });
    });
  }

  /** Url + width of the sharpest image this tile currently shows (for the viewer hand-off) */
  shownSource() {
    if (this.page > 0) {
      const h = this._pageH.get(this.page);
      if (h?.tex) return { tex: h.tex, url: h.rec.url, page: this.page };
    }
    if (this._hdH?.tex && this.hd.alpha > 0) return { tex: this._hdH.tex, url: this._hdH.rec.url, page: 0 };
    if (this._thumbH?.tex) return { tex: this._thumbH.tex, url: this._thumbH.rec.url, page: 0 };
    return { tex: null, url: null, page: this.page };
  }

  /* ------------------------------------------------------------- hover */

  setHover(on) {
    if (this.hovered === on || !this.illust) return;
    this.hovered = on;
    clearTimeout(this._hdTimer);
    const view = this.view;
    if (on) {
      // Bring to front so the shadow and the lift draw over the neighbours
      view.parent?.addChild(view);
      stage.to(view.scale, { x: HOVER_SCALE, y: HOVER_SCALE, duration: 0.4, ease: "expo.out", overwrite: true });
      stage.to(this.shadow, { alpha: 1, duration: 0.3, overwrite: true });
      // A short dwell so sweeping across the grid doesn't start a download per tile
      this._hdTimer = setTimeout(() => this._loadHD(), 70);
      if (this.illust.pageCount > 1) this._loadPages();
    } else {
      stage.to(view.scale, { x: 1, y: 1, duration: 0.35, ease: "power3.out", overwrite: true });
      stage.to(this.shadow, { alpha: 0, duration: 0.25, overwrite: true });
      this.setScrub(null);
      this.bar.clear();
      for (const [p, h] of this._pageH) if (p !== this.page) { h.release(); this._pageH.delete(p); }
    }
    this.heartBadge.visible = !on && !!this.illust?.bookmarked;
    stage.invalidate();
  }

  _loadPages() {
    const illust = this.illust;
    const token = this._token;
    getPages(illust.id).then(pages => {
      if (token !== this._token) return;
      this.pages = pages;
      if (this.hovered) {
        this._drawBar();
        // Warm the other pages so scrubbing is instant
        for (let i = 1; i < Math.min(pages.length, 12); i++) this._pageHandle(i, PRIO.near);
      }
      stage.invalidate();
    }).catch(() => { });
  }

  _pageHandle(p, prio) {
    let h = this._pageH.get(p);
    if (h) {
      h.setPriority(prio);
      return h;
    }
    const pg = this.pages?.[p];
    if (!pg) return null;
    const token = this._token;
    h = loader.use(pg.regular, this.rect.w * HOVER_SCALE * stage.dpr, prio, tex => {
      if (token !== this._token || this.page !== p) return;
      this._showPage(tex);
    });
    this._pageH.set(p, h);
    return h;
  }

  /** Pointer fraction (0..1) across the tile picks the page; null resets to the cover */
  setScrub(fraction) {
    const n = this.pages?.length || 1;
    const p = fraction == null || n < 2 ? 0 : Math.min(n - 1, Math.floor(fraction * n));
    if (p === this.page) return;
    this.page = p;
    if (p === 0) {
      stage.to(this.pageSprite, { alpha: 0, duration: 0.15, overwrite: true });
    } else {
      const h = this._pageHandle(p, PRIO.page);
      if (h?.tex) this._showPage(h.tex);
    }
    if (this.hovered) this._drawBar();
    this.grid.onTileScrub?.(this);
    stage.invalidate();
  }

  _showPage(tex) {
    gsap.killTweensOf(this.pageSprite);
    this.pageSprite.setFull(tex);
    this.pageSprite.alpha = 1;
    stage.invalidate();
  }

  _drawBar() {
    const n = this.pages?.length || 0;
    const g = this.bar;
    g.clear();
    if (n < 2) return;
    const { w } = this.rect;
    const pad = 8, gap = 3, segs = Math.min(n, 24);
    const sw = (w - pad * 2 - gap * (segs - 1)) / segs;
    const cur = Math.floor((this.page / n) * segs);
    for (let i = 0; i < segs; i++) {
      g.roundRect(pad + i * (sw + gap), 7, sw, 3, 1.5).fill({ color: 0xffffff, alpha: i === cur ? 0.95 : 0.35 });
    }
  }

  /* ------------------------------------------------------------ badges */

  _badges() {
    const illust = this.illust;
    const multi = illust.pageCount > 1;
    this.pill.visible = multi;
    if (multi) {
      this.pillText.text = String(illust.pageCount);
      const tw = this.pillText.width + 12;
      this.pillBg.clear().roundRect(0, 0, tw, 18, 9).fill({ color: 0x000000, alpha: 0.55 });
      this.pillText.position.set(6, 3);
    }
    this.r18.visible = illust.r18;
    this.heartBadge.visible = illust.bookmarked && !this.hovered;
    this._layoutBadges();
  }

  _layoutBadges() {
    const { w, h } = this.rect;
    this.pill.position.set(w - this.pill.width - 7, 7);
    this.r18.position.set(7, 7);
    this.heartBadge.position.set(w - 27, h - 27);
  }

  setBookmarked(on) {
    this.heartBadge.visible = on && !this.hovered;
    stage.invalidate();
  }
}

function bigger(a, b) {
  return (a === 0 ? Infinity : a) >= (b === 0 ? Infinity : b);
}
