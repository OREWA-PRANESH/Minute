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
  function fillCard(el2, card, changed = false) {
    el2.className = card.saved ? "card saved" : "card";
    const top = make("div", "top"), marks = make("div", "marks");
    const save = iconButton("save", card.saved ? "Saved" : "Save", card.saved ? "" : KEYS.save);
    const other = changed ? iconButton("undo", "Undo", KEYS.undo) : iconButton("know", "I know it", KEYS.know);
    save.setAttribute("aria-pressed", String(card.saved));
    marks.append(save, other);
    top.append(make("span", card.word.length > 14 ? "word long" : "word", card.word), make("span", "pos", card.pos), marks);
    el2.replaceChildren(top, make("p", "def", card.def));
    return { save, other };
  }
  function addFlag(el2, reported) {
    const flag = iconButton("report", reported ? "Reported. Send it from the MeanIt menu" : "Wrong meaning?");
    flag.setAttribute("aria-pressed", String(reported));
    el2.append(flag);
    return flag;
  }
  function fillKnown(el2, word) {
    el2.className = "card";
    const row = make("div", "done");
    const undo = iconButton("undo", "Undo", KEYS.undo);
    row.append(make("span", "", `You know \u201C${word}\u201D`), undo);
    el2.replaceChildren(row);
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
      const { maxCards, seconds } = this.settings;
      for (const card of cards.slice(0, maxCards)) {
        const same = this.items.find((i) => i.card.word === card.word && !i.done);
        if (same) {
          same.left = seconds * 1e3;
          continue;
        }
        const item = { card, line, el: document.createElement("div"), left: seconds * 1e3, done: false, was: card.saved, changed: 0, reported: false };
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
      for (const { el: el2 } of this.items) for (const key of el2.querySelectorAll("kbd")) key.hidden = key.parentElement !== this.target(key.parentElement.className);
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
      const { card, el: el2, was } = item;
      let undo = null;
      if (item.done) undo = fillKnown(el2, card.word);
      else {
        const changed = card.saved !== was;
        const { save, other } = fillCard(el2, card, changed);
        save.addEventListener("click", () => this.change(item, !card.saved));
        if (changed) undo = other;
        else other.addEventListener("click", () => this.change(item, card.saved, true));
        if (this.events.report) addFlag(el2, item.reported).addEventListener("click", () => this.report(item));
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
      const finish2 = () => {
        item.el.remove();
        if (!this.items.length && !this.stack.childElementCount) this.close();
      };
      if (now) return finish2();
      item.el.classList.add("leaving");
      setTimeout(finish2, 260);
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

  // src/engine/level.ts
  var MIN_LEVEL = 800;
  var MAX_LEVEL = 32e3;
  var clamp = (n) => Math.round(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n)));
  var STEPS = 90;
  var GRID = Array.from({ length: STEPS }, (_, i) => Math.log(MIN_LEVEL) + i * Math.log(MAX_LEVEL / MIN_LEVEL) / (STEPS - 1));
  var chance = (logRank, logLevel) => 0.04 + 0.92 / (1 + Math.exp((logRank - logLevel) / 0.4));
  function estimate(answers2) {
    const weights = GRID.map((g) => {
      let logP = -0.5 * ((g - Math.log(5500)) / 1.1) ** 2;
      for (const a of answers2) {
        const p = chance(Math.log(a.rank), g);
        logP += Math.log(a.known ? p : 1 - p);
      }
      return logP;
    });
    const top = Math.max(...weights);
    let sum = 0, total = 0;
    weights.forEach((w, i) => {
      const p = Math.exp(w - top);
      sum += p * GRID[i];
      total += p;
    });
    return clamp(Math.exp(sum / total));
  }
  function nextWord(bank2, used2, answers2, random = Math.random) {
    const target = Math.log(estimate(answers2)) + (random() - 0.5) * 1.1;
    const left = bank2.filter(([w]) => !used2.has(w)).sort((a, b) => Math.abs(Math.log(a[1]) - target) - Math.abs(Math.log(b[1]) - target));
    return left[Math.floor(random() * Math.min(4, left.length))];
  }
  var DECOYS = ["plindle", "morvish", "trunting", "cabrost", "velquid", "snarrow", "dreskin", "oblimate"];
  var applyDecoys = (level, claimed2) => clamp(level * 0.85 ** claimed2);
  function levelName(level) {
    if (level < 2500) return "Beginner";
    if (level < 5e3) return "Intermediate";
    if (level < 9e3) return "Upper intermediate";
    if (level < 16e3) return "Advanced";
    return "Near native";
  }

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

  // src/pages/common.ts
  var $ = (id) => document.getElementById(id);
  async function getSettings() {
    return { ...DEFAULTS, ...(await chrome.storage.local.get("settings")).settings };
  }
  var saving = Promise.resolve();
  function saveSettings(change) {
    saving = saving.catch(() => {
    }).then(async () => chrome.storage.local.set({ settings: { ...await getSettings(), ...change } }));
    return saving;
  }
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  var ALL_SITES = { origins: ["*://*/*"] };
  var roundLevel = (n) => (Math.round(n / 100) * 100).toLocaleString("en");
  async function bindSites(input) {
    input.checked = await chrome.permissions.contains(ALL_SITES);
    input.onchange = async () => {
      try {
        await (input.checked ? chrome.permissions.request(ALL_SITES) : chrome.permissions.remove(ALL_SITES));
      } catch {
      }
      input.checked = await chrome.permissions.contains(ALL_SITES);
    };
  }
  var ExampleCard = class {
    host = document.createElement("div");
    stack = document.createElement("div");
    /** live: the buttons react as they do over a video. Otherwise it is only a picture of the card. */
    constructor(live = false) {
      const root = this.host.attachShadow({ mode: "open" });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(overlay_default.replace("(prefers-reduced-motion: reduce)", "not all"));
      root.adoptedStyleSheets = [sheet];
      this.stack.className = "stack";
      root.append(this.stack);
      Object.assign(this.host.style, { display: "block", position: "static", pointerEvents: live ? "" : "none" });
      this.host.inert = !live;
    }
    show(cards, look, fontSize = 14) {
      this.host.style.setProperty("--shade", String(SHADES[look.shade]));
      this.host.style.fontSize = `${fontSize * look.scale}px`;
      this.stack.replaceChildren(...cards.map((card) => {
        const el2 = document.createElement("div");
        this.fill(el2, card);
        return el2;
      }));
      for (const key of this.stack.querySelectorAll(".card:not(:first-child) kbd")) key.hidden = true;
    }
    /** Shows the first word just after it was saved. */
    saved(card) {
      this.fill(this.stack.firstElementChild, { ...card, saved: true }, false);
    }
    /** Shows that the first word was marked as known. */
    known(card, el2 = this.stack.firstElementChild) {
      fillKnown(el2, card.word).onclick = () => this.fill(el2, card);
    }
    button(name) {
      return this.stack.querySelector(`.${name}`);
    }
    fill(el2, card, was = card.saved) {
      const changed = card.saved !== was;
      const { save, other } = fillCard(el2, card, changed);
      save.onclick = () => this.fill(el2, { ...card, saved: !card.saved }, was);
      other.onclick = changed ? () => this.fill(el2, { ...card, saved: was }) : () => this.known(card, el2);
    }
  };

  // src/pages/scene.ts
  var seeded = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  var SUNSET = { seed: 41, sky: ["#0b1030", "#2a2360", "#7a3a78", "#d9656a", "#ffb067"], disc: "#ffe3a8", glow: "255 200 130", discAt: [0.6, 10], haze: "214 104 122", rows: ["#6b3566", "#352048", "#141326"] };
  function drawScene(canvas, horizon = 0.72, look = SUNSET) {
    const ctx = canvas.getContext("2d");
    let windows = [];
    const paintWindow = (w) => {
      ctx.fillStyle = w.on ? w.color : "#10131f";
      ctx.fillRect(w.x, w.y, w.w, w.h);
    };
    const draw = () => {
      const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio);
      if (!width || !height) return;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.scale(ratio, ratio);
      const random = seeded(look.seed);
      const base = height * horizon, unit = Math.max(height, 260) / 100;
      const sky = ctx.createLinearGradient(0, 0, 0, base);
      look.sky.forEach((color, i) => sky.addColorStop([0, 0.4, 0.68, 0.86, 1][i], color));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < width / 11; i++) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.15 + random() * 0.55})`;
        const s = random() < 0.12 ? 2 : 1;
        ctx.fillRect(random() * width, random() * base * 0.5, s, s);
      }
      const sunX = width * look.discAt[0], sunY = base - unit * look.discAt[1], sunR = unit * 9;
      const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, unit * 52);
      glow.addColorStop(0, `rgb(${look.glow} / .75)`);
      glow.addColorStop(1, `rgb(${look.glow} / 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, base);
      ctx.fillStyle = look.disc;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, 7);
      ctx.fill();
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgb(74 38 92 / ${0.2 + random() * 0.3})`;
        ctx.beginPath();
        ctx.ellipse(random() * width, base * (0.55 + random() * 0.32), unit * (14 + random() * 34), unit * (0.4 + random() * 0.9), 0, 0, 7);
        ctx.fill();
      }
      windows = [];
      const rows = [[look.rows[0], 10, 26, 0], [look.rows[1], 14, 36, 0.1], [look.rows[2], 9, 30, 0.36]];
      rows.forEach(([color, low, high, lit], row) => {
        const foot = base + unit * row * 5;
        let x = -unit * 4;
        while (x < width) {
          const w = unit * (7 + random() * 12), h = unit * (low + random() ** 1.6 * (high - low));
          ctx.fillStyle = color;
          ctx.fillRect(x, foot - h, w + 1, height);
          const roof = random();
          if (roof < 0.3) ctx.fillRect(x + w * 0.45, foot - h - unit * 5, unit * 0.4, unit * 5);
          else if (roof < 0.55) ctx.fillRect(x + w * 0.2, foot - h - unit * 2, w * 0.35, unit * 2);
          if (lit) for (let wy = foot - h + unit * 2; wy < height - unit * 2; wy += unit * 2.7) for (let wx = x + unit * 1.2; wx < x + w - unit * 1.8; wx += unit * 2.2) {
            const on = random() < lit;
            if (!on && row < 2) continue;
            const win = { x: wx, y: wy, w: unit * 1.05, h: unit * 1.45, on, color: ["#ffd84a", "#ffbe63", "#fff0b8", "#8fd0e8"][Math.floor(random() ** 1.5 * 4)] };
            if (row === 2) windows.push(win);
            paintWindow(win);
          }
          x += w + (random() < 0.3 ? unit * 1.5 : 0);
        }
        const haze = ctx.createLinearGradient(0, foot - unit * 14, 0, foot + unit * 6);
        haze.addColorStop(0, `rgb(${look.haze} / 0)`);
        haze.addColorStop(1, `rgb(${look.haze} / ${[0.34, 0.16, 0][row]})`);
        ctx.fillStyle = haze;
        ctx.fillRect(0, foot - unit * 14, width, unit * 20);
      });
    };
    new ResizeObserver(draw).observe(canvas);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => {
      const w = windows[Math.floor(Math.random() * windows.length)];
      if (w && !document.hidden) {
        w.on = !w.on;
        paintWindow(w);
      }
    }, 700);
    return (next) => {
      look = next;
      draw();
    };
  }

  // src/pages/welcome.ts
  var REAL = 22;
  var FAKE = 3;
  var TOTAL = REAL + FAKE;
  var LEVELS = [
    ["Beginner", "I follow simple, slow English", 1800],
    ["Intermediate", "I follow most everyday talk", 3800],
    ["Upper intermediate", "I watch series, with some gaps", 7e3],
    ["Advanced", "Only unusual words stop me", 12e3],
    ["Near native", "Only very rare words stop me", 22e3]
  ];
  var show = (id) => {
    document.body.dataset.step = id;
    for (const s of document.querySelectorAll("section")) s.hidden = s.id !== id;
    scrollTo(0, 0);
  };
  var bank = [];
  var answers = [];
  var used = /* @__PURE__ */ new Set();
  var claimed = 0;
  var asked = 0;
  var current = null;
  var fakeAt = /* @__PURE__ */ new Set();
  var fakes = [];
  async function begin() {
    if (!bank.length) bank = (await (await fetch(chrome.runtime.getURL("data/meta.json"))).json()).quiz;
    answers = [];
    used = /* @__PURE__ */ new Set();
    claimed = 0;
    asked = 0;
    fakes = [...DECOYS].sort(() => Math.random() - 0.5);
    fakeAt = new Set([6, 13, 20].map((n) => n + Math.floor(Math.random() * 4)));
    show("quiz");
    ask();
  }
  function ask() {
    current = fakeAt.has(asked) ? null : nextWord(bank, used, answers);
    if (current) used.add(current[0]);
    $("word").textContent = current ? current[0] : fakes.pop();
    $("count").textContent = `${asked + 1} / ${TOTAL}`;
    $("progress").style.width = `${asked / TOTAL * 100}%`;
  }
  function answer(known) {
    if ($("quiz").hidden) return;
    if (current) answers.push({ rank: current[1], known });
    else if (known) claimed++;
    if (++asked < TOTAL) ask();
    else void finish(applyDecoys(estimate(answers), claimed));
  }
  async function finish(level) {
    await saveSettings({ level, levelChecked: true });
    $("result").textContent = `You know about ${roundLevel(level)} words`;
    $("explain").textContent = `That's ${levelName(level).toLowerCase()} level. MeanIt explains words rarer than that, and keeps adjusting as you save words and mark the ones you know.`;
    show("done");
  }
  var TASKS = [
    { task: "save", name: "Save it", text: "Keeps the word, its meaning and its line. B for bookmark.", say: ["Press ", "B", " on your keyboard to save this word."] },
    { task: "undo", name: "Undo", text: "Takes back your last save or tick.", say: ["Changed your mind? Press ", "Z", " to undo."] },
    { task: "know", name: "I know it", text: "MeanIt stops explaining that word. The V key looks like the tick.", say: ["Know this one? Press ", "V", "."] },
    { task: "close", name: "Not now", text: "Not sure, or busy? Closes the card. The word can come back later.", say: ["Not now? Press ", "X", " and the card is gone."] },
    { task: "move", name: "Drag the card", text: "Put it anywhere over the video. It remembers the place.", say: ["Now ", "drag", " the card somewhere else."] }
  ];
  var PRACTICE = {
    save: { word: "ominous", surface: "ominous", pos: "adjective", def: "Making you feel that something bad is going to happen.", rank: 0, saved: false },
    know: { word: "truce", surface: "truce", pos: "noun", def: "An agreement between enemies to stop fighting for a time.", rank: 0, saved: false },
    close: { word: "frantic", surface: "frantic", pos: "adjective", def: "Hurried and excited, because there is little time.", rank: 0, saved: false },
    move: { word: "relentless", surface: "relentless", pos: "adjective", def: "Never stopping or getting weaker.", rank: 0, saved: false }
  };
  var tried = /* @__PURE__ */ new Set();
  var practice = null;
  var nextTimer = 0;
  function task() {
    const now = TASKS.find((t) => !tried.has(t.task));
    $("symbols").querySelectorAll("li").forEach((li, i) => {
      li.classList.toggle("ok", tried.has(TASKS[i].task));
      li.classList.toggle("now", TASKS[i] === now);
    });
    const [before, word, after] = now?.say ?? ["That's all. ", "Enjoy", " the show."];
    $("say").replaceChildren(el("span", { className: "subtitle" }, before, el("mark", { textContent: word }), after));
    practice.hint(now && now.task !== "move" && now.task !== "close" ? now.task : null);
    if (now && now.task !== "undo") {
      practice.clear();
      practice.show([PRACTICE[now.task]], "");
    }
  }
  function did(t) {
    if (tried.has(t)) return;
    tried.add(t);
    goOn();
  }
  function goOn() {
    practice.hint(null);
    clearTimeout(nextTimer);
    nextTimer = window.setTimeout(task, 1100);
  }
  function closed() {
    tried.add("close");
    if (!tried.has("undo")) tried.delete("save");
    goOn();
  }
  async function guide() {
    show("guide");
    tried = /* @__PURE__ */ new Set();
    practice?.destroy();
    practice = new Overlay({ ...DEFAULTS, maxCards: 1, scale: 1.3 }, {
      mark: (_, status) => {
        did(status === "saved" ? "save" : status ? "know" : "undo");
      },
      moved: () => did("move")
    });
    practice.setVideo({ paused: true, getBoundingClientRect: () => $("stage").getBoundingClientRect() });
    task();
    await bindSites($("sites"));
  }
  for (const { task: sign, name, text } of TASKS) {
    const mark = el("span", { className: "sign" });
    mark.append(icon(sign));
    $("symbols").append(el("li", {}, mark, el("b", {}, name, ...sign === "move" ? [] : [el("kbd", { textContent: KEYS[sign] })]), el("p", { textContent: text })));
  }
  $("learn").onclick = guide;
  $("start").onclick = begin;
  $("again").onclick = begin;
  $("skip").onclick = () => show("manual");
  $("yes").onclick = () => answer(true);
  $("no").onclick = () => answer(false);
  $("mine").onclick = () => {
    location.href = "library.html";
  };
  $("watch").onclick = () => {
    location.href = "https://www.youtube.com/";
  };
  document.addEventListener("keydown", (e) => {
    const key = $("guide").hidden ? null : keyFor(e);
    if (key && practice?.press(key)) {
      if (key === "close") closed();
      return e.preventDefault();
    }
    if (e.repeat || $("quiz").hidden) return;
    if (e.key === "ArrowRight") answer(true);
    else if (e.key === "ArrowLeft") answer(false);
  });
  for (const [name, text, level] of LEVELS) $("levels").append(el("button", { onclick: () => finish(level) }, name, el("span", { className: "dim", textContent: text })));
  drawScene($("scene"));
  var DEMO = [
    ["He is a ", "ruthless", " man, and he knows your name.", "adjective", "Cruel and not caring who gets hurt."],
    ["You would ", "betray", " your own brother?", "verb", "To be disloyal to someone who trusts you."],
    ["Her last words were an ", "ominous", " warning.", "adjective", "Making you feel that something bad is going to happen."],
    ["We signed a ", "truce", ". We never signed a peace.", "noun", "An agreement between enemies to stop fighting for a time."]
  ];
  var example = new ExampleCard();
  $("demo-card").append(example.host);
  var scene = 0;
  var play = () => {
    const [before, word, after, pos, def] = DEMO[scene++ % DEMO.length];
    $("demo-line").replaceChildren(el("span", { className: "subtitle" }, before, el("mark", { textContent: word }), after));
    example.show([{ word, pos, def, saved: false }], { shade: "medium", scale: 1 }, 16);
  };
  play();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => {
    if (!$("intro").hidden) play();
  }, 4500);
  if (location.search === "?guide") void guide();
})();
