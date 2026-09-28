// Routes and feeds. Every feed has { next(): Promise<Illust[] | null> }; null means the feed ended.

import { pixivFetch } from "./api.js";
import { settings } from "./settings.js";

const PXIMG = "https://i.pximg.net";

/* ------------------------------------------------------------ thumbnails */

// ".../img-master/img/2024/01/02/03/04/05/123_p0_square1200.jpg" -> "2024/01/02/03/04/05/123_p0"
const MASTER_RE = /\/img-master\/img\/(.+?)_(?:square|master|custom)1200\.\w+/;

function masterBase(url) {
  return url?.match(MASTER_RE)?.[1] || null;
}

/** Thumbnail URL for the current quality setting (never square-cropped) */
export function thumbUrl(illust) {
  if (!illust.base) return illust.rawThumb;
  return settings.quality === "small"
    ? `${PXIMG}/c/480x960/img-master/img/${illust.base}_master1200.jpg`
    : masterUrl(illust);
}

export function masterUrl(illust) {
  return illust.base ? `${PXIMG}/img-master/img/${illust.base}_master1200.jpg` : illust.rawThumb;
}

/* --------------------------------------------------------- normalization */

/**
 * @typedef {{ id: string, title: string, userId: string, userName: string, width: number, height: number,
 *   pageCount: number, bookmarked: boolean, bookmarkId: string|null, r18: boolean, base: string|null, rawThumb: string }} Illust
 */

/** From the common ajax thumbnail shape (follow_latest, discovery, search, user profile) */
function fromThumb(t) {
  const raw = t.urls?.["1200x1200"] || t.urls?.["540x540"] || t.url;
  return {
    id: String(t.id),
    title: t.title || "",
    userId: String(t.userId || ""),
    userName: t.userName || "",
    width: t.width || 1,
    height: t.height || 1,
    pageCount: t.pageCount || 1,
    bookmarked: !!t.bookmarkData,
    bookmarkId: t.bookmarkData?.id ? String(t.bookmarkData.id) : null,
    r18: t.xRestrict > 0,
    base: masterBase(raw),
    rawThumb: raw,
  };
}

/** From /ranking.php?format=json contents */
function fromRanking(c, r18) {
  return {
    id: String(c.illust_id),
    title: c.title || "",
    userId: String(c.user_id || ""),
    userName: c.user_name || "",
    width: c.width || 1,
    height: c.height || 1,
    pageCount: Number(c.illust_page_count) || 1,
    bookmarked: !!c.is_bookmarked,
    bookmarkId: null,
    r18,
    base: masterBase(c.url),
    rawThumb: c.url,
  };
}

const isWork = t => t && t.id && !t.isAdContainer;

/* ----------------------------------------------------------------- feeds */

function followingFeed(mode) {
  let p = 0, done = false;
  return {
    async next() {
      if (done) return null;
      p++;
      const body = await pixivFetch(`/ajax/follow_latest/illust?p=${p}&mode=${mode}&lang=en`);
      const list = (body.thumbnails?.illust || []).filter(isWork).map(fromThumb);
      if (!list.length || body.page?.isLastPage) done = true;
      return list;
    },
  };
}

function discoveryFeed(mode) {
  // Random recommendations: no cursor and no end; the grid dedupes and stops after repeated empty pages
  return {
    async next() {
      const body = await pixivFetch(`/ajax/discovery/artworks?mode=${mode}&limit=60&lang=en`);
      return (body.thumbnails?.illust || []).filter(isWork).map(fromThumb);
    },
  };
}

function rankingFeed(params) {
  let p = 0, done = false;
  return {
    async next() {
      if (done) return null;
      p++;
      const q = new URLSearchParams(params);
      q.set("format", "json");
      q.set("p", String(p));
      const json = await pixivFetch(`/ranking.php?${q}`, { raw: true });
      const r18 = params.get("mode").endsWith("_r18");
      const list = (json.contents || []).map(c => fromRanking(c, r18));
      if (!json.next || !list.length) done = true;
      return list;
    },
  };
}

function tagFeed(tag, params) {
  let p = 0, done = false;
  return {
    async next() {
      if (done) return null;
      p++;
      const q = new URLSearchParams({
        word: tag,
        order: params.get("order") || "date_d",
        mode: params.get("mode") || "all",
        p: String(p),
        s_mode: params.get("s_mode") || "s_tag",
        type: "all",
        lang: "en",
      });
      const body = await pixivFetch(`/ajax/search/artworks/${encodeURIComponent(tag)}?${q}`);
      const data = body.illustManga?.data || [];
      const list = data.filter(isWork).map(fromThumb);
      const lastPage = body.illustManga?.lastPage || 1;
      if (p >= lastPage || !data.length) done = true;
      return list;
    },
  };
}

function userFeed(userId, kind) {
  let ids = null, i = 0;
  const BATCH = 48;
  return {
    async next() {
      if (!ids) {
        const body = await pixivFetch(`/ajax/user/${userId}/profile/all?lang=en`);
        const keys = [
          ...(kind !== "manga" ? Object.keys(body.illusts || {}) : []),
          ...(kind !== "illustrations" ? Object.keys(body.manga || {}) : []),
        ];
        ids = keys.sort((a, b) => Number(b) - Number(a));
      }
      if (i >= ids.length) return null;
      const chunk = ids.slice(i, i + BATCH);
      i += BATCH;
      const q = chunk.map(id => `ids[]=${id}`).join("&");
      const body = await pixivFetch(`/ajax/user/${userId}/profile/illusts?${q}&work_category=illustManga&is_first_page=0&lang=en`);
      const works = body.works || {};
      return chunk.map(id => works[id]).filter(isWork).map(fromThumb);
    },
  };
}

/* ---------------------------------------------------------------- routes */

const LOCALE_RE = /^\/(?:en|ja|ko|zh|zh-tw)(?=\/)/;

/**
 * @typedef {{ key: string, label: string, auto: boolean, url: string, create: () => { next(): Promise<Illust[]|null> } }} Route
 * `auto` routes (following / discovery) take over the page on load.
 */

/** @returns {Route|null} */
export function matchRoute(href = location.href) {
  const url = new URL(href, location.origin);
  const path = url.pathname.replace(LOCALE_RE, "");
  const q = url.searchParams;
  let m;

  if (path === "/bookmark_new_illust.php" || path === "/bookmark_new_illust_r18.php") {
    const mode = path.includes("r18") ? "r18" : "all";
    return {
      key: `following:${mode}`,
      label: mode === "r18" ? "Following R-18" : "Following",
      auto: true,
      url: path,
      create: () => followingFeed(mode),
    };
  }

  if (path === "/discovery") {
    const mode = q.get("mode") || "all";
    return {
      key: `discovery:${mode}`,
      label: `Discovery ${modeLabel(mode)}`.trim(),
      auto: true,
      url: mode === "all" ? "/discovery" : `/discovery?mode=${mode}`,
      create: () => discoveryFeed(mode),
    };
  }

  if (path === "/ranking.php") {
    const params = new URLSearchParams();
    params.set("mode", q.get("mode") || "daily");
    for (const k of ["content", "date"]) if (q.get(k)) params.set(k, q.get(k));
    return {
      key: `ranking:${params}`,
      label: `Ranking ${params.get("mode").replace("_r18", " R-18")}${params.get("content") ? ` (${params.get("content")})` : ""}`,
      auto: false,
      url: `/ranking.php?${params}`,
      create: () => rankingFeed(params),
    };
  }

  if ((m = path.match(/^\/tags\/([^/]+)(?:\/(artworks|illustrations|manga))?\/?$/))) {
    const tag = decodeURIComponent(m[1]);
    const params = new URLSearchParams();
    for (const k of ["order", "mode", "s_mode"]) if (q.get(k)) params.set(k, q.get(k));
    return {
      key: `tag:${tag}:${params}`,
      label: `#${tag}${params.get("mode") && params.get("mode") !== "all" ? ` ${modeLabel(params.get("mode"))}` : ""}`,
      auto: false,
      url: `/tags/${encodeURIComponent(tag)}/artworks${params.size ? `?${params}` : ""}`,
      create: () => tagFeed(tag, params),
    };
  }

  if ((m = path.match(/^\/users\/(\d+)(?:\/(artworks|illustrations|manga))?\/?$/))) {
    const [, userId, kind = "artworks"] = m;
    return {
      key: `user:${userId}:${kind}`,
      label: `User ${userId}`,
      auto: false,
      url: `/users/${userId}/${kind}`,
      create: () => userFeed(userId, kind),
    };
  }

  return null;
}

function modeLabel(mode) {
  return mode === "r18" ? "R-18" : mode === "safe" ? "Safe" : "";
}

/** Fixed entries for the toolbar feed switcher */
export const FEED_SHORTCUTS = [
  { label: "Following", url: "/bookmark_new_illust.php" },
  { label: "Following R-18", url: "/bookmark_new_illust_r18.php" },
  { label: "Discovery", url: "/discovery" },
  { label: "Discovery Safe", url: "/discovery?mode=safe" },
  { label: "Discovery R-18", url: "/discovery?mode=r18" },
  { label: "Ranking daily", url: "/ranking.php?mode=daily" },
  { label: "Ranking weekly", url: "/ranking.php?mode=weekly" },
  { label: "Ranking monthly", url: "/ranking.php?mode=monthly" },
  { label: "Ranking daily R-18", url: "/ranking.php?mode=daily_r18" },
  { label: "Ranking weekly R-18", url: "/ranking.php?mode=weekly_r18" },
];
