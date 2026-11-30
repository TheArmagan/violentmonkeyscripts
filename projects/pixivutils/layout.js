// Masonry math: shortest-column placement, incremental append, range queries and hit tests.
// Pure data; the grid turns these rects into sprites.

export const MAX_RATIO = 2.4; // clamp very tall works (height / width)

export class MasonryLayout {
  /** @param {{ gap?: number, padX?: number, padTop?: number, padBottom?: number }} [opts] */
  constructor({ gap = 10, padX = 14, padTop = 64, padBottom = 120 } = {}) {
    this.gap = gap;
    this.padX = padX;
    this.padTop = padTop;
    this.padBottom = padBottom;
    this.width = 0;
    this.cols = 1;
    this.colW = 0;
    /** @type {number[]} height / width of every item (clamped) */
    this.ratios = [];
    /** @type {{ x: number, y: number, w: number, h: number, col: number }[]} */
    this.rects = [];
    /** @type {number[][]} item indices per column, in increasing y */
    this.columns = [];
    this.colHeights = [];
  }

  get count() {
    return this.rects.length;
  }

  /** Total content height including padding */
  get height() {
    let max = 0;
    for (const h of this.colHeights) if (h > max) max = h;
    return (max || this.padTop) + this.padBottom;
  }

  /** Sets width / column count and re-places every item. Returns true when anything moved. */
  configure(width, cols) {
    cols = Math.max(1, cols | 0);
    if (width === this.width && cols === this.cols) return false;
    this.width = width;
    this.cols = cols;
    this.colW = Math.max(40, (width - this.padX * 2 - this.gap * (cols - 1)) / cols);
    this.rects = [];
    this.columns = Array.from({ length: cols }, () => []);
    this.colHeights = new Array(cols).fill(this.padTop);
    for (const r of this.ratios) this._place(r);
    return true;
  }

  /** @param {number} ratio height / width of the image */
  append(ratio) {
    const r = Math.min(MAX_RATIO, ratio > 0 && isFinite(ratio) ? ratio : 1);
    this.ratios.push(r);
    return this._place(r);
  }

  _place(r) {
    let col = 0;
    for (let c = 1; c < this.cols; c++) if (this.colHeights[c] < this.colHeights[col] - 0.5) col = c;
    const w = this.colW;
    const h = Math.round(w * r);
    const x = this.padX + col * (w + this.gap);
    const y = this.colHeights[col];
    const index = this.rects.length;
    const rect = { x, y, w, h, col };
    this.rects.push(rect);
    this.columns[col].push(index);
    this.colHeights[col] = y + h + this.gap;
    return rect;
  }

  /** Calls fn(index) for every item overlapping [top, bottom] */
  forRange(top, bottom, fn) {
    for (const list of this.columns) {
      // first item whose bottom edge is below `top`
      let lo = 0, hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const r = this.rects[list[mid]];
        if (r.y + r.h < top) lo = mid + 1;
        else hi = mid;
      }
      for (let i = lo; i < list.length; i++) {
        const idx = list[i];
        if (this.rects[idx].y > bottom) break;
        fn(idx);
      }
    }
  }

  /** Index of the item under a content-space point, or -1 */
  hit(x, y) {
    const col = Math.floor((x - this.padX) / (this.colW + this.gap));
    if (col < 0 || col >= this.cols) return -1;
    const list = this.columns[col];
    let lo = 0, hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = this.rects[list[mid]];
      if (y < r.y) hi = mid - 1;
      else if (y > r.y + r.h) lo = mid + 1;
      else return x >= r.x && x <= r.x + r.w ? list[mid] : -1;
    }
    return -1;
  }
}
