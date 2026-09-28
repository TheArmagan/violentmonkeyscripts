/* Kontrol paneli — tüm DOM burada, geri kalan her şey canvas.
 *
 * Açılışta yalnızca küçük tetik butonu eklenir; panelin kendisi ilk açılışta
 * kurulur. Kontroller aşağıdaki bildirimsel şemadan üretilir.
 */

import { BEAT_COLORS, PFX, PRESETS, Z } from "../core/config.js";
import { el, on } from "../utils/dom.js";
import { Visualizer } from "./visualizer.js";

const off0 = (fmt) => (v) => (v ? fmt(v) : "off");

/**
 * Bölümler. Öğe türleri:
 *   ["slider", anahtar, etiket, min, max, adım, biçimlendirici]
 *   ["toggle", anahtar, etiket]
 *   ["select", anahtar, etiket, [[değer, etiket], ...]]
 */
const SECTIONS = [
  {
    title: "Beat", open: true, items: [
      ["slider", "sensitivity", "Sensitivity", 0.6, 3, 0.05, (v) => v.toFixed(2)],
      ["slider", "cooldown", "Cooldown", 20, 800, 10, (v) => v + "ms"],
      ["select", "subdivision", "Extra hits between beats", [[1, "Off"], [2, "1/2 beat"], [4, "1/4 beat"]]],
      ["toggle", "fallbackBeats", "Fallback beats"],
    ],
  },
  {
    title: "Visuals", open: true, items: [
      ["slider", "intensity", "Intensity", 0.2, 3, 0.05, (v) => "×" + v.toFixed(2)],
      ["slider", "sceneImages", "Images / beat", 1, 16, 1, (v) => String(v)],
      ["slider", "maxScenes", "Overlapping scenes", 2, 4, 1, (v) => String(v)],
      ["slider", "shake", "Shake", 0, 2, 0.1, off0((v) => "×" + v.toFixed(1))],
      ["slider", "scrollRows", "Scroll rows", 0, 4, 1, (v) => String(v)],
      ["select", "background", "Background", [["none", "None"], ["spiral", "Hypno spiral"], ["tunnel", "Tunnel"]]],
      ["toggle", "scroll", "Scrolling strips"],
      ["toggle", "flash", "Beat flash"],
      ["toggle", "particles", "Particles"],
      ["select", "quality", "Quality", [["auto", "Auto"], ["high", "High"], ["low", "Low"]]],
    ],
  },
  {
    title: "Overdrive", open: false, items: [
      ["slider", "flood", "Image flood (frames / swap)", 0, 6, 1, off0((v) => `every ${v}f`)],
      ["slider", "strobe", "Strobe", 0, 20, 1, off0((v) => v + " Hz")],
      ["select", "strobeMode", "Strobe style", [["white", "White"], ["color", "Beat color"], ["invert", "Invert"]]],
      ["slider", "zoomPunch", "Zoom punch", 0, 4, 0.25, (v) => (v > 1 ? "×" + v.toFixed(2) : "off")],
      ["slider", "colorSpike", "Color spikes", 0, 1, 0.05, off0((v) => Math.round(v * 100) + "%")],
      ["slider", "ramp", "Build-up ramp", 0, 20, 1, off0((v) => v + " min")],
    ],
  },
  {
    title: "3D", open: false, items: [
      ["select", "mode3d", "3D scenes", [["off", "Off"], ["mix", "Mixed with 2D"], ["only", "3D only"]]],
      ["slider", "depth3d", "Depth", 0, 2, 0.1, (v) => "×" + v.toFixed(1)],
      ["toggle", "rgbShift3d", "RGB shift"],
      ["toggle", "trails3d", "Trails"],
      ["toggle", "bloom3d", "Bloom"],
      ["toggle", "glitch3d", "Glitch"],
      ["toggle", "vertigo3d", "Vertigo zoom"],
    ],
  },
  {
    title: "Focus", open: false, items: [
      ["toggle", "focus", "Hide the page"],
    ],
  },
];

const PRESET_LABELS = [["custom", "Custom"], ["chill", "Chill"], ["default", "Default"], ["intense", "Intense"], ["overload", "Overload"]];

export class Panel {
  constructor({ settings, onSetting, onPreset, onStart, onStop, onClear, onFile, onOpen, onClose, onPeak, onFullscreen }) {
    this.settings = settings;
    this.onSetting = onSetting;
    this.onPreset = onPreset;
    this.onStart = onStart;
    this.onStop = onStop;
    this.onClear = onClear;
    this.onFile = onFile;
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.onPeak = onPeak;
    this.onFullscreen = onFullscreen;
    this.isOpen = false;
    this.built = false;
    this.root = null;
    this.audioEl = null;
    this.visualizer = null;
    this._offs = [];
    this._controls = {};
    // Panel kurulmadan önce gelen durum güncellemeleri burada bekler
    this._state = { status: "idle", text: "Ready", count: 0, running: false, audioName: "" };
    this._bpmText = "";
    this._rampText = "";
  }

  mount() {
    this._buildToggle();
  }

  destroy() {
    this._offs.forEach((off) => off());
    this._offs.length = 0;
    this.visualizer?.destroy();
    this.toggleBtn?.remove();
    this.root?.remove();
  }

  /* ---------------------------------------------------------------- */

  _buildToggle() {
    this.toggleBtn = el(
      "button",
      `${PFX}toggle`,
      `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
         <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
       </svg>`
    );
    this.toggleBtn.title = "BeatImg (Alt+B)";
    this.toggleBtn.style.zIndex = String(Z.toggle);
    this._offs.push(on(this.toggleBtn, "click", () => this.toggle()));
    document.documentElement.appendChild(this.toggleBtn);
  }

  _build() {
    if (this.built) return;
    this.built = true;
    const s = this.settings;
    this.root = el("div", `${PFX}panel`);
    this.root.style.zIndex = String(Z.panel);
    this.root.innerHTML = `
      <div class="${PFX}header">
        <div class="${PFX}title"><span class="${PFX}title-icon">🎵</span><span>BeatImg</span></div>
        <button class="${PFX}close-btn" title="Close (Alt+B)">✕</button>
      </div>

      <div class="${PFX}status-bar">
        <div class="${PFX}dot idle"></div>
        <span class="${PFX}status-text">Ready</span>
        <span class="${PFX}badge ${PFX}ramp" hidden></span>
        <span class="${PFX}badge ${PFX}bpm">– BPM</span>
      </div>

      <canvas class="${PFX}visualizer"></canvas>

      <div class="${PFX}preset-row">
        <select class="${PFX}preset" title="Preset">
          ${PRESET_LABELS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
        </select>
        <button class="${PFX}chip ${PFX}peak-btn" title="Peak: max intensity for a few seconds (Alt+P)">⚡ Peak</button>
        <button class="${PFX}chip ${PFX}fs-btn" title="Fullscreen (Alt+F)">⛶</button>
      </div>

      <div class="${PFX}source-tabs">
        <button class="${PFX}tab" data-tab="mic">🎤 Mic</button>
        <button class="${PFX}tab" data-tab="display">🖥 Tab audio</button>
        <button class="${PFX}tab" data-tab="file">📁 File</button>
      </div>

      <div class="${PFX}source-hint" data-for="display">
        Pick the tab (or screen) that is playing music and tick <b>Share tab audio</b>.
      </div>

      <div class="${PFX}file-zone" data-for="file">
        <label class="${PFX}drop-label">
          <input type="file" accept="audio/*" class="${PFX}file-input" hidden>
          <span class="${PFX}drop-icon">📂</span>
          <span class="${PFX}drop-text">Select or drop an audio file</span>
        </label>
        <div class="${PFX}audio-name"></div>
        <audio class="${PFX}audio" controls loop preload="metadata"></audio>
      </div>

      <div class="${PFX}btn-row">
        <button class="${PFX}start-btn">▶ Start</button>
        <button class="${PFX}stop-btn" disabled>■ Stop</button>
      </div>

      <div class="${PFX}sections"></div>

      <div class="${PFX}btn-row">
        <button class="${PFX}clear-btn">🗑 Clear images (<span class="${PFX}img-count">0</span>)</button>
      </div>

      <div class="${PFX}stats">
        <span class="${PFX}stat" data-k="fps">– fps</span>
        <span class="${PFX}stat" data-k="beats">0 beats</span>
        <span class="${PFX}stat" data-k="quality">auto</span>
      </div>
      <div class="${PFX}hint">Alt+B panel · Esc stop · Alt+P peak · Alt+F fullscreen</div>
    `;
    document.documentElement.appendChild(this.root);

    const q = (sel) => this.root.querySelector(sel);
    this.statusDot = q(`.${PFX}dot`);
    this.statusText = q(`.${PFX}status-text`);
    this.bpmEl = q(`.${PFX}bpm`);
    this.rampEl = q(`.${PFX}ramp`);
    this.startBtn = q(`.${PFX}start-btn`);
    this.stopBtn = q(`.${PFX}stop-btn`);
    this.imgCountEl = q(`.${PFX}img-count`);
    this.audioEl = q(`.${PFX}audio`);
    this.audioNameEl = q(`.${PFX}audio-name`);
    this.presetSel = q(`.${PFX}preset`);
    this.statEls = {};
    this.root.querySelectorAll(`.${PFX}stat`).forEach((e) => (this.statEls[e.dataset.k] = e));

    this.visualizer = new Visualizer(q(`.${PFX}visualizer`));
    this._buildSections(q(`.${PFX}sections`));
    this._wire(q);
    this._showSource(s.sourceMode);

    // Bekleyen durum
    const st = this._state;
    this.setStatus(st.status, st.text, true);
    this.setImageCount(st.count);
    this.setRunning(st.running);
    this.setAudioName(st.audioName);
  }

  _buildSections(host) {
    for (const sec of SECTIONS) {
      const det = el("details", `${PFX}section`);
      det.open = sec.open;
      det.innerHTML = `<summary>${sec.title}</summary><div class="${PFX}section-body"></div>`;
      const body = det.querySelector(`.${PFX}section-body`);
      const toggles = el("div", `${PFX}toggles`);
      for (const item of sec.items) {
        if (item[0] === "toggle") toggles.appendChild(this._toggleRow(item));
        else body.appendChild(item[0] === "slider" ? this._sliderRow(item) : this._selectRow(item));
      }
      if (toggles.childElementCount) body.appendChild(toggles);
      host.appendChild(det);
    }
  }

  _sliderRow([, key, label, min, max, step, fmt]) {
    const row = el("div", `${PFX}control-row`);
    row.innerHTML = `
      <label>${label}</label>
      <div class="${PFX}slider-row">
        <input type="range" min="${min}" max="${max}" step="${step}">
        <span class="${PFX}sval"></span>
      </div>`;
    const input = row.querySelector("input");
    const out = row.querySelector(`.${PFX}sval`);
    const ctl = {
      set: (v) => {
        input.value = String(v);
        out.textContent = fmt(v);
      },
    };
    ctl.set(this.settings[key]);
    this._controls[key] = ctl;
    this._offs.push(
      on(input, "input", () => {
        const v = step < 1 ? parseFloat(input.value) : parseInt(input.value, 10);
        out.textContent = fmt(v);
        this._changed(key, v);
      })
    );
    return row;
  }

  _selectRow([, key, label, options]) {
    const row = el("div", `${PFX}control-row ${PFX}select-row`);
    row.innerHTML = `<label>${label}</label><select>${options
      .map(([v, l]) => `<option value="${v}">${l}</option>`)
      .join("")}</select>`;
    const sel = row.querySelector("select");
    const numeric = typeof options[0][0] === "number";
    this._controls[key] = { set: (v) => (sel.value = String(v)) };
    this._controls[key].set(this.settings[key]);
    this._offs.push(on(sel, "change", () => this._changed(key, numeric ? Number(sel.value) : sel.value)));
    return row;
  }

  _toggleRow([, key, label]) {
    const row = el("label", `${PFX}toggle-row`);
    row.innerHTML = `<span>${label}</span><input type="checkbox">`;
    const input = row.querySelector("input");
    this._controls[key] = { set: (v) => (input.checked = !!v) };
    this._controls[key].set(this.settings[key]);
    this._offs.push(on(input, "change", () => this._changed(key, input.checked)));
    return row;
  }

  _changed(key, value) {
    this.presetSel.value = "custom";
    this.onSetting?.(key, value);
  }

  /** Tüm kontrolleri ayarlarla eşitler (preset uygulandıktan sonra) */
  refresh() {
    if (!this.built) return;
    for (const [key, ctl] of Object.entries(this._controls)) ctl.set(this.settings[key]);
  }

  _showSource(mode) {
    this.root.querySelectorAll(`.${PFX}tab`).forEach((b) => b.classList.toggle("active", b.dataset.tab === mode));
    this.root.querySelectorAll("[data-for]").forEach((z) => (z.style.display = z.dataset.for === mode ? "block" : "none"));
  }

  _wire(q) {
    this._offs.push(
      on(q(`.${PFX}close-btn`), "click", () => this.close()),
      on(this.startBtn, "click", () => this.onStart?.()),
      on(this.stopBtn, "click", () => this.onStop?.()),
      on(q(`.${PFX}clear-btn`), "click", () => this.onClear?.()),
      on(q(`.${PFX}peak-btn`), "click", () => this.onPeak?.()),
      on(q(`.${PFX}fs-btn`), "click", () => this.onFullscreen?.()),
      on(this.presetSel, "change", () => {
        const name = this.presetSel.value;
        if (PRESETS[name]) this.onPreset?.(name);
      }),
      on(q(`.${PFX}file-input`), "change", (e) => {
        const f = e.target.files?.[0];
        if (f) this.onFile?.(f);
      })
    );

    this.root.querySelectorAll(`.${PFX}tab`).forEach((btn) => {
      this._offs.push(
        on(btn, "click", () => {
          const tab = btn.dataset.tab;
          this._showSource(tab);
          this.onSetting?.("sourceMode", tab);
        })
      );
    });

    const dz = q(`.${PFX}file-zone`);
    this._offs.push(
      on(dz, "dragover", (e) => {
        e.preventDefault();
        dz.classList.add("dragover");
      }),
      on(dz, "dragleave", () => dz.classList.remove("dragover")),
      on(dz, "drop", (e) => {
        e.preventDefault();
        dz.classList.remove("dragover");
        const f = e.dataTransfer?.files?.[0];
        if (f && f.type.startsWith("audio/")) this.onFile?.(f);
      })
    );
  }

  /* ---------------------------------------------------------------- */

  toggle() {
    this.isOpen ? this.close() : this.open();
  }

  open() {
    this._build();
    this.isOpen = true;
    this.root.classList.add("open");
    this.toggleBtn.classList.add("active");
    this.visualizer.enabled = true;
    this.visualizer.invalidate();
    this.onOpen?.();
  }

  close() {
    if (!this.built) return;
    this.isOpen = false;
    this.root.classList.remove("open");
    this.toggleBtn.classList.remove("active");
    this.visualizer.enabled = false;
    this.visualizer.clear();
    this.onClose?.();
  }

  setSourceMode(mode) {
    if (this.built) this._showSource(mode);
  }

  setStatus(state, text, force = false) {
    if (!force && this._state.status === state && this._state.text === text) return;
    this._state.status = state;
    this._state.text = text;
    if (!this.built) return;
    this.statusDot.className = `${PFX}dot ${state}`;
    this.statusText.textContent = text;
  }

  setRunning(running) {
    this._state.running = running;
    this.toggleBtn?.classList.toggle("running", running);
    if (!this.built) return;
    this.startBtn.disabled = running;
    this.stopBtn.disabled = !running;
  }

  setImageCount(n) {
    this._state.count = n;
    if (this.built) this.imgCountEl.textContent = String(n);
  }

  setBpm(bpm, confidence) {
    if (!this.built) return;
    const text = bpm > 0 ? `${bpm} BPM` : "– BPM";
    const conf = bpm > 0 ? Math.round((0.55 + (confidence || 0) * 0.45) * 10) / 10 : 0.5;
    const key = text + conf;
    if (key === this._bpmText) return; // değişmediyse DOM'a yazma
    this._bpmText = key;
    this.bpmEl.textContent = text;
    this.bpmEl.style.opacity = String(conf);
  }

  /** Rampa seviyesi rozeti (null → gizle) */
  setRamp(level, peaking) {
    if (!this.built) return;
    const text = level == null ? "" : peaking ? "⚡ PEAK" : `⚡ ${Math.round(level * 100)}%`;
    if (text === this._rampText) return;
    this._rampText = text;
    this.rampEl.hidden = !text;
    this.rampEl.textContent = text;
    this.rampEl.classList.toggle("peak", !!peaking);
  }

  setPreset(name) {
    if (this.built) this.presetSel.value = PRESETS[name] ? name : "custom";
  }

  setStats({ fps, beats, quality }) {
    if (!this.built || !this.isOpen) return;
    if (fps != null) this.statEls.fps.textContent = `${fps} fps`;
    if (beats != null) this.statEls.beats.textContent = `${beats} beats`;
    if (quality != null) this.statEls.quality.textContent = quality;
  }

  setAudioName(name) {
    this._state.audioName = name || "";
    if (this.built) this.audioNameEl.textContent = name || "";
  }

  /**
   * Beat anında butonu nabızlandırır. Web Animations API kullanılır; eski
   * sürüm animasyonu yeniden başlatmak için offsetWidth okuyup her beat'te
   * senkron layout tetikliyordu.
   */
  pulse(type) {
    const btn = this.toggleBtn;
    if (!btn?.animate || type === "tick") return;
    const rgb = (BEAT_COLORS[type] || BEAT_COLORS.bass).rgb.join(",");
    this._pulseAnim?.cancel();
    this._pulseAnim = btn.animate(
      [
        { boxShadow: `0 0 0 0 rgba(${rgb},0.85)` },
        { boxShadow: `0 0 0 22px rgba(${rgb},0)` },
      ],
      { duration: type === "bass" ? 500 : type === "mid" ? 450 : 350, easing: "ease-out" }
    );
  }
}
