// Hold-to-peek: rest the pointer on a tile and a larger preview grows out of it.

import { Container } from "pixi.js";
import gsap from "gsap";
import { ClipImage, containRect, coverRect, texAspect } from "./clipimage.js";
import { masterUrl } from "./feeds.js";
import { loader } from "./loader.js";
import { stage } from "./stage.js";
import { PRIO } from "./tile.js";

const MARGIN = 16;

export class Peek {
  /** @param {import("./grid.js").Grid} grid */
  constructor(grid) {
    this.grid = grid;
    this.layer = null;
    this.img = null;
    this.tile = null;
    this.visible = false;
    this._page = -1;
    this._tl = null;
  }

  build() {
    this.layer = new Container();
    this.img = new ClipImage();
    this.layer.addChild(this.img);
    this.layer.visible = false;
  }

  destroy() {
    this.img?.reset();
    this.layer?.destroy({ children: true });
  }

  /** @param {import("./tile.js").Tile} tile */
  show(tile) {
    const src = tile.shownSource();
    if (!src.tex || !this.layer) return;
    const from = this.grid.tileScreenRect(tile.index);
    if (!from) return;
    this.tile = tile;
    this.visible = true;
    this._page = -1;

    const aspect = this._aspect(tile, src.tex);
    const to = this._target(from, aspect);
    // Nothing to gain when the tile is already about as big as the preview would be
    if (to.w < from.w * 1.15) {
      this.visible = false;
      this.tile = null;
      return;
    }

    const img = this.img;
    img.reset();
    img.setLo(src.tex);
    img.hold(loader.claim(src.url));
    const start = coverRect(from, texAspect(src.tex, aspect));
    Object.assign(img.s, {
      x: start.x, y: start.y, w: start.w, h: start.h,
      cx: from.x, cy: from.y, cw: from.w, ch: from.h, r: 9, shadow: 0.6,
    });
    img.apply();
    gsap.killTweensOf(this.layer);
    this.layer.visible = true;
    this.layer.alpha = 1;
    this._tl?.kill();
    this._tl = stage.to(img.s, {
      x: to.x, y: to.y, w: to.w, h: to.h, cx: to.x, cy: to.y, cw: to.w, ch: to.h, r: 12, shadow: 1,
      duration: 0.42, ease: "expo.out",
      onUpdate: () => img.apply(),
    });
    this._target_ = to;
    this.syncPage();
  }

  /** Loads the sharp version of whatever page the tile is scrubbed to */
  syncPage() {
    const tile = this.tile;
    if (!tile || !this.visible) return;
    const page = tile.page;
    if (page === this._page) return;
    this._page = page;
    const url = page > 0 ? tile.pages?.[page]?.regular : masterUrl(tile.illust);
    if (!url) return;
    // Show the tile's page right away, then the sharp one
    const now = tile.shownSource();
    if (now.tex && page > 0) this.img.setHi(now.tex, 0);
    const w = (this._target_?.w || 600) * stage.dpr;
    // Held by the image until it is reset, so nothing on screen can be evicted
    this.img.hold(loader.use(url, w, PRIO.peek, tex => {
      if (this.tile === tile && this._page === page) this.img.setHi(tex, page > 0 ? 0.12 : 0.25);
    }));
  }

  hide(instant = false) {
    if (!this.visible) return;
    this.visible = false;
    const tile = this.tile;
    this.tile = null;
    this._tl?.kill();
    if (instant || !this.layer) {
      if (this.layer) this.layer.visible = false;
      this.img?.reset();
      stage.invalidate();
      return;
    }
    // Shrink back toward the tile while fading
    const from = tile?.index >= 0 ? this.grid.tileScreenRect(tile.index) : null;
    const img = this.img;
    const to = from || img.visibleRect;
    this._tl = stage.to(img.s, {
      x: to.x, y: to.y, w: to.w, h: to.h, cx: to.x, cy: to.y, cw: to.w, ch: to.h, r: 9, shadow: 0,
      duration: 0.22, ease: "power2.in",
      onUpdate: () => img.apply(),
    });
    stage.to(this.layer, {
      alpha: 0, duration: 0.22, ease: "power1.in",
      onComplete: () => {
        if (this.visible) return;
        this.layer.visible = false;
        img.reset();
      },
    });
  }

  _aspect(tile, tex) {
    const pg = tile.page > 0 ? tile.pages?.[tile.page] : null;
    if (pg) return pg.height / pg.width;
    const i = tile.illust;
    return i.width && i.height ? i.height / i.width : texAspect(tex);
  }

  /** Preview rect on the roomier side of the tile */
  _target(from, aspect) {
    const W = stage.width, H = stage.height;
    const maxH = H * 0.9, maxW = W * 0.5;
    const left = from.x - MARGIN * 2, right = W - (from.x + from.w) - MARGIN * 2;
    const sideW = Math.max(left, right);
    let area;
    if (sideW >= 260) {
      const x = right >= left ? from.x + from.w + MARGIN : from.x - MARGIN - Math.min(sideW, maxW);
      area = { x, y: MARGIN + 50, w: Math.min(sideW, maxW), h: H - MARGIN * 2 - 50 };
    } else {
      area = { x: MARGIN, y: MARGIN + 50, w: W - MARGIN * 2, h: H - MARGIN * 2 - 50 };
    }
    const fit = containRect({ x: area.x, y: area.y, w: area.w, h: Math.min(area.h, maxH) }, aspect);
    // Hug the tile: align the preview's side to it and centre it vertically on the tile
    if (sideW >= 260) fit.x = right >= left ? area.x : area.x + area.w - fit.w;
    fit.y = Math.min(H - MARGIN - fit.h, Math.max(MARGIN + 50, from.y + from.h / 2 - fit.h / 2));
    return fit;
  }
}

