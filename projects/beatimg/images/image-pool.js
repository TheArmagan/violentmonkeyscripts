/* Sayfadaki görselleri toplayan havuz.
 *
 * Eski sürümde her beat'te tüm DOM (`querySelectorAll('*')` + getComputedStyle)
 * taranıyordu; bu tek başına kare düşmesinin ana sebebiydi. Artık tarama
 * yalnızca seyrek aralıklarla ve boşta (requestIdleCallback), parça parça yapılır;
 * görünür alandaki <img>'ler ise IntersectionObserver ile anında yakalanır.
 */

import { PFX, POOL } from "../core/config.js";
import { absoluteUrl, idle } from "../utils/dom.js";
import { shuffle } from "../utils/math.js";

const SKIP_SELECTOR = `.${PFX}stage, .${PFX}panel, .${PFX}toggle`;
const BG_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/;

export class ImagePool {
  /** @param {import('./image-cache.js').ImageCache} cache */
  constructor(cache) {
    this.cache = cache;
    /** @type {Set<string>} */
    this.seen = new Set();
    /** @type {string[]} */
    this.list = [];
    this.onChange = null;
    /** clear() sonrası çağrılır — uygulama kayan şeritleri vb. sıfırlar */
    this.onClear = null;
    /** Açıkken yeni görseller bulununca kuyruğun ilerisi önceden indirilir.
     * Kullanıcı paneli açmadan hiçbir şey indirilmesin diye varsayılan kapalı. */
    this.warmEnabled = false;

    this._queue = [];
    this._scrollQueue = [];
    this._cursors = { _queue: 0, _scrollQueue: 0 };
    this._lastFullScan = 0;
    this._lastBgScan = 0;
    this._sweeping = false;
    this._io = null;
    this._mo = null;
    this._destroyed = false;
    /** Dışarıdan (pixivutils köprüsü) eklenen URL'ler, eklenme sırasıyla */
    this._external = [];
  }

  /** Köprüden gelen görsel sayısı */
  get externalCount() {
    return this._external.length;
  }

  get size() {
    return this.list.length;
  }

  get active() {
    return !!this._io;
  }

  /** Gözlemcileri kurar ve tarar; tekrar çağrılması zararsızdır */
  start() {
    if (this._destroyed || this._io) return;
    this._setupIntersection();
    this._setupMutation();
    this.scan(true);
  }

  /** Gözlemcileri söker ama toplanan listeyi korur (sonra start() ile devam) */
  stop() {
    this._io?.disconnect();
    this._mo?.disconnect();
    this._io = null;
    this._mo = null;
  }

  destroy() {
    this._destroyed = true;
    this.stop();
  }

  /* ---------------------------------------------------------------- */
  /* Gözlemciler                                                      */
  /* ---------------------------------------------------------------- */

  _setupIntersection() {
    this._io = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          // entry.boundingClientRect gözlemci tarafından zaten hesaplanmıştır;
          // burada getBoundingClientRect çağırmak her görsel için zorunlu
          // layout (reflow) tetiklerdi.
          if (this._addImgEl(entry.target, entry.boundingClientRect)) {
            changed = true;
            this._io.unobserve(entry.target); // yakalandı, artık izlemeye gerek yok
          }
        }
        if (changed) this._notify();
      },
      { threshold: 0.01, rootMargin: "200px" }
    );
    this._observeAll(document);
  }

  _setupMutation() {
    // Yalnızca yeni <img> düğümlerini gözlemciye ekler — tarama tetiklemez.
    // (Eskiden her mutasyon tam DOM taraması planlıyordu; yoğun sayfalarda
    // bu, saniyede birkaç kez binlerce getComputedStyle çağrısı demekti.)
    this._mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.tagName === "IMG") {
            this._observe(node);
            continue;
          }
          if (!node.childElementCount) continue;
          // Canlı koleksiyon — querySelectorAll gibi statik liste kopyalamaz
          const imgs = node.getElementsByTagName("img");
          if (!imgs.length) continue;
          // closest() yalnızca içinde görsel olan düğümler için, alt görsellere tekrar sorulmaz
          if (node.closest(SKIP_SELECTOR)) continue;
          for (let i = 0; i < imgs.length; i++) this._observe(imgs[i], true);
        }
      }
    });
    this._mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  _observeAll(root) {
    root.querySelectorAll?.("img").forEach((img) => this._observe(img));
  }

  /** @param {boolean} [checked] üst düğüm SKIP_SELECTOR için zaten kontrol edildiyse */
  _observe(img, checked = false) {
    if (!this._io) return;
    if (!checked && img.closest(SKIP_SELECTOR)) return;
    try {
      this._io.observe(img);
    } catch { }
  }

  /* ---------------------------------------------------------------- */
  /* Tarama                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Tarama. <img>'ler ucuz olduğu için doğrudan, background-image sweep'i ise
   * parça parça (her boşta 250 eleman) yapılır — ana iş parçacığı hiç bloklanmaz.
   */
  scan(force = false) {
    if (this._destroyed) return;
    const now = performance.now();
    if (!force && now - this._lastFullScan < POOL.scanMinGap) return;
    this._lastFullScan = now;

    idle(() => {
      if (this._destroyed) return;
      let changed = false;
      for (const img of document.querySelectorAll("img")) {
        this._observe(img);
        if (this._addImgEl(img)) changed = true;
      }
      if (changed) this._notify();
      // Arka plan taraması pahalıdır: sadece havuz zayıfken ve seyrek çalışır
      if (this.list.length < POOL.bgScanUntil && now - this._lastBgScan > POOL.bgScanGap) {
        this._lastBgScan = now;
        this._sweepBackgrounds();
      }
    }, 1200);
  }

  /** background-image taraması — zaman dilimlenmiş, asla tek karede bitmez */
  _sweepBackgrounds() {
    if (this._sweeping || !document.body) return;
    this._sweeping = true;
    const all = document.body.querySelectorAll("*");
    const total = Math.min(all.length, POOL.bgScanMax);
    let i = 0;

    const step = () => {
      if (this._destroyed) { this._sweeping = false; return; }
      const end = Math.min(total, i + POOL.bgScanChunk);
      let changed = false;
      for (; i < end; i++) {
        const node = all[i];
        // Ucuz eleme önce: layout okumadan boyutu yeterince küçük olanları at
        if (node.offsetWidth < POOL.minRendered || node.offsetHeight < POOL.minRendered) continue;
        const bg = getComputedStyle(node).backgroundImage;
        if (!bg || bg === "none" || bg.indexOf("url(") === -1) continue;
        if (node.closest(SKIP_SELECTOR)) continue;
        const m = BG_URL_RE.exec(bg);
        if (m && this._add(m[2])) changed = true;
      }
      if (changed) this._notify();
      if (i < total) idle(step, 800);
      else this._sweeping = false;
    };
    idle(step, 800);
  }

  /**
   * @param {HTMLImageElement} img
   * @param {DOMRectReadOnly} [rect] varsa yeniden layout okunmaz
   */
  _addImgEl(img, rect) {
    const src = img.currentSrc || img.src;
    if (!src) return false;
    if (img.naturalWidth && (img.naturalWidth < POOL.minNatural || img.naturalHeight < POOL.minNatural)) return false;
    // offsetWidth/Height, getBoundingClientRect'e göre çok daha ucuz bir okuma
    const w = rect ? rect.width : img.offsetWidth;
    const h = rect ? rect.height : img.offsetHeight;
    if (w < POOL.minRendered || h < POOL.minRendered) return false;
    if (img.closest(SKIP_SELECTOR)) return false;
    return this._add(src);
  }

  _add(rawSrc) {
    if (this.list.length >= POOL.maxImages) return false;
    const src = absoluteUrl(rawSrc);
    if (!src) return false;
    if (src.startsWith("data:image/svg") || src.startsWith("blob:null")) return false;
    if (this.seen.has(src)) return false;
    this.seen.add(src);
    this.list.push(src);
    return true;
  }

  /**
   * Başka bir userscript'in gönderdiği görselleri ekler (sayfada görünmeleri
   * gerekmez — canvas tabanlı sayfalarda <img> yoktur). DOM boyut kontrolleri
   * atlanır; kendi üst sınırı vardır, dolunca en eskiler çıkar.
   * @param {string[]} urls
   * @returns {number} eklenen sayısı
   */
  addExternal(urls) {
    if (this._destroyed || !Array.isArray(urls)) return 0;
    let added = 0;
    for (const raw of urls) {
      if (typeof raw !== "string") continue;
      const src = absoluteUrl(raw);
      if (!src || this.seen.has(src)) continue;
      while (this._external.length >= POOL.maxExternal) this._drop(this._external.shift());
      this.seen.add(src);
      this.list.push(src);
      this._external.push(src);
      added++;
    }
    if (added) this._notify();
    return added;
  }

  /** Bozuk/erişilemeyen kaynağı havuzdan çıkarır */
  _drop(src) {
    if (!this.seen.delete(src)) return;
    const i = this.list.indexOf(src);
    if (i >= 0) this.list.splice(i, 1);
    const j = this._external.indexOf(src);
    if (j >= 0) this._external.splice(j, 1);
    this.onChange?.(this.list.length);
  }

  _notify() {
    // Sıradaki seçimleri arka planda indirmeye başla (ilk beat'te boş kalmasın)
    if (this.warmEnabled) this._warm("_queue");
    this.onChange?.(this.list.length);
  }

  clear() {
    this.seen.clear();
    this.list.length = 0;
    this._external.length = 0;
    this._queue.length = 0;
    this._scrollQueue.length = 0;
    this._cursors._queue = 0;
    this._cursors._scrollQueue = 0;
    this.cache.clear();
    this.onChange?.(0);
    this.onClear?.();
    this.scan(true);
  }

  /* ---------------------------------------------------------------- */
  /* Kuyruklar — her görsel tekrar etmeden bir tur gösterilir          */
  /* ---------------------------------------------------------------- */

  /**
   * Kuyruğu doldurur. Havuz pencereden büyükse yalnızca kayan bir pencere
   * karıştırılır — böylece sıradaki seçimler önbellekte tutulabilecek kadar az
   * sayıda görselden gelir ve neredeyse hepsi indirilmiş olur.
   */
  _refill(queueName) {
    const list = this.list;
    const q = this[queueName];
    if (list.length <= POOL.window) {
      q.push(...shuffle(list));
      return;
    }
    const start = this._cursors[queueName] % list.length;
    const win = [];
    for (let i = 0; i < POOL.window; i++) win.push(list[(start + i) % list.length]);
    // Pencere yarı yarıya kayar: hem süreklilik hem de zamanla tüm havuz
    this._cursors[queueName] = (start + (POOL.window >> 1)) % list.length;
    q.push(...shuffle(win));
  }

  /** Kuyruğun ilerisini önceden indirir — beat anında hazır olsunlar */
  _warm(queueName, n = POOL.warm) {
    const q = this[queueName];
    while (q.length < n && this.list.length) this._refill(queueName);
    if (q.length) this.cache.preload(q.slice(0, n));
  }

  _dequeue(queueName, count) {
    const out = [];
    const q = this[queueName];
    if (!this.list.length) return out;
    let guard = 0;
    while (out.length < count && guard++ < count * 4) {
      if (!q.length) this._refill(queueName);
      const src = q.shift();
      if (this.seen.has(src)) out.push(src);
    }
    return out;
  }

  /**
   * Sahne için görsel seçer. Öncelik indirmesi bitmiş olanlarda —
   * böylece sahne beat anında boş kare göstermez.
   * @returns {import('./image-cache.js').ImageEntry[]}
   */
  takeReady(count) {
    if (!this.list.length) return [];
    const picked = [];
    const putBack = [];
    const wanted = Math.min(count, this.list.length);
    const candidates = this._dequeue("_queue", Math.max(wanted * 3, wanted + 6));

    for (const src of candidates) {
      // Seçim dolduysa kalan adaylara dokunmadan sıraya geri koy
      if (picked.length >= wanted) {
        putBack.push(src);
        continue;
      }
      if (this.cache.entries.get(src)?.state === "error") {
        this._drop(src); // indirilemeyen görsel havuzda birikmesin
        continue;
      }
      // ready() hazır değilse indirmeyi de başlatır
      const entry = this.cache.ready(src);
      if (entry) picked.push(entry);
      else putBack.push(src);
    }
    // Kullanılmayan adaylar kaybolmasın: sıranın başına, aynı düzende geri döner.
    // (Eskiden atılıyordu; pencerenin ~2/3'ü hiç gösterilmeden geçiyordu.)
    if (putBack.length) this._queue.unshift(...putBack);

    // Kuyruktan yeterince hazır görsel çıkmadıysa, önbellekte çözülmüş duran
    // herhangi bir görselle tamamla: beat'i boş geçmektense sırayı bozmak yeğdir.
    if (picked.length < wanted) {
      const have = new Set(picked.map((e) => e.src));
      for (const e of this.cache.decoded(wanted - picked.length, have)) picked.push(e);
    }

    this._warm("_queue");
    return picked;
  }

  /** Kayan şerit için tek bir kaynak (hazır olması şart değil) */
  nextScrollSrc() {
    const [src] = this._dequeue("_scrollQueue", 1);
    return src || null;
  }
}
