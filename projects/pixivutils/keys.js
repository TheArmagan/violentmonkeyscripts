// Keyboard shortcuts for the grid and the viewer

import { isHelpOpen, toggleHelp } from "./ui.js";

function isTyping(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/**
 * @param {{ getGrid: () => import("./grid.js").Grid | null, canToggle: () => boolean, toggleGrid: () => void }} app
 */
export function installKeys(app) {
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    // Let focused buttons and links keep their native Enter / Space behavior
    if ((e.key === "Enter" || e.key === " ") && e.target.closest?.("button, a, summary")) return;
    const handled = handle(app, e);
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

function handle(app, e) {
  if (isHelpOpen()) {
    if (e.key === "Escape" || e.key === "?") {
      toggleHelp(false);
      return true;
    }
    return false;
  }

  const grid = app.getGrid();

  if ((e.key === "g" || e.key === "G") && app.canToggle()) {
    app.toggleGrid();
    return true;
  }
  if (!grid?.visible) return false;

  if (e.key === "?") {
    toggleHelp(true);
    return true;
  }
  if (grid.viewer.isOpen) return grid.viewer.handleKey(e);
  return gridKey(grid, e);
}

/** @param {import("./grid.js").Grid} grid */
function gridKey(grid, e) {
  const cur = grid.current();
  switch (e.key) {
    case "ArrowUp": case "ArrowDown": case "ArrowLeft": case "ArrowRight":
      grid.select(cur ? spatial(grid, cur, e.key) || cur : first(grid));
      return true;
    case "j": case "J":
      grid.select(cur ? sibling(cur, 1) || cur : first(grid));
      return true;
    case "k": case "K":
      grid.select(cur ? sibling(cur, -1) || cur : first(grid));
      return true;
  }
  if (!cur) return false;
  switch (e.key) {
    case "Enter": case " ":
      grid.openViewerFor(cur);
      return true;
    case "b": case "B":
      grid.bookmark(grid.illustOf(cur));
      return true;
    case "e": case "E":
      grid.toggleExpand(cur);
      return true;
    case "o": case "O": {
      const illust = grid.illustOf(cur);
      if (illust) window.open(`/en/artworks/${illust.id}`, "_blank", "noopener");
      return true;
    }
  }
  return false;
}

function first(grid) {
  return grid.container.querySelector(".grid-item");
}

function sibling(el, dir) {
  let n = dir > 0 ? el.nextElementSibling : el.previousElementSibling;
  while (n && !n.classList.contains("grid-item")) n = dir > 0 ? n.nextElementSibling : n.previousElementSibling;
  return n;
}

/** Nearest card in the given direction, using Masonry's absolute positions */
function spatial(grid, cur, key) {
  const box = el => {
    const x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  };
  const c = box(cur);
  let best = null, bestScore = Infinity;
  for (const el of grid.container.querySelectorAll(".grid-item")) {
    if (el === cur) continue;
    const b = box(el);
    let score;
    if (key === "ArrowDown" || key === "ArrowUp") {
      if (Math.abs(b.cx - c.cx) > c.w / 2) continue; // same column only
      const d = key === "ArrowDown" ? b.y - c.y : c.y - b.y;
      if (d <= 0) continue;
      score = d;
    } else {
      const d = key === "ArrowRight" ? b.cx - c.cx : c.cx - b.cx;
      if (d < c.w / 2) continue;
      // Adjacent column first, then closest vertical center
      score = Math.round(d / c.w) * 1e6 + Math.abs(b.cy - c.cy);
    }
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}
