// Top bar: back to pixiv, feed switcher, status, columns, settings.
// Floats over the canvas and slides away while scrolling down.

import { FEED_SHORTCUTS } from "./feeds.js";
import { setSetting, settings } from "./settings.js";
import { ICONS } from "./ui.js";
import { escapeHTML, parseHTML } from "./utils.js";

/** @param {import("./grid.js").Grid} grid */
export function createToolbar(grid) {
  const route = grid.route;
  const known = FEED_SHORTCUTS.some(f => f.url === route.url);
  const feeds = known ? FEED_SHORTCUTS : [{ label: route.label, url: route.url }, ...FEED_SHORTCUTS];

  const el = parseHTML(`
    <header class="pu--toolbar">
      <button type="button" class="pu--btn pu-back" title="Back to pixiv (G)">${ICONS.back}<span>pixiv</span></button>
      <select class="pu--select pu-feed" title="Feed" aria-label="Feed">
        ${feeds.map(f => `<option value="${escapeHTML(f.url)}"${f.url === route.url ? " selected" : ""}>${escapeHTML(f.label)}</option>`).join("")}
      </select>
      <span class="pu--status"></span>
      <span class="pu--spacer"></span>
      <label class="pu--field" title="Columns">
        <span>Columns</span>
        <select class="pu--select pu-cols">
          <option value="0">Auto</option>
          ${[2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">${n}</option>`).join("")}
        </select>
      </label>
      <details class="pu--settings">
        <summary class="pu--btn">Settings</summary>
        <div class="pu--settings-panel">
          <label class="pu--field">
            <span>Thumbnail quality</span>
            <select class="pu--select pu-quality">
              <option value="small">Small (480px, faster)</option>
              <option value="large">Large (1200px)</option>
            </select>
          </label>
          <label class="pu--check"><input type="checkbox" class="pu-private"> Bookmark as private</label>
          <label class="pu--check"><input type="checkbox" class="pu-autoopen"> Open grid automatically on ranking, tag and user pages</label>
          <label class="pu--check"><input type="checkbox" class="pu-bridge"> Send feed images to beatimg</label>
          <p class="pu--hint">Click: open. Middle-click: bookmark. Ctrl-click: open on pixiv. Rest on a picture to peek; move across a multi-page work to flip its pages. In the viewer: wheel or click the edges to move, double-click to zoom, drag down or right-click to close.</p>
        </div>
      </details>
    </header>
  `);

  const $ = sel => el.querySelector(sel);
  const status = $(".pu--status");
  const cols = $(".pu-cols");
  const quality = $(".pu-quality");
  const priv = $(".pu-private");
  const autoOpen = $(".pu-autoopen");
  const bridgeBox = $(".pu-bridge");

  cols.value = String(settings.cols);
  quality.value = settings.quality;
  priv.checked = settings.bookmarkPrivate;
  autoOpen.checked = settings.autoOpenExtra;
  bridgeBox.checked = settings.beatimgBridge;

  $(".pu-back").addEventListener("click", () => grid.exit());
  $(".pu-feed").addEventListener("change", e => grid.navigate(e.target.value));
  cols.addEventListener("change", () => setSetting("cols", Number(cols.value)));
  quality.addEventListener("change", () => setSetting("quality", quality.value));
  priv.addEventListener("change", () => setSetting("bookmarkPrivate", priv.checked));
  autoOpen.addEventListener("change", () => setSetting("autoOpenExtra", autoOpen.checked));
  bridgeBox.addEventListener("change", () => setSetting("beatimgBridge", bridgeBox.checked));
  // The canvas host handles its own pointer events; keep toolbar clicks out of it
  el.addEventListener("pointerdown", e => e.stopPropagation());
  el.addEventListener("wheel", e => e.stopPropagation());

  // Close the settings popover when clicking elsewhere
  const details = $(".pu--settings");
  grid.root.addEventListener("click", e => {
    if (details.open && !details.contains(e.target)) details.open = false;
  });

  let hidden = false;
  let pointerNear = false;
  const setHidden = h => {
    if (details.open) h = false;
    if (h === hidden) return;
    hidden = h;
    el.classList.toggle("away", h);
  };

  return {
    el,
    /** dir 1 = scrolling down, -1 = up */
    autoHide(scrollY, dir) {
      if (pointerNear) return;
      setHidden(dir > 0 && scrollY > 80);
    },
    pointerAt(y) {
      pointerNear = y < 70;
      if (pointerNear) setHidden(false);
    },
    update() {
      const n = grid.items.length;
      let text = `${n} works`;
      if (grid.loading) text += ", loading";
      else if (grid.error) text += ", error";
      else if (grid.done) text += ", end";
      status.textContent = text;
    },
  };
}
