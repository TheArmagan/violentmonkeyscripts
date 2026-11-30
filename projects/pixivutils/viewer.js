// Fullscreen viewer on the canvas. The picture grows out of its tile and flies back into it;
// pages and works slide; double-click zooms, drag pans or flicks it away; filmstrip below.

import { Container } from "pixi.js";
import gsap from "gsap";
import { getPages } from "./api.js";
import { ClipImage, containRect, coverRect, texAspect } from "./clipimage.js";
import { Filmstrip } from "./filmstrip.js";
import { bridge } from "./bridge.js";
import { masterUrl, thumbUrl } from "./feeds.js";
import { loader } from "./loader.js";
import { solid, stage } from "./stage.js";
import { PRIO } from "./tile.js";
import { ICONS, toast } from "./ui.js";
import { parseHTML } from "./utils.js";

const BACKDROP = 0.975;
const GRID_DEPTH = 0.965;
const NAV_ZONE = 0.16; // fraction of the width on each side that steps back / forward
const STRIP_SPACE = 70;
const DISMISS_PX = 120;
const IDLE_MS = 1600;

export class Viewer {
  /** @param {import("./grid.js").Grid} grid */
  constructor(grid) {
    this.grid = grid;
    this.isOpen = false;
    this.index = -1;
    this.page = 0;
    this.pages = null;
    this.original = false;
    this.zoomed = false;
    this.layer = null;
    this._token = 0;
    this._pre = [];
    this._wheelAcc = 0;
    this._wheelAt = 0;
    this._idleTimer = 0;
    this._spinTimer = 0;
    this._gesture = null;

    this.ui = parseHTML(`
      <div class="pu--viewer-ui">
        <div class="pu--viewer-bar">
          <span class="pu--viewer-counter"></span>
          <div class="pu--viewer-meta">
            <a class="pu--viewer-title" target="_blank" rel="noopener"></a>
            <a class="pu--viewer-user" target="_blank" rel="noopener"></a>
          </div>
          <span class="pu--spacer"></span>
          <button type="button" class="pu--btn pu-heart" title="Bookmark (middle-click)" aria-label="Bookmark">${ICONS.heart}</button>
          <button type="button" class="pu--btn pu-orig" title="Original quality">Original</button>
          <a class="pu--btn pu-open" target="_blank" rel="noopener" title="Open on pixiv">${ICONS.external}</a>
          <button type="button" class="pu--btn pu-close" title="Close (right-click)" aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="pu--viewer-nav prev">${ICONS.back}</div>
        <div class="pu--viewer-nav next">${ICONS.back}</div>
        <span class="pu--spinner pu--viewer-spinner"></span>
      </div>
    `);
    const $ = sel => this.ui.querySelector(sel);
    this.bar = $(".pu--viewer-bar");
    this.counter = $(".pu--viewer-counter");
    this.title = $(".pu--viewer-title");
    this.user = $(".pu--viewer-user");
    this.heart = $(".pu-heart");
    this.origBtn = $(".pu-orig");
    this.openLink = $(".pu-open");
    this.navPrev = $(".prev");
    this.navNext = $(".next");
    this.spinner = $(".pu--viewer-spinner");
    this.heart.addEventListener("click", () => this.bookmark());
    this.origBtn.addEventListener("click", () => this.toggleOriginal());
    $(".pu-close").addEventListener("click", () => this.close());
    this.bar.addEventListener("pointerdown", e => e.stopPropagation());
    grid.root.appendChild(this.ui);
  }

  build() {
    this.layer = new Container();
    this.backdrop = solid(0x050505, 0);
    this.imgA = new ClipImage();
    this.imgB = new ClipImage();
    this.cur = this.imgA;
    this.out = this.imgB;
    this.strip = new Filmstrip(this);
    this.layer.addChild(this.backdrop, this.imgB, this.imgA, this.strip.view);
    this.layer.visible = false;
  }

  destroy() {
    this.close(true);
    this.layer?.destroy({ children: true });
    this.ui.remove();
  }

  get illust() {
    return this.grid.items[this.index];
  }

  /* ------------------------------------------------------------ geometry */

  _area() {
    const W = stage.width, H = stage.height;
    return { x: 20, y: 16, w: W - 40, h: H - 16 - STRIP_SPACE };
  }

  _aspect(index = this.index, page = this.page) {
    const pg = index === this.index ? this.pages?.[page] : null;
    if (pg?.width) return pg.height / pg.width;
    const it = this.grid.items[index];
    return it?.width ? it.height / it.width : 1;
  }

  _fit(aspect = this._aspect()) {
    return containRect(this._area(), aspect);
  }

  /** Natural size of the current page in CSS px (for 100% zoom) */
  _natural() {
    const pg = this.pages?.[this.page];
    const it = this.illust;
    const w = pg?.width || it?.width || 1200;
    const h = pg?.height || it?.height || 1200;
    return { w: w / stage.dpr, h: h / stage.dpr };
  }

  /* ---------------------------------------------------------- open/close */

  open(index) {
    if (!this.layer || !this.grid.items[index]) return;
    const grid = this.grid;
    this._killMotion();
    this.isOpen = true;
    this.index = index;
    this.page = 0;
    this.pages = null;
    this.zoomed = false;
    this.root = grid.root;
    grid.root.classList.add("pu--viewing");

    const W = stage.width, H = stage.height;
    const g = grid.gridRoot;
    g.pivot.set(W / 2, H / 2);
    g.position.set(W / 2, H / 2);

    const tile = grid.tiles.get(index);
    const src = tile?.shownSource() || { tex: null, url: null };
    const from = grid.tileScreenRect(index) || { x: W / 2 - 50, y: H / 2 - 50, w: 100, h: 100 };
    grid.setHidden(index);

    const img = this.cur;
    this.out.reset();
    this.out.visible = false;
    img.reset();
    img.visible = true;
    img.alpha = 1;
    img.setLo(src.tex);
    img.hold(loader.claim(src.url));
    const aspect = this._aspect();
    const start = coverRect(from, src.tex ? texAspect(src.tex, aspect) : aspect);
    Object.assign(img.s, {
      x: start.x, y: start.y, w: start.w, h: start.h,
      cx: from.x, cy: from.y, cw: from.w, ch: from.h, r: 9, shadow: 0.9,
    });
    img.apply();
    this.layer.visible = true;

    // The image itself: lifts off the grid, unclips and settles at full size
    const to = this._fit(aspect);
    this._motion = [
      stage.to(img.s, {
        x: to.x, y: to.y, w: to.w, h: to.h, cx: to.x, cy: to.y, cw: to.w, ch: to.h, r: 0,
        duration: 0.5, ease: "expo.out",
        onUpdate: () => img.apply(),
      }),
      stage.to(img.s, { shadow: 0, duration: 0.5, delay: 0.15, ease: "power1.out", onUpdate: () => img.apply() }),
      stage.to(this.backdrop, { alpha: BACKDROP, duration: 0.42, ease: "power2.out" }),
      stage.to(g.scale, { x: GRID_DEPTH, y: GRID_DEPTH, duration: 0.5, ease: "expo.out" }),
    ];
    this.backdrop.width = W;
    this.backdrop.height = H;
    this.strip.show(0.12);
    gsap.fromTo(this.bar, { autoAlpha: 0, y: -12 }, { autoAlpha: 1, y: 0, duration: 0.35, delay: 0.12, ease: "power2.out" });
    this._renderMeta();
    this._renderCounter();
    this._poke();
    this._load(++this._token);
    this._loadPages(this._token);
  }

  /** @param {boolean} [instant] skip the animation (grid hidden / destroyed) */
  close(instant = false) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._killMotion();
    this._token++;
    this._releasePre();
    clearTimeout(this._idleTimer);
    clearTimeout(this._spinTimer);
    this.spinner.classList.remove("on");
    const grid = this.grid;
    grid.root.classList.remove("pu--viewing", "pu--idle");
    gsap.to(this.bar, { autoAlpha: 0, duration: 0.15, overwrite: true });
    this.navPrev.classList.remove("on");
    this.navNext.classList.remove("on");
    this.strip.hide(instant);
    const g = grid.gridRoot;
    const finish = () => {
      if (this.isOpen) return;
      grid.setHidden(-1);
      this.layer.visible = false;
      this.imgA.reset();
      this.imgB.reset();
      g.scale.set(1);
      this.backdrop.alpha = 0;
      stage.invalidate();
    };
    if (instant || !this.layer) {
      if (this.layer) finish();
      return;
    }

    // Fly back into the tile, wherever it is now
    grid.ensureVisible(this.index);
    if (grid.hiddenIndex !== this.index) grid.setHidden(this.index);
    const prevScale = g.scale.x;
    g.scale.set(1);
    const to = grid.tileScreenRect(this.index);
    g.scale.set(prevScale);
    const img = this.cur;
    this.out.visible = false;
    this.zoomed = false;
    const dur = 0.42;
    if (to) {
      const tex = img.lo.texture;
      const start = coverRect(to, tex && tex.frame.width > 1 ? texAspect(tex) : this._aspect());
      this._motion = [
        stage.to(img.s, {
          x: start.x, y: start.y, w: start.w, h: start.h, cx: to.x, cy: to.y, cw: to.w, ch: to.h, r: 9,
          duration: dur, ease: "power3.inOut",
          onUpdate: () => img.apply(),
        }),
        stage.to(img.s, { shadow: 0.7, duration: dur * 0.5, yoyo: true, repeat: 1, ease: "sine.inOut" }),
      ];
    } else {
      this._motion = [stage.to(img, { alpha: 0, duration: 0.25 })];
    }
    this._motion.push(
      stage.to(this.backdrop, { alpha: 0, duration: dur, ease: "power2.inOut" }),
      stage.to(g.scale, { x: 1, y: 1, duration: dur, ease: "power3.inOut", onComplete: finish }),
    );
  }

  _killMotion() {
    for (const t of this._motion || []) t.kill();
    this._motion = null;
    gsap.killTweensOf([this.cur?.s, this.out?.s, this.cur, this.out, this.backdrop, this.grid.gridRoot?.scale].filter(Boolean));
  }

  onResize() {
    if (!this.layer) return;
    this.backdrop.width = stage.width;
    this.backdrop.height = stage.height;
    this.strip.onResize();
    if (!this.isOpen) return;
    this._killMotion();
    this.zoomed = false;
    this.cur.setRect(this._fit());
    this.out.visible = false;
  }

  onItemsAdded() {
    if (!this.layer) return;
    this.strip.syncItems();
    if (this.isOpen) this._renderCounter();
  }

  /* ---------------------------------------------------------- navigation */

  step(dir) {
    if (!this.isOpen) return;
    const n = this.pages?.length ?? this.illust?.pageCount ?? 1;
    const next = this.page + dir;
    if (next >= 0 && next < n) this.go(this.index, next, dir);
    else this.work(dir);
  }

  work(dir) {
    const i = this.index + dir;
    if (i < 0) return;
    if (i >= this.grid.items.length) {
      this.grid.loadMore({ background: true });
      toast(this.grid.done ? "End of feed" : "Loading more...");
      return;
    }
    this.go(i, 0, dir);
  }

  jump(i) {
    if (i === this.index || !this.grid.items[i]) return;
    this.go(i, 0, i > this.index ? 1 : -1);
  }

  /** Slides from the current picture to (index, page) */
  go(index, page, dir) {
    const workChanged = index !== this.index;
    this._killMotion();
    // Old preloads are released only after the new loads claimed their urls, so an image that
    // was already downloading (usually the one we are moving to) is reused, not cancelled
    const oldPre = this._takePre();
    const token = ++this._token;

    // Outgoing picture slides away and fades
    const out = this.cur;
    this.cur = this.out;
    this.out = out;
    this.layer.addChildAt(this.cur, this.layer.getChildIndex(this.out) + 1);
    this.layer.addChild(this.strip.view); // the strip always stays on top
    out.visible = true;
    const W = stage.width;
    const shift = W * 0.14 * dir;
    const os = out.s;
    this._motion = [
      stage.to(os, {
        x: os.x - shift + os.w * 0.04, y: os.y + os.h * 0.04, w: os.w * 0.92, h: os.h * 0.92,
        cx: os.cx - shift + os.cw * 0.04, cy: os.cy + os.ch * 0.04, cw: os.cw * 0.92, ch: os.ch * 0.92,
        duration: 0.34, ease: "power2.out", onUpdate: () => out.apply(),
      }),
      stage.to(out, { alpha: 0, duration: 0.26, ease: "power1.out", onComplete: () => { out.visible = false; out.reset(); } }),
    ];

    this.index = index;
    this.page = page;
    this.zoomed = false;
    if (workChanged) {
      this.pages = null;
      this.grid.setHidden(index);
      this.strip.setCurrent(index);
      this._renderMeta();
    }

    // Incoming: whatever is cached right now, sharpened when the full image arrives
    const img = this.cur;
    img.reset();
    img.visible = true;
    img.alpha = 0;
    const illust = this.illust;
    const seedUrl = page > 0 ? this.pages?.[page]?.regular : masterUrl(illust);
    let seed = loader.claim(seedUrl);
    if (!seed && page === 0) seed = loader.claim(thumbUrl(illust));
    if (seed) {
      img.setLo(seed.tex);
      img.hold(seed);
    }
    const to = this._fit();
    img.setRect({ x: to.x + shift + to.w * 0.04, y: to.y + to.h * 0.04, w: to.w * 0.92, h: to.h * 0.92 });
    this._motion.push(
      stage.to(img.s, {
        x: to.x, y: to.y, w: to.w, h: to.h, cx: to.x, cy: to.y, cw: to.w, ch: to.h,
        duration: 0.42, ease: "expo.out", onUpdate: () => img.apply(),
      }),
      stage.to(img, { alpha: 1, duration: 0.3, ease: "power1.out" }),
    );

    if (this.grid.items.length - index < 8) this.grid.loadMore({ background: true });
    this._renderCounter();
    this._load(token);
    if (workChanged) this._loadPages(token);
    for (const h of oldPre) h.release();
  }

  /* ------------------------------------------------------------- loading */

  _url(page = this.page, original = this.original) {
    const pg = this.pages?.[page];
    if (original) return pg?.original || null;
    if (pg) return pg.regular;
    return page === 0 ? masterUrl(this.illust) : null;
  }

  /** Loads the sharp image for the current page into the current ClipImage */
  _load(token) {
    const url = this._url();
    if (!url) return; // waiting for the page list
    const img = this.cur;
    const w = this.original || this.zoomed ? 0 : this._fit().w * stage.dpr * 1.1;
    clearTimeout(this._spinTimer);
    let done = false;
    this._spinTimer = setTimeout(() => {
      if (!done && token === this._token) this.spinner.classList.add("on");
    }, 280);
    img.hold(loader.use(url, w, PRIO.viewer, tex => {
      done = true;
      if (token !== this._token) return;
      this.spinner.classList.remove("on");
      // The first texture fades in directly; later ones crossfade over it
      if (img.lo.texture.frame.width <= 1) {
        img.setLo(tex);
        img.alpha = Math.max(img.alpha, 0.001);
        stage.invalidate();
      } else img.setHi(tex);
      this._preload(token);
    }, () => {
      done = true;
      if (token !== this._token) return;
      this.spinner.classList.remove("on");
      if (this._failedUrl !== url) toast("Image failed to load", "error");
      this._failedUrl = url;
    }));
  }

  _loadPages(token) {
    const illust = this.illust;
    getPages(illust.id).then(pages => {
      if (!this.isOpen || this.illust !== illust) return;
      this.pages = pages;
      this._renderCounter();
      if (pages.length > 1) bridge.add(pages.map(p => p.regular));
      if (this.original || this.page > 0) this._load(this._token);
      this._preload(this._token);
    }).catch(e => {
      if (this.illust === illust) toast(`Could not load pages: ${e.message}`, "error");
    });
  }

  _preload(token) {
    if (token !== this._token) return;
    const old = this._takePre();
    const w = this._fit().w * stage.dpr * 1.1;
    const urls = [];
    if (this.pages) {
      if (this.pages[this.page + 1]) urls.push(this.pages[this.page + 1].regular);
      if (this.pages[this.page - 1]) urls.push(this.pages[this.page - 1].regular);
    }
    const next = this.grid.items[this.index + 1];
    if (next && (!this.pages || this.page >= this.pages.length - 2)) urls.push(masterUrl(next));
    const prev = this.grid.items[this.index - 1];
    if (prev && this.page === 0) urls.push(masterUrl(prev));
    this._pre = urls.map(u => loader.use(u, w, PRIO.near));
    for (const h of old) h.release();
  }

  _takePre() {
    const list = this._pre;
    this._pre = [];
    return list;
  }

  _releasePre() {
    for (const h of this._takePre()) h.release();
  }

  /* ------------------------------------------------------------- actions */

  bookmark(at) {
    const illust = this.illust;
    if (!illust) return;
    this.grid.bookmark(illust, at);
  }

  toggleOriginal() {
    this.original = !this.original;
    this.origBtn.classList.toggle("on", this.original);
    this._token++;
    this._load(this._token);
  }

  syncHeart(illust) {
    if (illust !== this.illust) return;
    this.heart.classList.toggle("bookmarked", illust.bookmarked);
    this.heart.classList.toggle("busy", !!illust._busy);
    this.heart.setAttribute("aria-pressed", String(illust.bookmarked));
  }

  /* --------------------------------------------------------------- zoom */

  toggleZoom(px, py) {
    if (this.zoomed) {
      this.zoomed = false;
      this._animateTo(this._fit(), 0.4);
      return;
    }
    const fit = this._fit();
    const nat = this._natural();
    let w = nat.w, h = nat.h;
    // Small images: zoom to twice the fitted size instead of 100%
    if (w < fit.w * 1.3) {
      w = fit.w * 2;
      h = fit.h * 2;
    }
    const s = this.cur.s;
    const rx = (px - s.x) / s.w, ry = (py - s.y) / s.h;
    this.zoomed = true;
    this._animateTo(this._clampPan({ x: px - rx * w, y: py - ry * h, w, h }), 0.45);
    // 1:1 deserves the full-resolution file
    if (!this.original) {
      const url = this._url(this.page, true);
      if (url) {
        const token = this._token;
        this.cur.hold(loader.use(url, 0, PRIO.viewer, tex => {
          if (token === this._token && this.zoomed) this.cur.setHi(tex, 0.2);
        }));
      }
    }
  }

  _zoomBy(factor, px, py) {
    const s = this.cur.s;
    const fit = this._fit();
    const nat = this._natural();
    const maxW = Math.max(nat.w * 3, fit.w * 4);
    let w = Math.min(maxW, Math.max(fit.w, s.w * factor));
    if (w <= fit.w * 1.01) {
      this.zoomed = false;
      this._animateTo(fit, 0.25);
      return;
    }
    const k = w / s.w;
    const rect = { x: px - (px - s.x) * k, y: py - (py - s.y) * k, w, h: s.h * k };
    this.zoomed = true;
    this.cur.setRect(this._clampPan(rect));
  }

  _clampPan(r) {
    const W = stage.width, H = stage.height;
    const x = r.w <= W ? (W - r.w) / 2 : Math.min(0, Math.max(W - r.w, r.x));
    const y = r.h <= H ? (H - r.h) / 2 : Math.min(0, Math.max(H - r.h, r.y));
    return { x, y, w: r.w, h: r.h };
  }

  _animateTo(r, duration, ease = "expo.out") {
    const img = this.cur;
    gsap.killTweensOf(img.s);
    stage.to(img.s, {
      x: r.x, y: r.y, w: r.w, h: r.h, cx: r.x, cy: r.y, cw: r.w, ch: r.h, r: 0,
      duration, ease, onUpdate: () => img.apply(),
    });
  }

  /* ---------------------------------------------------------------- input */

  onWheel(e) {
    this._poke();
    if (this.strip.contains(e.clientX, e.clientY)) {
      this.strip.onWheel(e);
      return;
    }
    if (this.zoomed) {
      const unit = e.deltaMode === 1 ? 40 : 1;
      this._zoomBy(Math.exp(-e.deltaY * unit * 0.0016), e.clientX, e.clientY);
      return;
    }
    const now = performance.now();
    if (now - this._wheelAt > 260) this._wheelAcc = 0;
    this._wheelAt = now;
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1;
    this._wheelAcc += e.deltaY * unit;
    if (Math.abs(this._wheelAcc) < 50 || now - (this._stepAt || 0) < 200) return;
    this._stepAt = now;
    const dir = this._wheelAcc > 0 ? 1 : -1;
    this._wheelAcc = 0;
    this.step(dir);
  }

  onPointerMove(e) {
    this._poke();
    const x = e.clientX, y = e.clientY, W = stage.width;
    this.strip.onPointerMove(x, y);
    const inStrip = this.strip.contains(x, y);
    this.navPrev.classList.toggle("on", !inStrip && !this.zoomed && x < W * NAV_ZONE && this.index + this.page > 0);
    this.navNext.classList.toggle("on", !inStrip && !this.zoomed && x > W * (1 - NAV_ZONE));
  }

  onPointerDown(e) {
    const x0 = e.clientX, y0 = e.clientY;
    const button = e.button;
    if (button === 1) {
      e.preventDefault();
      this.bookmark({ x: x0, y: y0 });
      return;
    }
    if (button !== 0) return;
    const host = this.grid.host;
    try { host.setPointerCapture(e.pointerId); } catch { }
    const img = this.cur;
    const start = { ...img.s };
    const onImage = this._onImage(x0, y0);
    let mode = null; // "pan" | "dismiss"
    const fit = this._fit();
    const H = stage.height;

    const move = ev => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!mode) {
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        if (this.zoomed) mode = "pan";
        else if (onImage && Math.abs(dy) > Math.abs(dx)) {
          mode = "dismiss";
          this._killMotion();
        } else return;
        host.classList.add("dragging");
      }
      if (mode === "pan") {
        img.setRect(this._clampPan({ x: start.x + dx, y: start.y + dy, w: start.w, h: start.h }));
      } else {
        // Shrinks and follows the pointer; the backdrop thins out with distance
        const t = Math.min(1, Math.abs(dy) / (H * 0.55));
        const k = 1 - Math.min(0.4, (Math.abs(dy) / H) * 0.75);
        const w = fit.w * k, h = fit.h * k;
        const cx = fit.x + fit.w / 2 + dx, cy = fit.y + fit.h / 2 + dy;
        img.setRect({ x: cx - w / 2, y: cy - h / 2, w, h }, 9 * t);
        this.backdrop.alpha = BACKDROP * (1 - t * 0.85);
        const gs = GRID_DEPTH + (1 - GRID_DEPTH) * t;
        this.grid.gridRoot.scale.set(gs);
        this.strip.view.alpha = 0.7 * (1 - t);
      }
    };
    const up = ev => {
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      host.classList.remove("dragging");
      if (mode === "dismiss") {
        if (Math.abs(ev.clientY - y0) > DISMISS_PX) {
          this.close();
        } else {
          // Spring back
          this._animateTo(fit, 0.45, "back.out(1.4)");
          stage.to(this.backdrop, { alpha: BACKDROP, duration: 0.3 });
          stage.to(this.grid.gridRoot.scale, { x: GRID_DEPTH, y: GRID_DEPTH, duration: 0.3 });
          stage.to(this.strip.view, { alpha: 0.7, duration: 0.3 });
        }
        return;
      }
      if (mode || ev.type === "pointercancel") return;
      this._click(ev);
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
  }

  _click(e) {
    const x = e.clientX, y = e.clientY, W = stage.width;
    const si = this.strip.indexAt(x, y);
    if (si >= 0) {
      this.jump(si);
      return;
    }
    if (this.strip.contains(x, y)) return;
    // Double-click zooms; a single click waits briefly so it doesn't also step
    const now = performance.now();
    if (this._lastClick && now - this._lastClick.t < 300 && Math.hypot(x - this._lastClick.x, y - this._lastClick.y) < 20) {
      clearTimeout(this._clickTimer);
      this._lastClick = null;
      if (this._onImage(x, y) || this.zoomed) this.toggleZoom(x, y);
      return;
    }
    this._lastClick = { t: now, x, y };
    const inNav = !this.zoomed && (x < W * NAV_ZONE || x > W * (1 - NAV_ZONE));
    if (inNav) {
      // Stepping is immediate: double-clicking the edges just steps twice
      this._lastClick = null;
      this.step(x < W / 2 ? -1 : 1);
      return;
    }
    if (this._onImage(x, y) || this.zoomed) return;
    clearTimeout(this._clickTimer);
    this._clickTimer = setTimeout(() => {
      if (this.isOpen && this._lastClick?.t === now) this.close();
    }, 220);
  }

  _onImage(x, y) {
    const s = this.cur.s;
    return x >= s.cx && x <= s.cx + s.cw && y >= s.cy && y <= s.cy + s.ch;
  }

  /** Shows the controls and the cursor, hides them again when the mouse rests */
  _poke() {
    const root = this.grid.root;
    root.classList.remove("pu--idle");
    if (this.bar.style.visibility === "hidden" && this.isOpen) {
      gsap.to(this.bar, { autoAlpha: 1, y: 0, duration: 0.2, overwrite: true });
    }
    clearTimeout(this._idleTimer);
    this._idleTimer = setTimeout(() => {
      if (!this.isOpen || this.bar.matches(":hover")) return;
      root.classList.add("pu--idle");
      gsap.to(this.bar, { autoAlpha: 0, y: -8, duration: 0.35, overwrite: true });
    }, IDLE_MS);
  }

  /* -------------------------------------------------------------- render */

  _renderMeta() {
    const illust = this.illust;
    this.title.textContent = illust.title || "(untitled)";
    this.title.href = `/en/artworks/${illust.id}`;
    this.user.textContent = illust.userName;
    this.user.href = `/en/users/${illust.userId}/artworks`;
    this.openLink.href = `/en/artworks/${illust.id}`;
    this.syncHeart(illust);
  }

  _renderCounter() {
    const illust = this.illust;
    if (!illust) return;
    const n = this.pages?.length ?? illust.pageCount;
    const pages = n > 1 ? `${this.page + 1} / ${n}` : "";
    this.counter.textContent = `${pages}${pages ? "   " : ""}${this.index + 1} of ${this.grid.items.length}`;
  }
}
