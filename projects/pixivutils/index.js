// pixivutils: canvas (PixiJS) masonry feeds over pixiv, following pixiv's SPA navigation

import { matchRoute } from "./feeds.js";
import { Grid } from "./grid.js";
import { loader } from "./loader.js";
import { settings } from "./settings.js";
import { stage } from "./stage.js";
import { ICONS } from "./ui.js";
import { parseHTML } from "./utils.js";
import "./styles.scss";

const pageWindow = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;

/** @type {Grid|null} */
let grid = null;
let lastHref = "";
// Set when the grid itself changed the URL; pixiv's UI underneath may not match it anymore
let urlChangedByGrid = false;

const fab = parseHTML(`<button type="button" class="pu--fab" title="Open grid view (G)" hidden>${ICONS.grid}<span>Grid</span></button>`);
fab.addEventListener("click", () => toggleGrid());

function sync() {
  if (location.href === lastHref) return;
  lastHref = location.href;

  const route = matchRoute();
  if (!route) {
    grid?.destroy();
    grid = null;
    fab.hidden = true;
    return;
  }
  if (grid?.route.key === route.key) return;

  const wasVisible = !!grid?.visible;
  grid?.destroy();
  grid = null;
  if (wasVisible || route.auto || settings.autoOpenExtra) openGrid(route);
  else showFab();
}

function openGrid(route) {
  grid ??= new Grid(route, { onExit: exitGrid, onNavigate: navigate });
  grid.show();
  fab.hidden = true;
}

function exitGrid() {
  if (urlChangedByGrid) {
    // pixiv's app didn't render the URL we switched to; load it for real
    location.reload();
    return;
  }
  grid?.hide();
  showFab();
}

function showFab() {
  if (!fab.isConnected) document.body.appendChild(fab);
  fab.hidden = false;
}

function toggleGrid() {
  if (grid?.visible) exitGrid();
  else {
    const route = matchRoute();
    if (route) openGrid(route);
  }
}

function navigate(url) {
  urlChangedByGrid = true;
  // A non-null state without Next.js' "__N" marker is ignored by pixiv's router on popstate
  pageWindow.history.pushState({ pu: true }, "", url);
  sync();
}

function hookHistory() {
  const history = pageWindow.history;
  for (const name of ["pushState", "replaceState"]) {
    const orig = history[name];
    try {
      history[name] = function (...args) {
        const r = orig.apply(this, args);
        setTimeout(sync, 0);
        return r;
      };
    } catch { }
  }
  window.addEventListener("popstate", () => sync());
  // Fallback for sandboxes where the page's history can't be patched
  setInterval(sync, 800);
}

function isTyping(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

// Mouse first: the only keys are G (grid / pixiv) and Esc (close peek / viewer)
function installKeys() {
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    let handled = false;
    if ((e.key === "g" || e.key === "G") && matchRoute()) {
      toggleGrid();
      handled = true;
    } else if (e.key === "Escape" && grid?.visible) {
      handled = grid.escape();
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

function main() {
  // Handle for poking at it from the devtools console
  pageWindow.__pixivutils = { loader, stage, get grid() { return grid; } };
  hookHistory();
  installKeys();
  sync();
}

main();
