"use strict";
(() => {
  // src/content/overlay.css
  var overlay_default = ':host {\n  all: initial;\n  position: fixed; inset: auto; margin: 0; padding: 0; border: 0;\n  width: max-content; height: max-content; max-width: none; max-height: none;\n  background: none; overflow: visible; z-index: 2147483647;\n  color-scheme: dark; cursor: default;\n}\n:host(:not(:popover-open)) { display: none; }\n.stack { display: flex; flex-direction: column; gap: .4em; width: 22em; font: 400 1em/1.4 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }\n.card {\n  position: relative; overflow: hidden; touch-action: none; user-select: none; cursor: grab;\n  padding: .6em .8em .7em; border-radius: .55em; color: #fff;\n  background: rgb(0 0 0 / var(--shade, .66));\n  -webkit-backdrop-filter: blur(9px); backdrop-filter: blur(9px);\n  box-shadow: inset 0 0 0 1px rgb(255 255 255 / .13);\n  animation: arrive .2s cubic-bezier(.2, .8, .3, 1);\n}\n.dragging .card { cursor: grabbing; }\n.card.leaving { opacity: 0; transition: opacity .25s; }\n.top { display: flex; align-items: baseline; gap: .5em; }\n.word { font-size: 1.14em; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }\n.pos { font-size: .8em; color: rgb(255 255 255 / .78); }\n.marks { display: flex; gap: .35em; margin-left: auto; align-self: center; flex: none; }\nbutton {\n  all: unset; box-sizing: border-box; cursor: pointer; white-space: nowrap; text-align: center;\n  font-size: .78em; font-weight: 600; line-height: 1; padding: .45em .65em; border-radius: .4em;\n  background: rgb(255 255 255 / .16); color: #fff; transition: background .12s;\n}\nbutton:hover { background: rgb(255 255 255 / .32); }\nbutton:active { background: rgb(255 255 255 / .42); }\nbutton:focus-visible { outline: 2px solid #ffd84a; outline-offset: 1px; }\n.saved .save { background: #ffd84a; color: #161200; }\n.keys button::after { content: " " attr(data-key); font-weight: 400; opacity: .75; }\n.keys .marks { flex-direction: column; }\n.keys .card:not(:first-child) .marks { display: none; } /* shortcuts act on the newest word */\n.def { margin: .2em 0 0; font-size: .96em; text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }\n.done { display: flex; align-items: center; justify-content: space-between; gap: .6em; font-size: .96em; }\n@keyframes arrive { from { opacity: 0; transform: translateY(-.35em); } }\n@media (prefers-reduced-motion: reduce) { .card { animation: none; } .card.leaving { transition: none; } }\n';

  // src/shared/card.ts
  var make = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });
  function fillCard(el, card) {
    el.className = card.saved ? "card saved" : "card";
    const top = make("div", "top"), marks = make("div", "marks");
    const save = make("button", "save", card.saved ? "Saved" : "Save");
    const know = make("button", "know", "Know it");
    marks.append(save, know);
    top.append(make("span", "word", card.word), make("span", "pos", card.pos), marks);
    el.replaceChildren(top, make("p", "def", card.def));
    return { save, know };
  }
  var SHADES = { light: 0.5, medium: 0.66, dark: 0.82 };
  var cardFontSize = (videoWidth, scale) => `${(Math.min(19, Math.max(13, videoWidth * 98e-4)) * scale).toFixed(2)}px`;

  // src/content/overlay.ts
  var TICK = 200;
  var MARGIN = 14;
  var Overlay = class {
    host = document.createElement("div");
    stack = document.createElement("div");
    items = [];
    timer = 0;
    hovering = false;
    dragging = false;
    video = null;
    settings;
    events;
    constructor(settings, events) {
      this.settings = settings;
      this.events = events;
      this.host.setAttribute("popover", "manual");
      this.host.setAttribute("data-minute-overlay", "");
      const root = this.host.attachShadow({ mode: "open" });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(overlay_default);
      root.adoptedStyleSheets = [sheet];
      this.stack.className = "stack";
      root.append(this.stack);
      for (const type of ["click", "dblclick", "mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "contextmenu", "wheel", "keydown", "keyup"]) {
        this.host.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      }
      this.host.addEventListener("pointerenter", () => {
        this.hovering = true;
      });
      this.host.addEventListener("pointerleave", () => {
        this.hovering = false;
      });
      this.stack.addEventListener("mousedown", (e) => e.preventDefault());
      this.stack.addEventListener("pointerdown", (e) => this.startDrag(e));
      document.addEventListener("fullscreenchange", this.raise);
      window.addEventListener("resize", this.place);
    }
    setVideo(video) {
      if (video === this.video) return;
      this.video = video;
      this.clear();
    }
    setSettings(settings) {
      this.settings = settings;
      this.place();
    }
    /** Shows words from a new line. Words already on screen just stay a little longer. */
    show(cards, line) {
      if (!this.video) return;
      const { maxCards, seconds: seconds2 } = this.settings;
      for (const card of cards.slice(0, maxCards)) {
        const same = this.items.find((i) => i.card.word === card.word && !i.done);
        if (same) {
          same.left = seconds2 * 1e3;
          continue;
        }
        const item = { card, line, el: document.createElement("div"), left: seconds2 * 1e3, done: false };
        this.render(item);
        this.items.unshift(item);
        this.stack.prepend(item.el);
      }
      while (this.items.length > maxCards) {
        const oldest = this.items.findLastIndex((i) => !i.el.matches(":hover"));
        this.remove(this.items[oldest < 0 ? this.items.length - 1 : oldest], true);
      }
      this.open();
    }
    /** The newest word on screen, for keyboard shortcuts. */
    markLatest(status) {
      const item = this.items.find((i) => !i.done);
      if (!item) return false;
      this.mark(item, status);
      return true;
    }
    get visible() {
      return this.items.length > 0;
    }
    clear() {
      for (const i of [...this.items]) this.remove(i, true);
      this.close();
    }
    destroy() {
      this.clear();
      document.removeEventListener("fullscreenchange", this.raise);
      window.removeEventListener("resize", this.place);
      this.host.remove();
    }
    render(item) {
      const { card, el } = item;
      if (item.done) {
        const row = make("div", "done");
        const undo = make("button", "undo", "Undo");
        undo.addEventListener("click", () => {
          item.done = false;
          item.left = this.settings.seconds * 1e3;
          this.events.mark(card, card.saved ? "saved" : null, item.line);
          this.render(item);
        });
        row.append(make("span", "", `You know \u201C${card.word}\u201D`), undo);
        el.className = "card";
        el.replaceChildren(row);
        return;
      }
      const { save, know } = fillCard(el, card);
      save.title = card.saved ? "Remove from my vocabulary" : "Add to my vocabulary (Alt+S)";
      know.title = "I know this word, stop showing it (Alt+K)";
      save.dataset.key = "Alt+S";
      know.dataset.key = "Alt+K";
      save.addEventListener("click", () => this.mark(item, "saved"));
      know.addEventListener("click", () => this.mark(item, "known"));
    }
    mark(item, status) {
      if (status === "saved") {
        item.card = { ...item.card, saved: !item.card.saved };
        item.left = Math.max(item.left, 2500);
        this.events.mark(item.card, item.card.saved ? "saved" : null, item.line);
      } else {
        item.done = true;
        item.left = 2500;
        this.events.mark(item.card, "known", item.line);
      }
      this.render(item);
      this.place();
    }
    remove(item, now = false) {
      const at = this.items.indexOf(item);
      if (at < 0) return;
      this.items.splice(at, 1);
      const finish = () => {
        item.el.remove();
        if (!this.items.length && !this.stack.childElementCount) this.close();
      };
      if (now) return finish();
      item.el.classList.add("leaving");
      setTimeout(finish, 260);
    }
    tick = () => {
      if (!this.hovering && !this.dragging && !this.video?.paused) {
        for (const i of [...this.items]) if ((i.left -= TICK) <= 0) this.remove(i);
      }
      this.place();
    };
    open() {
      this.settle();
      if (!this.host.matches(":popover-open")) this.host.showPopover();
      if (!this.timer) this.timer = window.setInterval(this.tick, TICK);
      this.place();
    }
    close() {
      clearInterval(this.timer);
      this.timer = 0;
      this.hovering = false;
      if (this.host.isConnected && this.host.matches(":popover-open")) this.host.hidePopover();
    }
    /**
     * In fullscreen, the browser ignores clicks on anything outside the fullscreen element,
     * so the card has to live inside it. A bare <video> cannot hold it: there the card is
     * still visible on top, and shows its keyboard shortcuts instead.
     */
    settle() {
      let full = document.fullscreenElement;
      while (full?.shadowRoot?.fullscreenElement) full = full.shadowRoot.fullscreenElement;
      const bare = full instanceof HTMLVideoElement;
      const home = !full || bare ? document.documentElement : full.shadowRoot ?? full;
      if (this.host.parentNode !== home) home.append(this.host);
      this.stack.classList.toggle("keys", bare);
    }
    /** Whatever enters the top layer last is on top, so step back in after fullscreen changes. */
    raise = () => {
      if (!this.timer) return;
      if (this.host.matches(":popover-open")) this.host.hidePopover();
      this.settle();
      this.host.showPopover();
      this.place();
    };
    area() {
      const r = this.video.getBoundingClientRect();
      const left = Math.max(0, r.left), top = Math.max(0, r.top);
      return { left, top, width: Math.min(innerWidth, r.right) - left, height: Math.min(innerHeight, r.bottom) - top };
    }
    place = () => {
      if (!this.video || !this.timer || this.dragging) return;
      const a = this.area();
      this.host.style.visibility = a.width < 200 || a.height < 110 ? "hidden" : "visible";
      this.host.style.fontSize = cardFontSize(a.width, this.settings.scale);
      this.host.style.setProperty("--shade", String(SHADES[this.settings.shade]));
      const { offsetWidth: w, offsetHeight: h } = this.host;
      const freeX = Math.max(0, a.width - w - MARGIN * 2), freeY = Math.max(0, a.height - h - MARGIN * 2);
      this.host.style.left = `${a.left + MARGIN + freeX * this.settings.x}px`;
      this.host.style.top = `${a.top + MARGIN + freeY * this.settings.y}px`;
    };
    startDrag(e) {
      if (e.button !== 0 || e.target.closest("button")) return;
      const box = this.host.getBoundingClientRect();
      const dx = e.clientX - box.left, dy = e.clientY - box.top;
      const a = this.area();
      this.dragging = true;
      this.stack.classList.add("dragging");
      this.stack.setPointerCapture(e.pointerId);
      const freeX = Math.max(1, a.width - box.width - MARGIN * 2), freeY = Math.max(1, a.height - box.height - MARGIN * 2);
      const at = (ev) => ({
        x: Math.min(1, Math.max(0, (ev.clientX - dx - a.left - MARGIN) / freeX)),
        y: Math.min(1, Math.max(0, (ev.clientY - dy - a.top - MARGIN) / freeY))
      });
      const move = (ev) => {
        const p = at(ev);
        this.settings = { ...this.settings, ...p };
        this.host.style.left = `${a.left + MARGIN + freeX * p.x}px`;
        this.host.style.top = `${a.top + MARGIN + freeY * p.y}px`;
      };
      const end = () => {
        this.stack.removeEventListener("pointermove", move);
        this.stack.removeEventListener("lostpointercapture", end);
        this.dragging = false;
        this.stack.classList.remove("dragging");
        this.events.moved(this.settings.x, this.settings.y);
      };
      this.stack.addEventListener("pointermove", move);
      this.stack.addEventListener("lostpointercapture", end);
    }
  };

  // src/content/subtitle-file.ts
  var seconds = (s) => s.trim().split(":").reduce((total, part) => total * 60 + Number(part), 0);
  function parseAss(file) {
    let columns = [];
    let events = false;
    const cues = [];
    for (const row of file.split(/\r?\n/)) {
      if (row.startsWith("[")) {
        events = /^\[events\]/i.test(row);
        continue;
      }
      if (!events) continue;
      if (row.startsWith("Format:")) {
        columns = row.slice(7).split(",").map((c) => c.trim().toLowerCase());
        continue;
      }
      if (!row.startsWith("Dialogue:") || !columns.length) continue;
      const parts = row.slice(9).split(",");
      const value = (name) => parts[columns.indexOf(name)] ?? "";
      const raw = parts.slice(columns.length - 1).join(",");
      if (/^sign|title|credit|^op\b|^ed\b/i.test(value("style").trim()) || /\\(pos|move|p[1-9]|clip)\b/.test(raw)) continue;
      const text = raw.replace(/\{[^}]*\}/g, "").replace(/\\[Nn]/g, "\n").replace(/\\h/g, " ").trim();
      const from = seconds(value("start")), to = seconds(value("end"));
      if (text && to > from) cues.push({ from, to, text });
    }
    return cues.sort((a, b) => a.from - b.from);
  }
  var textAt = (cues, time) => cues.filter((c) => c.from <= time && time < c.to).map((c) => c.text).join("\n");
  var FileFollower = class {
    cues = [];
    url = null;
    last = "";
    timer = 0;
    video = null;
    onText;
    constructor(onText) {
      this.onText = onText;
    }
    follow(video) {
      this.video = video;
      if (!this.timer) {
        window.addEventListener("message", this.hear);
        this.timer = window.setInterval(this.tick, 100);
        window.postMessage({ minute: "ask" }, location.origin);
      }
    }
    stop() {
      window.removeEventListener("message", this.hear);
      clearInterval(this.timer);
      this.timer = 0;
      this.cues = [];
      this.url = null;
      this.last = "";
    }
    hear = (e) => {
      if (e.source !== window || e.data?.minute !== "subtitles" || e.data.url === this.url) return;
      this.cues = [];
      this.url = typeof e.data.url === "string" ? e.data.url : null;
      if (this.url) void this.load(this.url);
    };
    async load(url) {
      if (!/^https:\/\/([\w-]+\.)*crunchyroll(cdn)?\.com\//.test(url)) return;
      try {
        const answer = await fetch(url, { credentials: "omit" });
        const cues = answer.ok ? parseAss(await answer.text()) : [];
        if (this.url === url) this.cues = cues;
      } catch {
      }
    }
    tick = () => {
      if (!this.video || !this.cues.length) return;
      const text = textAt(this.cues, this.video.currentTime);
      if (text === this.last) return;
      this.last = text;
      if (text) this.onText(text);
    };
  };

  // src/content/subtitles.ts
  var CONTAINERS = [
    { host: /(^|\.)youtube(-nocookie)?\.com$/, path: /^\/(watch|embed|live|shorts)/, selector: ".ytp-caption-window-container" },
    { host: /(^|\.)netflix\.com$/, selector: ".player-timedtext" },
    // Closed captions only. Crunchyroll's other subtitles are part of the picture: see subtitle-file.ts.
    { host: /(^|\.)crunchyroll\.com$/, path: /\/watch\//, selector: ".bitmovinplayer-container ul" },
    { selector: ".jw-captions, .jw-text-track-container" },
    // JW Player
    { selector: ".vjs-text-track-display" },
    // Video.js
    { selector: ".shaka-text-container" },
    // Shaka Player, also Hotstar
    { selector: ".plyr__captions" },
    // Plyr
    { selector: ".bmpui-ui-subtitle-overlay" },
    // Bitmovin
    { selector: ".art-subtitle" },
    // ArtPlayer
    { selector: ".dplayer-subtitle" },
    // DPlayer
    { selector: ".vds-captions, media-captions" },
    // Vidstack
    { selector: ".fp-captions" },
    // Flowplayer
    { selector: ".mejs__captions-layer" },
    // MediaElement.js
    { selector: ".vp-captions" },
    // Vimeo
    { selector: ".clpp-text-container, .theoplayer-texttracks" },
    // Clappr, THEOplayer
    { selector: ".atvwebplayersdk-captions-overlay" },
    // Prime Video
    { selector: ".dss-subtitle-renderer-cue-window" }
    // Disney+
  ];
  function containers() {
    const host = location.hostname;
    const site = CONTAINERS.filter((c) => c.host?.test(host));
    const use = site.length ? site.filter((c) => !c.path || c.path.test(location.pathname)) : CONTAINERS.filter((c) => !c.host);
    return use.flatMap((c) => [...document.querySelectorAll(c.selector)]);
  }
  function textOf(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? "";
    if (!(node instanceof Element) || node.getAttribute("aria-hidden") === "true" || node.tagName === "STYLE") return "";
    if (node.tagName === "BR") return "\n";
    const inner = [...node.childNodes].map(textOf).join("");
    return /^(B|I|U|EM|STRONG|C|V|RUBY)$/.test(node.tagName) ? inner : `${inner}
`;
  }
  var tidy = (s) => s.replace(/[^\S\n]+/g, " ").replace(/ ?\n[\n ]*/g, "\n").trim();
  var SubtitleReader = class {
    observers = /* @__PURE__ */ new Map();
    tracks = /* @__PURE__ */ new Map();
    recent = [];
    video = null;
    onLine;
    file = /(^|\.)crunchyroll\.com$/.test(location.hostname) ? new FileFollower((text) => this.emit(text)) : null;
    constructor(onLine) {
      this.onLine = onLine;
    }
    /** Call regularly: players add and remove their subtitle boxes while you watch. */
    refresh(video) {
      if (video !== this.video) {
        this.dropTracks();
        this.recent = [];
        this.video = video;
      }
      const found = video ? containers() : [];
      for (const [el, observer] of this.observers) {
        if (!el.isConnected || !found.includes(el)) {
          observer.disconnect();
          this.observers.delete(el);
        }
      }
      for (const el of found) {
        if (this.observers.has(el)) continue;
        const read = () => this.emit(textOf(el));
        const observer = new MutationObserver(read);
        observer.observe(el, { childList: true, subtree: true, characterData: true });
        this.observers.set(el, observer);
        read();
      }
      if (video) this.watchTracks(video);
      this.file?.follow(video);
    }
    watchTracks(video) {
      for (const track of video.textTracks) {
        if (this.tracks.has(track) || !/^(subtitles|captions)$/.test(track.kind)) continue;
        const read = () => {
          if (track.mode === "disabled" || !track.activeCues) return;
          const text = [...track.activeCues].map((c) => "text" in c ? String(c.text) : "").join("\n");
          this.emit(text.replace(/<\/?[^>]*>/g, "").replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">" })[e] ?? " "));
        };
        track.addEventListener("cuechange", read);
        this.tracks.set(track, read);
        read();
      }
    }
    emit(raw) {
      const text = tidy(raw);
      if (!text) return;
      const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
      if (this.recent.includes(key)) return;
      this.recent = [key, ...this.recent].slice(0, 3);
      this.onLine(text);
    }
    dropTracks() {
      for (const [track, read] of this.tracks) track.removeEventListener("cuechange", read);
      this.tracks.clear();
    }
    stop() {
      this.file?.stop();
      for (const o of this.observers.values()) o.disconnect();
      this.observers.clear();
      this.dropTracks();
      this.video = null;
      this.recent = [];
    }
  };

  // src/shared/types.ts
  var DEFAULTS = {
    enabled: true,
    level: 5e3,
    levelChecked: false,
    amount: "balanced",
    maxCards: 2,
    seconds: 7,
    scale: 1,
    shade: "medium",
    x: 1,
    y: 0
  };

  // src/content/main.ts
  var COOLDOWN = 4 * 6e4;
  var MIN_WIDTH = 340;
  async function start() {
    window.__minute?.();
    let stopped = false;
    const cancel = () => {
      stopped = true;
    };
    window.__minute = cancel;
    let settings = { ...DEFAULTS, ...(await chrome.storage.local.get("settings")).settings };
    if (stopped) return;
    const shown = /* @__PURE__ */ new Map();
    let video = null;
    let latest = 0;
    const send = async (message) => {
      try {
        return await chrome.runtime.sendMessage(message);
      } catch {
        if (!chrome.runtime?.id) stop();
        return void 0;
      }
    };
    const overlay = new Overlay(settings, {
      mark(card, status, line) {
        shown.set(card.word, Date.now());
        void send({ type: "mark", card, status, line, source: sourceTitle(), url: location.href.split("#")[0] });
      },
      async moved(x, y) {
        const { settings: s } = await chrome.storage.local.get("settings");
        await chrome.storage.local.set({ settings: { ...DEFAULTS, ...s, x, y } });
      }
    });
    const reader = new SubtitleReader(async (text) => {
      const id = ++latest;
      const cards = await send({ type: "line", text });
      if (!cards?.length || !settings.enabled || latest - id > 2) return;
      const now = Date.now();
      const fresh = cards.filter((c) => now - (shown.get(c.word) ?? -COOLDOWN) >= COOLDOWN).slice(0, settings.maxCards);
      if (!fresh.length) return;
      for (const c of fresh) shown.set(c.word, now);
      overlay.show(fresh, text.replace(/\s*\n\s*/g, " "));
    });
    const refresh = () => {
      if (!chrome.runtime?.id) return stop();
      if (!settings.enabled || document.hidden) return;
      video = findVideo(video);
      overlay.setVideo(video);
      reader.refresh(video);
    };
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !overlay.visible) return;
      const status = e.code === "KeyS" ? "saved" : e.code === "KeyK" ? "known" : null;
      if (status && overlay.markLatest(status)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    const onStorage = (changes) => {
      if (!changes.settings) return;
      settings = { ...DEFAULTS, ...changes.settings.newValue };
      overlay.setSettings(settings);
      if (settings.enabled) refresh();
      else {
        overlay.clear();
        reader.stop();
      }
    };
    const timer = setInterval(refresh, 700);
    window.addEventListener("keydown", onKey, true);
    chrome.storage.onChanged.addListener(onStorage);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    function stop() {
      clearInterval(timer);
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("visibilitychange", refresh);
      try {
        chrome.storage.onChanged.removeListener(onStorage);
      } catch {
      }
      reader.stop();
      overlay.destroy();
      if (window.__minute === stop) delete window.__minute;
    }
    window.__minute = stop;
  }
  function findVideo(current) {
    let best = null, bestScore = 0;
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width < MIN_WIDTH || r.height < 150) continue;
      const score = r.width * r.height * (v.paused ? 0.5 : 1) * (v === current ? 1.5 : 1);
      if (score > bestScore) {
        best = v;
        bestScore = score;
      }
    }
    return best;
  }
  function sourceTitle() {
    const netflix = document.querySelector('[data-uia="video-title"]')?.textContent;
    return (netflix || document.title.replace(/^\(\d+\)\s*/, "").replace(/ - (YouTube|JioHotstar|Watch on Crunchyroll)$/, "") || location.hostname).trim().slice(0, 160);
  }
  void start();
})();
