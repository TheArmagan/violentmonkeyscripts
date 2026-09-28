/* BeatImg 3D katmanı (three.js).
 *
 * 2D canvas'ın altında duran ayrı, saydam bir WebGL canvas'ı. Beat'lerde 3D
 * sahneler (küp, tünel, yelpaze, küre/sarmal, patlama, dalga düzlemi) kurar;
 * kamera bass'ta FOV darbesi ve yuvarlanma (roll) alır, isteğe bağlı olarak
 * "vertigo" (dolly zoom) yapar. İsteğe bağlı son işlem: RGB kayması, iz,
 * bloom, glitch.
 *
 * Kullanım (stage):
 *   const { ThreeLayer } = await import("./three/three-layer.js");
 *   const layer = new ThreeLayer({ cache });
 *   layer.mount(document.body, z);
 *   ...her karede: layer.update(ts, dt, audio); layer.render();
 *
 * Sahne ömrü: yeni bir sahne en az MIN_LIFE saniye yaşar. Bu süre dolmadan
 * gelen spawn() çağrıları yeni sahne kurmaz; mevcut sahneyi tekmeler ve
 * süresini uzatır (yine de true döner). Her beat'te sahne yıkıp kurmak hem
 * pahalı hem de 3D hareketin gelişmesine fırsat vermiyordu.
 */

import { PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from "three";
import { TextureStore } from "./texture-store.js";
import { SCENES, pickKind, sceneNeeds } from "./scenes.js";
import { Post } from "./post.js";

const CAM_Z = 10;
const FOV = 50;
const DPR_BY_Q = [0.75, 1, 1.5];
const SIDE_BY_Q = [512, 1024, 1536];
const MIN_LIFE = 1.1; // sn
const MAX_SCENES = 2; // aynı anda görünen (biri sönerken) sahne sayısı

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class ThreeLayer {
  constructor({ cache }) {
    this.cache = cache;
    this.store = new TextureStore(cache);
    this.renderer = null;
    this.canvas = null;
    this.failed = false;

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
    this.camera.position.z = CAM_Z;

    /** @type {any[]} */
    this.scenes = [];
    this.quality = 2;
    this.opts = { depth: 1, rgbShift: false, trails: false, bloom: false, glitch: false, vertigo: false };
    this.post = null;

    this.w = window.innerWidth || 1;
    this.h = window.innerHeight || 1;
    this.dpr = 1;

    this.fovKick = 0;
    this.roll = 0;
    this.rollV = 0;
    this.shake = 0;
    this.time = 0;
    this._dt = 1 / 60;
    this._order = 0;
    this._lastKind = null;
    this._visible = false;

    this.audio = { level: 0, bass: 0, mid: 0, high: 0, bpm: 0 };
    const viewH = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);
    this.view = { viewH, viewW: viewH, camZ: CAM_Z, quality: 2, depth: 1, bpm: 0, time: 0 };
  }

  /** WebGL kullanılabiliyor mu */
  get supported() {
    return !!this.renderer && !this.failed;
  }

  /** Canlı ya da sönmekte olan bir sahne var mı */
  get active() {
    return this.scenes.length > 0;
  }

  /* ---------------------------------------------------------------- */

  mount(parent, zIndex) {
    if (this.canvas) return this.supported;
    const c = document.createElement("canvas");
    c.className = "beatimg-three";
    c.setAttribute("aria-hidden", "true");
    Object.assign(c.style, {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      pointerEvents: "none",
      zIndex: String(zIndex),
      visibility: "hidden",
    });
    this.canvas = c;
    try {
      this.renderer = new WebGLRenderer({
        canvas: c,
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch (err) {
      console.warn("[BeatImg] WebGL unavailable, 3D disabled:", err);
      this.failed = true;
      return false;
    }
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    c.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.failed = true;
      this._dropScenes();
    });
    c.addEventListener("webglcontextrestored", () => {
      this.failed = false;
      this._rebuildPost();
    });
    parent.appendChild(c);
    this.resize(this.w, this.h, window.devicePixelRatio || 1);
    return true;
  }

  resize(w, h, dpr) {
    this.w = Math.max(1, w | 0);
    this.h = Math.max(1, h | 0);
    this.dpr = dpr || 1;
    const aspect = this.w / this.h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.view.viewW = this.view.viewH * aspect;
    if (!this.renderer) return;
    const pr = Math.min(this.dpr, DPR_BY_Q[this.quality]);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
    this.post?.setSize(this.w, this.h, pr);
  }

  setQuality(q) {
    q = clamp(q | 0, 0, 2);
    if (q === this.quality) return;
    this.quality = q;
    this.view.quality = q;
    this.store.maxSide = SIDE_BY_Q[q];
    this.resize(this.w, this.h, this.dpr);
    this._rebuildPost();
  }

  setOptions(o = {}) {
    const prev = this.opts;
    const next = { ...prev, ...o };
    next.depth = clamp(Number(next.depth) || 0, 0, 2);
    this.opts = next;
    this.view.depth = next.depth;
    if (next.rgbShift !== prev.rgbShift || next.trails !== prev.trails || next.bloom !== prev.bloom || next.glitch !== prev.glitch) {
      this._rebuildPost();
    }
  }

  _rebuildPost() {
    this.post?.dispose();
    this.post = null;
    if (!this.supported) return;
    const o = this.opts;
    const want = this.quality > 0 && (o.rgbShift || o.trails || o.bloom || o.glitch);
    if (want) {
      this.post = new Post(this.renderer, this.scene, this.camera, o, this.quality);
      this.post.setSize(this.w, this.h, this.renderer.getPixelRatio());
    }
    // Zincir de saydam kalır: 3D, 2D katmanların (arka plan deseni, şeritler,
    // parçacıklar) ve sayfanın üstüne bindirilir. Bloom halesi saydam alanda
    // premultiplied tuval sayesinde toplamsal ışık olarak görünür.
    this.renderer.setClearColor(0x000000, 0);
  }

  /* ---------------------------------------------------------------- */

  /**
   * Görsellerin 3D kopyasını önceden hazırlar (isteğe bağlı). spawn() da
   * bunu yapar; ama kuyruğun ilerisini erken vermek ilk sahneyi hızlandırır.
   */
  prime(entries) {
    if (!this.supported) return;
    for (const e of entries) this.store.prime(e);
  }

  /**
   * @param {string} kind  "cube"|"tunnel"|"fan"|"sphere"|"explode"|"warp"|"auto"
   * @param {Array<{src:string}>} entries
   * @param {{type:string, strength:number, holdMs?:number, bpm?:number, intensity?:number}} beat
   * @returns {boolean} sahne kuruldu ya da mevcut sahne bu beat'i üstlendi
   */
  spawn(kind, entries, beat) {
    if (!this.supported) return false;
    for (const e of entries) this.store.prime(e);

    const live = this._newest();
    // Genç sahne ya da "tick" alt bölümü: yeni sahne kurma, mevcut olanı tekmele
    if (live && (beat.type === "tick" || live.age < MIN_LIFE * (0.6 + this.opts.depth * 0.2))) {
      live.kick(beat);
      live.extend(beat.holdMs || 1200);
      return true;
    }
    if (beat.type === "tick") return false;

    if (kind === "auto" || !SCENES[kind]) kind = pickKind(beat.type, this._lastKind);
    const need = sceneNeeds(kind, this.quality);

    const picked = new Set();
    for (const e of entries) {
      const r = this.store.get(e.src);
      if (r) picked.add(r);
      if (picked.size >= need) break;
    }
    // Hazır doku az ise daha önce hazırlanmışlardan tamamla (çeşitlilik)
    if (picked.size < need) {
      for (const r of this.store.readyList(need - picked.size, picked)) picked.add(r);
    }
    if (!picked.size) return false;

    const Ctor = SCENES[kind];
    let s;
    try {
      s = new Ctor(this.view, [...picked], { ...beat, holdMs: Math.max(beat.holdMs || 0, MIN_LIFE * 1000 * 1.4) }, this.store);
    } catch (err) {
      console.warn("[BeatImg] 3D scene failed:", err);
      return false;
    }
    this._lastKind = kind;
    s.group.renderOrder = ++this._order; // yeni sahne eskisinin üstünde
    this.scene.add(s.group);

    // Eski sahneler hızla sönsün
    for (const old of this.scenes) old.die(0.2);
    this.scenes.push(s);
    while (this.scenes.length > MAX_SCENES) this.scenes.shift().dispose();

    s.kick(beat);
    this._show(true);
    return true;
  }

  /** Canlı sahneye ve kameraya beat darbesi */
  beat(beat) {
    if (!this.supported) return;
    const d = this.opts.depth;
    const s = clamp(beat.strength ?? 0.6, 0, 1) * clamp(beat.intensity ?? 1, 0.1, 3);
    if (beat.type === "bass") {
      this.fovKick = Math.min(14, this.fovKick + 7 * s * d);
      this.rollV += (Math.random() < 0.5 ? -1 : 1) * 1.4 * s * d;
      this.shake = Math.max(this.shake, s);
    } else if (beat.type === "mid") {
      this.fovKick = Math.min(14, this.fovKick + 3 * s * d);
      this.rollV += (Math.random() - 0.5) * 0.6 * s * d;
    }
    this.post?.pulse(beat, d);
    const live = this._newest();
    if (live && beat.type !== "tick") live.kick(beat);
  }

  /**
   * @param {number} ts   rAF zamanı (kullanılmıyor, API uyumu için)
   * @param {number} dt   saniye
   * @param {{level:number,bass:number,mid:number,high:number,bpm:number}} audio
   */
  update(ts, dt, audio) {
    if (!this.supported) return;
    dt = clamp(dt || 0, 0, 0.1);
    this._dt = dt;
    this.time += dt;

    const a = this.audio;
    if (audio) {
      a.level = audio.level || 0;
      a.bass = audio.bass || 0;
      a.mid = audio.mid || 0;
      a.high = audio.high || 0;
      a.bpm = audio.bpm || 0;
    }

    this.store.pump(this.renderer, 2);

    if (!this.scenes.length) {
      if (this._visible) this._show(false);
      return;
    }

    // Kamera: FOV darbesi (yakınlaşma), yay benzeri roll, sarsıntı
    const d = this.opts.depth;
    this.fovKick *= Math.exp(-dt * 7);
    this.rollV += -this.roll * 38 * dt;
    this.rollV *= Math.exp(-dt * 5);
    this.roll += this.rollV * dt;
    this.shake *= Math.exp(-dt * 9);

    const v = this.view;
    let camZ = CAM_Z;
    let fov = FOV;
    if (this.opts.vertigo) {
      // Dolly zoom: kamera ileri-geri giderken z=0 düzlemi aynı boyda kalır
      const ph = this.time * ((a.bpm || 120) / 60) * Math.PI * 0.25;
      camZ = CAM_Z * (1 + 0.22 * Math.sin(ph) * (0.5 + d * 0.5));
      fov = (2 * Math.atan(v.viewH / 2 / camZ) * 180) / Math.PI;
    }
    const cam = this.camera;
    cam.fov = clamp(fov - this.fovKick, 12, 120);
    const sh = this.shake * 0.35 * d;
    cam.position.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, camZ);
    cam.rotation.z = this.roll;
    cam.updateProjectionMatrix();

    v.camZ = camZ;
    v.bpm = a.bpm;
    v.time = this.time;

    for (let i = this.scenes.length - 1; i >= 0; i--) {
      const s = this.scenes[i];
      s.update(dt, a);
      if (s.done) {
        s.dispose();
        this.scenes.splice(i, 1);
      }
    }
    this.post?.update(dt, a);
  }

  render() {
    if (!this.supported || !this.scenes.length) return;
    if (this.post) this.post.render(this._dt);
    else this.renderer.render(this.scene, this.camera);
  }

  clear() {
    this._dropScenes();
    this._show(false);
  }

  dispose() {
    this.clear();
    this.post?.dispose();
    this.post = null;
    this.store.dispose();
    this.renderer?.dispose();
    this.canvas?.remove();
    this.renderer = null;
    this.canvas = null;
  }

  /* ---------------------------------------------------------------- */

  _newest() {
    for (let i = this.scenes.length - 1; i >= 0; i--) if (!this.scenes[i].dying) return this.scenes[i];
    return null;
  }

  _dropScenes() {
    for (const s of this.scenes) s.dispose();
    this.scenes.length = 0;
  }

  _show(on) {
    this._visible = on;
    if (!this.canvas) return;
    if (!on && this.renderer && !this.failed) {
      // Son kareyi sil — bir sonraki gösterimde eski görüntü parlamasın
      this.renderer.setRenderTarget(null);
      this.renderer.clear();
    }
    this.canvas.style.visibility = on ? "visible" : "hidden";
    // İz geçişi eski kareleri biriktirir; tekrar görünürken hayalet kalmasın
    if (!on && this.post?.trails) this._rebuildPost();
  }
}
