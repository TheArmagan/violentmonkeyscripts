/* Tek canvas sahnesi — tüm 2D katmanlar burada, tek bir rAF döngüsünde çizilir.
 *
 * Eski DOM/GSAP tabanlı yaklaşımda her beat onlarca div oluşturuluyor, layout ve
 * paint tetikleniyordu. Tek canvas + tek döngü ile kare maliyeti sabitlenir,
 * kalite otomatik olarak cihazın gücüne göre ayarlanır.
 *
 * 3D sahneler (three.js) ayrı bir WebGL tuvalinde çizilir; o katman ilk
 * ihtiyaçta tembel yüklenir ve bu döngüden sürülür.
 */

import { BEAT_COLORS, PFX, RENDER, Z } from "../core/config.js";
import { clamp, lerp } from "../utils/math.js";
import { Painter } from "./draw.js";
import { SceneLayer } from "./scene.js";
import { ScrollLayer } from "./scroll-layer.js";
import { Particles } from "./particles.js";
import { Background } from "./background.js";
import { holdFor } from "./effects.js";

const DIM_TARGET = 0.62;

export class Stage {
  constructor({ cache, pool, settings }) {
    this.cache = cache;
    this.pool = pool;
    this.settings = settings;

    this.canvas = document.createElement("canvas");
    this.canvas.className = `${PFX}stage`;
    this.canvas.style.zIndex = String(Z.stage);
    this.ctx = this.canvas.getContext("2d", { alpha: true, desynchronized: true });
    this._hasFilter = "filter" in this.ctx;

    this.painter = new Painter(cache);
    this.scroll = new ScrollLayer(pool, cache);
    this.scenes = new SceneLayer(this.painter);
    this.particles = new Particles();
    this.background = new Background();
    /** @type {import('./three/three-layer.js').ThreeLayer|null} */
    this.three = null;
    this._threeLoading = null;

    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    this.mounted = false;
    this.running = false;
    this.dim = 0;
    this.flash = { a: 0, color: "#ffffff" };
    this.beatColor = BEAT_COLORS.bass.hex;
    this.quality = 2;
    this.emaFrame = 16;
    this.emaWork = 4;
    this.fps = 0;
    this.onTick = null;
    /** Rampa/peak yükseltmesi (0..1) — uygulama her karede ayarlar */
    this.boost = 0;
    /** Analiz karesi (detector.frame) — {level, bass, mid, high, bpm} */
    this.audio = null;

    this._rafId = null;
    this._lastTs = 0;
    this._fpsAcc = 0;
    this._fpsCount = 0;
    this._vignette = null;
    this._speedScale = 1;
    this._strobeUntil = 0;
    this._strobeAt = 0;
    this._spike = 0;
    this._hue = 0;
    this._onResize = () => this.resize();
    this._frame = () => this._tick();

    // Her karede yeniden kullanılan çizim ortamı
    this.env = {
      now: 0, dt: 0, w: 0, h: 0, dpr: 1, quality: 2, intensity: 1,
      beatColor: this.beatColor, shake: 1, zoomPunch: 0,
    };
  }

  mount() {
    if (this.mounted) return;
    this.mounted = true;
    document.documentElement.appendChild(this.canvas);
    window.addEventListener("resize", this._onResize, { passive: true });
    window.addEventListener("orientationchange", this._onResize, { passive: true });
    this.resize();
  }

  destroy() {
    this.stop();
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("orientationchange", this._onResize);
    this.canvas.remove();
    this.three?.dispose();
    this.three = null;
  }

  /* ---------------------------------------------------------------- */

  resize() {
    if (!this.mounted) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // 4K ekranda dpr 2 → 4× piksel; tam ekran görsellerde görünür fark yok.
    const dpr = this.quality > 1 ? Math.min(window.devicePixelRatio || 1, RENDER.maxDpr) : 1;
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.scroll.resize(w, h);
    this._buildVignette();
    this.three?.resize(w, h, dpr);
  }

  /** Vinyet bir kez düşük çözünürlüklü tuvale çizilir; her karede gradyan rasterlanmaz */
  _buildVignette() {
    const cv = this._vignette || document.createElement("canvas");
    const vw = Math.max(16, Math.round(this.w / 4));
    const vh = Math.max(16, Math.round(this.h / 4));
    cv.width = vw;
    cv.height = vh;
    const g = cv.getContext("2d");
    const grad = g.createRadialGradient(
      vw / 2, vh / 2, Math.min(vw, vh) * 0.28,
      vw / 2, vh / 2, Math.max(vw, vh) * 0.75
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = grad;
    g.fillRect(0, 0, vw, vh);
    this._vignette = cv;
  }

  /* ---------------------------------------------------------------- */
  /* 3D katmanı                                                       */
  /* ---------------------------------------------------------------- */

  /** three.js katmanını ilk ihtiyaçta yükler (paket içine gömülüdür) */
  ensureThree() {
    if (this.three || this._threeLoading) return this._threeLoading;
    this._threeLoading = import("./three/three-layer.js")
      .then(({ ThreeLayer }) => {
        const layer = new ThreeLayer({ cache: this.cache });
        if (layer.mount(document.documentElement, Z.three) === false) {
          console.warn("[BeatImg] WebGL unavailable, 3D scenes disabled");
          return null;
        }
        layer.resize(this.w || window.innerWidth, this.h || window.innerHeight, this.dpr);
        layer.setQuality(this.quality);
        this.three = layer;
        this.syncThree();
        return layer;
      })
      .catch((err) => {
        // WebGL yoksa ya da başlatılamazsa 2D ile devam et
        console.warn("[BeatImg] 3D layer unavailable:", err);
        return null;
      });
    return this._threeLoading;
  }

  syncThree() {
    const s = this.settings;
    this.three?.setOptions({
      depth: s.depth3d,
      rgbShift: s.rgbShift3d,
      trails: s.trails3d,
      bloom: s.bloom3d,
      glitch: s.glitch3d,
      vertigo: s.vertigo3d,
    });
  }

  _want3d(type, strength) {
    const mode = this.settings.mode3d;
    if (mode === "off" || !this.three) return false;
    if (mode === "only") return true;
    // Karma mod: güçlü bas/orta vuruşların bir kısmı 3D sahneye gider
    return (type === "bass" || type === "mid") && strength > 0.55 && Math.random() < 0.45 + this.boost * 0.3;
  }

  /* ---------------------------------------------------------------- */

  start() {
    if (this.running) return;
    this.mount();
    this.running = true;
    this.canvas.classList.add("visible");
    this.scroll.configure(this.settings.scroll ? this.settings.scrollRows : 0);
    this.scroll.reset();
    this.particles.enabled = this.settings.particles && this.quality > 0;
    this.background.mode = this.settings.background;
    this.scenes.maxScenes = this.settings.maxScenes;
    this._lastTs = 0;
    if (this.settings.mode3d !== "off") this.ensureThree();
    this.wake();
  }

  stop() {
    this.running = false;
    this.scenes.clear();
    this.particles.clear();
    this.scroll.reset();
    this.three?.clear();
    this._strobeUntil = 0;
    this._spike = 0;
    // Döngü, karartma sıfıra inip canvas temizlenene kadar sürer
  }

  setScrollRows(n) {
    this.scroll.configure(this.settings.scroll ? n : 0);
  }

  /** Ramp/peak yükseltmesiyle etkin yoğunluk */
  get intensity() {
    return this.settings.intensity * (1 + this.boost * 0.8);
  }

  /* ---------------------------------------------------------------- */

  /**
   * Yeni sahne dener; görsel yoksa false döner.
   * @param {{type:string, strength:number}} beat
   */
  spawnScene(beat, bpm) {
    const s = this.settings;
    const now = performance.now();
    const { type, strength } = beat;

    // Alt vuruş: yeni sahne kurmak yerine canlı sahnenin görsellerini değiştir
    if (type === "tick") return this.scenes.tick(now);

    const max = Math.min(16, s.sceneImages + Math.round(this.boost * 4));
    const use3d = this._want3d(type, strength);
    const count = use3d ? Math.max(6, max) : SceneLayer.countFor(type, strength, max);
    const entries = this.pool.takeReady(count);
    if (!entries.length) return false;

    // 3D açıkken 2D sahnenin görsellerinin 3D kopyaları da arka planda hazırlansın
    if (!use3d && this.three && s.mode3d !== "off") this.three.prime(entries);

    if (use3d) {
      const holdMs = holdFor(type, s.cooldown, bpm) * 1.8;
      const ok = this.three.spawn("auto", entries, {
        type, strength, holdMs, bpm, intensity: this.intensity,
      });
      if (ok) return true;
    }
    return this.scenes.spawn(entries, { w: this.w, h: this.h }, {
      type,
      strength,
      cooldown: s.cooldown,
      bpm,
      intensity: this.intensity,
      now,
      zoomPunch: s.zoomPunch,
      flood: s.flood,
    });
  }

  beat(beat, beatMs) {
    const { type, strength } = beat;
    const s = this.settings;
    const now = performance.now();
    const color = BEAT_COLORS[type] || BEAT_COLORS.bass;
    const boost = this.boost;
    this.beatColor = color.hex;

    if (s.flash) {
      this.flash.color = type === "bass" ? "#ffffff" : color.hex;
      const a = type === "tick" ? 0.08 : clamp(0.12 + strength * 0.4 + boost * 0.15, 0, 0.75);
      this.flash.a = Math.max(this.flash.a, a);
    }
    this.scroll.onBeat(strength);
    this.background.onBeat(type === "tick" ? strength * 0.3 : strength);

    if (type !== "tick" && s.particles && this.quality > 0) {
      this.particles.burst(this.w / 2, this.h / 2, color.rgb, strength * (1 + boost * 0.5), this.quality);
    }

    // Strobe: bas ya da güçlü vuruştan sonra, vuruş süresince çakar
    if (s.strobe > 0 && (type === "bass" || strength > 0.7)) {
      this._strobeUntil = now + clamp(beatMs * 0.75, 120, 900);
      this._strobeAt = now;
    }

    if (s.colorSpike > 0 && type !== "tick") {
      this._spike = Math.max(this._spike, strength * s.colorSpike * (1 + boost * 0.5));
      this._hue = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 140);
    }

    this.three?.beat({ type, strength, bpm: beat.bpm, intensity: this.intensity });
  }

  setSpeedScale(v) {
    this._speedScale = clamp(v, 0.15, 6);
  }

  /* ---------------------------------------------------------------- */

  _tick() {
    this._rafId = requestAnimationFrame(this._frame);
    // Tek saat: sahneler de performance.now() ile doğar
    const ts = performance.now();
    const prev = this._lastTs || ts;
    const rawDt = ts - prev;
    this._lastTs = ts;
    const dt = clamp(rawDt / 1000, 0.001, 0.08);

    this._measureFrame(rawDt);
    this.onTick?.(ts, dt);

    const s = this.settings;
    const target = this.running ? (s.focus ? 1 : DIM_TARGET) : 0;
    this.dim = lerp(this.dim, target, clamp(dt * 6, 0, 1));

    const bass = this.audio?.bass || 0;
    const speed = this._speedScale * (1 + this.boost * 0.7);
    this.scenes.update(ts);
    this.scroll.update(dt, speed);
    this.particles.update(dt);
    this.background.update(dt, speed, bass);
    this.flash.a = Math.max(0, this.flash.a - dt * 2.6);
    this._spike = Math.max(0, this._spike - dt * 3.2);
    // update() sahne yokken de doku yüklemelerini (GPU'ya) pompalar
    if (this.three && (this.running || this.three.active)) this.three.update(ts, dt, this.audio);
    const threeActive = !!this.three?.active;

    const idleNow =
      !this.running && this.dim < 0.01 && !this.scenes.active && !this.particles.busy && !threeActive;

    if (document.hidden) return; // gizli sekmede çizim yapma

    const t0 = performance.now();
    this._render(ts, dt);
    if (threeActive) this.three.render();
    this._measureWork(performance.now() - t0);

    if (idleNow) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.canvas.classList.remove("visible");
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _measureFrame(rawDt) {
    if (rawDt <= 0 || rawDt >= 500) return;
    this.emaFrame = this.emaFrame * 0.92 + rawDt * 0.08;
    this._fpsAcc += rawDt;
    this._fpsCount++;
    if (this._fpsAcc > 500) {
      this.fps = Math.round(1000 / (this._fpsAcc / this._fpsCount));
      this._fpsAcc = 0;
      this._fpsCount = 0;
    }
  }

  /**
   * Kalite, rAF aralığına değil çizimin gerçek iş süresine göre ayarlanır.
   * Eskiden eşik 15 ms'ydi; 60 Hz'de bir kare zaten 16.7 ms olduğundan kalite
   * bir kez düştükten sonra asla geri yükselmiyordu.
   */
  _measureWork(ms) {
    this.emaWork = this.emaWork * 0.9 + ms * 0.1;
    const s = this.settings;
    let q;
    if (s.quality === "high") q = 2;
    else if (s.quality === "low") q = 0;
    else {
      const slow = this.emaWork > 11 || (this.emaFrame > 34 && this.emaWork > 6);
      const fast = this.emaWork < 5 && this.emaFrame < 24;
      q = clamp(this.quality - (slow ? 1 : 0) + (fast ? 1 : 0), 0, 2);
    }
    if (q === this.quality) return;
    // Kademe değişimi maliyetlidir (tuval yeniden ayrılır); seyrek olmalı
    const now = performance.now();
    if (s.quality === "auto" && now - (this._qualityAt || 0) < RENDER.qualityHoldMs) return;
    this._qualityAt = now;
    this.setQuality(q);
  }

  setQuality(q) {
    this.quality = q;
    this.painter.quality = q;
    this.particles.enabled = this.settings.particles && q > 0;
    this.three?.setQuality(q);
    this.resize();
  }

  _render(now, dt) {
    const ctx = this.ctx;
    const s = this.settings;
    const env = this.env;
    env.now = now;
    env.dt = dt;
    env.w = this.w;
    env.h = this.h;
    env.dpr = this.dpr;
    env.quality = this.quality;
    env.intensity = this.intensity;
    env.beatColor = this.beatColor;
    env.shake = s.shake * (1 + this.boost * 0.5);
    env.zoomPunch = s.zoomPunch;

    this.cache.beginFrame();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    // 1) Karartma zemini (odak modunda tamamen opak)
    if (this.dim > 0.001) {
      ctx.globalAlpha = Math.min(1, this.dim);
      ctx.fillStyle = s.focus ? "#000000" : "#04040a";
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }

    // 2) Arka plan deseni
    if (this.running && this.background.mode !== "none") {
      this.background.draw(ctx, env, this.audio?.bass || 0);
    }

    // 3) Kayan şeritler
    this.scroll.draw(ctx, env);

    // 4) Sahne görselleri — renk sıçraması yalnızca vuruş anındaki karelerde
    const spike = this._spike;
    const useFilter = spike > 0.04 && this._hasFilter && this.quality > 0;
    if (useFilter) {
      ctx.filter = `saturate(${(1 + spike * 2.5).toFixed(2)}) contrast(${(1 + spike * 0.6).toFixed(2)}) hue-rotate(${Math.round(this._hue * spike)}deg)`;
    }
    const post = this.scenes.draw(ctx, env);
    if (useFilter) ctx.filter = "none";

    // 5) Parçacıklar
    this.particles.draw(ctx);

    // 6) Sahne sonrası efektler
    if (post.rays > 0.01 && this.quality > 0) this._drawRays(ctx, post.rays);
    if (post.scanlines > 0.01) this._drawScanlines(ctx, post.scanlines);
    if (post.invert) this._invert(ctx);

    // 7) Strobe
    this._drawStrobe(ctx, now);

    // 8) Flaş + vinyet
    if (this.flash.a > 0.002) {
      ctx.globalAlpha = this.flash.a;
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }
    if (this.dim > 0.02 && this._vignette && this.quality > 0 && !s.focus) {
      ctx.globalAlpha = clamp(this.dim / DIM_TARGET, 0, 1);
      ctx.drawImage(this._vignette, 0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }
  }

  _invert(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  _drawStrobe(ctx, now) {
    const s = this.settings;
    if (!s.strobe || !this.running) return;
    // Peak sırasında strobe sürekli çalışır
    const continuous = this.boost > 0.95;
    if (!continuous && now > this._strobeUntil) return;
    const hz = s.strobe * (1 + this.boost);
    const phase = Math.floor(((now - this._strobeAt) * hz * 2) / 1000);
    if (phase % 2) return;
    if (s.strobeMode === "invert") {
      this._invert(ctx);
      return;
    }
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = s.strobeMode === "color" ? this.beatColor : "#ffffff";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalAlpha = 1;
  }

  _drawRays(ctx, amount) {
    const cx = this.w / 2;
    const cy = this.h / 2;
    const r = Math.hypot(this.w, this.h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.1 * amount;
    ctx.fillStyle = this.beatColor;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + amount * 0.6;
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a, a + 0.09);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  /** Tarama çizgileri tek bir pattern fill ile — eskiden yüzlerce fillRect'ti */
  _drawScanlines(ctx, amount) {
    if (!this._scanPattern) {
      const cv = document.createElement("canvas");
      cv.width = 1;
      cv.height = 4;
      const g = cv.getContext("2d");
      g.fillStyle = "#000000";
      g.fillRect(0, 0, 1, 1.4);
      this._scanPattern = ctx.createPattern(cv, "repeat");
    }
    ctx.save();
    ctx.globalAlpha = clamp(amount, 0, 0.5);
    ctx.fillStyle = this._scanPattern;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  /** Döngü durmuşsa yeniden başlatır */
  wake() {
    if (!this.mounted) return;
    if (!this._rafId) {
      this.canvas.classList.add("visible");
      this._tick();
    }
  }
}
