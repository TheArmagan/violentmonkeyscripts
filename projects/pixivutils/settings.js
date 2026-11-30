// Persistent settings: GM_setValue, falling back to localStorage

const KEY = "pixivutils:settings:v1";

export const DEFAULTS = {
  cols: 0,                // 0 = auto
  quality: "small",       // "small" (480px, hover loads 1200px) | "large" (1200px)
  bookmarkPrivate: false,
  autoOpenExtra: false,   // auto-open the grid on ranking / tag / user pages
  beatimgBridge: true,    // send feed images to the beatimg userscript
};

function readRaw() {
  try {
    if (typeof GM_getValue === "function") {
      const v = GM_getValue(KEY, null);
      if (v != null) return v;
    }
  } catch { }
  try {
    return localStorage.getItem(KEY);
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

function load() {
  const raw = readRaw();
  const out = { ...DEFAULTS };
  if (!raw) return out;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    for (const k of Object.keys(DEFAULTS)) {
      if (parsed && typeof parsed[k] === typeof DEFAULTS[k]) out[k] = parsed[k];
    }
  } catch { }
  return out;
}

export const settings = load();

const listeners = new Set();
let saveTimer = null;

export function setSetting(key, value) {
  if (!(key in DEFAULTS) || settings[key] === value) return;
  settings[key] = value;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => writeRaw(JSON.stringify(settings)), 250);
  for (const fn of listeners) fn(key, value);
}

export function onSettingChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
