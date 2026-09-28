/* Ayarların kalıcı saklanması — GM_setValue, yoksa localStorage */

import { DEFAULTS, ENUMS, RANGES } from "./config.js";

const KEY = "beatimg:settings:v3";
const LEGACY_KEY = "beatimg:settings:v2";

function readRaw(key) {
  try {
    if (typeof GM_getValue === "function") {
      const v = GM_getValue(key, null);
      if (v != null) return v;
    }
  } catch { }
  try {
    return localStorage.getItem(key);
  } catch { }
  return null;
}

function writeRaw(str) {
  try {
    if (typeof GM_setValue === "function") {
      GM_setValue(KEY, str);
      return;
    }
  } catch { }
  try {
    localStorage.setItem(KEY, str);
  } catch { }
}

function parse(raw) {
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

/** Değeri doğrular; geçersizse undefined döner */
export function sanitize(key, value) {
  const def = DEFAULTS[key];
  if (def === undefined) return undefined;
  if (ENUMS[key]) return ENUMS[key].includes(value) ? value : undefined;
  if (typeof def === "number") {
    const n = typeof value === "number" ? value : parseFloat(value);
    if (!isFinite(n)) return undefined;
    const r = RANGES[key];
    return r ? Math.min(r[1], Math.max(r[0], n)) : n;
  }
  return typeof value === typeof def ? value : undefined;
}

function load() {
  const out = { ...DEFAULTS };
  let parsed = parse(readRaw(KEY));
  if (!parsed) {
    // v2 → v3: sarsıntı açık/kapalı yerine güç oldu
    parsed = parse(readRaw(LEGACY_KEY));
    if (parsed && typeof parsed.shake === "boolean") parsed.shake = parsed.shake ? 1 : 0;
  }
  if (!parsed) return out;
  for (const k of Object.keys(DEFAULTS)) {
    const v = sanitize(k, parsed[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export const settings = load();

let saveTimer = null;

/** Ayarları günceller ve (throttle'lı) diske yazar. Kaydedilen değeri döner. */
export function setSetting(key, value) {
  const v = sanitize(key, value);
  if (v === undefined) return settings[key];
  settings[key] = v;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeRaw(JSON.stringify(settings)), 250);
  return v;
}
