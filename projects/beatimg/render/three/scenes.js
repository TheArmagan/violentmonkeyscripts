/* 3D sahneler.
 *
 * Her sahne kendi Group'unu, malzemelerini ve (gerekiyorsa) geometrisini
 * sahiplenir; bittiğinde hepsini serbest bırakır. Dokular TextureStore'dan
 * ödünç alınır (acquire/release) ve paylaşılır — klonlanmaz: Texture.clone()
 * kaynağı "needsUpdate" işaretler ve aynı görseli GPU'ya yeniden yükletir.
 * Kırpma gerekiyorsa (küp yüzleri) UV'ler geometride ayarlanır.
 *
 * update() içinde bellek ayırma yapılmaz; geçici vektörler modül düzeyinde.
 */

import {
  BoxGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";

const FADE_IN = 0.14;
const FADE_OUT = 0.28;
const GOLDEN = 2.399963; // altın açı (rad)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const outBack = (p, s = 1.7) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
const outExpo = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
const decay = (v, rate, dt) => v * Math.exp(-rate * dt);

/** Tüm düzlem sahnelerinin paylaştığı birim düzlem — asla dispose edilmez */
const PLANE = new PlaneGeometry(1, 1);
const _v = new Vector3();

/** Oranı koruyarak kutuya sığdır */
function fit(rec, maxW, maxH) {
  const a = rec.w / rec.h || 1;
  let w = maxW;
  let h = w / a;
  if (h > maxH) {
    h = maxH;
    w = h * a;
  }
  return [w, h];
}

/* -------------------------------------------------------------------- */
/* Temel sınıf                                                          */
/* -------------------------------------------------------------------- */

class Scene3D {
  /**
   * @param {object} view  {viewW, viewH, camZ, quality, depth, bpm, time}
   * @param {import('./texture-store.js').TexRec[]} recs  benzersiz dokular
   * @param {object} beat
   * @param {import('./texture-store.js').TextureStore} store
   */
  constructor(view, recs, beat, store) {
    this.view = view;
    this.recs = recs;
    this.store = store;
    for (const r of recs) store.acquire(r);
    this.group = new Group();
    this.mats = [];
    this.geos = [];
    this.age = 0;
    this.hold = clamp((beat.holdMs || 1400) / 1000, 0.35, 8);
    this.intensity = clamp(beat.intensity ?? 1, 0.1, 3);
    this.kickV = 0;
    this.dying = false;
    this.outT = 0;
    this.outDur = FADE_OUT;
    this.opacity = 0;
  }

  rec(i) {
    return this.recs[i % this.recs.length];
  }

  basic(rec) {
    const m = new MeshBasicMaterial({ map: rec.tex, transparent: true, side: DoubleSide, opacity: 0 });
    this.mats.push(m);
    return m;
  }

  get done() {
    return this.dying && this.outT >= this.outDur;
  }

  /** Sahne hâlâ yeni mi — yeni beat'ler sahne değiştirmek yerine onu tekmeler */
  get fresh() {
    return !this.dying && this.age < this.hold;
  }

  extend(ms) {
    this.hold = Math.max(this.hold, this.age + clamp(ms / 1000, 0.3, 8));
  }

  die(dur = FADE_OUT) {
    if (this.dying) {
      this.outDur = Math.min(this.outDur, this.outT + dur);
      return;
    }
    this.dying = true;
    this.outT = 0;
    this.outDur = dur;
  }

  kick(beat) {
    // Tekme 0..1 ile sınırlı: yoğunluk çarpanı sahneyi kameraya yapıştırmasın
    const s = clamp((beat.strength ?? 0.6) * (beat.type === "tick" ? 0.4 : 1) * Math.min(1.2, 0.6 + this.intensity * 0.25), 0, 1);
    this.kickV = Math.max(this.kickV, s);
    this.onKick(beat, s);
  }

  onKick() { }

  update(dt, audio) {
    this.age += dt;
    if (!this.dying && this.age > this.hold) this.die();
    if (this.dying) this.outT += dt;
    const fin = clamp(this.age / FADE_IN, 0, 1);
    const fout = this.dying ? clamp(1 - this.outT / this.outDur, 0, 1) : 1;
    this.opacity = fin * fout;
    this.kickV = decay(this.kickV, 5, dt);
    this.step(dt, audio);
    this.applyOpacity(this.opacity);
  }

  step() { }

  applyOpacity(o) {
    for (const m of this.mats) {
      if (m.uniforms) m.uniforms.uOpacity.value = o;
      else m.opacity = o;
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
    for (const r of this.recs) this.store.release(r);
    this.mats.length = 0;
    this.geos.length = 0;
  }
}

/* -------------------------------------------------------------------- */
/* Küp — yüzleri görsel, BPM'e göre döner, bass'ta çarpar                */
/* -------------------------------------------------------------------- */

class CubeScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const geo = new BoxGeometry(1, 1, 1);
    this.geos.push(geo);
    const mats = [];
    const uv = geo.getAttribute("uv");
    for (let f = 0; f < 6; f++) {
      const rec = this.rec(f);
      mats.push(this.basic(rec));
      // Yüz kare: görseli "cover" kırp (doku paylaşıldığı için UV'de)
      const a = rec.w / rec.h || 1;
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        let u = uv.getX(i);
        let v = uv.getY(i);
        if (a > 1) u = 0.5 + (u - 0.5) / a;
        else v = 0.5 + (v - 0.5) * a;
        uv.setXY(i, u, v);
      }
    }
    uv.needsUpdate = true;
    this.mesh = new Mesh(geo, mats);
    this.size = view.viewH * 0.5 * (0.85 + view.depth * 0.15);
    this.mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    this.dir = Math.random() < 0.5 ? -1 : 1;
    this.group.add(this.mesh);
  }

  onKick(beat, s) {
    if (beat.type === "bass") this.dir *= Math.random() < 0.35 ? -1 : 1;
  }

  step(dt, a) {
    const d = this.view.depth;
    const bps = (this.view.bpm || 120) / 60;
    const spin = (0.5 + bps * 0.8) * (0.5 + d * 0.5) + this.kickV * 9 * d;
    this.mesh.rotation.y += spin * dt * this.dir;
    this.mesh.rotation.x += (spin * 0.42 + a.mid * 1.2) * dt;
    this.mesh.rotation.z += a.high * 0.8 * dt;
    const pop = outBack(clamp(this.age / 0.32, 0, 1));
    const s = this.size * pop * (1 + this.kickV * 0.38 * d + a.bass * 0.1);
    this.mesh.scale.setScalar(Math.max(0.001, s));
    this.group.position.z = this.kickV * 0.9 * d;
  }
}

/* -------------------------------------------------------------------- */
/* Tünel — z ekseni boyunca dizilmiş görseller, kameraya doğru akar      */
/* -------------------------------------------------------------------- */

const TUNNEL_LEN = 70;

class TunnelScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const n = [10, 18, 26][view.quality] || 18;
    const R = view.viewH * 0.62;
    this.meshes = [];
    this.next = n;
    this.box = R * 1.15;
    for (let i = 0; i < n; i++) {
      const rec = this.rec(i);
      const m = new Mesh(PLANE, this.basic(rec));
      const [w, h] = fit(rec, this.box, this.box);
      m.scale.set(w, h, 1);
      const ang = i * GOLDEN;
      const z = -(i / n) * TUNNEL_LEN;
      m.position.set(Math.cos(ang) * R, Math.sin(ang) * R, z);
      m.lookAt(0, 0, z); // yüz eksene baksın (group henüz birim dönüşümde)
      this.meshes.push(m);
      this.group.add(m);
    }
    this.twist = Math.random() < 0.5 ? -1 : 1;
  }

  onKick(beat, s) {
    if (beat.type === "bass") this.twist *= Math.random() < 0.25 ? -1 : 1;
  }

  step(dt, a) {
    const d = this.view.depth;
    const speed = (6 + a.level * 26 + this.kickV * 70) * (0.6 + d * 0.5);
    const front = this.view.camZ - 0.6;
    for (const m of this.meshes) {
      m.position.z += speed * dt;
      if (m.position.z > front) {
        m.position.z -= TUNNEL_LEN;
        // Arkaya dönen düzlem sıradaki görseli alsın — tekrar azalır
        const rec = this.rec(this.next++);
        m.material.map = rec.tex;
        const [w, h] = fit(rec, this.box, this.box);
        m.scale.set(w, h, 1);
      }
    }
    this.group.rotation.z += (0.15 + a.mid * 1.4 + this.kickV * 3.5 * d) * dt * this.twist;
  }

  applyOpacity(o) {
    const camZ = this.view.camZ;
    for (const m of this.meshes) {
      const z = m.position.z;
      // Uzakta sis gibi belir, kameraya çok yaklaşınca sön
      const far = clamp((z + TUNNEL_LEN) / (TUNNEL_LEN * 0.35), 0, 1);
      const near = clamp((camZ - z) / 3, 0, 1);
      m.material.opacity = o * far * near;
    }
  }
}

/* -------------------------------------------------------------------- */
/* Yelpaze — kartlar merkezden açılır, beat'lerde perspektifte döner     */
/* -------------------------------------------------------------------- */

class FanScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const k = [5, 7, 9][view.quality] || 7;
    this.cardH = view.viewH * 0.55;
    this.cards = [];
    for (let i = 0; i < k; i++) {
      const rec = this.rec(i);
      const m = new Mesh(PLANE, this.basic(rec));
      const [w, h] = fit(rec, this.cardH * 0.78, this.cardH);
      m.scale.set(w, h, 1);
      m.userData.theta = (k === 1 ? 0 : i / (k - 1) - 0.5) * 1.1 * (0.7 + view.depth * 0.2);
      m.userData.flip = 0;
      m.userData.target = 0;
      m.userData.rate = 16 - i * (6 / k); // sırayla dönsünler (kademeli), hızlı bitsin
      this.cards.push(m);
      this.group.add(m);
    }
  }

  onKick(beat, s) {
    // Yalnızca güçlü bas tam tur döndürür; sık dönen kartlar hep yandan ya da
    // arkadan (ayna) görünüyordu. Diğer vuruşlar yelpazeyi sadece tekmeler.
    if (beat.type !== "bass" || s < 0.7) return;
    for (const c of this.cards) c.userData.target += Math.PI * 2;
  }

  step(dt, a) {
    const d = this.view.depth;
    const bps = (this.view.bpm || 120) / 60;
    const open = outBack(clamp(this.age / 0.45, 0, 1), 1.4) * (1 + this.kickV * 0.35 * d + a.bass * 0.08);
    const r = this.cardH * 1.15;
    const t = this.view.time;
    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      const u = c.userData;
      const th = u.theta * open;
      c.position.set(Math.sin(th) * r, Math.cos(th) * r - r * 0.9, i * 0.03);
      c.rotation.z = -th;
      u.flip += (u.target - u.flip) * (1 - Math.exp(-u.rate * dt));
      c.rotation.y = u.flip + Math.sin(t * bps * Math.PI + i * 0.6) * 0.1 * d;
    }
    this.group.rotation.x = -0.2 + Math.sin(this.age * 1.3) * 0.12 * d;
    this.group.position.z = this.kickV * 1.1 * d;
  }
}

/* -------------------------------------------------------------------- */
/* Küre / sarmal — görseller bir küre ya da helis üzerinde yörüngede     */
/* -------------------------------------------------------------------- */

class SphereScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const n = [12, 20, 32][view.quality] || 20;
    const helix = Math.random() < 0.4;
    const R = view.viewH * 0.46;
    this.R = R;
    for (let i = 0; i < n; i++) {
      const rec = this.rec(i);
      const m = new Mesh(PLANE, this.basic(rec));
      const [w, h] = fit(rec, R * (helix ? 0.62 : 0.55), R * (helix ? 0.62 : 0.55));
      m.scale.set(w, h, 1);
      if (helix) {
        const y = (i / n - 0.5) * view.viewH * 1.15;
        const ang = i * 0.78;
        m.position.set(Math.cos(ang) * R * 0.8, y, Math.sin(ang) * R * 0.8);
        m.lookAt(m.position.x * 2, y, m.position.z * 2);
      } else {
        // Fibonacci küresi — düzgün dağılım
        const y = 1 - ((i + 0.5) / n) * 2;
        const rr = Math.sqrt(1 - y * y);
        const ang = i * GOLDEN;
        m.position.set(Math.cos(ang) * rr * R, y * R, Math.sin(ang) * rr * R);
        _v.copy(m.position).multiplyScalar(2);
        m.lookAt(_v);
      }
      this.group.add(m);
    }
    this.dir = Math.random() < 0.5 ? -1 : 1;
  }

  step(dt, a) {
    const d = this.view.depth;
    const bps = (this.view.bpm || 120) / 60;
    this.group.rotation.y += (0.3 + bps * 0.45 + this.kickV * 5) * (0.5 + d * 0.5) * dt * this.dir;
    this.group.rotation.x = Math.sin(this.age * 0.4) * 0.35 * d;
    // Beat'te kameraya doğru "dolly" — nesne yaklaşır
    this.group.position.z = this.R * 0.45 * this.kickV * d;
    const s = (0.2 + 0.8 * outExpo(clamp(this.age / 0.5, 0, 1))) * (1 + a.bass * 0.1);
    this.group.scale.setScalar(s);
  }
}

/* -------------------------------------------------------------------- */
/* Patlama — görsel karolara bölünür, z boyunca saçılıp yeniden birleşir */
/* -------------------------------------------------------------------- */

const EXPLODE_VS = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aTile;
attribute vec3 aDir;
attribute float aSpin;
uniform vec2 uTile;
uniform float uExplode;
uniform float uSpread;
varying vec2 vUv;
varying float vShade;
vec3 rotAxis(vec3 p, vec3 k, float a) {
  float c = cos(a);
  return p * c + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - c);
}
void main() {
  float e = uExplode;
  vec3 p = vec3(position.xy * uTile, 0.0);
  p = rotAxis(p, normalize(aDir + vec3(0.0, 0.0, 0.001)), aSpin * e);
  p += aCenter + aDir * e * uSpread;
  vUv = aTile.xy + uv * aTile.zw;
  vShade = 1.0 + e * 0.35 * (aSpin > 0.0 ? 1.0 : -0.6);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const EXPLODE_FS = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec2 vUv;
varying float vShade;
void main() {
  vec4 c = texture2D(uMap, vUv);
  gl_FragColor = vec4(c.rgb * vShade, c.a * uOpacity);
  #include <colorspace_fragment>
}`;

class ExplodeScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const g = [8, 12, 16][view.quality] || 12;
    const rec = this.rec(0);
    const [w, h] = fit(rec, view.viewW * 0.72, view.viewH * 0.82);
    const tw = w / g;
    const th = h / g;

    // Paylaşılan PLANE'in tamponları kullanılmaz: bu geometri dispose
    // edildiğinde ortak tamponlar da GPU'dan silinirdi.
    const base = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute("position", base.getAttribute("position"));
    geo.setAttribute("uv", base.getAttribute("uv"));
    geo.instanceCount = g * g;
    this.geos.push(geo, base);

    const center = new Float32Array(g * g * 3);
    const tile = new Float32Array(g * g * 4);
    const dir = new Float32Array(g * g * 3);
    const spin = new Float32Array(g * g);
    for (let y = 0, i = 0; y < g; y++) {
      for (let x = 0; x < g; x++, i++) {
        const cx = -w / 2 + (x + 0.5) * tw;
        const cy = -h / 2 + (y + 0.5) * th;
        center.set([cx, cy, 0], i * 3);
        tile.set([x / g, y / g, 1 / g, 1 / g], i * 4);
        // Merkezden dışarı + kameraya doğru, rastgele uzunlukta
        const len = 0.5 + Math.random();
        dir.set([
          ((cx / w) * 1.6 + (Math.random() - 0.5)) * len,
          ((cy / h) * 1.6 + (Math.random() - 0.5)) * len,
          (0.4 + Math.random() * 0.9) * len,
        ], i * 3);
        spin[i] = (Math.random() - 0.5) * 9;
      }
    }
    geo.setAttribute("aCenter", new InstancedBufferAttribute(center, 3));
    geo.setAttribute("aTile", new InstancedBufferAttribute(tile, 4));
    geo.setAttribute("aDir", new InstancedBufferAttribute(dir, 3));
    geo.setAttribute("aSpin", new InstancedBufferAttribute(spin, 1));

    const mat = new ShaderMaterial({
      uniforms: {
        uMap: { value: rec.tex },
        uTile: { value: new Vector2(tw * 1.001, th * 1.001) },
        uExplode: { value: 1.6 },
        uSpread: { value: view.viewH * 0.9 * (0.5 + view.depth * 0.5) },
        uOpacity: { value: 0 },
      },
      vertexShader: EXPLODE_VS,
      fragmentShader: EXPLODE_FS,
      transparent: true,
      side: DoubleSide,
    });
    this.mats.push(mat);
    this.u = mat.uniforms;
    const mesh = new Mesh(geo, mat);
    mesh.frustumCulled = false; // karolar shader'da yer değiştirir; sınır kutusu yanıltıcı
    this.group.add(mesh);
    this.e = 1.6; // başlangıçta dağınık, birleşerek belirir
  }

  onKick(beat, s) {
    const t = beat.type === "bass" ? 0.7 + s * 1.0 : 0.25 + s * 0.45;
    this.e = Math.max(this.e, t);
  }

  step(dt, a) {
    const rest = a.bass * 0.12;
    this.e += (rest - this.e) * (1 - Math.exp(-dt * 3.6));
    this.u.uExplode.value = this.e;
    this.group.rotation.y = Math.sin(this.age * 0.8) * 0.25 * this.view.depth;
    this.group.rotation.x = Math.cos(this.age * 0.6) * 0.12 * this.view.depth;
  }
}

/* -------------------------------------------------------------------- */
/* Dalga düzlemi — alt bölümlü düzlem, vertex shader'da bass/mid dalgası */
/* -------------------------------------------------------------------- */

const WARP_VS = /* glsl */ `
uniform vec2 uSize;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uKick;
uniform float uKickT;
uniform float uAmp;
varying vec2 vUv;
varying float vZ;
void main() {
  vec3 p = position;
  vec2 q = p.xy / uSize;
  float d = length(q);
  float wave = sin(q.x * 9.0 + uTime * 3.0) * cos(q.y * 7.0 - uTime * 2.4) * (0.12 + uMid) * 0.5;
  float ring = sin(d * 22.0 - uKickT * 26.0) * exp(-uKickT * 3.2) * exp(-d * 1.5) * uKick * 1.2;
  float bulge = uBass * 0.3 * (1.0 - smoothstep(0.0, 0.8, d));
  float z = (wave + ring + bulge) * uAmp;
  p.z += z;
  vZ = z / max(uAmp, 0.001);
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const WARP_FS = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec2 vUv;
varying float vZ;
void main() {
  vec4 c = texture2D(uMap, clamp(vUv + vec2(vZ * 0.012, vZ * -0.008), 0.0, 1.0));
  gl_FragColor = vec4(c.rgb * (1.0 + vZ * 0.12), c.a * uOpacity);
  #include <colorspace_fragment>
}`;

class WarpScene extends Scene3D {
  constructor(view, recs, beat, store) {
    super(view, recs, beat, store);
    const seg = [32, 64, 96][view.quality] || 64;
    const rec = this.rec(0);
    const [w, h] = fit(rec, view.viewW * 0.72, view.viewH * 0.82);
    const geo = new PlaneGeometry(w, h, seg, seg);
    this.geos.push(geo);
    const mat = new ShaderMaterial({
      uniforms: {
        uMap: { value: rec.tex },
        uSize: { value: new Vector2(w, h) },
        uTime: { value: 0 },
        uBass: { value: 0 },
        uMid: { value: 0 },
        uKick: { value: 0 },
        uKickT: { value: 10 },
        // Görsel tanınır kalsın: dalga derinliği sınırlı
        uAmp: { value: view.viewH * 0.05 * (0.5 + view.depth * 0.5) },
        uOpacity: { value: 0 },
      },
      vertexShader: WARP_VS,
      fragmentShader: WARP_FS,
      transparent: true,
      side: DoubleSide,
    });
    this.mats.push(mat);
    this.u = mat.uniforms;
    this.group.add(new Mesh(geo, mat));
  }

  onKick(beat, s) {
    // Yoğunluk çarpanı dalgayı katlamasın
    this.u.uKick.value = Math.min(1, Math.max(this.u.uKick.value * Math.exp(-this.u.uKickT.value * 3.2), s));
    this.u.uKickT.value = 0;
  }

  step(dt, a) {
    const u = this.u;
    const d = this.view.depth;
    u.uTime.value = this.age;
    u.uKickT.value += dt;
    u.uBass.value = a.bass;
    u.uMid.value = a.mid;
    this.group.rotation.x = -0.15 + Math.sin(this.age * 0.7) * 0.1 * d;
    this.group.rotation.y = Math.sin(this.age * 0.5) * 0.15 * d;
    const s = outBack(clamp(this.age / 0.3, 0, 1), 1.3);
    this.group.scale.setScalar(Math.max(0.001, s));
  }
}

/* -------------------------------------------------------------------- */

export const SCENES = {
  cube: CubeScene,
  tunnel: TunnelScene,
  fan: FanScene,
  sphere: SphereScene,
  explode: ExplodeScene,
  warp: WarpScene,
};

/** Sahnenin istediği görsel sayısı (kalite kademesine göre) */
export function sceneNeeds(kind, q) {
  switch (kind) {
    case "cube": return 6;
    case "tunnel": return [8, 12, 16][q] || 12;
    case "fan": return [5, 7, 9][q] || 7;
    case "sphere": return [10, 14, 18][q] || 14;
    default: return 1;
  }
}

/* Ağırlıklar okunabilirliği öne alır: fan ve warp büyük, kameraya bakan
   görseller gösterir; explode ve tünel görseli parçalar, bu yüzden seyrek. */
const WEIGHTS = {
  bass: { warp: 3, fan: 2, cube: 2, explode: 1, sphere: 1, tunnel: 1 },
  mid: { fan: 3, warp: 2, cube: 2, sphere: 1, tunnel: 1 },
  high: { fan: 2, warp: 1, tunnel: 1, sphere: 1 },
};

/** Beat türüne göre ağırlıklı rastgele sahne; aynı sahne art arda gelmesin */
export function pickKind(type, last) {
  const w = WEIGHTS[type] || WEIGHTS.high;
  let total = 0;
  for (const k in w) if (k !== last) total += w[k];
  let r = Math.random() * total;
  for (const k in w) {
    if (k === last) continue;
    r -= w[k];
    if (r <= 0) return k;
  }
  return "cube";
}
