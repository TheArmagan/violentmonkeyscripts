/* Arka plan desenleri — hipnotik spiral ve tünel.
 *
 * Her ikisi de birkaç path çizimiyle üretilir (piksel işlemi yok); bas
 * enerjisiyle nabız atar, beat rengine boyanır. Karartma zeminin hemen
 * üstüne, görsellerin altına çizilir.
 */

import { clamp } from "../utils/math.js";

const ARMS = 6;
const ARM_POINTS = 26;
const RINGS = 16;
const TAU = Math.PI * 2;

export class Background {
  constructor() {
    this.mode = "none";
    this.angle = 0;
    this.phase = 0;
    this.kick = 0;
  }

  onBeat(strength) {
    this.kick = Math.min(1.5, this.kick + strength);
  }

  /**
   * @param {number} dt saniye
   * @param {number} speed tempo/enerji hız çarpanı
   * @param {number} bass 0..1
   */
  update(dt, speed, bass) {
    this.kick = Math.max(0, this.kick - dt * 3);
    const v = (0.35 + bass * 1.6 + this.kick * 2.2) * speed;
    this.angle = (this.angle + dt * v) % TAU;
    this.phase = (this.phase + dt * v * 0.55) % 1;
  }

  draw(ctx, env, bass) {
    if (this.mode === "spiral") this._spiral(ctx, env, bass);
    else if (this.mode === "tunnel") this._tunnel(ctx, env, bass);
  }

  _spiral(ctx, env, bass) {
    const { w, h } = env;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.hypot(w, h) * 0.6;
    const twist = 4.2 + bass * 1.5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = clamp(0.14 + bass * 0.25 + this.kick * 0.2, 0, 0.7);
    ctx.strokeStyle = env.beatColor;
    ctx.lineCap = "round";
    ctx.lineWidth = (env.quality > 0 ? 26 : 18) + bass * 50 + this.kick * 30;
    ctx.beginPath();
    for (let a = 0; a < ARMS; a++) {
      const base = this.angle + (a / ARMS) * TAU;
      for (let i = 0; i <= ARM_POINTS; i++) {
        const t = i / ARM_POINTS;
        const r = t * t * R;
        const ang = base + t * twist;
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  _tunnel(ctx, env, bass) {
    const { w, h } = env;
    const cx = w / 2;
    const cy = h / 2;
    const maxDim = Math.max(w, h) * 1.25;
    const aspect = h / w;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = env.beatColor;
    for (let i = 0; i < RINGS; i++) {
      // t: 0 uzak → 1 yakın; perspektif için üstel büyüme
      const t = ((i / RINGS) + this.phase) % 1;
      const size = Math.pow(t, 2.4) * maxDim;
      if (size < 4) continue;
      const rot = (1 - t) * 0.9 + this.angle * 0.25;
      ctx.globalAlpha = clamp(t * (0.3 + bass * 0.45 + this.kick * 0.25), 0, 0.8);
      ctx.lineWidth = 1.5 + t * (10 + bass * 16);
      const dpr = env.dpr;
      const c = Math.cos(rot) * dpr;
      const s = Math.sin(rot) * dpr;
      ctx.setTransform(c, s, -s, c, dpr * cx, dpr * cy);
      ctx.strokeRect(-size / 2, (-size * aspect) / 2, size, size * aspect);
    }
    ctx.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
    ctx.restore();
  }
}
