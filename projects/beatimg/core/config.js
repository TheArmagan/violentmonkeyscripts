/* Sabitler ve varsayılan ayarlar */

export const PFX = "beatimg-";

/** Z-index katmanları */
export const Z = {
  stage: 2147483641,
  three: 2147483642, // 3D katmanı 2D tuvalin üstünde durur (karartma onu boğmasın)
  panel: 2147483644,
  toggle: 2147483645,
};

/** Kalıcı ayarların varsayılanları */
export const DEFAULTS = {
  sourceMode: "mic", // 'mic' | 'file' | 'display'
  sensitivity: 1.45, // onset eşiği çarpanı
  cooldown: 150, // ms — bantlar arası minimum aralık
  intensity: 1.0, // efekt şiddeti (0.2 – 3)
  sceneImages: 4, // sahne başına maksimum görsel
  maxScenes: 2, // aynı anda canlı sahne sayısı
  scrollRows: 3, // arka plandaki kayan şerit sayısı
  particles: true,
  flash: true,
  shake: 1, // sarsıntı gücü (0 – 2)
  scroll: true,
  fallbackBeats: true, // uzun süre onset yoksa tempoya uygun sentetik beat
  quality: "auto", // 'auto' | 'high' | 'low'

  // Yoğunluk
  subdivision: 1, // 1 | 2 | 4 — beat arası ek "tick" vuruşları
  flood: 0, // 0 kapalı, 1–6: güçlü bas vuruşunda kaç karede bir görsel değişir
  strobe: 0, // Hz (0 kapalı)
  strobeMode: "white", // 'white' | 'color' | 'invert'
  zoomPunch: 0, // 0 kapalı, 1.5–4: görselin bir bölgesine dalma derinliği
  colorSpike: 0, // 0–1 doygunluk/kontrast/ton sıçraması
  background: "none", // 'none' | 'spiral' | 'tunnel'
  ramp: 0, // dakika — 0 kapalı; yoğunluk bu sürede tepeye tırmanır

  // Odak
  focus: false, // opak arka plan (sayfa tamamen gizlenir)

  // 3D
  mode3d: "off", // 'off' | 'mix' | 'only'
  depth3d: 1, // 0–2
  rgbShift3d: true,
  trails3d: false,
  bloom3d: false,
  glitch3d: false,
  vertigo3d: false,
};

/** Sabit seçenek listeleri — yüklenen ayarların doğrulanması için */
export const ENUMS = {
  sourceMode: ["mic", "file", "display"],
  quality: ["auto", "high", "low"],
  subdivision: [1, 2, 4],
  strobeMode: ["white", "color", "invert"],
  background: ["none", "spiral", "tunnel"],
  mode3d: ["off", "mix", "only"],
};

/** Sayısal ayar sınırları — [min, max] */
export const RANGES = {
  sensitivity: [0.4, 4],
  cooldown: [20, 1500],
  intensity: [0.2, 3],
  sceneImages: [1, 16],
  maxScenes: [2, 4],
  scrollRows: [0, 4],
  shake: [0, 2],
  flood: [0, 6],
  strobe: [0, 20],
  zoomPunch: [0, 4],
  colorSpike: [0, 1],
  ramp: [0, 20],
  depth3d: [0, 2],
};

/** Hazır ayar setleri — seçildiğinde yalnızca listelenen anahtarlar değişir */
export const PRESETS = {
  chill: {
    intensity: 0.7, sceneImages: 3, maxScenes: 2, shake: 0.4, subdivision: 1, flood: 0, strobe: 0,
    zoomPunch: 0, colorSpike: 0, background: "none", ramp: 0, mode3d: "off", flash: true, cooldown: 220,
  },
  default: {
    intensity: 1, sceneImages: 4, maxScenes: 2, shake: 1, subdivision: 1, flood: 0, strobe: 0,
    zoomPunch: 0, colorSpike: 0, background: "none", ramp: 0, mode3d: "off", flash: true, cooldown: 150,
  },
  intense: {
    intensity: 1.6, sceneImages: 8, maxScenes: 3, shake: 1.5, subdivision: 2, flood: 3, strobe: 6,
    strobeMode: "white", zoomPunch: 2.5, colorSpike: 0.5, background: "spiral", ramp: 8, mode3d: "mix",
    depth3d: 1, rgbShift3d: true, trails3d: false, bloom3d: false, glitch3d: false, vertigo3d: false,
    flash: true, cooldown: 90,
  },
  overload: {
    intensity: 2.2, sceneImages: 12, maxScenes: 3, shake: 1.8, subdivision: 4, flood: 3, strobe: 12,
    strobeMode: "invert", zoomPunch: 3.5, colorSpike: 0.6, background: "tunnel", ramp: 4, mode3d: "mix",
    // Glitch ve iz bilerek kapalı: hepsi birden açıkken görseller tanınmıyordu
    depth3d: 1.6, rgbShift3d: true, trails3d: false, bloom3d: true, glitch3d: false, vertigo3d: true,
    flash: true, focus: true, cooldown: 40,
  },
};

/** Analiz bantları — görselleştirme ve onset için */
export const BANDS = [
  { key: "sub", lo: 20, hi: 60 },
  { key: "bass", lo: 60, hi: 180 },
  { key: "lowMid", lo: 180, hi: 600 },
  { key: "mid", lo: 600, hi: 2000 },
  { key: "high", lo: 2000, hi: 7000 },
  { key: "air", lo: 7000, hi: 16000 },
];

/** Beat türü → öncelik (yüksek olan alttakini ezer) */
export const BEAT_PRIORITY = { bass: 3, mid: 2, high: 1, tick: 0 };

/** Beat türü → tema rengi */
export const BEAT_COLORS = {
  bass: { hex: "#ff3b6b", rgb: [255, 59, 107] },
  mid: { hex: "#ff9430", rgb: [255, 148, 48] },
  high: { hex: "#7c6fff", rgb: [124, 111, 255] },
  tick: { hex: "#30e0ff", rgb: [48, 224, 255] },
};

/** Görsel havuzu limitleri */
export const POOL = {
  minNatural: 100, // px — gerçek çözünürlük alt sınırı
  minRendered: 80, // px — sayfada kapladığı alan alt sınırı
  maxImages: 500, // havuzdaki maksimum benzersiz URL
  maxExternal: 2000, // başka userscript'lerden (ör. pixivutils) gelen URL üst sınırı
  scanMinGap: 4000, // ms — tarama arası minimum süre
  bgScanUntil: 60, // havuzda bu kadar görsel varsa arka plan taraması yapılmaz
  bgScanGap: 20000, // ms — arka plan taramaları arası minimum süre
  bgScanChunk: 250, // her boşta işlenen eleman sayısı
  bgScanMax: 3000, // taranan maksimum eleman
  // Kuyruk, havuzun tamamını değil kayan bir pencereyi dolaşır. Aksi halde 400
  // görsellik bir sayfada sıradaki seçimler neredeyse hep indirilmemiş çıkar ve
  // beat'lerin çoğu boşa gider (ölçüldü: sahne başarısı %9). Pencere her turda
  // yarı yarıya kayar; zamanla havuzun tamamı gösterilir.
  window: 40, // sahne kuyruğunun aynı anda dolaştığı görsel sayısı
  warm: 14, // kuyruğun kaç adım ilerisi önceden indirilir
};

/** Görsel önbellek limitleri */
export const CACHE = {
  maxDecoded: 60, // aynı anda bellekte tutulan çözülmüş görsel
  storeMax: 2048, // saklanan görselin en uzun kenarı (px)
  maxConcurrent: 6, // eşzamanlı indirme
  tintMaxDim: 512, // kanal kopyalarının maksimum kenarı
  maxTintEntries: 16, // kaç görsel için kanal kopyası tutulur
  thumbStep: 256, // küçük kopya boyut kademesi (px)
  thumbMax: 2048, // küçük kopyanın en büyük kenarı
  maxThumbs: 48, // bellekte tutulan toplam küçük kopya
};

/** Çizim maliyetini belirleyen sınırlar */
export const RENDER = {
  maxDpr: 1.5, // 4K ekranlarda dpr 2 = 4× piksel; görsel fark yok, maliyet büyük
  qualityHoldMs: 2500, // kalite kademesi bu süreden önce değişmez (titreme önleme)
};
