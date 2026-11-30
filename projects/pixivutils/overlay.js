// DOM bits that sit over the canvas: hover info on a tile, the scrollbar, the heart pop.
// Text stays in the DOM so it is crisp and links behave like links.

import gsap from "gsap";
import { ICONS } from "./ui.js";
import { parseHTML } from "./utils.js";

export class HoverInfo {
  /** @param {(illust: any) => void} onHeart */
  constructor(onHeart) {
    this.el = parseHTML(`
      <div class="pu--hover-info">
        <div class="pu--hi-text">
          <a class="pu--hi-title" target="_blank" rel="noopener"></a>
          <a class="pu--hi-user" target="_blank" rel="noopener"></a>
        </div>
        <button type="button" class="pu-heart" title="Bookmark (middle-click the image)" aria-label="Bookmark">${ICONS.heart}</button>
      </div>
    `);
    this.title = this.el.querySelector(".pu--hi-title");
    this.user = this.el.querySelector(".pu--hi-user");
    this.heart = this.el.querySelector(".pu-heart");
    this.illust = null;
    this.shown = false;
    this.heart.addEventListener("click", e => {
      e.stopPropagation();
      if (this.illust) onHeart(this.illust);
    });
    // Clicks on the links and the heart must not also open the viewer
    this.el.addEventListener("pointerdown", e => e.stopPropagation());
  }

  show(illust) {
    if (this.illust !== illust) {
      this.illust = illust;
      this.title.textContent = illust.title || "(untitled)";
      this.title.href = `/en/artworks/${illust.id}`;
      this.user.textContent = illust.userName;
      this.user.href = `/en/users/${illust.userId}/artworks`;
      this.heart.dataset.id = illust.id;
      this.sync();
    }
    if (!this.shown) {
      this.shown = true;
      gsap.to(this.el, { autoAlpha: 1, duration: 0.2, ease: "power1.out", overwrite: true });
    }
  }

  hide() {
    if (!this.shown) return;
    this.shown = false;
    gsap.to(this.el, { autoAlpha: 0, duration: 0.15, overwrite: true });
  }

  /** Keeps the heart in step with the illust's bookmark state */
  sync() {
    const i = this.illust;
    if (!i) return;
    this.heart.classList.toggle("bookmarked", i.bookmarked);
    this.heart.classList.toggle("busy", !!i._busy);
    this.heart.setAttribute("aria-pressed", String(i.bookmarked));
  }

  /** Screen rect of the tile (already scaled) */
  place(x, y, w, h) {
    const s = this.el.style;
    s.width = `${w}px`;
    s.transform = `translate3d(${x}px, ${y + h}px, 0) translateY(-100%)`;
  }
}

/** A heart that pops over a point when something gets bookmarked */
export function heartPop(root, x, y, on) {
  const el = parseHTML(`<div class="pu--heart-pop${on ? "" : " off"}">${ICONS.heart}</div>`);
  root.appendChild(el);
  gsap.set(el, { x, y, xPercent: -50, yPercent: -50, scale: 0.3, opacity: 0 });
  gsap.timeline({ onComplete: () => el.remove() })
    .to(el, { scale: 1.15, opacity: 1, duration: 0.28, ease: "back.out(2.5)" })
    .to(el, { scale: 1, duration: 0.12 })
    .to(el, { opacity: 0, scale: 1.3, y: y - 20, duration: 0.35, ease: "power1.in" }, "+=0.25");
}

/** Slim custom scrollbar: appears while scrolling or when the pointer is near the right edge */
export class Scrollbar {
  /** @param {{ onDrag: (fraction: number) => void }} hooks */
  constructor(hooks) {
    this.el = parseHTML(`<div class="pu--scrollbar"><div class="pu--scrollthumb"></div></div>`);
    this.thumb = this.el.firstElementChild;
    this.hooks = hooks;
    this._hideTimer = 0;
    this.visible = false;
    this.dragging = false;
    this._frac = 0;
    this._size = 1;

    this.thumb.addEventListener("pointerdown", e => {
      e.preventDefault();
      e.stopPropagation();
      this.dragging = true;
      this.thumb.setPointerCapture(e.pointerId);
      const startY = e.clientY, startFrac = this._frac;
      const track = this.el.clientHeight - this.thumb.offsetHeight;
      const move = ev => {
        if (track > 0) hooks.onDrag(Math.min(1, Math.max(0, startFrac + (ev.clientY - startY) / track)));
      };
      const up = () => {
        this.dragging = false;
        this.thumb.removeEventListener("pointermove", move);
        this.thumb.removeEventListener("pointerup", up);
        this.thumb.removeEventListener("pointercancel", up);
        this.flash();
      };
      this.thumb.addEventListener("pointermove", move);
      this.thumb.addEventListener("pointerup", up);
      this.thumb.addEventListener("pointercancel", up);
    });
    // Click on the track jumps there
    this.el.addEventListener("pointerdown", e => {
      if (e.target !== this.el) return;
      e.stopPropagation();
      const r = this.el.getBoundingClientRect();
      hooks.onDrag(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    });
  }

  /** @param {number} frac scroll position 0..1  @param {number} size visible fraction 0..1 */
  update(frac, size) {
    this._frac = frac;
    this._size = size;
    const h = this.el.clientHeight || 1;
    const th = Math.max(36, h * Math.min(1, size));
    this.thumb.style.height = `${th}px`;
    this.thumb.style.transform = `translateY(${(h - th) * frac}px)`;
    this.el.classList.toggle("none", size >= 1);
  }

  flash() {
    this.el.classList.add("on");
    clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      if (!this.dragging) this.el.classList.remove("on");
    }, 900);
  }
}
