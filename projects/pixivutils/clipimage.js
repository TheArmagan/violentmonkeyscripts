// An image drawn at one rect and clipped to another, with rounded corners and a soft shadow.
// Tweening both rects is what lets a cropped tile "unclip" into the full picture.

import { Container, Graphics, Sprite, Texture } from "pixi.js";
import gsap from "gsap";
import { layoutShadow, makeShadow, stage } from "./stage.js";

/** Rect of the full image placed so that it covers `box` the way a tile crops it (top-aligned) */
export function coverRect(box, aspect) {
  const boxAspect = box.h / box.w;
  if (aspect > boxAspect) return { x: box.x, y: box.y, w: box.w, h: box.w * aspect };
  const w = box.h / aspect;
  return { x: box.x - (w - box.w) / 2, y: box.y, w, h: box.h };
}

/** Largest rect with `aspect` (h / w) that fits inside `area`, centred */
export function containRect(area, aspect, maxW = Infinity) {
  let w = Math.min(area.w, maxW);
  let h = w * aspect;
  if (h > area.h) {
    h = area.h;
    w = h / aspect;
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

export function texAspect(tex, fallback = 1) {
  return tex && tex.frame.width ? tex.frame.height / tex.frame.width : fallback;
}

export class ClipImage extends Container {
  constructor() {
    super();
    this.shadow = makeShadow();
    this.holder = new Container();
    this.lo = new Sprite(Texture.EMPTY);
    this.hi = new Sprite(Texture.EMPTY);
    this.hi.alpha = 0;
    this.holder.addChild(this.lo, this.hi);
    this.clipG = new Graphics();
    this.addChild(this.shadow, this.holder, this.clipG);
    /** Image rect (x,y,w,h), clip rect (cx,cy,cw,ch), corner radius r, shadow alpha */
    this.s = { x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, cw: 1, ch: 1, r: 0, shadow: 0 };
    this._hiTex = null;
    /** @type {{ release: () => void }[]} texture claims released on reset() */
    this._holds = [];
  }

  /** Keeps a loader claim alive for as long as this image shows its texture */
  hold(handle) {
    if (handle) this._holds.push(handle);
  }

  setLo(tex) {
    this.lo.texture = tex || Texture.EMPTY;
  }

  /** Crossfades a sharper texture over the current one */
  setHi(tex, fade = 0.25) {
    if (!tex || tex === this._hiTex) return;
    this._hiTex = tex;
    if (this.lo.texture === tex) return;
    this.hi.texture = tex;
    gsap.killTweensOf(this.hi);
    if (!fade) {
      this._promote();
      return;
    }
    this.hi.alpha = 0;
    stage.to(this.hi, { alpha: 1, duration: fade, ease: "power1.out", onComplete: () => this._promote() });
  }

  _promote() {
    this.lo.texture = this.hi.texture;
    this.hi.alpha = 0;
    stage.invalidate();
  }

  reset() {
    gsap.killTweensOf(this.hi);
    this.lo.texture = Texture.EMPTY;
    this.hi.texture = Texture.EMPTY;
    this.hi.alpha = 0;
    this._hiTex = null;
    const holds = this._holds;
    this._holds = [];
    for (const h of holds) h.release();
  }

  /** Image rect and clip rect at once (no crop) */
  setRect(r, radius = 0) {
    Object.assign(this.s, { x: r.x, y: r.y, w: r.w, h: r.h, cx: r.x, cy: r.y, cw: r.w, ch: r.h, r: radius });
    this.apply();
  }

  apply() {
    const s = this.s;
    for (const sp of [this.lo, this.hi]) {
      sp.position.set(s.x, s.y);
      sp.width = Math.max(1, s.w);
      sp.height = Math.max(1, s.h);
    }
    // Only pay for a stencil mask while something is actually cropped or rounded
    const clipped = s.r > 0.3 || s.cx > s.x + 0.5 || s.cy > s.y + 0.5 || s.cx + s.cw < s.x + s.w - 0.5 || s.cy + s.ch < s.y + s.h - 0.5;
    if (clipped) {
      this.clipG.clear().roundRect(s.cx, s.cy, Math.max(1, s.cw), Math.max(1, s.ch), Math.max(0, s.r)).fill({ color: 0xffffff });
      this.holder.mask = this.clipG;
      this.clipG.visible = true;
    } else if (this.holder.mask) {
      this.holder.mask = null;
      this.clipG.clear();
      this.clipG.visible = false;
    }
    this.shadow.alpha = s.shadow;
    if (s.shadow > 0.01) layoutShadow(this.shadow, s.cx, s.cy, s.cw, s.ch);
    stage.invalidate();
  }

  /** Current clip rect (what is visible) */
  get visibleRect() {
    const s = this.s;
    return { x: s.cx, y: s.cy, w: s.cw, h: s.ch };
  }
}
