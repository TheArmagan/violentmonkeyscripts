/* BeatImg uygulaması — parçaları birbirine bağlar.
 *
 * Açılışta uyur: yalnızca tetik butonu ve kısayollar kurulur. Sayfa
 * gözlemcileri, görsel indirmeleri ve tuval ancak panel ilk açıldığında ya da
 * Start'a basıldığında devreye girer; panel kapalı ve durmuşken bir süre
 * sonra yeniden uykuya geçer.
 */

import { BEAT_PRIORITY, PFX, PRESETS } from "./core/config.js";
import { settings, setSetting } from "./core/store.js";
import { clamp, lerp, smooth } from "./utils/math.js";
import { on } from "./utils/dom.js";
import { ImageCache } from "./images/image-cache.js";
import { ImagePool } from "./images/image-pool.js";
import { AudioGraph, resumeContext } from "./audio/audio-graph.js";
import { BeatDetector } from "./audio/beat-detector.js";
import { Stage } from "./render/stage.js";
import { Panel } from "./ui/panel.js";

const SLEEP_AFTER_MS = 30000; // panel kapalı + durmuşken gözlemciler bu süre sonra kapanır
const NEED_GAP_MS = 10000; // çalışırken köprüden yeni görsel isteme aralığı
const PEAK_MS = 8000;

const STATUS_TEXT = {
  mic: "Listening…",
  display: "Listening to shared audio…",
  file: "Analyzing track…",
};

export class BeatImgApp {
  constructor() {
    this.cache = new ImageCache();
    this.pool = new ImagePool(this.cache);
    this.stage = new Stage({ cache: this.cache, pool: this.pool, settings });
    this.detector = new BeatDetector({ sensitivity: settings.sensitivity, cooldown: settings.cooldown });
    /** @type {AudioGraph|null} */
    this.graph = null;

    this.running = false;
    this._starting = false;
    this.beats = 0;
    this.objectUrl = null;
    this.boost = 0;
    this._scenePriority = 0;
    this._sceneAt = 0;
    this._speed = 1;
    this._statsAt = 0;
    this._cooldownAt = 0;
    this._rampStart = 0;
    this._peakUntil = 0;
    this._playBlocked = false;
    this._sleepTimer = null;
    this._needAt = 0;
    this._offs = [];

    this.panel = new Panel({
      settings,
      onSetting: (k, v) => this._applySetting(k, v),
      onPreset: (name) => this.applyPreset(name),
      onStart: () => this.start(),
      onStop: () => this.stop(),
      onClear: () => this.pool.clear(),
      onFile: (f) => this._loadFile(f),
      onOpen: () => this._wakeUp(),
      onClose: () => this._scheduleSleep(),
      onPeak: () => this.peak(),
      onFullscreen: () => this.toggleFullscreen(),
    });
  }

  /* ---------------------------------------------------------------- */

  init() {
    this.panel.mount();
    this.pool.onChange = (n) => this.panel.setImageCount(n);
    // Önbellek boşaltıldı: kapanmış bitmap'leri çizmeye çalışan sahne kalmasın
    this.pool.onClear = () => {
      this.stage.scroll.reset();
      this.stage.scenes.clear();
      this.stage.three?.clear();
    };
    this.detector.onBeat = (b) => this._onBeat(b);
    this.stage.onTick = (now, dt) => this._onTick(now, dt);

    this._offs.push(
      on(window, "keydown", (e) => this._onKey(e), true),
      on(document, "visibilitychange", () => {
        if (!document.hidden) this.stage.wake();
      }),
      // Köprü: başka userscript'ler (ör. pixivutils) sayfada göstermeden görsel gönderir.
      // detail JSON metnidir — sandbox'lar arasında nesne geçirmek güvenilir değil.
      on(document, "beatimg:images", (e) => {
        try {
          const data = typeof e.detail === "string" ? JSON.parse(e.detail) : e.detail;
          this.pool.addExternal(data?.urls);
        } catch { }
      })
    );
    // Önceden açılmış göndericiler listelerini yeniden yollasın
    document.dispatchEvent(new CustomEvent("beatimg:hello"));
  }

  /** Köprüdeki göndericiden yeni görsel ister (seyrek) */
  _requestMore(now = performance.now()) {
    if (now - this._needAt < NEED_GAP_MS) return;
    this._needAt = now;
    document.dispatchEvent(new CustomEvent("beatimg:need"));
  }

  destroy() {
    this.stop();
    clearTimeout(this._sleepTimer);
    this._offs.forEach((off) => off());
    this.pool.destroy();
    this.stage.destroy();
    this.panel.destroy();
    this.cache.clear();
  }

  _onKey(e) {
    if (e.key === "Escape" && this.running) {
      this.stop();
      return;
    }
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    // e.code: macOS'ta Alt+B gibi kombinasyonlar farklı karakter üretir
    switch (e.code) {
      case "KeyB":
        e.preventDefault();
        this.panel.toggle();
        break;
      case "KeyP":
        e.preventDefault();
        this.peak();
        break;
      case "KeyF":
        e.preventDefault();
        this.toggleFullscreen();
        break;
    }
  }

  /** Gözlemcileri ve ön yüklemeyi açar */
  _wakeUp() {
    clearTimeout(this._sleepTimer);
    this._sleepTimer = null;
    this.pool.warmEnabled = true;
    this.pool.start();
    this.panel.setImageCount(this.pool.size);
  }

  /** Panel kapalı ve çalışmıyorsa bir süre sonra uykuya geç */
  _scheduleSleep() {
    if (this.running || this.panel.isOpen) return;
    clearTimeout(this._sleepTimer);
    this._sleepTimer = setTimeout(() => {
      if (this.running || this.panel.isOpen) return;
      this.pool.warmEnabled = false;
      this.pool.stop();
    }, SLEEP_AFTER_MS);
  }

  /* ---------------------------------------------------------------- */
  /* Ayarlar                                                          */
  /* ---------------------------------------------------------------- */

  _applySetting(key, value) {
    const prev = settings[key];
    const v = setSetting(key, value);
    const st = this.stage;
    switch (key) {
      case "sensitivity":
        this.detector.setSensitivity(v);
        break;
      case "cooldown":
        this.detector.setCooldown(v);
        break;
      case "subdivision":
        this.detector.setSubdivision(v);
        break;
      case "fallbackBeats":
        this.detector.setFallback(v);
        break;
      case "scrollRows":
      case "scroll":
        st.setScrollRows(settings.scrollRows);
        break;
      case "particles":
        st.particles.enabled = v && st.quality > 0;
        if (!v) st.particles.clear();
        break;
      case "quality":
        st.emaWork = 4; // otomatik moda dönüşte ölçümü tazele
        break;
      case "maxScenes":
        st.scenes.maxScenes = v;
        break;
      case "background":
        st.background.mode = v;
        break;
      case "mode3d":
        if (v === "off") st.three?.clear();
        else if (this.running) st.ensureThree();
        break;
      case "depth3d":
      case "rgbShift3d":
      case "trails3d":
      case "bloom3d":
      case "glitch3d":
      case "vertigo3d":
        st.syncThree();
        break;
      case "ramp":
        if (!prev && v) this._rampStart = performance.now();
        break;
      case "focus":
        this._updateCursor();
        break;
      case "sourceMode":
        this.panel.setSourceMode(v);
        // Çalışırken kaynak değişirse yeni kaynakla yeniden başla
        if (this.running && v !== prev) {
          this.stop();
          this.start();
        }
        break;
    }
    return v;
  }

  applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return;
    for (const [k, v] of Object.entries(preset)) this._applySetting(k, v);
    this.panel.refresh();
    this.panel.setPreset(name);
  }

  /* ---------------------------------------------------------------- */
  /* Başlat / Durdur                                                  */
  /* ---------------------------------------------------------------- */

  async start() {
    if (this.running || this._starting) return;
    this._starting = true;
    try {
      await this._start();
    } finally {
      this._starting = false;
    }
  }

  async _start() {
    const panel = this.panel;
    const mode = settings.sourceMode;
    panel.setRunning(true);

    if (mode === "file" && !panel.audioEl?.src) {
      panel.setStatus("error", "Select an audio file first");
      panel.setRunning(false);
      return;
    }
    panel.setStatus(
      "connecting",
      mode === "file" ? "Connecting audio…" : mode === "display" ? "Choose a tab to share…" : "Requesting microphone…"
    );

    const graph = new AudioGraph();
    this._playBlocked = false;
    try {
      if (mode === "file") {
        await graph.startElement(panel.audioEl);
        try {
          await panel.audioEl.play();
        } catch {
          this._playBlocked = true;
        }
      } else if (mode === "display") {
        await graph.startDisplay();
      } else {
        await graph.startMic();
      }
    } catch (err) {
      graph.stop();
      panel.setStatus("error", this._errorText(err, mode));
      panel.setRunning(false);
      return;
    }

    graph.onEnded = () => {
      if (this.graph !== graph) return;
      this.stop();
      panel.setStatus("idle", "Sharing ended");
    };
    this.graph = graph;
    const d = this.detector;
    d.setSensitivity(settings.sensitivity);
    d.setCooldown(settings.cooldown);
    d.setSubdivision(settings.subdivision);
    d.setFallback(settings.fallbackBeats);
    d.attach(graph);

    this.running = true;
    this.beats = 0;
    this._scenePriority = 0;
    this._rampStart = performance.now();
    this._peakUntil = 0;
    this._wakeUp();
    this.pool.scan(true);
    this.stage.start();
    panel.setRunning(true);
    // Otomatik oynatma engellendiyse kullanıcıya söyle; "analiz ediliyor" ile ezme
    if (this._playBlocked) panel.setStatus("error", "Press play on the audio player");
    else panel.setStatus("active", STATUS_TEXT[mode]);
    this._updateCursor();
  }

  stop() {
    if (!this.running) {
      this.panel.setRunning(false);
      return;
    }
    this.running = false;
    this.detector.detach();
    const graph = this.graph;
    this.graph = null;
    if (graph?.mode === "element") graph.element?.pause();
    graph?.stop();
    this.stage.stop();
    this.stage.wake();
    this.boost = 0;
    this.stage.boost = 0;
    this.stage.audio = null;
    this._peakUntil = 0;
    this.panel.setRunning(false);
    this.panel.setStatus("idle", "Stopped");
    this.panel.setBpm(0, 0);
    this.panel.setRamp(null);
    this.panel.visualizer?.clear();
    this._updateCursor();
    this._scheduleSleep();
  }

  /** Birkaç saniyeliğine yoğunluğu tepeye çıkarır, sonra sakinliğe iner */
  peak() {
    if (!this.running) return;
    this._peakUntil = performance.now() + PEAK_MS;
  }

  toggleFullscreen() {
    const doc = document;
    if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => { });
    else doc.documentElement.requestFullscreen?.().catch(() => { });
  }

  _updateCursor() {
    document.documentElement.classList.toggle(`${PFX}nocursor`, this.running && settings.focus);
  }

  _errorText(err, mode) {
    const name = err?.name || "";
    if (name === "NoAudioTrack") return "No audio shared: tick \"Share tab audio\"";
    if (name === "NotAllowedError") return mode === "display" ? "Sharing was cancelled" : "Microphone permission denied";
    if (name === "NotFoundError") return "No microphone found";
    if (name === "InvalidStateError") return "Audio element already in use, reload the page";
    if (mode === "file") return "Could not connect the audio source";
    return err?.message ? String(err.message).slice(0, 60) : "Audio start failed";
  }

  _loadFile(file) {
    const audio = this.panel.audioEl;
    if (!audio) return;
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = URL.createObjectURL(file);
    audio.src = this.objectUrl;
    audio.load();
    this.panel.setAudioName(file.name);
    if (settings.sourceMode !== "file") this._applySetting("sourceMode", "file");
    if (!audio._beatimgPlay) {
      audio._beatimgPlay = true;
      audio.addEventListener("play", () => {
        if (this.running && settings.sourceMode === "file") this.panel.setStatus("active", STATUS_TEXT.file);
      });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Döngü (rAF) — analiz kendi zamanlayıcısında çalışır               */
  /* ---------------------------------------------------------------- */

  _onTick(now, dt) {
    const panel = this.panel;
    if (this.running) {
      if (this.pool.externalCount) this._requestMore(now);
      const f = this.detector.frame;
      this.detector.wantSpectrum = panel.isOpen;
      resumeSafe(this.graph);
      this.stage.audio = f;

      // Kayan şerit hızı: tempo + anlık enerji
      const bpmScale = f.bpm > 0 ? clamp(f.bpm / 120, 0.5, 1.9) : 1;
      const energyScale = clamp(0.35 + f.level * 1.3, 0.35, 3.2);
      this._speed = lerp(this._speed, bpmScale * energyScale, 0.15);
      this.stage.setSpeedScale(this._speed);

      if (panel.isOpen) {
        panel.visualizer.draw(f.spectrum, dt);
        panel.setBpm(f.bpm, f.bpmConfidence);
      }
      this._updateBoost(now, dt);
    }
    if (now - this._statsAt > 400) {
      this._statsAt = now;
      panel.setStats({
        fps: this.stage.fps,
        beats: this.beats,
        quality: settings.quality === "auto" ? `auto·${["low", "mid", "high"][this.stage.quality]}` : settings.quality,
      });
    }
  }

  /** Rampa + peak → stage.boost (0..1). Yükselirken hızlı, inerken yavaş. */
  _updateBoost(now, dt) {
    if (this._peakUntil && now >= this._peakUntil) {
      // Peak bitti: rampa baştan başlar, yoğunluk yavaşça sakinliğe iner
      this._peakUntil = 0;
      this._rampStart = now;
    }
    const peaking = this._peakUntil > 0;
    const rampMs = settings.ramp * 60000;
    const level = rampMs > 0 ? clamp((now - this._rampStart) / rampMs, 0, 1) : 0;
    const target = peaking ? 1 : level;
    this.boost = smooth(this.boost, target, target > this.boost ? 0.15 : 1.5, dt);
    this.stage.boost = this.boost;
    this.panel.setRamp(rampMs > 0 || peaking ? level : null, peaking);

    // Yükseldikçe vuruşlar sıklaşır
    if (now - this._cooldownAt > 250) {
      this._cooldownAt = now;
      this.detector.setCooldown(settings.cooldown * (1 - this.boost * 0.4));
    }
  }

  _onBeat(beat) {
    if (!this.running) return;
    const now = performance.now();
    const bpm = this.detector.bpm;
    const beatMs = this.detector.getBeatMs();

    if (beat.type === "tick") {
      this.stage.beat(beat, beatMs);
      this.stage.spawnScene(beat, bpm);
      return;
    }

    const prio = BEAT_PRIORITY[beat.type] || 1;
    // Daha güçlü bir sahne henüz tazeyken zayıf beat onu ezmesin
    if (prio < this._scenePriority && now - this._sceneAt < 220) return;

    this.beats++;
    this.panel.pulse(beat.type);
    this.stage.beat(beat, beatMs);

    if (this.stage.spawnScene(beat, bpm)) {
      this._scenePriority = prio;
      this._sceneAt = now;
      if (!this._playBlocked) this.panel.setStatus("active", STATUS_TEXT[settings.sourceMode]);
    } else if (!this.pool.size) {
      this.panel.setStatus("active", "No images found on this page yet");
      this.pool.scan();
      this._requestMore(now);
    }
  }
}

/** AudioContext tarayıcı tarafından askıya alındıysa sessizce geri döndür */
let resumeAt = 0;
function resumeSafe(graph) {
  if (!graph) return;
  const now = performance.now();
  if (now - resumeAt < 2000) return;
  resumeAt = now;
  resumeContext();
}
