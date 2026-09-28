/* Görsel indirme / çözme önbelleği.
 *
 * Canvas'a çizim için HTMLImageElement / ImageBitmap yeterlidir; piksel okuması
 * (getImageData) hiçbir yerde yapılmadığından cross-origin görseller canvas'ı
 * "tainted" yapsa bile çizim sorunsuz çalışır. crossOrigin bilerek ayarlanmaz —
 * aksi halde CORS başlığı olmayan siteler tamamen kırılırdı.
 *
 * Küçültmeler mümkünse createImageBitmap ile yapılır: ölçekleme ana iş
 * parçacığının dışında gerçekleşir, beat anında kare takılması yaşanmaz.
 */

import { CACHE } from "../core/config.js";

/**
 * @typedef {{img: CanvasImageSource, w: number, h: number}} ImageSource
 *
 * @typedef {Object} ImageEntry
 * @property {string} src
 * @property {HTMLImageElement|HTMLCanvasElement|ImageBitmap|null} img
 * @property {'idle'|'loading'|'ready'|'error'} state
 * @property {number} w
 * @property {number} h
 * @property {number} used   son kullanım zamanı
 * @property {number} pins   canlı sprite referans sayısı — sıfırdan büyükse atılmaz
 * @property {number} gen    her boşaltmada artar; geç biten async işler bunu kontrol eder
 * @property {ImageSource|null} full  tam boy kaynak (her çağrıda yeni nesne üretmemek için)
 * @property {Map<string, HTMLCanvasElement>} tints
 * @property {Map<number, ImageSource>} thumbs
 * @property {Set<number>} pending  üretimi süren küçük kopya kademeleri
 * @property {number} readyIdx  _ready dizisindeki konumu (-1: yok)
 */

const hasBitmap = typeof createImageBitmap === "function";

/** ImageBitmap ise belleğini hemen serbest bırakır */
function release(img) {
  if (img && typeof img.close === "function") {
    try { img.close(); } catch { }
  }
}

export class ImageCache {
  constructor() {
    /** @type {Map<string, ImageEntry>} */
    this.entries = new Map();
    /** @type {ImageEntry[]} hazır (çözülmüş) girdiler — sıra önemsiz, swap-remove */
    this._ready = [];
    this._queue = [];
    this._active = 0;
    this._tintOwners = [];
    this._thumbs = []; // LRU — {entry, key}
    this.thumbBudget = 2; // kare başına başlatılabilecek küçük kopya sayısı
    this.tintBudget = 3; // kare başına üretilebilecek kanal kopyası sayısı
  }

  get readyCount() {
    return this._ready.length;
  }

  /** Her karenin başında çağrılır — kare başı üretim bütçelerini tazeler */
  beginFrame() {
    this.thumbBudget = 2;
    this.tintBudget = 3;
  }

  /** Girdiyi döner, yoksa oluşturur (indirme başlatmaz) */
  entry(src) {
    let e = this.entries.get(src);
    if (!e) {
      e = {
        src,
        img: null,
        state: "idle",
        w: 0,
        h: 0,
        used: 0,
        pins: 0,
        gen: 0,
        full: null,
        tints: new Map(),
        thumbs: new Map(),
        pending: new Set(),
        readyIdx: -1,
      };
      this.entries.set(src, e);
    }
    return e;
  }

  /** Çizime hazır görseli döner; hazır değilse indirmeyi kuyruğa alır ve null döner */
  ready(src) {
    const e = this.entry(src);
    if (e.state === "ready") {
      e.used = performance.now();
      return e;
    }
    if (e.state === "idle") this.load(src);
    return null;
  }

  /** Canlı bir sprite görseli kullanırken çağrılır — pin'li girdi önbellekten atılmaz */
  pin(e) {
    if (e) e.pins++;
  }

  unpin(e) {
    if (e && e.pins > 0) e.pins--;
  }

  /**
   * Çözülmüş (hazır) girdilerden en fazla `count` tanesini döner.
   * Kuyruktan hazır görsel çıkmadığında sahnenin boş kalmaması için kullanılır;
   * en uzun süredir gösterilmeyenler önce gelir, böylece tekrar azalır.
   * @param {number} count
   * @param {Set<string>} [exclude]
   */
  decoded(count, exclude) {
    if (count <= 0 || !this._ready.length) return [];
    const out = exclude ? this._ready.filter((e) => !exclude.has(e.src)) : this._ready.slice();
    out.sort((a, b) => a.used - b.used);
    const picked = out.length > count ? out.slice(0, count) : out;
    const now = performance.now();
    for (const e of picked) e.used = now; // gösterilenler LRU'da korunsun
    return picked;
  }

  /**
   * Hazır girdilerden rastgele birini döner ("görsel seli" efekti için).
   * Her karede çağrılabilir: tahsis yapmaz, birkaç denemede exclude dışı bulur.
   * @param {Set<string>|ImageEntry} [exclude] hariç tutulacak src seti ya da tek girdi
   * @returns {ImageEntry|null}
   */
  randomReady(exclude) {
    const list = this._ready;
    const n = list.length;
    if (!n) return null;
    for (let tries = 0; tries < 6; tries++) {
      const e = list[(Math.random() * n) | 0];
      if (exclude) {
        if (exclude === e) continue;
        if (exclude instanceof Set && exclude.has(e.src)) continue;
      }
      e.used = performance.now();
      return e;
    }
    return null;
  }

  /** Görseli indirir/çözer */
  load(src) {
    const e = this.entry(src);
    if (e.state !== "idle") return;
    e.state = "loading";
    this._queue.push(e);
    this._drain();
  }

  /** Birden çok URL'yi önceden yükler */
  preload(list) {
    for (const src of list) {
      const e = this.entries.get(src);
      if (!e || e.state === "idle") this.load(src);
    }
  }

  _drain() {
    while (this._active < CACHE.maxConcurrent && this._queue.length) {
      const e = this._queue.shift();
      this._active++;
      this._fetch(e).finally(() => {
        this._active--;
        this._drain();
      });
    }
  }

  /** Girdi, clear() ile önbellekten atıldıysa geç biten iş sonucunu bırakmalı */
  _alive(e) {
    return this.entries.get(e.src) === e;
  }

  async _fetch(e) {
    const img = new Image();
    img.decoding = "async";
    img.referrerPolicy = "no-referrer-when-downgrade";
    const done = new Promise((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
    });
    img.src = e.src;
    const ok = await done;
    if (ok && typeof img.decode === "function") {
      // decode() bazı tarayıcılarda cross-origin'de reddedebilir; onload zaten yeterli
      try { await img.decode(); } catch { }
    }
    if (!this._alive(e)) return;
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;
    if (!ok || !w || !h) {
      e.state = "error";
      e.img = null;
      return;
    }
    // Çok büyük görseller bellekte ham haliyle tutulmaz: 4000×3000'lik bir
    // fotoğrafın çözülmüş hali ~48 MB'tır; onlarcası birikince tarayıcı
    // bellek baskısıyla takılır. Bir kez küçültüp orijinali bırakıyoruz.
    const maxSide = Math.max(w, h);
    if (maxSide > CACHE.storeMax) {
      const s = CACHE.storeMax / maxSide;
      const dw = Math.max(1, Math.round(w * s));
      const dh = Math.max(1, Math.round(h * s));
      const small = await this._resize(img, dw, dh, "high");
      if (!this._alive(e)) {
        release(small);
        return;
      }
      if (small) {
        this._setReady(e, small, dw, dh);
        return;
      }
    }
    this._setReady(e, img, w, h);
  }

  /**
   * Görseli verilen boyuta küçültür. Önce createImageBitmap (ana iş parçacığı
   * dışında), olmazsa senkron canvas yolu.
   * @returns {Promise<ImageBitmap|HTMLCanvasElement|null>}
   */
  async _resize(img, w, h, quality) {
    if (hasBitmap) {
      try {
        return await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: quality });
      } catch { }
    }
    return this._resizeSync(img, w, h, quality);
  }

  _resizeSync(img, w, h, quality) {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    if (!g) return null;
    g.imageSmoothingQuality = quality;
    g.drawImage(img, 0, 0, w, h);
    return cv;
  }

  _setReady(e, img, w, h) {
    e.img = img;
    e.w = w;
    e.h = h;
    e.full = { img, w, h };
    e.state = "ready";
    e.used = performance.now();
    if (e.readyIdx < 0) e.readyIdx = this._ready.push(e) - 1;
    this._prune();
  }

  /** Girdinin çözülmüş verisini bırakır; tekrar gerekirse yeniden indirilir */
  _evict(e) {
    if (e.readyIdx >= 0) {
      const list = this._ready;
      const last = list.pop();
      if (last !== e) {
        list[e.readyIdx] = last;
        last.readyIdx = e.readyIdx;
      }
      e.readyIdx = -1;
    }
    release(e.img);
    for (const t of e.thumbs.values()) release(t.img);
    e.thumbs.clear();
    e.pending.clear();
    e.tints.clear();
    e.img = null;
    e.full = null;
    e.state = "idle";
    e.gen++;
  }

  /** En uzun süredir kullanılmayan çözülmüş görselleri serbest bırakır (pin'liler hariç) */
  _prune() {
    const over = this._ready.length - CACHE.maxDecoded;
    if (over <= 0) return;
    const cand = this._ready.filter((e) => e.pins <= 0);
    if (!cand.length) return;
    cand.sort((a, b) => a.used - b.used);
    const drop = Math.min(over, cand.length);
    for (let i = 0; i < drop; i++) this._evict(cand[i]);
    this._thumbs = this._thumbs.filter((t) => t.entry.state === "ready");
    this._tintOwners = this._tintOwners.filter((o) => o.state === "ready");
  }

  /**
   * Hedef kutuya uygun ölçekte, önceden küçültülmüş kopya döner.
   *
   * Bu, kare maliyetindeki en büyük kazanç: 4000×3000'lik bir fotoğrafı her
   * karede 400×300'lük bir kutuya ölçeklemek yerine bir kez küçültüp sonraki
   * tüm karelerde hazır kopyayı çiziyoruz. Boyut kademeli (256px adım) olduğu
   * için animasyon sırasında büyüyen/küçülen sprite'lar sürekli yeni kopya
   * üretmez. Kopya henüz hazır değilse bu kare tam boydan çizilir, küçültme
   * arka planda (createImageBitmap) sürer.
   *
   * @returns {ImageSource|null}
   */
  source(entry, targetW, targetH) {
    if (entry.state !== "ready" || !entry.img) return null;
    const maxSide = entry.w > entry.h ? entry.w : entry.h;
    // Ekranda kapladığı en uzun kenar (biraz pay bırakılır — zoom efektleri için)
    const need = (targetW > targetH ? targetW : targetH) * 1.35;
    if (maxSide <= need * 1.2) return entry.full;

    const step = CACHE.thumbStep;
    const bucket = Math.min(CACHE.thumbMax, maxSide, Math.max(step, Math.ceil(need / step) * step));
    const hit = entry.thumbs.get(bucket);
    if (hit) {
      entry.used = performance.now();
      return hit;
    }
    // Aynı karede birden çok kopya üretmek tek bir kare sıçramasına yol açar;
    // bütçe bitince kalanlar sonraki karelere kalır.
    if (this.thumbBudget > 0 && !entry.pending.has(bucket)) {
      this.thumbBudget--;
      this._makeThumb(entry, bucket, maxSide);
    }
    return entry.thumbs.get(bucket) || entry.full;
  }

  _makeThumb(entry, bucket, maxSide) {
    const s = bucket / maxSide;
    const w = Math.max(1, Math.round(entry.w * s));
    const h = Math.max(1, Math.round(entry.h * s));
    const gen = entry.gen;
    const store = (img) => {
      entry.pending.delete(bucket);
      if (!img) return;
      if (entry.gen !== gen || entry.state !== "ready" || entry.thumbs.has(bucket)) {
        release(img);
        return;
      }
      entry.thumbs.set(bucket, { img, w, h });
      this._thumbs.push({ entry, key: bucket });
      while (this._thumbs.length > CACHE.maxThumbs) {
        const old = this._thumbs.shift();
        const rec = old.entry.thumbs.get(old.key);
        if (rec) release(rec.img);
        old.entry.thumbs.delete(old.key);
      }
    };

    if (hasBitmap) {
      entry.pending.add(bucket);
      createImageBitmap(entry.img, { resizeWidth: w, resizeHeight: h, resizeQuality: "medium" })
        .then(store, () => store(this._resizeSync(entry.img, w, h, "medium")));
    } else {
      store(this._resizeSync(entry.img, w, h, "medium"));
    }
  }

  /**
   * Görselin tek kanala boyanmış küçük kopyasını döner (RGB split efektleri için).
   * Piksel okuması yapmaz — multiply + destination-in kompozisyonu kullanır.
   * Kare bütçesi bittiyse null döner; çağıran bu kare düz çizime düşmeli.
   */
  tinted(e, color) {
    if (e.state !== "ready" || !e.img) return null;
    const hit = e.tints.get(color);
    if (hit) return hit;
    if (this.tintBudget <= 0) return null;
    this.tintBudget--;

    const s = Math.min(1, CACHE.tintMaxDim / Math.max(e.w, e.h));
    const w = Math.max(1, Math.round(e.w * s));
    const h = Math.max(1, Math.round(e.h * s));
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const g = cv.getContext("2d");
    if (!g) return null;
    // Kaynak olarak (varsa) hazır küçük kopya kullanılır — tam çözünürlükten ucuz
    const src = e.thumbs.size ? e.thumbs.values().next().value : e.full;
    g.drawImage(src.img, 0, 0, w, h);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(src.img, 0, 0, w, h);
    e.tints.set(color, cv);

    if (!this._tintOwners.includes(e)) {
      this._tintOwners.push(e);
      while (this._tintOwners.length > CACHE.maxTintEntries) {
        this._tintOwners.shift().tints.clear();
      }
    }
    return cv;
  }

  clear() {
    for (const e of this.entries.values()) {
      if (e.state === "ready") this._evict(e);
    }
    this.entries.clear();
    this._ready.length = 0;
    this._queue.length = 0;
    this._tintOwners.length = 0;
    this._thumbs.length = 0;
  }
}
