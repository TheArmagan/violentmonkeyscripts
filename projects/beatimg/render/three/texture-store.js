/* 3D katmanı için doku deposu.
 *
 * WebGL, 2D canvas'ın aksine cross-origin (CORS başlığı olmayan) görselleri
 * hiç yükleyemez: texImage2D SecurityError fırlatır ve doku siyah kalır.
 * Önbellekteki görseller bilerek crossOrigin'siz indirildiği için çoğu sitede
 * doğrudan kullanılamazlar. Bu yüzden her görselin "temiz" bir kopyası
 * çıkarılır:
 *   - görsel zaten temizse createImageBitmap ile (ana iş parçacığı dışında,
 *     küçültülerek) kopyalanır,
 *   - değilse GM_xmlhttpRequest ile blob olarak yeniden indirilir (CORS'a
 *     takılmaz) ve blob'dan bitmap üretilir.
 * Bitmap'ler Y ekseninde çevrilmiş üretilir, böylece doku flipY=false ile
 * yüklenir ve standart UV'ler doğru çalışır.
 *
 * Kopya çıkarıldıktan sonra önbellekteki girdiye ihtiyaç kalmaz; önbellek
 * girdisi yalnızca kopyalama süresince sabitlenir (pin).
 */

import { LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture } from "three";

const MAX_LOADS = 3; // eşzamanlı kopya/indirme
const KEEP = 24; // kullanılmayan ama bellekte tutulan doku sayısı
const FETCH_TIMEOUT = 15000;

/**
 * @typedef {Object} TexRec
 * @property {string} src
 * @property {'queued'|'loading'|'upload'|'ready'|'error'|'disposed'} state
 * @property {Texture|null} tex
 * @property {ImageBitmap|null} bitmap
 * @property {number} w
 * @property {number} h
 * @property {number} refs  kaç sahne kullanıyor
 * @property {number} used  son kullanım zamanı
 */

export class TextureStore {
  constructor(cache) {
    this.cache = cache;
    /** @type {Map<string, TexRec>} */
    this.recs = new Map();
    this.maxSide = 1024;
    this._pending = [];
    this._upload = [];
    this._loading = 0;
    this._probe = null;
    this._readyCount = 0;
  }

  /** Hazır doku kaydını döner (yoksa null) */
  get(src) {
    const r = this.recs.get(src);
    return r && r.state === "ready" ? r : null;
  }

  /** Görselin temiz kopyasını arka planda hazırlamaya başlar */
  prime(entry) {
    if (!entry?.src) return;
    const now = performance.now();
    let rec = this.recs.get(entry.src);
    if (rec) {
      rec.used = now;
      return;
    }
    rec = { src: entry.src, state: "queued", tex: null, bitmap: null, w: 0, h: 0, refs: 0, used: now, entry };
    this.recs.set(entry.src, rec);
    this._pending.push(rec);
    this._drain();
  }

  /** En uzun süredir gösterilmeyen hazır dokular — sahne boş kalmasın diye */
  readyList(count, exclude) {
    if (count <= 0) return [];
    const out = [];
    for (const r of this.recs.values()) {
      if (r.state === "ready" && !exclude?.has(r)) out.push(r);
    }
    out.sort((a, b) => a.used - b.used);
    return out.slice(0, count);
  }

  acquire(rec) {
    rec.refs++;
    rec.used = performance.now();
  }

  release(rec) {
    rec.refs = Math.max(0, rec.refs - 1);
    rec.used = performance.now();
  }

  /**
   * Her karede çağrılır: bekleyen dokuları GPU'ya yükler (kare başına
   * `budget` adet — tek karede onlarca yükleme takılma yaratır) ve fazlalığı
   * serbest bırakır.
   */
  pump(renderer, budget = 2) {
    while (budget > 0 && this._upload.length) {
      const rec = this._upload.shift();
      if (rec.state !== "upload") continue;
      try {
        renderer.initTexture(rec.tex);
        rec.state = "ready";
        this._readyCount++;
      } catch {
        this._disposeRec(rec);
        rec.state = "error";
      }
      budget--;
    }
    if (this._readyCount > KEEP) this._prune();
  }

  _prune() {
    const idle = [];
    for (const r of this.recs.values()) if (r.state === "ready" && r.refs === 0) idle.push(r);
    if (this._readyCount <= KEEP || !idle.length) return;
    idle.sort((a, b) => a.used - b.used);
    let drop = Math.min(idle.length, this._readyCount - KEEP);
    for (let i = 0; i < drop; i++) this._disposeRec(idle[i]);
  }

  _disposeRec(rec) {
    if (rec.state === "ready") this._readyCount--;
    rec.tex?.dispose();
    rec.bitmap?.close?.();
    rec.tex = null;
    rec.bitmap = null;
    rec.state = "disposed";
    this.recs.delete(rec.src);
  }

  _drain() {
    while (this._loading < MAX_LOADS && this._pending.length) {
      // En yeni istek önce: beat anında istenen görsel eski kuyruğu beklemesin
      const rec = this._pending.pop();
      this._loading++;
      this._load(rec).finally(() => {
        this._loading--;
        this._drain();
      });
    }
  }

  async _load(rec) {
    rec.state = "loading";
    const e = rec.entry;
    rec.entry = null;
    let bmp = null;
    try {
      if (e.img && e.state === "ready" && this._isClean(e.img)) {
        this.cache.pin?.(e);
        try {
          bmp = await this._bitmap(e.img, e.w, e.h);
        } finally {
          this.cache.unpin?.(e);
        }
      } else {
        const blob = await fetchBlob(rec.src);
        if (blob) bmp = await this._bitmap(blob, 0, 0);
      }
    } catch {
      bmp = null;
    }
    if (rec.state === "disposed") {
      bmp?.close?.();
      return;
    }
    if (!bmp) {
      rec.state = "error";
      return;
    }
    const tex = new Texture(bmp);
    tex.flipY = false; // bitmap zaten çevrildi
    tex.colorSpace = SRGBColorSpace;
    tex.generateMipmaps = true; // tünelde uzaktaki düzlemler kırpışmasın
    tex.minFilter = LinearMipmapLinearFilter;
    tex.magFilter = LinearFilter;
    tex.needsUpdate = true;
    rec.bitmap = bmp;
    rec.tex = tex;
    rec.w = bmp.width;
    rec.h = bmp.height;
    rec.state = "upload";
    this._upload.push(rec);
  }

  /** Kaynaktan en uzun kenarı maxSide'ı aşmayan, Y'de çevrilmiş bitmap */
  async _bitmap(source, w, h) {
    const max = this.maxSide;
    if (!w || !h) {
      // Boyut bilinmiyor (blob): önce çöz, gerekirse ikinci adımda küçült
      const raw = await createImageBitmap(source, { imageOrientation: "flipY" });
      if (Math.max(raw.width, raw.height) <= max) return raw;
      const out = await createImageBitmap(raw, resizeOpts(raw.width, raw.height, max, false));
      raw.close();
      return out;
    }
    return createImageBitmap(source, resizeOpts(w, h, max, true));
  }

  /** Görsel canvas'ı "kirletmeden" okunabiliyor mu? (1×1 piksel denemesi) */
  _isClean(img) {
    try {
      if (!this._probe) {
        const c = document.createElement("canvas");
        c.width = c.height = 1;
        this._probe = c.getContext("2d", { willReadFrequently: true });
      }
      const g = this._probe;
      g.clearRect(0, 0, 1, 1);
      g.drawImage(img, 0, 0, 1, 1);
      g.getImageData(0, 0, 1, 1);
      return true;
    } catch {
      return false;
    }
  }

  dispose() {
    for (const r of [...this.recs.values()]) this._disposeRec(r);
    this._pending.length = 0;
    this._upload.length = 0;
    this._readyCount = 0;
  }
}

function resizeOpts(w, h, max, flip) {
  const o = { imageOrientation: flip ? "flipY" : "none", resizeQuality: "medium" };
  if (Math.max(w, h) > max) {
    // Tek kenar verilirse diğeri oranı koruyarak hesaplanır
    if (w >= h) o.resizeWidth = max;
    else o.resizeHeight = max;
  }
  return o;
}

/** Görseli CORS'a takılmadan blob olarak indirir */
function fetchBlob(src) {
  if (src.startsWith("data:") || src.startsWith("blob:")) {
    return fetch(src).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
  }
  if (typeof GM_xmlhttpRequest === "function") {
    return new Promise((resolve) => {
      try {
        GM_xmlhttpRequest({
          method: "GET",
          url: src,
          responseType: "blob",
          timeout: FETCH_TIMEOUT,
          // Bazı CDN'ler (ör. pximg) referer olmadan 403 döner
          headers: { Referer: location.href },
          // instanceof Blob kullanılmaz: sandbox'ta blob başka bir realm'den gelebilir
          onload: (r) => resolve(r.status >= 200 && r.status < 300 && r.response?.size > 0 ? r.response : null),
          onerror: () => resolve(null),
          ontimeout: () => resolve(null),
          onabort: () => resolve(null),
        });
      } catch {
        resolve(null);
      }
    });
  }
  return fetch(src, { mode: "cors", credentials: "omit" })
    .then((r) => (r.ok ? r.blob() : null))
    .catch(() => null);
}
