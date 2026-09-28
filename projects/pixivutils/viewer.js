// Fullscreen viewer: pages of a work, moving across works in the feed

import { getPages } from "./api.js";
import { masterUrl } from "./feeds.js";
import { ICONS, toast } from "./ui.js";
import { parseHTML } from "./utils.js";

export class Viewer {
  /** @param {import("./grid.js").Grid} grid */
  constructor(grid) {
    this.grid = grid;
    this.isOpen = false;
    this.index = -1;
    this.page = 0;
    this.pages = null;
    this.original = false;
    this.fitWidth = false;
    this._token = 0;
    this._preloads = [];
    this._wheelAt = 0;

    this.el = parseHTML(`
      <div class="pu--viewer" hidden>
        <div class="pu--viewer-stage">
          <img class="pu--viewer-img" alt="">
        </div>
        <span class="pu--spinner pu--viewer-spinner"></span>
        <button type="button" class="pu--viewer-nav prev" aria-label="Previous">${ICONS.back}</button>
        <button type="button" class="pu--viewer-nav next" aria-label="Next">${ICONS.back}</button>
        <div class="pu--viewer-bar">
          <span class="pu--viewer-counter"></span>
          <div class="pu--viewer-meta">
            <a class="pu--viewer-title" target="_blank" rel="noopener"></a>
            <a class="pu--viewer-user" target="_blank" rel="noopener"></a>
          </div>
          <span class="pu--spacer"></span>
          <button type="button" class="pu--btn pu-heart" title="Bookmark (B)" aria-label="Bookmark">${ICONS.heart}</button>
          <button type="button" class="pu--btn pu-orig" title="Original quality (O)">Original</button>
          <button type="button" class="pu--btn pu-fit" title="Fit width (F)">Fit width</button>
          <a class="pu--btn pu-open" target="_blank" rel="noopener" title="Open on pixiv (P)">${ICONS.external}</a>
          <button type="button" class="pu--btn pu-close" title="Close (Esc)" aria-label="Close">${ICONS.close}</button>
        </div>
      </div>
    `);

    const $ = sel => this.el.querySelector(sel);
    this.stage = $(".pu--viewer-stage");
    this.img = $(".pu--viewer-img");
    this.counter = $(".pu--viewer-counter");
    this.title = $(".pu--viewer-title");
    this.user = $(".pu--viewer-user");
    this.heart = $(".pu-heart");
    this.origBtn = $(".pu-orig");
    this.fitBtn = $(".pu-fit");
    this.openLink = $(".pu-open");

    this.img.addEventListener("load", () => this.el.classList.remove("loading"));
    this.img.addEventListener("error", () => {
      this.el.classList.remove("loading");
      if (this.img.getAttribute("src")) toast("Image failed to load", "error");
    });

    $(".prev").addEventListener("click", () => this.step(-1));
    $(".next").addEventListener("click", () => this.step(1));
    $(".pu-close").addEventListener("click", () => this.close());
    this.heart.addEventListener("click", () => this.bookmark());
    this.origBtn.addEventListener("click", () => this.toggleOriginal());
    this.fitBtn.addEventListener("click", () => this.toggleFit());
    // Backdrop click closes; clicks on the image itself do nothing
    this.stage.addEventListener("click", e => {
      if (e.target === this.stage) this.close();
    });
    this.el.addEventListener("wheel", e => this._onWheel(e), { passive: false });
  }

  get illust() {
    return this.grid.items[this.index];
  }

  /* ------------------------------------------------------------ open/close */

  open(index, page = 0) {
    if (index < 0) return;
    this.isOpen = true;
    this.el.hidden = false;
    this.show(index, page);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.hidden = true;
    this._token++;
    this.img.removeAttribute("src");
    this._preloads = [];
    const illust = this.illust;
    if (illust) {
      const card = this.grid.cardFor(illust);
      if (card) this.grid.select(card);
    }
  }

  /* ------------------------------------------------------------ navigation */

  /** Shows a work; page -1 means its last page */
  async show(index, page) {
    const illust = this.grid.items[index];
    if (!illust) return;
    const token = ++this._token;
    const workChanged = index !== this.index;
    this.index = index;
    if (workChanged) {
      this.pages = null;
      this.stage.scrollTop = 0;
    }
    this._renderMeta();

    // Near the end of what's loaded: ask the feed for more
    if (this.grid.items.length - index < 6) this.grid.loadMore();

    // Page 0 in normal quality can show before the pages request returns
    if (!this.pages && page === 0 && !this.original) {
      this.page = 0;
      this._setSrc(masterUrl(illust));
      this._renderCounter();
    }

    try {
      this.pages ??= await getPages(illust.id);
    } catch (e) {
      if (token === this._token) toast(`Could not load pages: ${e.message}`, "error");
      return;
    }
    if (token !== this._token) return;

    const n = this.pages.length;
    this.page = page < 0 ? n - 1 : Math.min(page, n - 1);
    const pg = this.pages[this.page];
    this._setSrc(this.original ? pg.original : pg.regular);
    this._renderCounter();
    this._preload();
  }

  step(dir) {
    if (!this.isOpen) return;
    const n = this.pages?.length ?? this.illust?.pageCount ?? 1;
    const next = this.page + dir;
    if (next >= 0 && next < n) this.show(this.index, next);
    else this.work(dir, dir < 0 ? -1 : 0);
  }

  work(dir, page = 0) {
    const i = this.index + dir;
    if (i < 0) return;
    if (i >= this.grid.items.length) {
      this.grid.loadMore();
      toast(this.grid.done ? "End of feed" : "Loading more...");
      return;
    }
    this.show(i, page);
  }

  firstLast(last) {
    const n = this.pages?.length ?? 1;
    this.show(this.index, last ? n - 1 : 0);
  }

  /* --------------------------------------------------------------- actions */

  bookmark() {
    const illust = this.illust;
    if (illust) this.grid.bookmark(illust);
  }

  toggleOriginal() {
    this.original = !this.original;
    this.origBtn.classList.toggle("on", this.original);
    this.show(this.index, this.page);
  }

  toggleFit() {
    this.fitWidth = !this.fitWidth;
    this.el.classList.toggle("fit-width", this.fitWidth);
    this.fitBtn.classList.toggle("on", this.fitWidth);
    this.stage.scrollTop = 0;
  }

  openOnPixiv() {
    const illust = this.illust;
    if (illust) window.open(`/en/artworks/${illust.id}`, "_blank", "noopener");
  }

  /** @returns {boolean} whether the key was handled */
  handleKey(e) {
    switch (e.key) {
      case "Escape": this.close(); return true;
      case "ArrowLeft": case "a": case "A": this.step(-1); return true;
      case "ArrowRight": case "d": case "D": this.step(1); return true;
      case "ArrowUp": case "w": case "W":
        if (this.fitWidth && this.stage.scrollTop > 0 && e.key === "ArrowUp") return false;
        this.work(-1); return true;
      case "ArrowDown": case "s": case "S":
        if (this.fitWidth && e.key === "ArrowDown" && this.stage.scrollTop + this.stage.clientHeight < this.stage.scrollHeight - 2) return false;
        this.work(1); return true;
      case "Home": this.firstLast(false); return true;
      case "End": this.firstLast(true); return true;
      case "b": case "B": this.bookmark(); return true;
      case "o": case "O": this.toggleOriginal(); return true;
      case "f": case "F": this.toggleFit(); return true;
      case "p": case "P": this.openOnPixiv(); return true;
      case " ": this.step(e.shiftKey ? -1 : 1); return true;
    }
    return false;
  }

  _onWheel(e) {
    // In fit-width mode the wheel scrolls the page; paging happens past the edges
    if (this.fitWidth) {
      const s = this.stage;
      const atTop = s.scrollTop <= 0, atBottom = s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
      if (!(e.deltaY > 0 ? atBottom : atTop)) return;
    }
    e.preventDefault();
    const now = performance.now();
    if (now - this._wheelAt < 220 || Math.abs(e.deltaY) < 4) return;
    this._wheelAt = now;
    this.step(e.deltaY > 0 ? 1 : -1);
  }

  /* ---------------------------------------------------------------- render */

  _setSrc(src) {
    if (this.img.getAttribute("src") === src) return;
    this.el.classList.add("loading");
    this.img.src = src;
  }

  _renderMeta() {
    const illust = this.illust;
    this.title.textContent = illust.title || "(untitled)";
    this.title.href = `/en/artworks/${illust.id}`;
    this.user.textContent = illust.userName;
    this.user.href = `/en/users/${illust.userId}/artworks`;
    this.openLink.href = `/en/artworks/${illust.id}`;
    this.heart.dataset.id = illust.id;
    this.heart.classList.toggle("bookmarked", illust.bookmarked);
    this.heart.classList.toggle("busy", !!illust._busy);
    this.heart.setAttribute("aria-pressed", String(illust.bookmarked));
  }

  _renderCounter() {
    const n = this.pages?.length ?? this.illust.pageCount;
    this.counter.textContent = `${this.page + 1} / ${n}  -  work ${this.index + 1} of ${this.grid.items.length}`;
  }

  _preload() {
    const key = this.original ? "original" : "regular";
    const urls = [];
    if (this.pages[this.page + 1]) urls.push(this.pages[this.page + 1][key]);
    if (this.pages[this.page - 1]) urls.push(this.pages[this.page - 1][key]);
    this._preloads = urls.map(src => Object.assign(new Image(), { src }));

    // First page of the next work
    const nextWork = this.grid.items[this.index + 1];
    if (this.page >= this.pages.length - 2 && nextWork) {
      if (this.original) {
        getPages(nextWork.id).then(p => this._preloads.push(Object.assign(new Image(), { src: p[0].original }))).catch(() => { });
      } else {
        this._preloads.push(Object.assign(new Image(), { src: masterUrl(nextWork) }));
      }
    }
  }
}
