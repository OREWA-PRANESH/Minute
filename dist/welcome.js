"use strict";
(() => {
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

  // src/content/overlay.css
  var overlay_default = ':host {\n  all: initial;\n  position: fixed; inset: auto; margin: 0; padding: 0; border: 0;\n  width: max-content; height: max-content; max-width: none; max-height: none;\n  background: none; overflow: visible; z-index: 2147483647;\n  color-scheme: dark; cursor: default;\n}\n:host(:not(:popover-open)) { display: none; }\n.stack { display: flex; flex-direction: column; gap: .4em; width: 22em; font: 400 1em/1.4 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }\n.card {\n  position: relative; overflow: hidden; touch-action: none; user-select: none; cursor: grab;\n  padding: .6em .8em .7em; border-radius: .55em; color: #fff;\n  background: rgb(0 0 0 / var(--shade, .66));\n  -webkit-backdrop-filter: blur(9px); backdrop-filter: blur(9px);\n  box-shadow: inset 0 0 0 1px rgb(255 255 255 / .13);\n  animation: arrive .2s cubic-bezier(.2, .8, .3, 1);\n}\n.dragging .card { cursor: grabbing; }\n.card.leaving { opacity: 0; transition: opacity .25s; }\n.top { display: flex; align-items: baseline; gap: .5em; }\n.word { font-size: 1.14em; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }\n.pos { font-size: .8em; color: rgb(255 255 255 / .78); }\n.marks { display: flex; gap: .35em; margin-left: auto; align-self: center; flex: none; }\nbutton {\n  all: unset; box-sizing: border-box; cursor: pointer; white-space: nowrap; text-align: center;\n  font-size: .78em; font-weight: 600; line-height: 1; padding: .45em .65em; border-radius: .4em;\n  background: rgb(255 255 255 / .16); color: #fff; transition: background .12s;\n}\nbutton:hover { background: rgb(255 255 255 / .32); }\nbutton:active { background: rgb(255 255 255 / .42); }\nbutton:focus-visible { outline: 2px solid #ffd84a; outline-offset: 1px; }\n.saved .save { background: #ffd84a; color: #161200; }\n.keys button::after { content: " " attr(data-key); font-weight: 400; opacity: .75; }\n.keys .marks { flex-direction: column; }\n.keys .card:not(:first-child) .marks { display: none; } /* shortcuts act on the newest word */\n.def { margin: .2em 0 0; font-size: .96em; text-wrap: pretty; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }\n.done { display: flex; align-items: center; justify-content: space-between; gap: .6em; font-size: .96em; }\n@keyframes arrive { from { opacity: 0; transform: translateY(-.35em); } }\n@media (prefers-reduced-motion: reduce) { .card { animation: none; } .card.leaving { transition: none; } }\n';

  // src/shared/card.ts
  var make = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });
  function fillCard(el2, card) {
    el2.className = card.saved ? "card saved" : "card";
    const top = make("div", "top"), marks = make("div", "marks");
    const save = make("button", "save", card.saved ? "Saved" : "Save");
    const know = make("button", "know", "Know it");
    marks.append(save, know);
    top.append(make("span", "word", card.word), make("span", "pos", card.pos), marks);
    el2.replaceChildren(top, make("p", "def", card.def));
    return { save, know };
  }
  var SHADES = { light: 0.5, medium: 0.66, dark: 0.82 };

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
    constructor() {
      const root = this.host.attachShadow({ mode: "open" });
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(overlay_default);
      root.adoptedStyleSheets = [sheet];
      this.stack.className = "stack";
      root.append(this.stack);
      Object.assign(this.host.style, { display: "block", position: "static", pointerEvents: "none" });
      this.host.inert = true;
    }
    show(cards, look, fontSize = 14) {
      this.host.style.setProperty("--shade", String(SHADES[look.shade]));
      this.host.style.fontSize = `${fontSize * look.scale}px`;
      this.stack.replaceChildren(...cards.map((card) => {
        const el2 = document.createElement("div");
        fillCard(el2, card);
        return el2;
      }));
    }
  };

  // src/pages/scene.ts
  var seeded = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function drawScene(canvas, horizon = 0.72) {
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
      const random = seeded(41);
      const base = height * horizon, unit = Math.max(height, 260) / 100;
      const sky = ctx.createLinearGradient(0, 0, 0, base);
      for (const [at, color] of [[0, "#0b1030"], [0.4, "#2a2360"], [0.68, "#7a3a78"], [0.86, "#d9656a"], [1, "#ffb067"]]) sky.addColorStop(at, color);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < width / 11; i++) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.15 + random() * 0.55})`;
        const s = random() < 0.12 ? 2 : 1;
        ctx.fillRect(random() * width, random() * base * 0.5, s, s);
      }
      const sunX = width * 0.6, sunR = unit * 9;
      const glow = ctx.createRadialGradient(sunX, base - unit * 9, 0, sunX, base - unit * 9, unit * 52);
      glow.addColorStop(0, "rgb(255 214 140 / .75)");
      glow.addColorStop(1, "rgb(255 160 110 / 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, base);
      ctx.fillStyle = "#ffe3a8";
      ctx.beginPath();
      ctx.arc(sunX, base - unit * 10, sunR, 0, 7);
      ctx.fill();
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = `rgb(74 38 92 / ${0.2 + random() * 0.3})`;
        ctx.beginPath();
        ctx.ellipse(random() * width, base * (0.55 + random() * 0.32), unit * (14 + random() * 34), unit * (0.4 + random() * 0.9), 0, 0, 7);
        ctx.fill();
      }
      windows = [];
      const rows = [["#6b3566", 10, 26, 0], ["#352048", 14, 36, 0.1], ["#141326", 9, 30, 0.36]];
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
        haze.addColorStop(0, "rgb(255 150 120 / 0)");
        haze.addColorStop(1, `rgb(214 104 122 / ${[0.34, 0.16, 0][row]})`);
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
    $("explain").textContent = `That's ${levelName(level).toLowerCase()} level. Minute explains words rarer than that, and keeps adjusting as you save words and mark the ones you know.`;
    await bindSites($("sites"));
    show("done");
  }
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
})();
