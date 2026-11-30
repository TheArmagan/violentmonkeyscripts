// One shared Pixi application, drawn with Canvas2D: unlike WebGL it can draw pximg images that
// were loaded like normal page images (no CORS, so no GM_xmlhttpRequest). Feeds reuse it.
// Renders on demand: anything that changes the picture calls invalidate(); per-frame
// updaters (scroll physics) keep it awake while they report activity.

import "pixi.js/unsafe-eval";
import { Application, Container, Graphics, NineSliceSprite, Sprite, Texture } from "pixi.js";
import gsap from "gsap";
import { loader } from "./loader.js";

class Stage {
  constructor() {
    this.app = null;
    this._ready = null;
    this.dirty = true;
    this.running = false;
    /** @type {Set<(dt: number, now: number) => boolean|void>} return true to stay awake */
    this.updaters = new Set();
    this._last = 0;
    this._tick = this._tick.bind(this);
    this.width = 1;
    this.height = 1;
  }

  get dpr() {
    return this.app?.renderer.resolution || Math.min(2, window.devicePixelRatio || 1);
  }

  /** @returns {Promise<Stage>} */
  ready() {
    this._ready ??= this._init();
    return this._ready;
  }

  async _init() {
    const app = new Application();
    await app.init({
      preference: "canvas",
      antialias: false,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      backgroundAlpha: 0,
      autoStart: false,
      sharedTicker: false,
      powerPreference: "high-performance",
      width: window.innerWidth,
      height: window.innerHeight,
      eventMode: "none",
      eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
    });
    app.ticker.stop();
    app.stage.eventMode = "none";
    app.canvas.classList.add("pu--canvas");
    this.app = app;

    loader.onDeliver = () => this.invalidate();

    this.textures = makeTextures(app);
    return this;
  }

  /** Puts the canvas into `host` and starts the frame loop */
  attach(host) {
    const canvas = this.app.canvas;
    if (canvas.parentElement !== host) host.appendChild(canvas);
    this.resize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    if (!this.running) {
      this.running = true;
      this._last = performance.now();
      gsap.ticker.add(this._tick);
    }
    this.invalidate();
  }

  detach() {
    if (!this.running) return;
    this.running = false;
    gsap.ticker.remove(this._tick);
  }

  resize(w, h) {
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w;
    this.height = h;
    this.app.renderer.resize(w, h);
    this.invalidate();
  }

  invalidate() {
    this.dirty = true;
  }

  // Runs after GSAP updated its tweens for this frame
  _tick() {
    const now = performance.now();
    const dt = Math.min(64, now - this._last);
    this._last = now;
    for (const fn of this.updaters) if (fn(dt, now)) this.dirty = true;
    if (!this.dirty) return;
    this.dirty = false;
    this.app.render();
  }

  /** gsap.to that re-renders while it runs */
  to(target, vars) {
    const onUpdate = vars.onUpdate;
    return gsap.to(target, {
      ...vars,
      onUpdate: function () {
        stage.dirty = true;
        onUpdate?.call(this);
      },
    });
  }
}

/* ---------------------------------------------------- shared textures */

const RADIUS = 9;

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  return Texture.from(c);
}

function makeTextures(app) {
  const dpr = app.renderer.resolution;
  const r = Math.round(RADIUS * dpr);

  // Inverse rounded corner (top-left), tinted to whatever is behind the tile
  const corner = canvasTexture(r, r, (ctx, w) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.arc(w, w, w, -Math.PI / 2, Math.PI, true);
    ctx.closePath();
    ctx.fill();
  });
  corner.source.resolution = dpr;

  // Soft shadow for a lifted tile (9-slice: corners keep their blur)
  const pad = 40;
  const shadow = canvasTexture(pad * 2 + 20, pad * 2 + 20, (ctx, w, h) => {
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, RADIUS);
    ctx.fill();
  });

  // Heart badge
  const heart = canvasTexture(48, 48, ctx => {
    ctx.scale(2, 2);
    ctx.fillStyle = "#ff4d6d";
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 3;
    ctx.fill(new Path2D("M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"));
  });

  return { corner, shadow, shadowPad: pad, heart, radius: RADIUS };
}

export const stage = new Stage();

/* ---------------------------------------------------------- helpers */

/** Four tinted corner sprites that round off a rectangle */
export class Corners extends Container {
  constructor(tint = 0x0a0a0a) {
    super();
    const tex = stage.textures.corner;
    for (let i = 0; i < 4; i++) {
      const s = new Sprite(tex);
      s.tint = tint;
      s.width = s.height = RADIUS;
      s.rotation = (i * Math.PI) / 2;
      this.addChild(s);
    }
  }

  set tint(t) {
    for (const s of this.children) s.tint = t;
  }

  layout(w, h, radius = RADIUS) {
    const [tl, tr, br, bl] = this.children;
    for (const s of this.children) s.width = s.height = radius;
    tl.position.set(0, 0);
    tr.position.set(w, 0);
    br.position.set(w, h);
    bl.position.set(0, h);
    this.visible = radius > 0.3;
  }
}

export function makeShadow() {
  const t = stage.textures;
  const pad = t.shadowPad;
  const s = new NineSliceSprite({ texture: t.shadow, leftWidth: pad + 10, rightWidth: pad + 10, topWidth: pad + 10, bottomWidth: pad + 10 });
  s.alpha = 0;
  return s;
}

export function layoutShadow(s, x, y, w, h) {
  const pad = stage.textures.shadowPad;
  s.position.set(x - pad, y - pad);
  s.width = w + pad * 2;
  s.height = h + pad * 2;
}

export function solid(color, alpha = 1) {
  const s = new Sprite(Texture.WHITE);
  s.tint = color;
  s.alpha = alpha;
  return s;
}

export { Graphics };
