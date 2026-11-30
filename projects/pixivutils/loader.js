// Image pipeline for the canvas: <img> load -> off-thread decode + downscale -> Pixi texture.
//
// The stage draws with Canvas2D, which (unlike WebGL) may draw cross-origin images it can't read.
// So pximg images load like any page image: the browser fetches them with pixiv's referer, keeps
// them in its HTTP cache and decodes them off the main thread. No GM_xmlhttpRequest, no blobs
// copied through the extension. createImageBitmap then scales each one to the size it is drawn
// at. Textures are reference counted; unused ones stay cached until the memory budget is hit.

import { ImageSource, Texture } from "pixi.js";

const MAX_ACTIVE = 6;
const LOAD_TIMEOUT = 45000; // originals can be tens of MB
const TEX_BUDGET = 360 * 1024 * 1024;
const RETRY_AFTER = 8000; // a failed url is retried after this long
const LOAD_TRIES = 2;
const DELIVER_PX_PER_FRAME = 4e6; // spreads first draws of new pictures over frames

/** Decoded widths. 0 = natural size (clamped to the GPU limit). */
const BUCKETS = [128, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096];

export function bucketFor(w) {
  for (const b of BUCKETS) if (w <= b) return b;
  return 0;
}

const bigger = (a, b) => (a === 0 ? Infinity : a) >= (b === 0 ? Infinity : b);

/**
 * @typedef {Object} Rec
 * @property {string} url
 * @property {number} bucket
 * @property {'idle'|'queued'|'loading'|'ready'|'error'} state
 * @property {Texture|null} tex
 * @property {number} bytes
 * @property {number} refs
 * @property {number} prio
 * @property {number} used
 * @property {number} errAt
 * @property {Set<Function>} waiters
 * @property {Set<Function>} failers
 * @property {(() => void)|null} abort
 */

/**
 * A claim on a texture. `tex` is set once ready (synchronously when cached).
 * @typedef {{ rec: Rec, tex: Texture|null, release: () => void, setPriority: (p: number) => void }} Handle
 */

class Loader {
  constructor() {
    /** @type {Map<string, Map<number, Rec>>} */
    this.byUrl = new Map();
    /** @type {Rec[]} */
    this.queue = [];
    this.active = 0;
    this.texBytes = 0;
    this._deliver = [];
    this._raf = 0;
    this.maxSide = 4096;
    this.onDeliver = null; // called after textures are handed out (the stage re-renders)
  }

  /* ---------------------------------------------------------------- API */

  /**
   * Claims the texture for `url` decoded at least `w` px wide.
   * `onReady(tex)` runs once (synchronously when cached); `onError()` when it can't load.
   * @returns {Handle}
   */
  use(url, w, prio, onReady, onError) {
    const rec = this._recFor(url, bucketFor(w));
    rec.refs++;
    rec.used = performance.now();
    let released = false;
    const handle = {
      rec,
      tex: null,
      release: () => {
        if (released) return;
        released = true;
        rec.refs--;
        rec.waiters.delete(ready);
        rec.failers.delete(fail);
        if (rec.refs <= 0) {
          rec.refs = 0;
          rec.used = performance.now();
          if (rec.state === "queued") this._unqueue(rec);
          else if (rec.state === "loading" && rec.abort) rec.abort();
          if (rec.state === "idle") this._forget(rec);
          this._evict();
        }
      },
      setPriority: p => {
        if (rec.state === "queued") rec.prio = p;
      },
    };
    const ready = tex => {
      if (released) return;
      handle.tex = tex;
      onReady?.(tex);
    };
    const fail = () => {
      if (!released) onError?.();
    };

    if (rec.state === "ready") {
      ready(rec.tex);
      return handle;
    }
    if (rec.state === "error") {
      if (performance.now() - rec.errAt < RETRY_AFTER) {
        queueMicrotask(fail);
        return handle;
      }
      rec.state = "idle";
    }
    rec.waiters.add(ready);
    rec.failers.add(fail);
    rec.prio = Math.max(rec.prio, prio);
    if (rec.state === "idle") this._enqueue(rec);
    return handle;
  }

  /** Best ready texture for a url at any size (no claim; use it right away) */
  peek(url) {
    const m = this.byUrl.get(url);
    if (!m) return null;
    let best = null;
    for (const r of m.values()) if (r.state === "ready" && (!best || bigger(r.bucket, best.bucket))) best = r;
    if (best) best.used = performance.now();
    return best?.tex || null;
  }

  /** Claims the biggest ready texture for a url, if any (never starts a load) */
  claim(url) {
    if (!url) return null;
    const m = this.byUrl.get(url);
    if (!m) return null;
    let best = null;
    for (const r of m.values()) if (r.state === "ready" && (!best || bigger(r.bucket, best.bucket))) best = r;
    if (!best) return null;
    return this.use(url, best.bucket || 99999, 0);
  }

  /* ------------------------------------------------------------ records */

  _recFor(url, bucket) {
    let m = this.byUrl.get(url);
    if (!m) this.byUrl.set(url, (m = new Map()));
    // A ready texture at least as big serves the request
    let best = null;
    for (const r of m.values()) {
      if (r.state === "ready" && bigger(r.bucket, bucket) && (!best || bigger(best.bucket, r.bucket))) best = r;
    }
    if (best) return best;
    let rec = m.get(bucket);
    if (!rec) {
      rec = {
        url, bucket, state: "idle", tex: null, bytes: 0, refs: 0, prio: 0, used: 0, errAt: 0,
        waiters: new Set(), failers: new Set(), abort: null,
      };
      m.set(bucket, rec);
    }
    return rec;
  }

  _enqueue(rec) {
    rec.state = "queued";
    this.queue.push(rec);
    this._pump();
  }

  _unqueue(rec) {
    const i = this.queue.indexOf(rec);
    if (i >= 0) this.queue.splice(i, 1);
    rec.state = "idle";
    rec.prio = 0;
  }

  _pump() {
    while (this.active < MAX_ACTIVE && this.queue.length) {
      let bi = 0;
      for (let i = 1; i < this.queue.length; i++) if (this.queue[i].prio > this.queue[bi].prio) bi = i;
      const rec = this.queue.splice(bi, 1)[0];
      this.active++;
      this._run(rec).finally(() => {
        this.active--;
        this._pump();
      });
    }
  }

  async _run(rec) {
    rec.state = "loading";
    let bitmap = null;
    for (let i = 0; i < LOAD_TRIES && !bitmap && rec.state === "loading"; i++) {
      if (i) await new Promise(r => setTimeout(r, 600));
      if (rec.state === "loading") bitmap = await this._loadBitmap(rec);
    }
    rec.abort = null;
    if (rec.state !== "loading") {
      bitmap?.close();
      return;
    }
    if (!bitmap) {
      rec.state = "error";
      rec.errAt = performance.now();
      const fails = [...rec.failers];
      rec.waiters.clear();
      rec.failers.clear();
      for (const f of fails) f();
      return;
    }
    rec.tex = new Texture({ source: new ImageSource({ resource: bitmap, scaleMode: "linear" }) });
    rec.bytes = bitmap.width * bitmap.height * 4;
    rec.state = "ready";
    rec.used = performance.now();
    this.texBytes += rec.bytes;
    this._deliver.push(rec);
    this._scheduleDeliver();
    this._evict();
  }

  _scheduleDeliver() {
    if (!this._raf) this._raf = requestAnimationFrame(() => this._flush());
  }

  _flush() {
    this._raf = 0;
    // Most wanted first: the viewer's picture beats a preload
    if (this._deliver.length > 1) this._deliver.sort((a, b) => b.prio - a.prio);
    let px = 0, handed = 0;
    while (this._deliver.length) {
      const rec = this._deliver[0];
      if (rec.state !== "ready") {
        this._deliver.shift();
        continue;
      }
      const size = rec.tex.source.pixelWidth * rec.tex.source.pixelHeight;
      if (px && px + size > DELIVER_PX_PER_FRAME) break;
      this._deliver.shift();
      px += size;
      const waiters = [...rec.waiters];
      rec.waiters.clear();
      rec.failers.clear();
      handed += waiters.length;
      for (const w of waiters) w(rec.tex);
    }
    if (handed) this.onDeliver?.();
    if (this._deliver.length) this._scheduleDeliver();
  }

  /** Drops the least recently used unclaimed textures until under budget */
  _evict() {
    if (this.texBytes <= TEX_BUDGET) return;
    const idle = [];
    for (const m of this.byUrl.values()) for (const r of m.values()) if (r.state === "ready" && r.refs === 0) idle.push(r);
    idle.sort((a, b) => a.used - b.used);
    for (const r of idle) {
      if (this.texBytes <= TEX_BUDGET * 0.85) break;
      this._dispose(r);
    }
  }

  /** Drops a record that holds nothing (never loaded or aborted) */
  _forget(r) {
    const m = this.byUrl.get(r.url);
    if (m?.get(r.bucket) !== r) return;
    m.delete(r.bucket);
    if (!m.size) this.byUrl.delete(r.url);
  }

  _dispose(r) {
    const res = r.tex?.source?.resource;
    r.tex?.destroy(true);
    try { res?.close?.(); } catch { }
    this.texBytes -= r.bytes;
    r.tex = null;
    r.bytes = 0;
    r.state = "idle";
    r.prio = 0;
    const m = this.byUrl.get(r.url);
    m?.delete(r.bucket);
    if (m && !m.size) this.byUrl.delete(r.url);
  }

  /* --------------------------------------------------------------- load */

  /** Loads the url through an <img> and returns a bitmap scaled for the record's bucket */
  _loadBitmap(rec) {
    return new Promise(resolve => {
      const img = new Image();
      img.decoding = "async";
      let done = false;
      const finish = v => {
        if (done) {
          v?.close?.();
          return;
        }
        done = true;
        clearTimeout(timer);
        img.onload = img.onerror = null;
        resolve(v);
      };
      const timer = setTimeout(() => {
        img.src = "";
        finish(null);
      }, LOAD_TIMEOUT);
      rec.abort = () => {
        rec.abort = null;
        rec.state = "idle";
        rec.prio = 0;
        img.src = ""; // cancels the download
        finish(null);
      };
      img.onload = async () => {
        try {
          // decode() finishes the decode off the main thread before we touch the pixels
          await img.decode().catch(() => { });
          finish(await this._scale(img, rec.bucket));
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = rec.url;
    });
  }

  async _scale(img, bucket) {
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) return null;
    const target = Math.min(bucket || this.maxSide, this.maxSide);
    let w = nw, h = nh;
    if (w > target * 1.1) {
      w = target;
      h = Math.round(nh * (target / nw));
    }
    const s = Math.min(1, this.maxSide / Math.max(w, h));
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
    return createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: w < nw ? "high" : "low" });
  }
}

export const loader = new Loader();
