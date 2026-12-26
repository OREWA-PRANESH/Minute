"use strict";
(() => {
  // src/shared/report.ts
  var PAGE = "https://github.com/OREWA-PRANESH/MeanIt/issues/new";
  var LONGEST = 6e3;
  var LINE = 200;
  var MOST = 3500;
  var flat = (text) => {
    const letters = [...text.replace(/`/g, "'").replace(/\s+/g, " ").trim()].slice(0, LINE);
    while (new URLSearchParams([["", letters.join("")]]).toString().length * 5 / 3 > MOST) letters.pop();
    return letters.join("");
  };
  function reportPage(reports, version) {
    const page = (some) => {
      const names = some.map((r) => r.word), more = names.length - 3;
      const title = `Wrong meaning${names.length > 1 ? "s" : ""}: ${names.slice(0, 3).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
      const blocks = some.map((r) => `Word:      ${flat(r.word)} (${flat(r.pos)})
Shown:     ${flat(r.def)}
Line:      ${flat(r.line)}
Should be: `);
      return `${PAGE}?${new URLSearchParams({ title, body: `If you know the right meaning, write it after "Should be". You can also leave it empty.

\`\`\`
${blocks.join("\n\n")}
\`\`\`

MeanIt ${version}` })}`;
    };
    let count = 1;
    while (count < reports.length && encodeURIComponent(page(reports.slice(0, count + 1))).length <= LONGEST) count++;
    return { url: page(reports.slice(0, count)), count };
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
  var send = (message) => chrome.runtime.sendMessage(message);
  async function getSettings() {
    return { ...DEFAULTS, ...(await chrome.storage.local.get("settings")).settings };
  }
  var saving = Promise.resolve();
  function saveSettings(change) {
    saving = saving.catch(() => {
    }).then(async () => chrome.storage.local.set({ settings: { ...await getSettings(), ...change } }));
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

  // src/pages/popup.ts
  var open = (page) => {
    void chrome.tabs.create({ url: chrome.runtime.getURL(page) });
    window.close();
  };
  async function showStatus(enabled) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url ?? "";
    const builtIn = /^https?:\/\/([\w-]+\.)*(youtube|netflix|crunchyroll|hotstar|primevideo)\.com\//.test(url);
    const last = tab?.id ? await send({ type: "tab", tabId: tab.id }) : null;
    $("sites-row").hidden = builtIn;
    $("status").textContent = !enabled ? "MeanIt is off. No words will be explained." : last && Date.now() - last < 6e4 ? "Reading the subtitles on this page." : builtIn || $("sites").checked ? `No subtitles seen in this tab yet. Turn on English subtitles in the player${/crunchyroll\.com\/(.+\/)?watch\//.test(url) ? ", or reload the page if it was open before you added MeanIt" : ""}.` : "MeanIt is not on for this site yet. Turn this on to use it on every video site.";
  }
  async function showReports() {
    const all = Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith("r:"));
    const fresh = all.filter(([, r]) => !r.opened).sort((a, b) => a[1].at - b[1].at), list = fresh.length ? fresh : all, keys = list.map(([k]) => k);
    const forget = async () => {
      await chrome.storage.local.remove(keys);
      await showReports();
    };
    const mark = (some, opened) => chrome.storage.local.set(Object.fromEntries(some.map(([k, r]) => [k, { ...r, opened }])));
    const say = (text, note, yes, no) => {
      $("reports-text").textContent = text;
      $("reports-note").textContent = note;
      $("reports-yes").textContent = yes;
      $("reports-no").textContent = no;
    };
    $("reports").hidden = !list.length;
    if (!list.length) return;
    const many = list.length > 1;
    if (fresh.length) {
      say(`${list.length} wrong meaning${many ? "s" : ""} to report`, "You can check it on GitHub before you post it. Needs a free GitHub account.", "Report on GitHub", many ? "Delete them" : "Delete it");
      $("reports-yes").onclick = async () => {
        const { url, count } = reportPage(list.map(([, r]) => r), chrome.runtime.getManifest().version);
        await mark(list.slice(0, count), true);
        await showReports();
        void chrome.tabs.create({ url });
      };
      $("reports-no").onclick = forget;
    } else {
      say(`Did you post your report${many ? "s" : ""}?`, "MeanIt cannot see this, so it keeps them until you answer.", "Yes, posted", "No, not yet");
      $("reports-yes").onclick = forget;
      $("reports-no").onclick = async () => {
        await mark(list, false);
        await showReports();
      };
    }
  }
  async function main() {
    drawScene($("scene"), 0.94);
    const settings = await getSettings();
    const toggle = $("enabled");
    toggle.checked = settings.enabled;
    $("onoff").textContent = settings.enabled ? "On" : "Off";
    toggle.onchange = async () => {
      $("onoff").textContent = toggle.checked ? "On" : "Off";
      await saveSettings({ enabled: toggle.checked });
      await showStatus(toggle.checked);
    };
    await bindSites($("sites"));
    $("sites").addEventListener("change", () => setTimeout(() => showStatus(toggle.checked), 300));
    bindChoice("amount", settings.amount, (v) => void saveSettings({ amount: v }));
    const saved = (await getWords()).filter((w) => w.status === "saved").length;
    $("library").textContent = saved ? `My vocabulary (${saved})` : "My vocabulary";
    $("library").onclick = () => open("library.html");
    $("check").textContent = settings.levelChecked ? `Level: ${roundLevel(settings.level)} words` : "Check my level";
    $("check").onclick = () => open("welcome.html");
    $("guide").onclick = () => open("welcome.html?guide");
    await showReports();
    await showStatus(settings.enabled);
    $("search").onsubmit = async (e) => {
      e.preventDefault();
      const word = $("query").value.trim();
      if (!word) return;
      const found = await send({ type: "lookup", word });
      if (!found) {
        $("result").replaceChildren(el("p", { className: "dim", textContent: `\u201C${word}\u201D isn't in the dictionary. Check the spelling, or try one word at a time.` }));
        return;
      }
      const { card, senses } = found;
      const save = el("button", { textContent: card.saved ? "Saved" : "Save", disabled: card.saved });
      let saved2 = false, before = Promise.resolve(null);
      save.onclick = () => {
        const on = saved2 = !saved2;
        save.textContent = on ? "Undo save" : "Save";
        before = before.then((record) => send(on ? { type: "mark", card, status: "saved", line: "", source: "", url: "" } : { type: "restore", word: card.word, record }));
      };
      $("result").replaceChildren(el(
        "div",
        { className: "found" },
        el("div", { className: "row" }, el("span", {}, el("span", { className: "word", textContent: card.word }), " ", el("span", { className: "dim", textContent: card.pos })), save),
        el("p", { textContent: card.def }),
        ...senses.filter(([, d]) => d !== card.def).slice(0, 2).map(([p, d]) => el("p", { className: "dim", textContent: p && p !== card.pos ? `${p}: ${d}` : d }))
      ));
    };
  }
  void main();
})();
