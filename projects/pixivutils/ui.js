// Shared UI bits: icons, toasts, help overlay

import { parseHTML } from "./utils.js";

export const ICONS = {
  heart: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`,
  external: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z" fill="currentColor"/></svg>`,
  back: `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
  pages: `<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/></svg>`,
};

/* ---------------------------------------------------------------- toasts */

let toastBox = null;

export function toast(message, type = "info", ms = 3200) {
  if (!toastBox || !toastBox.isConnected) {
    toastBox = parseHTML(`<div class="pu--toasts" role="status" aria-live="polite"></div>`);
    document.body.appendChild(toastBox);
  }
  const el = document.createElement("div");
  el.className = `pu--toast ${type}`;
  el.textContent = message;
  toastBox.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 250);
  }, ms);
}

/* ------------------------------------------------------------------ help */

const SHORTCUTS = [
  ["Grid", [
    ["Arrows", "Move selection"],
    ["J / K", "Next / previous work"],
    ["Enter / Space", "Open viewer"],
    ["B", "Bookmark"],
    ["E", "Expand pages inline"],
    ["O", "Open on pixiv"],
    ["G", "Toggle grid / pixiv"],
    ["?", "This help"],
  ]],
  ["Viewer", [
    ["Left / Right, A / D, wheel", "Previous / next page"],
    ["Up / Down, W / S", "Previous / next work"],
    ["Home / End", "First / last page"],
    ["B", "Bookmark"],
    ["O", "Toggle original quality"],
    ["F", "Toggle fit width"],
    ["P", "Open on pixiv"],
    ["Esc", "Close"],
  ]],
];

let helpEl = null;

export function toggleHelp(force) {
  const show = force ?? !(helpEl && helpEl.isConnected);
  if (!show) {
    helpEl?.remove();
    return;
  }
  helpEl = parseHTML(`
    <div class="pu--help" role="dialog" aria-label="Keyboard shortcuts">
      <div class="pu--help-card">
        <h2>Keyboard shortcuts</h2>
        ${SHORTCUTS.map(([title, rows]) => `
          <h3>${title}</h3>
          <dl>${rows.map(([k, v]) => `<dt><kbd>${k}</kbd></dt><dd>${v}</dd>`).join("")}</dl>
        `).join("")}
      </div>
    </div>
  `);
  helpEl.addEventListener("click", () => toggleHelp(false));
  document.body.appendChild(helpEl);
}

export function isHelpOpen() {
  return !!helpEl?.isConnected;
}
