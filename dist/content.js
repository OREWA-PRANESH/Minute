"use strict";
(() => {
  // src/content/overlay.css
  var overlay_default = `:host {
  all: initial;
  position: fixed; inset: auto; margin: 0; padding: 0; border: 0;
  width: max-content; height: max-content; max-width: none; max-height: none;
  background: none; overflow: visible; z-index: 2147483647;
  color-scheme: dark; cursor: default;
}
:host(:not(:popover-open)) { display: none; }
.stack { display: flex; flex-direction: column; gap: .45em; width: 22.5em; font: 400 1em/1.4 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
.card {
  position: relative; touch-action: none; user-select: none; -webkit-user-select: none; cursor: grab;
  padding: .55em .6em .75em .95em; border-radius: .95em; color: #fff;
  background: linear-gradient(rgb(255 255 255 / .07), rgb(255 255 255 / 0) 60%), rgb(0 0 0 / var(--shade, .66));
  -webkit-backdrop-filter: blur(14px) saturate(1.4); backdrop-filter: blur(14px) saturate(1.4);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / .1), inset 0 1px 0 rgb(255 255 255 / .14), 0 .5em 1.6em rgb(0 0 0 / .28);
  animation: arrive .32s cubic-bezier(.2, 1.1, .3, 1);
}
.card:hover { z-index: 1; } /* so a button's name is not hidden by the next card */
.dragging .card { cursor: grabbing; }
.card.leaving { opacity: 0; transform: translateY(-.3em) scale(.98); transition: opacity .25s, transform .25s; }
.top { display: flex; align-items: center; gap: .5em; }
.word { font-size: 1.16em; font-weight: 700; line-height: 1.25; letter-spacing: -.01em; overflow-wrap: break-word; max-width: 11em; }
.long { font-size: 1em; max-width: 12.8em; }
.pos { font-size: .78em; color: rgb(255 255 255 / .72); padding-top: .2em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.marks { display: flex; gap: .3em; margin-left: auto; flex: none; }
button {
  all: unset; box-sizing: border-box; position: relative; flex: none; cursor: pointer;
  display: grid; grid-auto-flow: column; place-items: center; width: 1.95em; height: 1.95em; border-radius: 99em;
  background: rgb(255 255 255 / .13); color: #fff; transition: background .15s, color .15s, transform .15s;
}
button:has(kbd:not([hidden])) { width: auto; gap: .36em; padding: 0 .42em 0 .52em; }
kbd { all: unset; display: grid; place-items: center; min-width: 1.62em; height: 1.62em; border-radius: .42em; background: rgb(255 255 255 / .2); font-size: .74em; font-weight: 700; line-height: 1; }
kbd[hidden] { display: none; }
button:hover kbd { background: rgb(0 0 0 / .13); }
svg { display: block; width: 1.12em; height: 1.12em; fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
button:hover { background: #fff; color: #111; }
button:active { transform: scale(.88); }
button:focus-visible { outline: 2px solid #ffd84a; outline-offset: 2px; }
.saved .save { background: #ffd84a; color: #161200; }
.saved .save svg { fill: currentColor; animation: pop .35s cubic-bezier(.2, 1.6, .4, 1); }
button::after {
  content: attr(data-tip); position: absolute; top: calc(100% + .55em); right: 0; pointer-events: none;
  padding: .4em .75em; border-radius: 99em; background: #fff; color: #111; font-size: .8em; font-weight: 600; line-height: 1.2; white-space: nowrap;
  opacity: 0; transform: translateY(-.25em); transition: opacity .12s, transform .12s;
}
button:hover::after, button:focus-visible::after { opacity: 1; transform: none; }
.dragging button::after { opacity: 0; }
/* Where the card cannot be clicked, show only what a key can press. */
.keys button:has(kbd[hidden]) { display: none; }
/* The practice card in the guide points at the button to press. */
[data-hint=save] .save, [data-hint=know] .know, [data-hint=undo] .undo { animation: hint 1.4s infinite; }
.def { margin: .3em .35em 0 0; font-size: .97em; line-height: 1.42; text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.card:has(.report) .def { margin-right: 1.7em; }
.report { position: absolute; right: .5em; bottom: .5em; width: 1.7em; height: 1.7em; background: none; opacity: .5; }
.report svg { width: .95em; height: .95em; }
.card:hover .report, .report:focus-visible, .report[aria-pressed=true] { opacity: 1; }
.report[aria-pressed=true]:not(:hover) { color: #ffd84a; }
.report[aria-pressed=true] svg { fill: currentColor; }
.keys .report { display: none; }
.done { display: flex; align-items: center; justify-content: space-between; gap: .6em; font-size: .97em; margin-bottom: -.2em; }
@keyframes arrive { from { opacity: 0; transform: translateY(-.6em) scale(.96); } }
@keyframes pop { from { transform: scale(.4); } }
@keyframes hint { 0% { box-shadow: 0 0 0 0 rgb(255 216 74 / .9); } 80%, 100% { box-shadow: 0 0 0 .85em rgb(255 216 74 / 0); } }
@media (prefers-reduced-motion: reduce) {
  .card, .saved .save svg { animation: none; } .card.leaving, button, button::after { transition: none; }
  [data-hint=save] .save, [data-hint=know] .know, [data-hint=undo] .undo { animation: none; box-shadow: 0 0 0 .2em #ffd84a; }
}
`;

  // src/shared/card.ts
  var make = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });
  var ICONS = {
    save: "M7 4.5h10v15l-5-3.8-5 3.8z",
    know: "M5 12.6l4.6 4.6L19 7.4",
    undo: "M9 5.5 4.5 10 9 14.5M4.5 10h10a4.7 4.7 0 0 1 0 9.4H11",
    back: "M14.5 5.5 8 12l6.5 6.5",
    forward: "M9.5 5.5 16 12l-6.5 6.5",
    remove: "M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v4.8M13.5 11v4.8",
    close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
    report: "M6.5 20.5V4.5M6.5 5h11l-2.6 4 2.6 4h-11",
    move: "M12 3v18M3 12h18M9.4 5.6 12 3l2.6 2.6M9.4 18.4 12 21l2.6-2.6M5.6 9.4 3 12l2.6 2.6M18.4 9.4 21 12l-2.6 2.6"
  };
  var KEYS = { save: "B", know: "V", undo: "Z", close: "X" };
  function keyFor(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return null;
    if (e.altKey) return e.code === "KeyS" ? "save" : e.code === "KeyK" ? "know" : null;
    const at = e.composedPath()[0];
    if (at instanceof HTMLElement && (at.isContentEditable || at.matches("textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit])"))) return null;
    const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.code.replace("Key", "");
    return Object.keys(KEYS).find((b) => KEYS[b] === letter) ?? null;
  }
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }
  function iconButton(name, label, key = "") {
    const button = make("button", name);
    button.append(icon(name));
    button.setAttribute("aria-label", label);
    button.dataset.tip = label;
    if (key) {
      button.append(make("kbd", "", key));
      button.setAttribute("aria-keyshortcuts", key);
    }
    return button;
  }
  function fillCard(el, card, changed = false) {
    el.className = card.saved ? "card saved" : "card";
    const top = make("div", "top"), marks = make("div", "marks");
    const save = iconButton("save", card.saved ? "Saved" : "Save", card.saved ? "" : KEYS.save);
    const other = changed ? iconButton("undo", "Undo", KEYS.undo) : iconButton("know", "I know it", KEYS.know);
    save.setAttribute("aria-pressed", String(card.saved));
    marks.append(save, other);
    top.append(make("span", card.word.length > 14 ? "word long" : "word", card.word), make("span", "pos", card.pos), marks);
    el.replaceChildren(top, make("p", "def", card.def));
    return { save, other };
  }
  function addFlag(el, reported) {
    const flag = iconButton("report", reported ? "Reported. Send it from the MeanIt menu" : "Wrong meaning?");
    flag.setAttribute("aria-pressed", String(reported));
    el.append(flag);
    return flag;
  }
  function fillKnown(el, word) {
    el.className = "card";
    const row = make("div", "done");
    const undo = iconButton("undo", "Undo", KEYS.undo);
    row.append(make("span", "", `You know \u201C${word}\u201D`), undo);
    el.replaceChildren(row);
    return undo;
  }
  var SHADES = { light: 0.5, medium: 0.66, dark: 0.82 };
  var cardFontSize = (videoWidth, scale) => `${(Math.min(19, Math.max(13, videoWidth * 98e-4)) * scale).toFixed(2)}px`;

  // src/content/overlay.ts
  var TICK = 200;
  var TIME_TO_UNDO = 4e3;
  var MARGIN = 14;
  var Overlay = class {
    host = document.createElement("div");
    stack = document.createElement("div");
    items = [];
    timer = 0;
    hovering = false;
    dragging = false;
    presses = 0;
    video = null;
    settings;
    events;
    constructor(settings, events) {
      this.settings = settings;
      this.events = events;
      this.host.setAttribute("popover", "manual");
      this.host.setAttribute("data-meanit-overlay", "");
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
        const item = { card, line, el: document.createElement("div"), left: seconds2 * 1e3, done: false, was: card.saved, changed: 0, reported: false };
        this.render(item);
        this.items.unshift(item);
        this.stack.prepend(item.el);
      }
      while (this.items.length > maxCards) {
        const oldest = this.items.findLastIndex((i) => !i.el.matches(":hover"));
        this.remove(this.items[oldest < 0 ? this.items.length - 1 : oldest], true);
      }
      this.showKeys();
      this.open();
    }
    /** Some players write a line word by word: keep the whole of it. */
    extend(line) {
      for (const i of this.items) {
        if (line === i.line || !line.startsWith(i.line)) continue;
        i.line = line;
        if (i.changed) this.events.longer?.(i.card.word, line);
        if (i.reported) this.events.report?.(i.card, line, true);
      }
    }
    /** Presses a button by its key, or closes all the cards. False when there is nothing on screen to press. */
    press(name) {
      if (!this.visible || this.host.style.visibility === "hidden") return false;
      if (name === "close") {
        for (const i of [...this.items]) this.remove(i);
        return true;
      }
      const button = this.target(name);
      button?.click();
      return !!button;
    }
    /** The button a key acts on: the newest word that still has it, or for Undo the latest change. */
    target(name) {
      const items = name === "undo" ? [...this.items].sort((a, b) => b.changed - a.changed) : this.items;
      return items.map((i) => i.el.querySelector(`.${name}`)).find((b) => b?.querySelector("kbd")) ?? void 0;
    }
    /** Each key is shown only on the button it acts on. */
    showKeys() {
      for (const { el } of this.items) for (const key of el.querySelectorAll("kbd")) key.hidden = key.parentElement !== this.target(key.parentElement.className);
    }
    /** Makes one button pulse, for the guide. */
    hint(button) {
      if (button) this.stack.dataset.hint = button;
      else delete this.stack.dataset.hint;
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
      const { card, el, was } = item;
      let undo = null;
      if (item.done) undo = fillKnown(el, card.word);
      else {
        const changed = card.saved !== was;
        const { save, other } = fillCard(el, card, changed);
        save.addEventListener("click", () => this.change(item, !card.saved));
        if (changed) undo = other;
        else other.addEventListener("click", () => this.change(item, card.saved, true));
        if (this.events.report) addFlag(el, item.reported).addEventListener("click", () => this.report(item));
      }
      undo?.addEventListener("click", () => this.change(item, item.done ? card.saved : was));
    }
    change(item, saved, done = false) {
      const back = item.done && !done;
      item.card = { ...item.card, saved };
      item.done = done;
      item.changed = ++this.presses;
      item.left = done ? TIME_TO_UNDO : Math.max(item.left, back ? this.settings.seconds * 1e3 : TIME_TO_UNDO);
      this.events.mark(item.card, done ? "known" : saved ? "saved" : null, item.line, !done && saved === item.was);
      this.render(item);
      this.showKeys();
      this.place();
    }
    report(item) {
      item.reported = !item.reported;
      item.left = Math.max(item.left, TIME_TO_UNDO);
      this.events.report?.(item.card, item.line, item.reported);
      this.render(item);
      this.showKeys();
    }
    remove(item, now = false) {
      const at = this.items.indexOf(item);
      if (at < 0) return;
      this.items.splice(at, 1);
      this.showKeys();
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
     * still visible on top, and shows only what a key can press.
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
        window.postMessage({ meanit: "ask" }, location.origin);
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
      if (e.source !== window || e.data?.meanit !== "subtitles" || e.data.url === this.url) return;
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

  // src/shared/report.ts
  var reportKey = (word, def) => `r:${word}|${def}`;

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
    window.__meanit?.();
    let stopped = false;
    const cancel = () => {
      stopped = true;
    };
    window.__meanit = cancel;
    let settings = { ...DEFAULTS, ...(await chrome.storage.local.get("settings")).settings };
    if (stopped) return;
    const shown = /* @__PURE__ */ new Map();
    let video = null;
    let latest = 0, current = "";
    const before = /* @__PURE__ */ new Map();
    let marks = Promise.resolve();
    const send = async (message) => {
      try {
        return await chrome.runtime.sendMessage(message);
      } catch {
        if (!chrome.runtime?.id) stop();
        return void 0;
      }
    };
    const overlay = new Overlay(settings, {
      mark(card, status, line, back) {
        shown.set(card.word, Date.now());
        const source = sourceTitle(), url = location.href.split("#")[0];
        marks = marks.then(async () => {
          const record = back ? before.get(card.word) : void 0;
          if (record !== void 0) await send({ type: "restore", word: card.word, record });
          else before.set(card.word, await send({ type: "mark", card, status, line, source, url }));
        });
      },
      longer(word, line) {
        marks = marks.then(() => send({ type: "longer", word, line }));
      },
      report({ word, pos, def }, line, on) {
        const key = reportKey(word, def), report = { word, pos, def, line, at: Date.now() };
        marks = marks.then(() => on ? chrome.storage.local.set({ [key]: report }) : chrome.storage.local.remove(key)).catch(() => {
          if (!chrome.runtime?.id) stop();
        });
      },
      async moved(x, y) {
        const { settings: s } = await chrome.storage.local.get("settings");
        await chrome.storage.local.set({ settings: { ...DEFAULTS, ...s, x, y } });
      }
    });
    const reader = new SubtitleReader(async (text) => {
      const id = ++latest, line = text.replace(/\s*\n\s*/g, " ");
      current = line;
      overlay.extend(line);
      const cards = await send({ type: "line", text });
      if (!cards?.length || !settings.enabled || latest - id > 2) return;
      const now = Date.now();
      const fresh = cards.filter((c) => now - (shown.get(c.word) ?? -COOLDOWN) >= COOLDOWN).slice(0, settings.maxCards);
      if (!fresh.length) return;
      for (const c of fresh) shown.set(c.word, now);
      overlay.show(fresh, current.startsWith(line) ? current : line);
    });
    const refresh = () => {
      if (!chrome.runtime?.id) return stop();
      if (!settings.enabled || document.hidden) return;
      video = findVideo(video);
      overlay.setVideo(video);
      reader.refresh(video);
    };
    const onKey = (e) => {
      const key = overlay.visible ? keyFor(e) : null;
      if (key && overlay.press(key)) {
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
      if (window.__meanit === stop) delete window.__meanit;
    }
    window.__meanit = stop;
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
