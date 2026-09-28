/* Sahne katmanı — beat başına oluşan görsel kompozisyonlar.
 *
 * Aynı anda en fazla `maxScenes` sahne yaşar; fazlası hızla söner (anında
 * silinip "pat" diye kaybolmaz). Her sahne kendi efektini, yerleşimini ve
 * ömrünü taşır. Kullanılan görseller önbellekte sabitlenir (pin), böylece
 * önbellek temizliği ekrandaki bir sprite'ı boşaltamaz.
 */

import { clamp, rand, randInt } from "../utils/math.js";
import { layoutFor, sceneCount } from "./layouts.js";
import { holdFor, pickEffect, pickSceneEffect } from "./effects.js";

const FADE_MS = 170;
const FAST_FADE_MS = 70;

class Scene {
  /**
   * @param {import('../images/image-cache.js').ImageEntry[]} entries
   * @param {{w:number,h:number}} view
   */
  constructor(entries, view, cache, { type, strength, cooldown, bpm, intensity, now, zoomPunch, flood }) {
    this.cache = cache;
    this.type = type;
    this.strength = strength;
    this.born = now;
    this.hold = holdFor(type, cooldown, bpm);
    this.animMs = clamp(this.hold * 0.7, type === "tick" ? 120 : 220, 720);
    this.seed = randInt(1, 99999);
    this.effect = pickEffect(type, { zoomPunch });
    this.sceneEffect = pickSceneEffect(type, strength);
    this.alpha = 1;
    this.dead = false;
    this.fade = FADE_MS;
    this.tickAt = 0;
    // Görsel seli: güçlü bas vuruşlarında sprite görselleri her N karede değişir
    this.flood = flood > 0 && type === "bass" && strength > 0.5 ? flood : 0;
    this._frame = 0;

    const boxes = layoutFor(entries.length, {
      w: view.w,
      h: view.h,
      gap: entries.length > 1 ? 10 : 0,
      pad: 8,
    });

    const fit = entries.length === 1 ? "contain" : "cover";
    this.sprites = entries.map((entry, i) => {
      cache.pin(entry);
      return {
        entry,
        x: boxes[i].x,
        y: boxes[i].y,
        w: boxes[i].w,
        h: boxes[i].h,
        fit,
        i,
        count: entries.length,
        seed: this.seed + i * 977,
        rnd: rand(-1, 1),
        fx: rand(0.2, 0.8),
        fy: rand(0.15, 0.6), // yüzler/odak genelde üst yarıda
        delay: i * this.effect.stagger * 1000 * (1 / clamp(intensity, 0.5, 2)),
        view,
        // Her karede yeni nesne üretmemek için tekrar kullanılan kutu
        box: { x: -boxes[i].w / 2, y: -boxes[i].h / 2, w: boxes[i].w, h: boxes[i].h, fit, seed: this.seed + i * 977 },
      };
    });
  }

  /** Sönmeye başlar */
  retire(now, fast = false) {
    if (fast) this.fade = Math.min(this.fade, FAST_FADE_MS);
    if (this.retiredAt) return;
    this.retiredAt = now;
  }

  /** Sprite'ın görselini değiştirir (pin sayacını koruyarak) */
  _swap(sp) {
    const next = this.cache.randomReady(sp.entry);
    if (!next) return;
    this.cache.unpin(sp.entry);
    this.cache.pin(next);
    sp.entry = next;
  }

  /** Alt vuruşta (tick) tüm görselleri değiştirip küçük bir sıçrama yapar */
  swapAll(now) {
    for (const sp of this.sprites) this._swap(sp);
    this.tickAt = now;
  }

  update(now) {
    if (this.dead) return;
    const age = now - this.born;
    if (!this.retiredAt && age >= this.hold) this.retiredAt = this.born + this.hold;
    if (this.retiredAt) {
      this.alpha = 1 - clamp((now - this.retiredAt) / this.fade, 0, 1);
      if (this.alpha <= 0) this.release();
    }
    if (this.flood && !this.retiredAt && ++this._frame % this.flood === 0) {
      for (const sp of this.sprites) this._swap(sp);
    }
  }

  release() {
    if (this.dead) return;
    this.dead = true;
    for (const sp of this.sprites) this.cache.unpin(sp.entry);
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('./draw.js').Painter} painter
   */
  draw(ctx, painter, env) {
    if (this.dead) return null;
    const now = env.now;
    const age = Math.max(0, now - this.born);
    const impact = clamp(age / 380, 0, 1);
    const se = this.sceneEffect.apply(impact, env, this) || {};
    const shake = env.shake;
    if (shake !== 1) {
      if (se.dx) se.dx *= shake;
      if (se.dy) se.dy *= shake;
      if (se.rot) se.rot *= shake;
    }
    const bump = this.tickAt ? Math.max(0, 1 - (now - this.tickAt) / 140) * 0.05 : 0;
    const zoom = (se.zoom || 1) * (1 + bump);

    ctx.save();
    ctx.globalAlpha = this.alpha;

    const cx = env.w / 2;
    const cy = env.h / 2;
    if (se.dx || se.dy || se.rot || zoom !== 1) {
      ctx.translate(cx + (se.dx || 0), cy + (se.dy || 0));
      if (se.rot) ctx.rotate(se.rot);
      if (zoom !== 1) ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
    }

    for (const sp of this.sprites) {
      const p = clamp((age - sp.delay) / this.animMs, 0, 1);
      if (p <= 0) continue;
      const st = this.effect.transform(p, sp, env) || {};
      const alpha = (st.alpha ?? 1) * this.alpha;
      if (alpha <= 0.012) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x + sp.w / 2 + (st.dx || 0) * shake, sp.y + sp.h / 2 + (st.dy || 0) * shake);
      if (st.rot) ctx.rotate(st.rot);
      if (st.skewX || st.skewY) ctx.transform(1, st.skewY || 0, st.skewX || 0, 1, 0, 0);
      const sx = st.sx ?? 1;
      const sy = st.sy ?? 1;
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

      painter.paint(ctx, sp.entry, sp.box, st);

      if (painter.quality > 0 && sp.count > 1) {
        ctx.globalAlpha = alpha * 0.5;
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(sp.box.x, sp.box.y, sp.w, sp.h);
      }
      ctx.restore();
    }

    ctx.restore();
    return se; // sahne sonrası (post) efektler çağırana bırakılır
  }
}

const NO_POST = {};

export class SceneLayer {
  /** @param {import('./draw.js').Painter} painter */
  constructor(painter) {
    this.painter = painter;
    this.cache = painter.cache;
    /** @type {Scene[]} */
    this.scenes = [];
    this.maxScenes = 2;
  }

  get active() {
    return this.scenes.length > 0;
  }

  /** Yeni sahne oluşturur. Görsel yoksa false döner. */
  spawn(entries, view, opts) {
    if (!entries.length) return false;
    const now = opts.now;
    const scene = new Scene(entries, view, this.cache, opts);
    for (const s of this.scenes) s.retire(now);
    this.scenes.push(scene);

    // Sınırı aşan en eski sahneler hızla söner
    let alive = 0;
    for (let i = this.scenes.length - 1; i >= 0; i--) {
      const s = this.scenes[i];
      if (s.dead) continue;
      if (++alive > this.maxScenes) s.retire(now, true);
    }
    // Sekme gizliyken update çalışmaz; listenin büyümesini sert sınırla engelle
    while (this.scenes.length > this.maxScenes + 3) this.scenes.shift().release();
    return true;
  }

  /** Alt vuruş: canlı sahnenin görsellerini değiştir. Sahne yoksa false. */
  tick(now) {
    const s = this.scenes[this.scenes.length - 1];
    if (!s || s.retiredAt || s.dead) return false;
    s.swapAll(now);
    return true;
  }

  clear() {
    for (const s of this.scenes) s.release();
    this.scenes.length = 0;
  }

  update(now) {
    let dead = 0;
    for (const s of this.scenes) {
      s.update(now);
      if (s.dead) dead++;
    }
    if (dead) this.scenes = this.scenes.filter((s) => !s.dead);
  }

  draw(ctx, env) {
    let post = NO_POST;
    const last = this.scenes[this.scenes.length - 1];
    for (const s of this.scenes) {
      const p = s.draw(ctx, this.painter, env);
      if (p && s === last) post = p;
    }
    return post;
  }

  /** Sahnede kaç görsel gösterilmeli */
  static countFor(type, strength, max) {
    return sceneCount(type, strength, max);
  }
}
