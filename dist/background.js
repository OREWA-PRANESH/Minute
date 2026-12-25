"use strict";
(() => {
  // src/engine/morph.ts
  var RULES = {
    n: [["ses", "s"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["men", "man"], ["ies", "y"], ["s", ""]],
    v: [["ies", "y"], ["ied", "y"], ["es", "e"], ["es", ""], ["s", ""], ["ed", "e"], ["ed", ""], ["ing", "e"], ["ing", ""]],
    a: [["ier", "y"], ["iest", "y"], ["er", ""], ["er", "e"], ["est", ""], ["est", "e"]]
  };
  function baseForms(word, irregular) {
    const out = [];
    const add = (lemma, pos) => {
      if (lemma.length > 1 && lemma !== word && !out.some((c) => c.lemma === lemma && c.pos === pos)) out.push({ lemma, pos });
    };
    for (const pos of ["v", "n", "a"]) {
      const special = Object.hasOwn(irregular[pos], word) ? irregular[pos][word] : void 0;
      if (special) {
        add(special, pos);
        continue;
      }
      if (pos === "n" && /(ss|us|is)$/.test(word)) continue;
      for (const [suffix, replacement] of RULES[pos]) {
        if (!word.endsWith(suffix) || word.length - suffix.length < 2) continue;
        const stem = word.slice(0, -suffix.length);
        add(stem + replacement, pos);
        if (!replacement && suffix !== "s" && suffix !== "es" && /([b-df-hj-np-tv-z])\1$/.test(stem)) add(stem.slice(0, -1), pos);
      }
    }
    return out;
  }

  // src/engine/engine.ts
  var POS_NAMES = { n: "noun", v: "verb", a: "adjective", r: "adverb", x: "" };
  var AMOUNT = { fewer: 1.5, balanced: 0.9, more: 0.55 };
  var set = (words2) => new Set(words2.split(" "));
  var BEFORE_NOUN = set("the a an this that these those my your his her its our their some any no every each another of with without for");
  var BEFORE_VERB = set("to will would can could should shall must may might don't didn't doesn't won't can't cannot couldn't wouldn't shouldn't let's i you we they he she who i'll you'll we'll they'll he'll she'll i'd you'd we'd they'd gonna please never");
  var BEFORE_ADJ = set("is are was were be been am being so very too pretty really more most quite feel feels felt look looks seem seems i'm you're he's she's it's we're they're that's");
  var BEFORE_VERB_S = set("he she it who that this which never");
  var FUNCTION = set("the a an and or but if of in on at to from by with for as is are was were be been am it he she they we you i me him her them us that this who what when where why how not no so than then there here all just now up down out off over");
  var DETERMINER = set("the a an my your his her its our their this that these those some any no every each another");
  var newTabState = () => ({ names: /* @__PURE__ */ new Set(), words: 0, english: 0 });
  function tokenize(raw) {
    const text = raw.replace(/<[^>]*>/g, " ").replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/(^|\n)([\s\->]*)[A-Z][\w.']*(?: [A-Z][\w.']*){0,2}:(?=\s|$)/g, "$1$2");
    const tokens = [];
    let end = 0;
    for (const m of text.matchAll(/[A-Za-z]+(?:['-][A-Za-z]+)*(?:(?<=in)'(?![A-Za-z]))?/g)) {
      const gap = text.slice(end, m.index);
      end = m.index + m[0].length;
      if (/[\w]$/.test(gap) || /^\d/.test(text.slice(end))) continue;
      tokens.push({
        text: m[0],
        lower: m[0].toLowerCase(),
        start: tokens.length === 0 || /[.?!:;"“”\n\-–—♪♫#*[\]()…]/.test(gap.replace(/\n(?!\s*[-–—♪[(])/g, " ")),
        shout: m[0].length > 1 && m[0] === m[0].toUpperCase()
      });
    }
    return tokens;
  }
  function readings(lower) {
    if (lower.endsWith("in'")) return [[lower.slice(0, -1) + "g"]];
    const word = lower.replace(/(n't|'(s|d|m|ll|re|ve|em))$/, "");
    if (word.includes("'")) return [];
    return word.includes("-") ? [[word], word.split("-")] : [[word]];
  }
  var Engine = class {
    common;
    shards = /* @__PURE__ */ new Map();
    meta;
    load;
    constructor(meta, load) {
      this.meta = meta;
      this.load = load;
      this.common = new Map(meta.common.map((w, i) => [w, i + 1]));
    }
    async entry(word) {
      const letter = word[0];
      if (!letter || letter < "a" || letter > "z") return void 0;
      let shard = this.shards.get(letter);
      if (!shard) {
        shard = this.load(letter);
        shard.catch(() => this.shards.delete(letter));
        this.shards.set(letter, shard);
      }
      const s = await shard;
      return Object.hasOwn(s, word) ? s[word] : void 0;
    }
    /** Finds the dictionary word behind a form seen in a subtitle. */
    async resolve(word, hint, passive = false, before = "") {
      const own = await this.entry(word);
      const bases = [];
      for (const c of baseForms(word, this.meta.irregular)) {
        const entry = await this.entry(c.lemma);
        if (entry?.[1].some((s) => s[0] === c.pos)) bases.push({ word: c.lemma, pos: c.pos, entry });
      }
      bases.sort((a, b) => a.entry[0] - b.entry[0]);
      if (!own && !bases.length) return null;
      const rank = Math.min(own?.[0] ?? Infinity, bases[0]?.entry[0] ?? Infinity, this.common.get(word) ?? Infinity);
      const want = !word.endsWith("s") ? hint : BEFORE_VERB_S.has(before) ? "v" : BEFORE_VERB.has(before) || hint === "a" ? "n" : hint;
      const base = bases.find((b) => b.pos === want) ?? bases.find((b) => b.word === bases[0].word && b.pos === b.entry[1][0][0]) ?? bases[0];
      const verb = bases.find((b) => b.pos === "v");
      const inflected = /(ed|ing)$/.test(word) && verb && (!own || verb.entry[0] <= own[0] * 1.5);
      const ownFits = own && (!inflected || hint !== "v" && !passive && own[1].some((s) => s[0] === hint));
      if (ownFits) return { word, entry: own, rank, pos: hint };
      const pick = inflected ? verb : base;
      if (!pick) return { word, entry: own, rank, pos: hint };
      return { word: pick.word, entry: pick.entry, rank, pos: pick.pos };
    }
    hint(tokens, i, before) {
      const next = tokens[i + 1];
      const after = next && !next.start ? next.lower : "";
      if (tokens[i].lower.endsWith("ly")) return null;
      if (BEFORE_VERB.has(before)) return "v";
      if (BEFORE_ADJ.has(before)) return DETERMINER.has(after) ? "v" : "a";
      if (BEFORE_NOUN.has(before)) return after && !FUNCTION.has(after) && !BEFORE_ADJ.has(after) && !BEFORE_VERB.has(after) ? "a" : "n";
      if (DETERMINER.has(after) || after === "him" || after === "them" || after === "me" || after === "us") return "v";
      return null;
    }
    card(found, surface, viewer2) {
      const [, senses] = found.entry;
      const sense = senses.find((s) => s[0] === found.pos) ?? (found.pos === "a" ? senses.find((s) => s[0] === "n") : void 0) ?? senses[0];
      return {
        word: found.word,
        surface,
        pos: POS_NAMES[sense[0]],
        def: sense[1],
        rank: found.rank,
        saved: viewer2.status(found.word) === "saved"
      };
    }
    /** Words in a subtitle line this viewer probably does not know, hardest first. */
    async analyse(text, viewer2, tab = newTabState()) {
      const tokens = tokenize(text);
      if (!tokens.length) return [];
      let hits = 0;
      for (const t of tokens) {
        const forms = readings(t.lower)[0] ?? [];
        if (this.common.has(t.lower) || forms.some((w) => this.common.has(w))) hits++;
        else if (forms.length && await this.resolve(forms[0], null)) hits += 0.6;
      }
      const english = (tab.english + hits) / (tab.words + tokens.length);
      tab.words = tab.words * 0.85 + tokens.length;
      tab.english = tab.english * 0.85 + hits;
      if (english < 0.5) return [];
      const shouting = tokens.length > 1 && tokens.every((t) => t.shout || t.lower === "i");
      const threshold = viewer2.level * AMOUNT[viewer2.amount];
      const cards = /* @__PURE__ */ new Map();
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        const capital = !shouting && t.text[0] !== t.lower[0];
        if (capital && !t.start && !t.shout) {
          tab.names.add(t.lower.replace(/'s$/, ""));
          continue;
        }
        const before = t.start ? "" : tokens[i - 1]?.lower ?? "";
        const hint = this.hint(tokens, i, before);
        for (const words2 of readings(t.lower)) {
          let matched = false;
          for (const w of words2) {
            if (w.length < 3 || FUNCTION.has(w)) continue;
            const found = await this.resolve(w, words2.length > 1 ? null : hint, tokens[i + 1]?.lower === "by", words2.length > 1 ? "" : before);
            if (!found) continue;
            matched = true;
            if (tab.names.has(w) && capital) continue;
            if (capital && found.entry[2]) continue;
            const status = viewer2.status(found.word) ?? viewer2.status(w);
            if (status === "known" || status !== "saved" && found.rank <= threshold) continue;
            if (!cards.has(found.word)) cards.set(found.word, this.card(found, w, viewer2));
          }
          if (matched) break;
        }
      }
      return [...cards.values()].sort((a, b) => Number(b.saved) - Number(a.saved) || b.rank - a.rank);
    }
    /** The current meaning of a dictionary word, as the given part of speech if it has one. */
    async meaning(word, pos) {
      const senses = (await this.entry(word))?.[1];
      return (senses?.find((s) => POS_NAMES[s[0]] === pos) ?? senses?.[0])?.[1];
    }
    /** Dictionary search for any word, whatever the viewer's level. */
    async lookup(raw, viewer2) {
      const word = tokenize(raw.trim())[0]?.lower;
      if (!word) return null;
      for (const words2 of readings(word)) {
        const found = words2.length === 1 ? await this.resolve(words2[0], null) : null;
        if (found) return { card: this.card(found, words2[0], viewer2), senses: found.entry[1].map((s) => [POS_NAMES[s[0]], s[1]]) };
      }
      return null;
    }
  };

  // src/engine/level.ts
  var MIN_LEVEL = 800;
  var MAX_LEVEL = 32e3;
  var clamp = (n) => Math.round(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n)));
  var STEPS = 90;
  var GRID = Array.from({ length: STEPS }, (_, i) => Math.log(MIN_LEVEL) + i * Math.log(MAX_LEVEL / MIN_LEVEL) / (STEPS - 1));
  function shiftFor(level, rank, status) {
    if (status === "known" && rank > level) return clamp(level + Math.min(level * 0.03, (rank - level) * 0.05)) - level;
    if (status === "saved" && rank < level * 1.4) return clamp(level * 0.98) - level;
    return 0;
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

  // src/background/main.ts
  var ALL_SITES = { origins: ["*://*/*"] };
  var json = async (name) => (await fetch(chrome.runtime.getURL(`data/${name}.json`))).json();
  var settings = DEFAULTS;
  var words = /* @__PURE__ */ new Map();
  var ready = (async () => {
    const all = await chrome.storage.local.get(null);
    settings = { ...DEFAULTS, ...all.settings };
    for (const [key, value] of Object.entries(all)) if (key.startsWith("w:")) words.set(key.slice(2), value);
  })();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key === "settings") settings = { ...DEFAULTS, ...newValue };
      else if (key.startsWith("w:")) {
        if (newValue) words.set(key.slice(2), newValue);
        else words.delete(key.slice(2));
      }
    }
  });
  var engine;
  var getEngine = () => engine ??= json("meta").then((meta) => new Engine(meta, (letter) => json(letter))).catch((e) => {
    engine = void 0;
    throw e;
  });
  var viewer = () => ({ level: settings.level, amount: settings.amount, status: (w) => words.get(w)?.status });
  var tabs = /* @__PURE__ */ new Map();
  var writes = Promise.resolve();
  var inTurn = (job) => {
    const done = writes.then(job);
    writes = done.catch(() => {
    });
    return done;
  };
  async function handle(message, sender) {
    await ready;
    switch (message.type) {
      case "line": {
        const tabId = sender.tab?.id ?? -1;
        let state = tabs.get(tabId);
        if (!state) tabs.set(tabId, state = newTabState());
        void chrome.storage.session.set({ [`tab:${tabId}`]: Date.now() });
        return (await getEngine()).analyse(message.text.slice(0, 600), viewer(), state);
      }
      case "mark":
        return inTurn(() => mark(message));
      case "restore":
        return inTurn(() => put(message.word, message.record));
      case "longer":
        return inTurn(async () => {
          const record = words.get(message.word);
          if (record?.line && message.line.startsWith(record.line)) await put(message.word, { ...record, line: message.line });
        });
      case "lookup":
        return (await getEngine()).lookup(message.word, viewer());
      case "tab":
        return (await chrome.storage.session.get(`tab:${message.tabId}`))[`tab:${message.tabId}`] ?? null;
    }
  }
  async function mark({ card, status, line, source, url }) {
    const before = words.get(card.word) ?? null;
    await put(card.word, status && {
      status,
      pos: card.pos,
      def: card.def,
      rank: card.rank,
      line: line || before?.line || "",
      source: (line ? source : before?.source) || "",
      url: (line ? url : before?.url) || "",
      at: Date.now(),
      shift: shiftFor(settings.level - (before?.shift ?? 0), card.rank, status)
    });
    return before;
  }
  async function put(word, record) {
    const key = `w:${word}`, level = settings.level - (words.get(word)?.shift ?? 0) + (record?.shift ?? 0);
    const update = {};
    if (record) {
      update[key] = record;
      words.set(word, record);
    } else {
      words.delete(word);
      await chrome.storage.local.remove(key);
    }
    if (level !== settings.level) {
      settings = { ...settings, level };
      update.settings = settings;
    }
    if (Object.keys(update).length) await chrome.storage.local.set(update);
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    handle(message, sender).then(reply, (e) => {
      console.error(e);
      reply(void 0);
    });
    return true;
  });
  chrome.tabs.onRemoved.addListener((id) => {
    tabs.delete(id);
    void chrome.storage.session.remove(`tab:${id}`);
  });
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (info.url) tabs.delete(id);
  });
  async function refreshMeanings() {
    await ready;
    const update = {};
    for (const [word, record] of words) {
      const def = await (await getEngine()).meaning(word, record.pos);
      if (def && def !== record.def) update[`w:${word}`] = { ...record, def };
    }
    await chrome.storage.local.set(update);
  }
  async function syncSites() {
    const allowed = await chrome.permissions.contains(ALL_SITES);
    const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: ["all-sites"] })).length > 0;
    if (allowed && !registered) {
      await chrome.scripting.registerContentScripts([{
        id: "all-sites",
        matches: ALL_SITES.origins,
        js: ["content.js"],
        allFrames: true,
        runAt: "document_idle",
        excludeMatches: chrome.runtime.getManifest().content_scripts[0].matches
      }]);
    } else if (!allowed && registered) await chrome.scripting.unregisterContentScripts({ ids: ["all-sites"] });
  }
  async function injectOpenTabs() {
    const scripts = chrome.runtime.getManifest().content_scripts;
    for (const { js, matches, world } of scripts) {
      if (!world) continue;
      for (const tab of await chrome.tabs.query({ url: matches })) {
        if (tab.id && !tab.discarded) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: js, world }).catch(() => {
        });
      }
    }
    for (const tab of await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] })) {
      if (tab.id && !tab.discarded) chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ["content.js"] }).catch(() => {
      });
    }
  }
  var syncing = Promise.resolve();
  var sync = (inject) => {
    syncing = syncing.then(syncSites).then(() => inject ? injectOpenTabs() : void 0).catch(console.error);
  };
  chrome.permissions.onAdded.addListener(() => sync(true));
  chrome.permissions.onRemoved.addListener(() => sync(false));
  chrome.runtime.onStartup.addListener(() => sync(false));
  chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    sync(true);
    if (reason === "update") void refreshMeanings();
    if (reason === "install") void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
    if (reason === "update" && /^1\.[0-2]\./.test(previousVersion ?? "")) void chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html?guide") });
  });
})();
