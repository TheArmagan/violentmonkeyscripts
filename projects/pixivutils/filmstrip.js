// Thumbnail strip along the bottom of the viewer. Collapsed and dim until the pointer
// comes near; hovering lifts items, clicking jumps, the wheel scrolls it sideways.

import { Container, Graphics, Sprite, Texture } from "pixi.js";
import gsap from "gsap";
import { thumbUrl } from "./feeds.js";
import { loader } from "./loader.js";
import { stage } from "./stage.js";
import { PRIO } from "./tile.js";

const ITEM_H = 80;
const GAP = 5;
const BOTTOM = 12;
const COLLAPSED = 0.55;
const NEAR = 150; // px from the bottom edge that expand the strip

export class Filmstrip {
  /** @param {import("./viewer.js").Viewer} viewer */
  constructor(viewer) {
    this.viewer = viewer;
    this.grid = viewer.grid;
    this.view = new Container();
    this.content = new Container();
    this.highlight = new Graphics();
    this.view.addChild(this.content, this.highlight);
    this.view.alpha = 0;
    this.view.visible = false;

    /** x and width of every item in strip space */
    this.xs = [];
    this.ws = [];
    this.scrollX = 0;
    this.targetX = 0;
    this.manualUntil = 0;
    this.expanded = false;
    this.scale = COLLAPSED;
    this.hover = -1;
    this.current = -1;
    /** @type {Map<number, { sprite: Sprite, handle: any }>} */
    this.items = new Map();
    this._pool = [];
    this.hl = { x: 0, w: 0 };
    this._update = this._update.bind(this);
  }

  get visible() {
    return this.view.visible;
  }

  /* -------------------------------------------------------- lifecycle */

  show(delay = 0) {
    this.syncItems();
    this.view.visible = true;
    this.scale = COLLAPSED;
    this.expanded = false;
    this.scrollX = this.targetX = this._centerOf(this.viewer.index);
    this.current = this.viewer.index;
    this._placeHighlight(false);
    this._applyTransform();
    stage.updaters.add(this._update);
    stage.to(this.view, { alpha: 0.7, duration: 0.3, delay, overwrite: true });
  }

  hide(instant = false) {
    stage.updaters.delete(this._update);
    gsap.killTweensOf(this.view);
    const done = () => {
      this.view.visible = false;
      for (const [i] of this.items) this._unbind(i);
    };
    if (instant) {
      this.view.alpha = 0;
      done();
    } else {
      stage.to(this.view, { alpha: 0, duration: 0.2, overwrite: true, onComplete: done });
    }
  }

  destroy() {
    this.hide(true);
    this.view.destroy({ children: true });
  }

  /** Lays out items added to the feed since the last call */
  syncItems() {
    const items = this.grid.items;
    for (let i = this.xs.length; i < items.length; i++) {
      const it = items[i];
      const ratio = Math.min(2, Math.max(0.5, it.height / it.width || 1));
      const w = Math.round(ITEM_H / ratio);
      const x = i ? this.xs[i - 1] + this.ws[i - 1] + GAP : 0;
      this.xs.push(x);
      this.ws.push(w);
    }
  }

  /* ----------------------------------------------------------- input */

  /** Whether a screen point is over the (current) strip area */
  contains(x, y) {
    return this.view.visible && y > stage.height - BOTTOM - ITEM_H * this.scale - 8;
  }

  indexAt(x, y) {
    if (!this.contains(x, y)) return -1;
    const lx = (x - stage.width / 2) / this.scale + stage.width / 2 + this.scrollX;
    let lo = 0, hi = this.xs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lx < this.xs[mid]) hi = mid - 1;
      else if (lx > this.xs[mid] + this.ws[mid]) lo = mid + 1;
      else return mid;
    }
    return -1;
  }

  onPointerMove(x, y) {
    const near = y > stage.height - NEAR;
    if (near !== this.expanded) {
      this.expanded = near;
      stage.to(this, { scale: near ? 1 : COLLAPSED, duration: 0.35, ease: "expo.out", overwrite: true, onUpdate: () => this._applyTransform() });
      stage.to(this.view, { alpha: near ? 1 : 0.7, duration: 0.25 });
    }
    const idx = near ? this.indexAt(x, y) : -1;
    if (idx !== this.hover) {
      this._lift(this.hover, false);
      this.hover = idx;
      this._lift(idx, true);
    }
    // Resting near either end of the strip scrolls it that way
    if (near) {
      const edge = stage.width * 0.08;
      this._edgeSpeed = x < edge ? -(1 - x / edge) : x > stage.width - edge ? (x - (stage.width - edge)) / edge : 0;
    } else {
      this._edgeSpeed = 0;
    }
  }

  onWheel(e) {
    const unit = e.deltaMode === 1 ? 40 : 1;
    const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    this.targetX += d * 1.4;
    this.manualUntil = performance.now() + 4000;
  }

  /** Called when the viewer moves to another work */
  setCurrent(i) {
    this.current = i;
    if (performance.now() > this.manualUntil || !this._inView(i)) this.targetX = this._centerOf(i);
    this.manualUntil = 0;
    this._placeHighlight(true);
  }

  /* ------------------------------------------------------------ frame */

  _update(dt) {
    let active = false;
    if (this._edgeSpeed) {
      this.targetX += this._edgeSpeed * dt * 1.2;
      this.manualUntil = performance.now() + 4000;
    }
    const maxX = Math.max(0, (this.xs.at(-1) ?? 0) + (this.ws.at(-1) ?? 0) - stage.width / 2);
    this.targetX = Math.min(maxX, Math.max(-stage.width / 2, this.targetX));
    const diff = this.targetX - this.scrollX;
    if (Math.abs(diff) > 0.3) {
      this.scrollX += diff * (1 - Math.exp(-dt / 90));
      active = true;
    } else if (diff) {
      this.scrollX = this.targetX;
      active = true;
    }
    this.content.x = -this.scrollX;
    this.highlight.x = -this.scrollX;
    this._cull();
    // Close to the end of what is loaded: ask the feed for more
    const right = this.scrollX + stage.width / this.scale;
    if ((this.xs.at(-1) ?? 0) - right < stage.width) this.grid.loadMore();
    return active;
  }

  _applyTransform() {
    const W = stage.width, H = stage.height;
    this.view.pivot.set(W / 2, ITEM_H);
    this.view.position.set(W / 2, H - BOTTOM);
    this.view.scale.set(this.scale);
  }

  onResize() {
    this._applyTransform();
  }

  _centerOf(i) {
    if (this.xs[i] === undefined) return this.scrollX;
    return this.xs[i] + this.ws[i] / 2 - stage.width / 2;
  }

  _inView(i) {
    const x = this.xs[i];
    if (x === undefined) return false;
    const half = stage.width / 2 / this.scale;
    const c = this.scrollX + stage.width / 2;
    return x > c - half && x + this.ws[i] < c + half;
  }

  _cull() {
    const half = stage.width / 2 / this.scale;
    const c = this.scrollX + stage.width / 2;
    const left = c - half - 200, right = c + half + 200;
    for (const [i] of this.items) {
      const x = this.xs[i];
      if (x + this.ws[i] < left || x > right) this._unbind(i);
    }
    // Binary search the first visible item
    let lo = 0, hi = this.xs.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.xs[mid] + this.ws[mid] < left) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < this.xs.length && this.xs[i] <= right; i++) {
      if (!this.items.has(i)) this._bind(i);
    }
  }

  _bind(i) {
    const illust = this.grid.items[i];
    if (!illust) return;
    const sprite = this._pool.pop() || new Sprite(Texture.EMPTY);
    sprite.texture = Texture.WHITE;
    sprite.tint = 0x1c1c1c;
    sprite.alpha = 1;
    sprite.position.set(this.xs[i], i === this.hover ? -8 : 0);
    sprite.width = this.ws[i];
    sprite.height = ITEM_H;
    this.content.addChild(sprite);
    const rec = { sprite, handle: null, crop: null };
    // Registered first: a cached texture arrives synchronously
    this.items.set(i, rec);
    rec.handle = loader.use(thumbUrl(illust), this.ws[i] * stage.dpr, PRIO.near, tex => {
      if (this.items.get(i) !== rec) return;
      rec.crop?.destroy(false);
      rec.crop = cropTexture(tex, this.ws[i], ITEM_H);
      sprite.texture = rec.crop || tex;
      sprite.tint = 0xffffff;
      sprite.width = this.ws[i];
      sprite.height = ITEM_H;
      stage.invalidate();
    });
  }

  _unbind(i) {
    const rec = this.items.get(i);
    if (!rec) return;
    this.items.delete(i);
    gsap.killTweensOf(rec.sprite);
    rec.handle?.release();
    rec.sprite.texture = Texture.EMPTY;
    rec.crop?.destroy(false);
    rec.sprite.removeFromParent();
    this._pool.push(rec.sprite);
  }

  _lift(i, on) {
    const rec = this.items.get(i);
    if (!rec) return;
    stage.to(rec.sprite, { y: on ? -8 : 0, duration: 0.25, ease: "power3.out", overwrite: true });
  }

  _placeHighlight(animate) {
    const i = this.current;
    if (this.xs[i] === undefined) {
      this.highlight.clear();
      return;
    }
    const to = { x: this.xs[i], w: this.ws[i] };
    const draw = () => {
      this.highlight.clear().roundRect(this.hl.x - 3, -3, this.hl.w + 6, ITEM_H + 6, 5).stroke({ color: 0xffffff, width: 2.5, alpha: 0.95 });
    };
    gsap.killTweensOf(this.hl);
    if (!animate) {
      Object.assign(this.hl, to);
      draw();
      return;
    }
    stage.to(this.hl, { ...to, duration: 0.4, ease: "expo.out", onUpdate: draw });
  }
}

/** Centre-crops a texture to the box aspect */
function cropTexture(tex, w, h) {
  const tw = tex.frame.width, th = tex.frame.height;
  const box = h / w, a = th / tw;
  if (Math.abs(a - box) / box < 0.02) return null;
  let fx = 0, fy = 0, fw = tw, fh = th;
  if (a > box) {
    fh = tw * box;
    fy = (th - fh) * 0.25;
  } else {
    fw = th / box;
    fx = (tw - fw) / 2;
  }
  return new Texture({ source: tex.source, frame: new (tex.frame.constructor)(fx, fy, fw, fh) });
}
