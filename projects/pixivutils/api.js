// pixiv ajax wrapper: error checking, CSRF token, bookmark and page helpers

import { settings } from "./settings.js";

const ORIGIN = "https://www.pixiv.net";

export class PixivError extends Error { }

/**
 * Fetches a pixiv ajax endpoint and returns `body` (or the whole JSON when `raw`).
 * Throws on HTTP errors and on `{ error: true }` responses.
 */
export async function pixivFetch(path, { method = "GET", headers = {}, body, raw = false, signal } = {}) {
  if (method !== "GET") headers = { ...headers, "x-csrf-token": await getCsrfToken() };
  const res = await fetch(path.startsWith("http") ? path : ORIGIN + path, {
    method,
    headers,
    body,
    signal,
    credentials: "same-origin",
  });
  let json = null;
  try {
    json = await res.json();
  } catch { }
  if (!res.ok || !json || json.error) {
    // A stale token is the most common reason a POST fails
    if (method !== "GET" && (res.status === 400 || res.status === 403)) csrfToken = null;
    throw new PixivError(json?.message || `HTTP ${res.status}`);
  }
  return raw ? json : json.body;
}

/* ------------------------------------------------------------------ CSRF */

let csrfToken = null;
let csrfPromise = null;

const TOKEN_RE = /\\?"token\\?"\s*:\s*\\?"([0-9a-f]{32})/;

function tokenFromDocument() {
  try {
    const meta = document.querySelector("meta#meta-global-data");
    if (meta) {
      const t = JSON.parse(meta.getAttribute("content"))?.token;
      if (t) return t;
    }
  } catch { }
  try {
    const next = document.getElementById("__NEXT_DATA__");
    if (next) {
      const data = JSON.parse(next.textContent);
      const state = data?.props?.pageProps?.serverSerializedPreloadedState;
      const t = state && JSON.parse(state)?.api?.token;
      if (t) return t;
      const m = next.textContent.match(TOKEN_RE);
      if (m) return m[1];
    }
  } catch { }
  return null;
}

export async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  csrfToken = tokenFromDocument();
  if (csrfToken) return csrfToken;
  csrfPromise ??= fetch(ORIGIN + "/", { credentials: "same-origin" })
    .then(r => r.text())
    .then(html => html.match(TOKEN_RE)?.[1] || null)
    .finally(() => { csrfPromise = null; });
  csrfToken = await csrfPromise;
  if (!csrfToken) throw new PixivError("Could not find the CSRF token. Are you logged in?");
  return csrfToken;
}

/* ------------------------------------------------------------- bookmarks */

/** Adds a bookmark and returns its bookmark id */
export async function addBookmark(illustId) {
  const body = await pixivFetch("/ajax/illusts/bookmarks/add", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      illust_id: String(illustId),
      restrict: settings.bookmarkPrivate ? 1 : 0,
      comment: "",
      tags: [],
    }),
  });
  return body?.last_bookmark_id ? String(body.last_bookmark_id) : null;
}

export async function deleteBookmark(illustId, bookmarkId) {
  if (!bookmarkId) {
    const detail = await pixivFetch(`/ajax/illust/${illustId}?lang=en`);
    bookmarkId = detail?.bookmarkData?.id;
    if (!bookmarkId) return; // already not bookmarked
  }
  await pixivFetch("/ajax/illusts/bookmarks/delete", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=utf-8" },
    body: `bookmark_id=${encodeURIComponent(bookmarkId)}`,
  });
}

/**
 * Toggles the bookmark of a normalized illust object in place.
 * Throws on failure; the caller reverts its UI.
 */
export async function toggleBookmark(illust) {
  if (illust.bookmarked) {
    await deleteBookmark(illust.id, illust.bookmarkId);
    illust.bookmarked = false;
    illust.bookmarkId = null;
  } else {
    illust.bookmarkId = await addBookmark(illust.id);
    illust.bookmarked = true;
  }
}

/* ----------------------------------------------------------------- pages */

const pageCache = new Map();

/** Pages of a work: [{ regular, original, width, height }] (cached per illust) */
export function getPages(illustId) {
  let p = pageCache.get(illustId);
  if (!p) {
    p = pixivFetch(`/ajax/illust/${illustId}/pages?lang=en`).then(pages =>
      pages.map(pg => ({
        regular: pg.urls.regular,
        original: pg.urls.original,
        width: pg.width,
        height: pg.height,
      }))
    );
    p.catch(() => pageCache.delete(illustId));
    pageCache.set(illustId, p);
    if (pageCache.size > 300) pageCache.delete(pageCache.keys().next().value);
  }
  return p;
}
