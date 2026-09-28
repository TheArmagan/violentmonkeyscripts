/* Basit parçacık sistemi — beat anında kıvılcım / şok dalgası.
 *
 * Sabit boyutlu havuz kullanır, çalışma sırasında bellek ayırmaz. Canlı
 * parçacıklar ayrı bir listede tutulur (320 yuvanın tamamı her karede
 * dolaşılmaz) ve renk dizesi parçacık doğarken bir kez atanır; saydamlık
 * globalAlpha ile verilir. Eskiden her parçacık için her karede yeni bir
 * `rgba(...)` dizesi üretilip ayrıştırılıyordu.
 */

import { clamp, rand } from "../utils/math.js";

const MAX = 320;
const MAX_RINGS = 6;

/** rgb dizisi → css renk dizesi (dizi başına bir kez) */
const cssCache = new WeakMap();
function css(rgb) {
  let s = cssCache.get(rgb);
  if (!s) {
    s = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    cssCache.set(rgb, s);
  }
  return s;
}

export class Particles {
  constructor() {
    this.free = [];
    for (let i = 0; i < MAX; i++) {
      this.free.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: "#fff", drag: 0.9 });
    }
    /** Canlı parçacıklar — sırası önemli değil (swap-remove) */
    this.live = [];
    this.rings = [];
    for (let i = 0; i < MAX_RINGS; i++) this.rings.push({ alive: false, x: 0, y: 0, r: 0, vr: 0, life: 0, max: 1, color: "#fff" });
    this._ringCursor = 0;
    this.ringCount = 0;
    this.enabled = true;
  }

  get busy() {
    return this.live.length > 0 || this.ringCount > 0;
  }

  _spawn() {
    if (this.free.length) {
      const p = this.free.pop();
      this.live.push(p);
      return p;
    }
    // Havuz dolu: rastgele bir canlıyı yeniden kullan
    return this.live[(Math.random() * this.live.length) | 0];
  }

  /** Merkezden dışa kıvılcım patlaması */
  burst(x, y, rgb, strength, quality = 2) {
    if (!this.enabled) return;
    const color = css(rgb);
    const n = Math.round(clamp(strength, 0.2, 1.5) * (quality > 1 ? 46 : 18));
    for (let i = 0; i < n; i++) {
      const p = this._spawn();
      const a = rand(0, Math.PI * 2);
      const sp = rand(140, 620) * (0.55 + strength);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
      p.max = rand(0.35, 0.85);
      p.life = p.max;
      p.size = rand(1.2, 3.4);
      p.drag = rand(0.86, 0.94);
      p.color = color;
    }
    const r = this.rings[this._ringCursor];
    this._ringCursor = (this._ringCursor + 1) % MAX_RINGS;
    if (!r.alive) this.ringCount++;
    r.alive = true;
    r.x = x;
    r.y = y;
    r.r = 10;
    r.vr = 900 * (0.5 + strength);
    r.life = r.max = 0.45;
    r.color = color;
  }

  update(dt) {
    const live = this.live;
    const k = Math.pow(0.9, dt * 60);
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.life -= dt;
      if (p.life <= 0) {
        live[i] = live[live.length - 1];
        live.pop();
        this.free.push(p);
        continue;
      }
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      p.vy += 260 * dt; // hafif yerçekimi
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const r of this.rings) {
      if (!r.alive) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.alive = false;
        this.ringCount--;
        continue;
      }
      r.r += r.vr * dt;
      r.vr *= k;
    }
  }

  draw(ctx) {
    if (!this.enabled || !this.busy) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const r of this.rings) {
      if (!r.alive) continue;
      const a = clamp(r.life / r.max, 0, 1);
      ctx.globalAlpha = a * 0.5;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2 + a * 6;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.live) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * (0.4 + a);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.restore();
  }

  clear() {
    for (const p of this.live) this.free.push(p);
    this.live.length = 0;
    for (const r of this.rings) r.alive = false;
    this.ringCount = 0;
  }
}
