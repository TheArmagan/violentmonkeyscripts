/* Spektral akı (spectral flux) tabanlı beat/onset algılama.
 *
 * Eski sürüm "anlık enerji / ortalama enerji" oranına bakıyordu; bu yöntem
 * sürekli yüksek enerjili (elektronik, mastering'i sıkı) parçalarda ya hiç
 * tetiklenmiyor ya da sürekli tetikleniyordu. Burada her bant için pozitif
 * spektral akı hesaplanır ve eşik, akının kendi hareketli ortalaması +
 * standart sapmasının katı olarak uyarlanır. Bu yaklaşım ses seviyesinden
 * bağımsızdır ve tür fark etmeksizin çok daha kararlı çalışır.
 *
 * Analiz artık rAF'ye bağlı değil: kendi zamanlayıcısıyla sabit ~100 Hz'de
 * çalışır. Böylece eşikler monitör yenileme hızından bağımsızdır (144 Hz'de
 * geçmiş penceresi kısalmaz) ve arka plandaki sekmede de analiz sürer.
 */

import { BANDS } from "../core/config.js";
import { clamp, median, smooth } from "../utils/math.js";

const STEP_MS = 10; // sabit analiz adımı (~100 Hz)
const HISTORY = 80; // ~0.8 sn @100Hz

class Ring {
  constructor(n) {
    this.buf = new Float32Array(n);
    this.n = n;
    this.i = 0;
    this.count = 0;
    this.mean = 0;
    this.std = 0;
  }
  push(v) {
    this.buf[this.i] = v;
    this.i = (this.i + 1) % this.n;
    if (this.count < this.n) this.count++;
  }
  /** Ortalama ve standart sapmayı alanlara yazar (nesne üretmez) */
  compute() {
    const c = this.count;
    if (!c) {
      this.mean = 0;
      this.std = 0;
      return;
    }
    let sum = 0;
    for (let i = 0; i < c; i++) sum += this.buf[i];
    const mean = sum / c;
    let acc = 0;
    for (let i = 0; i < c; i++) {
      const d = this.buf[i] - mean;
      acc += d * d;
    }
    this.mean = mean;
    this.std = Math.sqrt(acc / c);
  }
  reset() {
    this.buf.fill(0);
    this.i = 0;
    this.count = 0;
    this.mean = 0;
    this.std = 0;
  }
}

/* Seviyeler dB ekseninde normalize edilir (0 = minDecibels, 1 = maxDecibels).
 * Lineer büyüklük kullanmak eşikleri ses seviyesine bağımlı yapıyordu: -45 dB
 * altındaki normal mikrofon/çalma seviyelerinde lineer değerler ~0.005'te kalır
 * ve aşağıdaki kapılar hiç açılmazdı (görselleştirici byte verisi kullandığı
 * için çalışmaya devam eder, efektler ise hiç tetiklenmezdi). Normalize dB ile
 * eşikler ~60 dB'lik bir aralıkta ses seviyesinden bağımsız çalışır. */

const bandIndex = (key) => BANDS.findIndex((b) => b.key === key);

/** Onset üretecek bantlar ve dışarıya verilen beat türleri */
const TRIGGERS = [
  { type: "bass", bands: ["sub", "bass"], cdScale: 1.0, senScale: 1.0, floor: 0.2 },
  { type: "mid", bands: ["lowMid", "mid"], cdScale: 0.72, senScale: 1.12, floor: 0.16 },
  { type: "high", bands: ["high", "air"], cdScale: 0.5, senScale: 1.25, floor: 0.12 },
].map((t) => ({ ...t, idx: t.bands.map(bandIndex) }));

const B_SUB = bandIndex("sub");
const B_BASS = bandIndex("bass");
const B_LOWMID = bandIndex("lowMid");
const B_MID = bandIndex("mid");
const B_HIGH = bandIndex("high");
const B_AIR = bandIndex("air");

/** Tam sessizlikte hiçbir bant tetiklenmesin (normalize dB).
 * 0.16 (~-86 dBFS) gürültülü bir odada mikrofonla aşılıyor ve sahte beat
 * üretiyordu. */
const SILENCE_GATE = 0.22;

/** Alt bölüm vuruşu, gerçek bir beat'e bu kadar yakınsa atlanır (ms) */
const SUB_GUARD_MS = 60;

const DEFAULT_MIN_DB = -100;
const DEFAULT_MAX_DB = -12;

export class BeatDetector {
  constructor({ sensitivity = 1.45, cooldown = 150 } = {}) {
    this.sensitivity = sensitivity;
    this.cooldown = cooldown;
    this.fallback = true;
    this.subdivision = 1;

    /** @type {import('./audio-graph.js').AudioGraph|null} */
    this.graph = null;
    this.running = false;

    this.onBeat = null;
    this.onFrame = null;

    this._freq = null; // Float32Array — dB
    this._bytes = null; // Uint8Array — görselleştirme
    this._prevMag = null; // önceki adımın normalize büyüklükleri
    this._ranges = new Int32Array(BANDS.length * 2); // bant → [loBin, hiBin]

    const nb = BANDS.length;
    this._energy = new Float32Array(nb);
    this._fluxBand = new Float32Array(nb);
    this._levels = new Float32Array(nb); // 0..1 yumuşatılmış seviye
    this._rings = BANDS.map(() => new Ring(HISTORY));

    // Tetikleyici başına durum (tür adına göre, bant anahtarlarından ayrı)
    this._prevFlux = { bass: 0, mid: 0, high: 0 };
    this._lastBeat = { bass: 0, mid: 0, high: 0 };
    // Yerel tepe adayı: eşik aşılınca kurulur, akı düşmeye başlayınca ateşlenir
    this._cand = TRIGGERS.map(() => ({ armed: false, flux: 0, time: 0, limit: 0, spread: 0, energy: 0 }));

    this._intervals = [];
    this._lastIntervalTime = 0;
    this.bpm = 0;
    this.bpmConfidence = 0;
    this.level = 0;
    this.wantSpectrum = false;

    this._lastBassAt = 0; // alt bölüm ızgarasının çapası
    this._subK = 0;

    this._timer = 0;
    this._lastStep = 0;

    /** Her adımda güncellenen, yeniden kullanılan kare verisi */
    this.frame = {
      level: 0,
      bpm: 0,
      bpmConfidence: 0,
      bass: 0,
      mid: 0,
      high: 0,
      spectrum: null,
      dt: STEP_MS / 1000,
    };
  }

  /** @param {import('./audio-graph.js').AudioGraph} graph */
  attach(graph) {
    this.detach();
    this.graph = graph;
    const a = graph.analyser;
    if (!a) throw new Error("AudioGraph has no analyser");
    const bins = a.frequencyBinCount;
    // Analyser'ın dB penceresi — byte spektrumuyla aynı normalizasyon kullanılır
    this._minDb = isFinite(a.minDecibels) ? a.minDecibels : DEFAULT_MIN_DB;
    this._dbRange = Math.max(1, (isFinite(a.maxDecibels) ? a.maxDecibels : DEFAULT_MAX_DB) - this._minDb);
    this._freq = new Float32Array(bins);
    this._bytes = new Uint8Array(bins);
    this._prevMag = new Float32Array(bins);
    this.frame.spectrum = this._bytes;

    const nyquist = graph.sampleRate / 2;
    for (let k = 0; k < BANDS.length; k++) {
      const b = BANDS[k];
      const lo = clamp(Math.floor((b.lo / nyquist) * bins), 0, bins - 1);
      const hi = clamp(Math.ceil((b.hi / nyquist) * bins), lo + 1, bins - 1);
      this._ranges[k * 2] = lo;
      this._ranges[k * 2 + 1] = hi;
    }
    this.reset();
    this.running = true;

    // Kendi saatimiz: 10 ms aralık, ama adım geçen süreye göre atılır. Böylece
    // zamanlayıcı gecikse de analiz hızı sabit kalır ve rAF'nin durduğu arka
    // plan sekmelerinde de beat algılanır.
    this._lastStep = performance.now();
    this._timer = setInterval(() => {
      const now = performance.now();
      if (now - this._lastStep < STEP_MS - 1) return;
      this.tick(now);
    }, STEP_MS);
  }

  reset() {
    for (const r of this._rings) r.reset();
    this._levels.fill(0);
    this._prevMag?.fill(0);
    for (const k in this._prevFlux) this._prevFlux[k] = 0;
    for (const k in this._lastBeat) this._lastBeat[k] = 0;
    for (const c of this._cand) c.armed = false;
    this._intervals.length = 0;
    this._lastIntervalTime = 0;
    this._lastBassAt = 0;
    this._subK = 0;
    this.bpm = 0;
    this.bpmConfidence = 0;
    this.level = 0;
    const f = this.frame;
    f.level = f.bpm = f.bpmConfidence = f.bass = f.mid = f.high = 0;
  }

  detach() {
    if (this._timer) clearInterval(this._timer);
    this._timer = 0;
    this.running = false;
    this.graph = null;
  }

  setSensitivity(v) {
    this.sensitivity = clamp(parseFloat(v) || 1.45, 0.4, 4);
  }

  setCooldown(v) {
    this.cooldown = clamp(parseInt(v, 10) || 150, 20, 1500);
  }

  /** Uzun süre onset yokken tempoya uygun yapay beat üretilsin mi */
  setFallback(on) {
    this.fallback = !!on;
  }

  /** 1 = kapalı, 2 = yarım, 4 = çeyrek vuruş */
  setSubdivision(n) {
    n = parseInt(n, 10);
    this.subdivision = n === 2 || n === 4 ? n : 1;
  }

  getBeatMs() {
    return this.bpm > 0 ? 60000 / this.bpm : 500;
  }

  /**
   * Bir analiz adımı. Zamanlayıcı tarafından çağrılır.
   * @param {number} now performance.now()
   */
  tick(now) {
    const a = this.graph?.analyser;
    if (!this.running || !a) return;

    const dt = clamp((now - this._lastStep) / 1000, 0.001, 0.1);
    this._lastStep = now;

    a.getFloatFrequencyData(this._freq);
    // Bayt spektrumu yalnızca panel açıkken (görselleştirici için) gerekir
    if (this.wantSpectrum) a.getByteFrequencyData(this._bytes);

    const freq = this._freq;
    const prev = this._prevMag;
    const minDb = this._minDb;
    const dbRange = this._dbRange;
    const ranges = this._ranges;
    const energyArr = this._energy;
    const fluxArr = this._fluxBand;
    const levels = this._levels;
    const nb = BANDS.length;
    let total = 0;

    for (let k = 0; k < nb; k++) {
      const lo = ranges[k * 2];
      const hi = ranges[k * 2 + 1];
      let energy = 0;
      let flux = 0;
      for (let i = lo; i <= hi; i++) {
        // dB → 0..1 (minDecibels = 0, maxDecibels = 1); ses seviyesinden bağımsız
        const db = freq[i];
        const mag = db > -Infinity ? clamp((db - minDb) / dbRange, 0, 1) : 0;
        energy += mag;
        const d = mag - prev[i];
        if (d > 0) flux += d;
        prev[i] = mag;
      }
      const n = hi - lo + 1;
      energy /= n;
      flux /= Math.sqrt(n); // bant genişliğinden bağımsızlaştır
      energyArr[k] = energy;
      fluxArr[k] = flux;
      levels[k] = smooth(levels[k], clamp(energy * 1.25, 0, 1), 0.08, dt);
      total += energy;
    }

    this.level = smooth(this.level, clamp(total / nb, 0, 1), 0.1, dt);

    const f = this.frame;
    f.level = this.level;
    f.bpm = this.bpm;
    f.bpmConfidence = this.bpmConfidence;
    f.bass = Math.max(levels[B_SUB], levels[B_BASS]);
    f.mid = Math.max(levels[B_LOWMID], levels[B_MID]);
    f.high = Math.max(levels[B_HIGH], levels[B_AIR]);
    f.dt = dt;
    this.onFrame?.(f);

    this._detect(now);
    this._subdivide(now);
  }

  _detect(now) {
    const silent = this.level < SILENCE_GATE;
    const energyArr = this._energy;
    const fluxArr = this._fluxBand;

    for (let t = 0; t < TRIGGERS.length; t++) {
      const trig = TRIGGERS[t];
      const cand = this._cand[t];
      let flux = 0;
      let energy = 0;
      let threshold = 0;
      let spread = 0;

      const idx = trig.idx;
      for (let j = 0; j < idx.length; j++) {
        const k = idx[j];
        const fl = fluxArr[k];
        flux += fl;
        energy += energyArr[k];
        const ring = this._rings[k];
        ring.compute();
        threshold += ring.mean + ring.std * 1.2;
        spread += ring.std;
        // Sessizlikte de geçmiş beslenir; aksi halde eşik sessizlik öncesinde
        // donar ve parça geri geldiğinde ilk vuruşlar yanlış eşikle ölçülür.
        ring.push(fl);
      }
      const nIdx = idx.length;
      flux /= nIdx;
      energy /= nIdx;
      threshold /= nIdx;
      spread /= nIdx;

      const prevFlux = this._prevFlux[trig.type];
      this._prevFlux[trig.type] = flux;

      if (silent) {
        cand.armed = false;
        continue;
      }

      const sen = this.sensitivity * trig.senScale;
      const limit = threshold * sen + 1e-5;

      // Yerel tepe: aday kuruluysa ve akı düşmeye başladıysa, tepe değeriyle ateşle
      if (cand.armed) {
        if (flux < cand.flux) {
          cand.armed = false;
          this._fire(trig, cand.time, cand.flux, cand.limit, cand.spread, cand.energy);
          continue;
        }
        // Hâlâ yükseliyor — tepeyi güncelle
        cand.flux = flux;
        cand.time = now;
        cand.limit = limit;
        cand.spread = spread;
        cand.energy = energy;
        continue;
      }

      const cd = this.cooldown * trig.cdScale;
      if (now - this._lastBeat[trig.type] < cd) continue;
      if (energy < trig.floor) continue; // sessizlikte tetiklenme
      if (flux <= limit) continue;
      if (flux < prevFlux) continue; // zaten düşen bir akının kuyruğu

      cand.armed = true;
      cand.flux = flux;
      cand.time = now;
      cand.limit = limit;
      cand.spread = spread;
      cand.energy = energy;
    }

    if (this.fallback) this._fallback(now, silent);
  }

  _fire(trig, time, flux, limit, spread, energy) {
    this._lastBeat[trig.type] = time;
    if (trig.type === "bass") {
      this._registerInterval(time);
      this._lastBassAt = time;
      this._subK = 0;
    }
    const strength = clamp((flux - limit) / (limit + spread + 1e-5), 0, 1);
    this.onBeat?.({
      type: trig.type,
      strength: 0.35 + strength * 0.65,
      energy,
      flux,
      level: this.level,
      bpm: this.bpm,
    });
  }

  /** Dayanıklılık ağı: uzun süre onset yoksa ama ses varsa tempoya uygun beat üret */
  _fallback(now, silent) {
    if (silent) return;
    const last = Math.max(this._lastBeat.bass, this._lastBeat.mid, this._lastBeat.high);
    const gap = this.bpm > 0 ? clamp(60000 / this.bpm, 250, 1200) : 800;
    if (this.level <= SILENCE_GATE * 1.25 || now - last <= gap * 1.6) return;

    const levels = this._levels;
    const bass = Math.max(levels[B_SUB], levels[B_BASS]);
    const mid = Math.max(levels[B_LOWMID], levels[B_MID]);
    const high = Math.max(levels[B_HIGH], levels[B_AIR]);
    const type = bass >= mid && bass >= high ? "bass" : mid >= high ? "mid" : "high";
    this._lastBeat[type] = now;
    this.onBeat?.({
      type,
      strength: clamp(0.3 + this.level, 0, 1),
      level: this.level,
      bpm: this.bpm,
      synthetic: true,
    });
  }

  /** Tempo ızgarasında, gerçek bass vuruşları arasına alt bölüm vuruşları ekler */
  _subdivide(now) {
    const n = this.subdivision;
    if (n <= 1 || this.bpm <= 0 || this.bpmConfidence < 0.4 || !this._lastBassAt) return;
    const beatMs = 60000 / this.bpm;
    const elapsed = now - this._lastBassAt;
    // Bass uzun süre gelmezse ızgara kayar; 4 vuruştan sonra bırak
    if (elapsed > beatMs * 4) return;
    const k = Math.floor(elapsed / (beatMs / n));
    if (k <= this._subK) return;
    this._subK = k;
    if (k % n === 0) return; // vuruşun kendisi — gerçek beat'e bırak

    const last = Math.max(this._lastBeat.bass, this._lastBeat.mid, this._lastBeat.high);
    if (now - last < SUB_GUARD_MS) return;
    this.onBeat?.({ type: "tick", strength: 0.5, sub: true, bpm: this.bpm });
  }

  _registerInterval(now) {
    const last = this._lastIntervalTime || 0;
    this._lastIntervalTime = now;
    if (!last) return;
    const iv = now - last;
    if (iv < 200 || iv > 2000) return; // 30–300 BPM dışını at
    this._intervals.push(iv);
    if (this._intervals.length > 16) this._intervals.shift();
    if (this._intervals.length < 4) return;

    // Medyan etrafındaki tutarlı aralıklardan BPM — tek tük kaçak vuruşlara dayanıklı
    const med = median(this._intervals);
    const inliers = this._intervals.filter((v) => Math.abs(v - med) < med * 0.22);
    if (inliers.length < 3) {
      this.bpmConfidence = Math.max(0, this.bpmConfidence - 0.1);
      return;
    }
    const avg = inliers.reduce((a, b) => a + b, 0) / inliers.length;
    let bpm = 60000 / avg;
    while (bpm < 70) bpm *= 2; // yarım/çift tempo düzeltmesi
    while (bpm > 190) bpm /= 2;
    this.bpm = Math.round(bpm);
    this.bpmConfidence = clamp(inliers.length / this._intervals.length, 0, 1);
  }
}
