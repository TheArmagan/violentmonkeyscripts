// Top bar: back to pixiv, feed switcher, status, columns, settings

import { FEED_SHORTCUTS } from "./feeds.js";
import { setSetting, settings } from "./settings.js";
import { ICONS, toggleHelp } from "./ui.js";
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
        </div>
      </details>
      <button type="button" class="pu--btn pu-help" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">?</button>
    </header>
  `);

  const $ = sel => el.querySelector(sel);
  const status = $(".pu--status");
  const cols = $(".pu-cols");
  const quality = $(".pu-quality");
  const priv = $(".pu-private");
  const autoOpen = $(".pu-autoopen");

  cols.value = String(settings.cols);
  quality.value = settings.quality;
  priv.checked = settings.bookmarkPrivate;
  autoOpen.checked = settings.autoOpenExtra;

  $(".pu-back").addEventListener("click", () => grid.exit());
  $(".pu-help").addEventListener("click", () => toggleHelp());
  $(".pu-feed").addEventListener("change", e => grid.navigate(e.target.value));
  cols.addEventListener("change", () => setSetting("cols", Number(cols.value)));
  quality.addEventListener("change", () => setSetting("quality", quality.value));
  priv.addEventListener("change", () => setSetting("bookmarkPrivate", priv.checked));
  autoOpen.addEventListener("change", () => setSetting("autoOpenExtra", autoOpen.checked));

  // Close the settings popover when clicking elsewhere
  const details = $(".pu--settings");
  grid.root.addEventListener("click", e => {
    if (details.open && !details.contains(e.target)) details.open = false;
  });

  return {
    el,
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
