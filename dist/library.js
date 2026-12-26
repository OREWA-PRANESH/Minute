"use strict";
(() => {
  // src/engine/level.ts
  var MIN_LEVEL = 800;
  var MAX_LEVEL = 32e3;
  var STEPS = 90;
  var GRID = Array.from({ length: STEPS }, (_, i) => Math.log(MIN_LEVEL) + i * Math.log(MAX_LEVEL / MIN_LEVEL) / (STEPS - 1));
  function levelName(level) {
    if (level < 2500) return "Beginner";
    if (level < 5e3) return "Intermediate";
    if (level < 9e3) return "Upper intermediate";
    if (level < 16e3) return "Advanced";
    return "Near native";
  }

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
  function fillKnown(el2, word) {
    el2.className = "card";
    const row = make("div", "done");
    const undo = iconButton("undo", "Undo", KEYS.undo);
    row.append(make("span", "", `You know \u201C${word}\u201D`), undo);
    el2.replaceChildren(row);
    return undo;
  }
  var SHADES = { light: 0.5, medium: 0.66, dark: 0.82 };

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
  function saveSettings(change2) {
    saving = saving.catch(() => {
    }).then(async () => chrome.storage.local.set({ settings: { ...await getSettings(), ...change2 } }));
    return saving;
  }
  async function getWords() {
    const all = await chrome.storage.local.get(null);
    return Object.entries(all).filter(([k]) => k.startsWith("w:")).map(([k, v]) => ({ word: k.slice(2), ...v })).sort((a, b) => b.at - a.at);
  }
  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  var ALL_SITES = { origins: ["*://*/*"] };
  var roundLevel = (n) => (Math.round(n / 100) * 100).toLocaleString("en");
  function bindChoice(name, value, save) {
    const inputs = [...document.querySelectorAll(`input[name="${name}"]`)];
    const box = inputs[0].closest(".choice");
    const slide = () => {
      const on = inputs.find((i) => i.checked)?.parentElement;
      if (!on?.offsetWidth) return;
      box.style.setProperty("--at", `${on.offsetLeft}px`);
      box.style.setProperty("--wide", `${on.offsetWidth}px`);
    };
    for (const input of inputs) {
      input.checked = input.value === value;
      input.onchange = () => {
        slide();
        save(input.value);
      };
    }
    slide();
    if (!box.dataset.watched) {
      box.dataset.watched = "1";
      new ResizeObserver(slide).observe(box);
    }
  }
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
    show(cards, look2, fontSize = 14) {
      this.host.style.setProperty("--shade", String(SHADES[look2.shade]));
      this.host.style.fontSize = `${fontSize * look2.scale}px`;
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

  // src/pages/motion.ts
  var EASE = "cubic-bezier(.2, .85, .25, 1)";
  var inView = (r) => r.bottom > -80 && r.top < innerHeight + 80;
  function arrange(list, next, leaveTo2 = 0) {
    const keep = new Set(next), focus = document.activeElement;
    const old = [...list.children].filter((el2) => el2 instanceof HTMLElement && !el2.dataset.leaving);
    const before = new Map(old.map((el2) => [el2, el2.getBoundingClientRect()]));
    const box = list.getBoundingClientRect();
    const leaving = old.filter((el2) => !keep.has(el2) && inView(before.get(el2)));
    list.replaceChildren(...next);
    const after = next.map((el2) => el2.getBoundingClientRect());
    let fresh = 0;
    next.forEach((el2, i) => {
      if (!inView(after[i]) && !(before.has(el2) && inView(before.get(el2)))) return;
      const from = before.get(el2);
      if (!from) el2.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: Math.min(fresh++, 12) * 24, easing: EASE, fill: "backwards" });
      else {
        const dy = from.top - after[i].top;
        if (Math.abs(dy) > 0.5) {
          stop(el2);
          el2.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 380, easing: EASE });
        }
      }
    });
    for (const el2 of leaving) {
      const r = before.get(el2);
      el2.dataset.leaving = "1";
      el2.inert = true;
      Object.assign(el2.style, { position: "absolute", left: "0", right: "0", top: `${r.top - box.top}px` });
      list.append(el2);
      el2.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${leaveTo2}px)` }], { duration: leaveTo2 ? 260 : 130, easing: "ease-in", fill: "forwards" }).finished.then(() => {
        if (el2.dataset.leaving) el2.remove();
      }, () => {
      });
    }
    if (focus instanceof HTMLElement && focus !== document.activeElement && focus.isConnected && !focus.closest("[data-leaving]")) focus.focus({ preventScroll: true });
  }
  function revive(el2) {
    if (!el2.dataset.leaving) return;
    delete el2.dataset.leaving;
    el2.inert = false;
    stop(el2);
    el2.removeAttribute("style");
  }
  var stop = (el2) => {
    for (const a of el2.getAnimations()) if (!(a instanceof CSSTransition)) a.cancel();
  };
  function enter(parts, from = 26) {
    parts.forEach((el2, i) => {
      stop(el2);
      el2.animate([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: "none" }], { duration: 420, delay: i * 45, easing: EASE, fill: "backwards" });
    });
  }
  function bump(el2) {
    el2.animate([{ transform: "none" }, { transform: "translateY(-4px) scale(1.25)" }, { transform: "none" }], { duration: 360, easing: "ease-out" });
  }

  // src/pages/scene.ts
  var seeded = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  var SUNSET = { seed: 41, sky: ["#0b1030", "#2a2360", "#7a3a78", "#d9656a", "#ffb067"], disc: "#ffe3a8", glow: "255 200 130", discAt: [0.6, 10], haze: "214 104 122", rows: ["#6b3566", "#352048", "#141326"] };
  var NIGHT = { seed: 977, sky: ["#050d24", "#0c2447", "#155069", "#2f8a8c", "#8fd3b6"], disc: "#eafff4", glow: "170 240 220", discAt: [0.74, 40], haze: "70 160 160", rows: ["#1d5566", "#12324a", "#0a1526"] };
  var DAWN = { seed: 5077, sky: ["#3b2a78", "#7b4fb0", "#d277b8", "#ff9fa0", "#ffe0a0"], disc: "#fff6d8", glow: "255 226 180", discAt: [0.42, 16], haze: "255 160 170", rows: ["#a0579c", "#5b3480", "#22163f"] };
  function drawScene(canvas, horizon = 0.72, look2 = SUNSET) {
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
      const random = seeded(look2.seed);
      const base = height * horizon, unit = Math.max(height, 260) / 100;
      const sky = ctx.createLinearGradient(0, 0, 0, base);
      look2.sky.forEach((color, i) => sky.addColorStop([0, 0.4, 0.68, 0.86, 1][i], color));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < width / 11; i++) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.15 + random() * 0.55})`;
        const s = random() < 0.12 ? 2 : 1;
        ctx.fillRect(random() * width, random() * base * 0.5, s, s);
      }
      const sunX = width * look2.discAt[0], sunY = base - unit * look2.discAt[1], sunR = unit * 9;
      const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, unit * 52);
      glow.addColorStop(0, `rgb(${look2.glow} / .75)`);
      glow.addColorStop(1, `rgb(${look2.glow} / 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, base);
      ctx.fillStyle = look2.disc;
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
      const rows2 = [[look2.rows[0], 10, 26, 0], [look2.rows[1], 14, 36, 0.1], [look2.rows[2], 9, 30, 0.36]];
      rows2.forEach(([color, low, high, lit], row) => {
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
        haze.addColorStop(0, `rgb(${look2.haze} / 0)`);
        haze.addColorStop(1, `rgb(${look2.haze} / ${[0.34, 0.16, 0][row]})`);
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
      look2 = next;
      draw();
    };
  }

  // src/pages/library.ts
  var rows = [];
  var view = "saved";
  var tab = "saved";
  var shown = [];
  var chosen = "";
  var at = 0;
  var leaveTo = 0;
  var toastTimer = 0;
  var visible = () => {
    const q = $("filter").value.trim().toLowerCase();
    const sort = $("sort").value;
    const list = rows.filter((r) => r.status === tab && (!q || `${r.word} ${r.def} ${r.line} ${r.source}`.toLowerCase().includes(q)));
    if (sort === "az") list.sort((a, b) => a.word.localeCompare(b.word));
    if (sort === "hard") list.sort((a, b) => b.rank - a.rank);
    if (sort === "show") {
      const newest = /* @__PURE__ */ new Map();
      for (const r of list) newest.set(r.source, Math.max(newest.get(r.source) ?? 0, r.at));
      list.sort((a, b) => Number(!a.source) - Number(!b.source) || newest.get(b.source) - newest.get(a.source) || a.source.localeCompare(b.source) || b.at - a.at);
    }
    return list;
  };
  var midnight = () => (/* @__PURE__ */ new Date()).setHours(0, 0, 0, 0);
  function groupOf(r) {
    const sort = $("sort").value;
    if (sort === "show") return r.source || "Looked up by you";
    if (sort !== "new") return "";
    return r.at >= midnight() ? "Today" : r.at >= midnight() - 6 * 864e5 ? "This week" : "Earlier";
  }
  function quote(r) {
    const stem = r.word.slice(0, Math.max(3, r.word.length - 2)).replace(/[^\w]/g, "\\$&");
    const m = new RegExp(`\\b${stem}[\\w'\u2019-]*`, "i").exec(r.line);
    if (!m) return [document.createTextNode(r.line)];
    return [document.createTextNode(r.line.slice(0, m.index)), el("mark", { textContent: m[0] }), document.createTextNode(r.line.slice(m.index + m[0].length))];
  }
  async function put(word, record) {
    if (record) await chrome.storage.local.set({ [`w:${word}`]: record });
    else await chrome.storage.local.remove(`w:${word}`);
  }
  function change(r, next, message) {
    const { word, ...before } = r;
    leaveTo = next ? 70 : -70;
    void put(word, next);
    notify(message, el("button", { textContent: "Undo", onclick: () => {
      chosen = word;
      void put(word, before);
      hideToast();
    } }));
  }
  function move(r) {
    const { word, ...record } = r;
    const status = r.status === "saved" ? "known" : "saved";
    change(r, { ...record, status, at: Date.now() }, status === "known" ? `MeanIt won't explain \u201C${word}\u201D any more` : `\u201C${word}\u201D is saved again`);
  }
  function notify(message, ...action) {
    $("toast").replaceChildren(message, ...action);
    $("toast").hidden = false;
    enter([$("toast")], 40);
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(hideToast, 6e3);
  }
  var hideToast = () => {
    clearTimeout(toastTimer);
    $("toast").hidden = true;
  };
  var nodes = /* @__PURE__ */ new Map();
  function rowFor(r) {
    let li = nodes.get(r.word);
    if (!li) {
      const pick = el("button", { className: "pick", onclick: () => choose(r.word) }, el("span", { className: "name", textContent: r.word }), el("span", { className: "short" }));
      const quick2 = el("button", { className: "round quick" });
      li = el("li", { className: "row" }, pick, quick2);
      nodes.set(r.word, li);
    }
    revive(li);
    li.querySelector(".short").textContent = r.def;
    const quick = li.querySelector(".quick");
    const label = r.status === "saved" ? `I know \u201C${r.word}\u201D now` : `Save \u201C${r.word}\u201D again`;
    if (quick.title !== label) {
      quick.title = label;
      quick.setAttribute("aria-label", label);
      quick.replaceChildren(icon(r.status === "saved" ? "know" : "save"));
    }
    quick.onclick = () => move(rows.find((x) => x.word === r.word));
    return li;
  }
  var headings = /* @__PURE__ */ new Map();
  function heading(text) {
    let li = headings.get(text);
    if (!li) headings.set(text, li = el("li", { className: "group", textContent: text, title: text }));
    revive(li);
    return li;
  }
  function count(id, n) {
    if ($(id).textContent === String(n)) return;
    if ($(id).textContent) bump($(id));
    $(id).textContent = String(n);
  }
  function render() {
    const n = (status) => rows.filter((r) => r.status === status).length;
    count("n-saved", n("saved"));
    count("n-known", n("known"));
    const total = n(tab), week = rows.filter((r) => r.status === "saved" && r.at >= midnight() - 6 * 864e5).length;
    $("title").textContent = tab === "saved" ? "My vocabulary" : "Words you know";
    $("intro").textContent = tab === "known" ? "MeanIt doesn't explain these any more" : total ? `${total} saved, ${week} new this week` : "Words you save while watching land here";
    $("tools").hidden = !total;
    shown = visible();
    const items = [];
    let group = "";
    for (const r of shown) {
      const name = groupOf(r);
      if (name && name !== group) items.push(heading(group = name));
      items.push(rowFor(r));
    }
    arrange($("list"), items, leaveTo);
    leaveTo = 0;
    $("export").disabled = !shown.length;
    const same = shown.findIndex((r) => r.word === chosen);
    show(same >= 0 ? same : Math.min(at, shown.length - 1));
  }
  var scenes = [drawScene($("scene-a"), 0.76), drawScene($("scene-b"), 0.76)];
  var front = 0;
  var look = "";
  var drawn = "";
  function setLook(source) {
    if (source === look) return;
    look = source;
    let hash = 7;
    for (const c of source) hash = (hash * 31 + c.charCodeAt(0)) % 99991;
    const base = source ? [SUNSET, NIGHT, DAWN][(hash >> 4) % 3] : SUNSET;
    front = 1 - front;
    scenes[front](source ? { ...base, seed: hash + 1 } : base);
    $("scene-a").style.opacity = String(1 - front);
    $("scene-b").style.opacity = String(front);
  }
  function choose(word) {
    show(shown.findIndex((r) => r.word === word));
  }
  function show(index) {
    const r = shown[index], forward = index >= at;
    for (const b of $("list").querySelectorAll(".pick[aria-current]")) b.removeAttribute("aria-current");
    $("screen").classList.toggle("blank", !r);
    if (!r) {
      $("list").style.setProperty("--tall", "0px");
      return blank();
    }
    at = index;
    chosen = r.word;
    const li = nodes.get(r.word);
    li.querySelector(".pick").setAttribute("aria-current", "true");
    $("list").style.setProperty("--at", `${li.offsetTop}px`);
    $("list").style.setProperty("--tall", `${li.offsetHeight}px`);
    $("count").textContent = `${index + 1} of ${shown.length}`;
    $("through").style.setProperty("--part", String((index + 1) / shown.length));
    $("back").disabled = index === 0;
    $("forward").disabled = index === shown.length - 1;
    const now = JSON.stringify(r);
    if (now === drawn) return;
    drawn = now;
    setLook(r.source);
    $("from").replaceChildren(/^https?:/.test(r.url) && r.source ? el("a", { href: r.url, target: "_blank", rel: "noreferrer", title: "Open this video", textContent: r.source }) : r.source);
    $("word").textContent = r.word;
    $("pos").textContent = r.pos;
    $("def").textContent = r.def;
    $("links").replaceChildren();
    $("said").replaceChildren(...r.line ? [el("span", { className: "subtitle" }, ...quote(r))] : []);
    $("move").replaceChildren(icon(r.status === "saved" ? "know" : "save"), r.status === "saved" ? "I know it now" : "Save again");
    $("move").onclick = () => move(r);
    $("remove").onclick = () => change(r, null, `Removed \u201C${r.word}\u201D`);
    enter([$("word"), $("pos"), $("def"), $("said")], forward ? 26 : -26);
  }
  function blank() {
    const searching = rows.some((r) => r.status === tab);
    const [title, text] = searching ? ["No match", "No word, meaning or show matches your search."] : tab === "saved" ? ["No saved words yet", "Play something with English subtitles. When a card explains a word you want to keep, press the bookmark, and it appears here with the line it came from."] : ["Nothing here yet", "Press the tick on a card and MeanIt stops explaining that word."];
    if (drawn === title) return;
    drawn = title;
    setLook("");
    $("word").textContent = title;
    $("pos").textContent = "";
    $("def").textContent = text;
    $("links").replaceChildren(...searching ? [el("button", { className: "main", textContent: "Clear the search", onclick: () => {
      $("filter").value = "";
      render();
    } })] : [
      el("button", { className: "main", textContent: "Open YouTube", onclick: () => {
        location.href = "https://www.youtube.com/";
      } }),
      el("button", { className: "act", textContent: "See the card's shortcut keys", onclick: () => {
        location.href = "welcome.html?guide";
      } })
    ]);
    enter([$("word"), $("def"), $("links")]);
  }
  function step(by) {
    const to = Math.min(shown.length - 1, Math.max(0, at + by));
    if (!shown.length || to === at) return;
    const inList = document.activeElement?.closest("#list");
    show(to);
    const pick = nodes.get(chosen).querySelector(".pick");
    if (inList) pick.focus({ preventScroll: true });
    const r = pick.getBoundingClientRect();
    if (r.top < 160 || r.bottom > innerHeight - 40) scrollBy({ top: r.top - innerHeight * 0.4, behavior: "smooth" });
  }
  document.addEventListener("keydown", (e) => {
    if (view === "settings" || e.ctrlKey || e.altKey || e.metaKey) return;
    const typing = e.target instanceof HTMLInputElement, listing = e.target instanceof HTMLSelectElement;
    if (e.key === "/" && !typing) {
      e.preventDefault();
      $("filter").focus();
    }
    if (e.key === "Escape" && typing) {
      $("filter").value = "";
      $("filter").blur();
      render();
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !listing) {
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1);
    }
  });
  function exportCsv() {
    const cell = (v) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const lines = visible().map((r) => [r.word, r.pos, r.def, r.line, r.source, new Date(r.at).toISOString().slice(0, 10)].map(cell).join(","));
    const url = URL.createObjectURL(new Blob([`\uFEFFWord,Type,Meaning,Subtitle,From,Date
${lines.join("\n")}
`], { type: "text/csv" }));
    el("a", { href: url, download: `meanit-${tab}-words.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5e3);
  }
  var example = new ExampleCard();
  var EXAMPLES = [
    { word: "preposterous", pos: "adjective", def: "So unreasonable that it is ridiculous.", saved: false },
    { word: "audacious", pos: "adjective", def: "Brave and willing to take shocking risks.", saved: true },
    { word: "futile", pos: "adjective", def: "Having no chance of success.", saved: false }
  ];
  function bindSeconds(now) {
    const slide = $("seconds-slide"), box = $("seconds");
    const set = (n) => {
      slide.value = box.value = String(n);
    };
    set(now);
    slide.oninput = () => {
      box.value = slide.value;
    };
    slide.onchange = () => void saveSettings({ seconds: Number(slide.value) });
    box.onchange = () => {
      const seconds = box.value ? Math.min(Number(box.max), Math.max(Number(box.min), Math.round(Number(box.value)))) : now;
      set(seconds);
      void saveSettings({ seconds });
    };
  }
  var previewed = "";
  async function settings() {
    const s = await getSettings();
    $("level").replaceChildren(...s.levelChecked ? ["You know about ", el("b", { textContent: `${roundLevel(s.level)} words` })] : [el("b", { textContent: "Check my level" })]);
    $("check").title = s.levelChecked ? `${levelName(s.level)}. Press to check again` : "A one-minute check";
    const bars = [2500, 5e3, 9e3, 16e3].filter((n) => s.level >= n).length;
    $("gauge").querySelectorAll("i").forEach((bar, i) => bar.classList.toggle("on", i <= bars));
    bindChoice("amount", s.amount, (v) => void saveSettings({ amount: v }));
    bindChoice("shade", s.shade, (v) => void saveSettings({ shade: v }));
    bindSeconds(s.seconds);
    for (const key2 of ["maxCards", "scale"]) bindChoice(key2, String(s[key2]), (v) => void saveSettings({ [key2]: Number(v) }));
    $("preview-card").style.setProperty("--x", String(s.x));
    $("preview-card").style.setProperty("--y", String(s.y));
    $("corner").disabled = s.x === 1 && s.y === 0;
    const key = [s.maxCards, s.shade, s.scale].join();
    if (key !== previewed) example.show(EXAMPLES.slice(0, s.maxCards), s, innerWidth < 860 ? 12 : 14.5);
    previewed = key;
  }
  function slideTabs() {
    const on = document.querySelector("nav a[aria-current]");
    if (!on) return;
    const nav = on.parentElement;
    nav.style.setProperty("--at", `${on.offsetLeft}px`);
    nav.style.setProperty("--wide", `${on.offsetWidth}px`);
  }
  function route() {
    const name = location.hash.slice(1), before = view;
    view = name === "known" || name === "settings" ? name : "saved";
    if (view !== "settings" && view !== tab) {
      tab = view;
      at = 0;
      chosen = "";
      $("filter").value = "";
    }
    for (const a of document.querySelectorAll("nav a")) a.toggleAttribute("aria-current", a.getAttribute("href") === `#${view}`);
    $("words").hidden = view === "settings";
    $("settings").hidden = view !== "settings";
    scrollTo(0, 0);
    slideTabs();
    if (before === "settings" !== (view === "settings")) enter([...$(view === "settings" ? "settings" : "words").children], 18);
    render();
  }
  async function load() {
    rows = await getWords();
    render();
    slideTabs();
    await settings();
  }
  drawScene($("preview-scene"), 0.8);
  $("preview-card").append(example.host);
  $("back").append(icon("back"));
  $("forward").append(icon("forward"));
  $("remove").append(icon("remove"), "Remove");
  $("back").onclick = () => step(-1);
  $("forward").onclick = () => step(1);
  addEventListener("hashchange", route);
  addEventListener("resize", () => {
    if (view !== "settings") show(at);
  });
  $("filter").oninput = render;
  $("sort").onchange = render;
  $("export").onclick = exportCsv;
  $("check").onclick = () => {
    location.href = "welcome.html";
  };
  $("corner").onclick = () => {
    void saveSettings({ x: 1, y: 0 });
    notify("The card is back at the top right");
  };
  void bindSites($("sites"));
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === "local") void load();
  });
  void load().then(route);
})();
