/* 3D katmanının son işlem zinciri (EffectComposer).
 *
 * Yalnızca açık olan geçişler kurulur. RGB kayması ve glitch tek bir özel
 * shader'da birleştirilir — iki ayrı tam ekran geçişi yerine bir tane.
 *
 * Not: Bloom ve iz (afterimage) geçişleri alfa kanalını doğru taşımaz
 * (bloom halesi saydam alanda kaybolur, iz eski kareleri alfa ile birlikte
 * biriktirir). Bu yüzden zincir aktifken katman opak siyah arka planla çizilir
 * — ThreeLayer bunu setClearColor ile yönetir.
 */

import { Vector2 } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { AfterimagePass } from "three/examples/jsm/postprocessing/AfterimagePass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

const FXShader = {
  name: "BeatImgFX",
  uniforms: {
    tDiffuse: { value: null },
    uShift: { value: 0 },
    uAngle: { value: 0 },
    uGlitch: { value: 0 },
    uSeed: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uShift;
uniform float uAngle;
uniform float uGlitch;
uniform float uSeed;
varying vec2 vUv;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  if (uGlitch > 0.001) {
    // Yatay şerit kaydırma
    float row = floor(uv.y * 24.0 + uSeed * 7.0);
    if (h(row + uSeed * 13.1) < uGlitch * 0.35) uv.x += (h(row * 1.7 + uSeed) - 0.5) * 0.06 * uGlitch;
    // Blok yer değiştirme
    float blk = floor(uv.y * 6.0 + uSeed * 3.0) * 7.0 + floor(uv.x * 8.0);
    if (h(blk + uSeed * 5.0) < uGlitch * 0.03) uv = fract(uv + vec2(h(blk) * 0.1, 0.0));
  }
  vec2 off = uShift * vec2(cos(uAngle), sin(uAngle));
  vec4 c = texture2D(tDiffuse, uv);
  float cr = texture2D(tDiffuse, uv + off).r;
  float cb = texture2D(tDiffuse, uv - off).b;
  gl_FragColor = vec4(cr, c.g, cb, c.a);
}`,
};

export class Post {
  /**
   * @param {import('three').WebGLRenderer} renderer
   * @param {{rgbShift:boolean, trails:boolean, bloom:boolean, glitch:boolean}} opts
   */
  constructor(renderer, scene, camera, opts, quality) {
    this.opts = { ...opts };
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.trails = null;
    this.bloom = null;
    this.fx = null;
    if (opts.trails) {
      this.trails = new AfterimagePass(0.6);
      this.composer.addPass(this.trails);
    }
    if (opts.bloom) {
      const size = renderer.getSize(new Vector2());
      // Orta kalitede yarım çözünürlük — bloom en pahalı geçiş
      const s = quality >= 2 ? 1 : 0.5;
      this.bloom = new UnrealBloomPass(new Vector2(size.x * s, size.y * s), 0.3, 0.35, 0.85);
      this.composer.addPass(this.bloom);
    }
    if (opts.rgbShift || opts.glitch) {
      this.fx = new ShaderPass(FXShader);
      this.composer.addPass(this.fx);
    }
    this.composer.addPass(new OutputPass());

    this.bloomKick = 0;
    this.shiftKick = 0;
    this.glitch = 0;
  }

  setSize(w, h, dpr) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  /** Beat anında efekt tepe noktaları */
  pulse(beat, depth) {
    const s = (beat.strength ?? 0.6) * (beat.type === "tick" ? 0.35 : 1);
    this.bloomKick = Math.max(this.bloomKick, s * (beat.type === "bass" ? 1.6 : 0.9));
    this.shiftKick = Math.max(this.shiftKick, s * (0.6 + depth * 0.4));
    if (this.opts.glitch && beat.type === "bass" && s > 0.7) {
      this.glitch = Math.max(this.glitch, 0.25 + s * 0.35);
      if (this.fx) this.fx.uniforms.uSeed.value = Math.random() * 100;
    }
  }

  update(dt, audio) {
    this.bloomKick *= Math.exp(-dt * 5);
    this.shiftKick *= Math.exp(-dt * 7);
    this.glitch *= Math.exp(-dt * 16); // kısa sürsün: görsel hemen okunur hale dönsün
    // Kısa iz — uzun iz görselleri birbirine bulayıp tanınmaz yapıyordu
    if (this.trails) this.trails.uniforms.damp.value = 0.55 + Math.min(0.15, audio.level * 0.15);
    // Bloom yalnızca parlak noktalarda ve vuruş anında; sürekli bloom görseli yakıyordu
    if (this.bloom) this.bloom.strength = 0.12 + audio.bass * 0.12 + this.bloomKick * 0.55;
    if (this.fx) {
      const u = this.fx.uniforms;
      // RGB kayması yalnızca vuruşta; sabit kayma kenarları sürekli bulanık gösteriyordu
      u.uShift.value = this.opts.rgbShift ? this.shiftKick * 0.009 : 0;
      u.uAngle.value += dt * 1.7;
      u.uGlitch.value = this.opts.glitch ? this.glitch : 0;
      // Glitch sürerken desen titresin
      if (this.glitch > 0.05 && Math.random() < 0.35) u.uSeed.value = Math.random() * 100;
    }
  }

  render(dt) {
    this.composer.render(dt);
  }

  dispose() {
    for (const p of this.composer.passes) p.dispose?.();
    this.composer.dispose();
  }
}
