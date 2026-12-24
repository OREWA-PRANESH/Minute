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
    for (const input of document.querySelectorAll(`input[name="${name}"]`)) {
      input.checked = input.value === value;
      input.onchange = () => save(input.value);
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
      const rows2 = [["#6b3566", 10, 26, 0], ["#352048", 14, 36, 0.1], ["#141326", 9, 30, 0.36]];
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

  // src/pages/library.ts
  var rows = [];
  var view = "saved";
  var tab = "saved";
  var toastTimer = 0;
  var visible = () => {
    const q = $("filter").value.trim().toLowerCase();
    const sort = $("sort").value;
    const list = rows.filter((r) => r.status === tab && (!q || `${r.word} ${r.def} ${r.line} ${r.source}`.toLowerCase().includes(q)));
    if (sort === "az") list.sort((a, b) => a.word.localeCompare(b.word));
    if (sort === "hard") list.sort((a, b) => b.rank - a.rank);
    return list;
  };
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
    void put(word, next);
    notify(message, el("button", { textContent: "Undo", onclick: () => {
      void put(word, before);
      $("toast").hidden = true;
    } }));
  }
  function notify(message, ...action) {
    $("toast").replaceChildren(message, ...action);
    $("toast").hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      $("toast").hidden = true;
    }, 6e3);
  }
  function render() {
    const n = (status) => rows.filter((r) => r.status === status).length;
    $("n-saved").textContent = String(n("saved"));
    $("n-known").textContent = String(n("known"));
    const week = rows.filter((r) => r.status === "saved" && Date.now() - r.at < 7 * 864e5).length;
    $("title").textContent = { saved: "My vocabulary", known: "Words you know", settings: "Settings" }[view];
    $("intro").textContent = {
      saved: n("saved") ? `${n("saved")} saved, ${week} in the last week` : "Words you save while watching land here",
      known: "Minute does not explain these any more",
      settings: "How the card looks and behaves over your videos"
    }[view];
    for (const a of document.querySelectorAll("nav a")) a.toggleAttribute("aria-current", a.getAttribute("href") === `#${view}`);
    $("words").hidden = view === "settings";
    $("settings").hidden = view !== "settings";
    const list = visible();
    $("list").replaceChildren(...list.map((r) => {
      const { word, ...record } = r;
      const other = tab === "saved" ? "known" : "saved";
      return el(
        "li",
        {},
        el("h3", { className: "word" }, el("span", { className: "name", textContent: word }), el("span", { className: "pos", textContent: r.pos })),
        el("p", { className: "def", textContent: r.def }),
        r.line ? el("p", { className: "line" }, el("span", { className: "subtitle" }, ...quote(r))) : "",
        r.source ? el("p", { className: "from", title: r.source }, /^https?:/.test(r.url) ? el("a", { href: r.url, target: "_blank", rel: "noreferrer", textContent: r.source }) : r.source) : "",
        el(
          "div",
          { className: "acts" },
          el("button", { textContent: tab === "saved" ? "I know it now" : "Save instead", onclick: () => change(r, { ...record, status: other, at: Date.now() }, other === "known" ? `Minute won't explain \u201C${word}\u201D any more.` : `Moved \u201C${word}\u201D to Saved.`) }),
          el("button", { className: "quiet", textContent: "Remove", onclick: () => change(r, null, `Removed \u201C${word}\u201D.`) })
        )
      );
    }));
    $("empty").hidden = list.length > 0;
    const [title, text] = n(tab) ? ["No match", "No word, meaning or show matches your search."] : tab === "saved" ? ["No saved words yet", "Play something with English subtitles. When a card explains a word you want to keep, press Save, and it appears here with the line it came from."] : ["Nothing here yet", "Press \u201CKnow it\u201D on a card and Minute stops explaining that word."];
    $("empty").replaceChildren(el("h2", { textContent: title }), el("p", { textContent: text }));
    $("export").disabled = !list.length;
  }
  function exportCsv() {
    const cell = (v) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const lines = visible().map((r) => [r.word, r.pos, r.def, r.line, r.source, new Date(r.at).toISOString().slice(0, 10)].map(cell).join(","));
    const url = URL.createObjectURL(new Blob([`\uFEFFWord,Type,Meaning,Subtitle,From,Date
${lines.join("\n")}
`], { type: "text/csv" }));
    el("a", { href: url, download: `minute-${tab}-words.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5e3);
  }
  var example = new ExampleCard();
  var EXAMPLES = [
    { word: "preposterous", pos: "adjective", def: "So unreasonable that it is ridiculous.", saved: false },
    { word: "audacious", pos: "adjective", def: "Brave and willing to take shocking risks.", saved: true },
    { word: "futile", pos: "adjective", def: "Having no chance of success.", saved: false }
  ];
  async function settings() {
    const s = await getSettings();
    $("level").textContent = `${roundLevel(s.level)} words`;
    $("level-name").textContent = s.levelChecked ? levelName(s.level) : "Not checked yet";
    $("check").textContent = s.levelChecked ? "Check again" : "Check my level";
    const step = [2500, 5e3, 9e3, 16e3].filter((n) => s.level >= n).length;
    $("gauge").querySelectorAll("i").forEach((bar, i) => bar.classList.toggle("on", i <= step));
    bindChoice("amount", s.amount, (v) => void saveSettings({ amount: v }));
    bindChoice("shade", s.shade, (v) => void saveSettings({ shade: v }));
    for (const key of ["maxCards", "seconds", "scale"]) bindChoice(key, String(s[key]), (v) => void saveSettings({ [key]: Number(v) }));
    example.show(EXAMPLES.slice(0, s.maxCards), s, 12.5);
  }
  function route() {
    const name = location.hash.slice(1);
    view = name === "known" || name === "settings" ? name : "saved";
    if (view !== "settings") tab = view;
    render();
    scrollTo(0, 0);
  }
  async function load() {
    rows = await getWords();
    render();
    await settings();
  }
  drawScene($("scene"), 0.86);
  drawScene($("preview-scene"));
  $("preview-card").append(example.host);
  addEventListener("hashchange", route);
  $("filter").oninput = render;
  $("sort").onchange = render;
  $("export").onclick = exportCsv;
  $("check").onclick = () => {
    location.href = "welcome.html";
  };
  $("corner").onclick = () => {
    void saveSettings({ x: 1, y: 0 });
    notify("The card is back at the top right.");
  };
  void bindSites($("sites"));
  chrome.storage.onChanged.addListener((_, area) => {
    if (area === "local") void load();
  });
  route();
  void load();
})();
