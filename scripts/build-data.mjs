// Turns WordNet (meanings) and SUBTLEX (how common each word is in film and TV
// subtitles) into small per-letter JSON files the extension can load instantly.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { baseForms } from '../src/engine/morph.ts';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const dict = path.join(root, 'node_modules/wordnet-db/dict');
const out = path.join(root, 'src/static/data');
const read = (f) => fs.readFileSync(path.join(dict, f), 'utf8').split('\n').filter((l) => l && !l.startsWith('  '));
const FILES = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' };
const SIMPLE = /^[a-z]+(?:-[a-z]+)*$/;

// ---------- WordNet ----------
const synsets = new Map();
for (const [pos, file] of Object.entries(FILES)) {
  for (const line of read(`data.${file}`)) {
    const bar = line.indexOf('| ');
    const f = line.slice(0, bar).trim().split(' ');
    const wordCount = parseInt(f[3], 16);
    const words = [];
    for (let i = 0; i < wordCount; i++) words.push(f[4 + i * 2].replace(/\((a|p|ip)\)$/, ''));
    let p = 4 + wordCount * 2;
    const pointers = [];
    for (let n = +f[p++]; n > 0; n--, p += 4) {
      pointers.push({ sym: f[p], key: (f[p + 2] === 's' ? 'a' : f[p + 2]) + f[p + 1], from: parseInt(f[p + 3].slice(0, 2), 16), to: parseInt(f[p + 3].slice(2), 16) });
    }
    synsets.set(pos + f[0], { pos, words, pointers, gloss: line.slice(bar + 2).trim() });
  }
}

const tagCount = new Map(); // "lemma|pos+offset" -> uses in tagged text
const senseNo = new Map();
const TYPES = { 1: 'n', 2: 'v', 3: 'a', 4: 'r', 5: 'a' };
for (const line of read('index.sense')) {
  const [key, offset, number, count] = line.split(' ');
  const [lemma, rest] = key.split('%');
  const id = `${lemma}|${TYPES[rest[0]]}${offset}`;
  tagCount.set(id, +count);
  senseNo.set(id, +number);
}

const lemmas = new Map(); // lemma -> [synset key]
for (const [pos, file] of Object.entries(FILES)) {
  for (const line of read(`index.${file}`)) {
    const f = line.trim().split(/\s+/);
    if (!SIMPLE.test(f[0])) continue;
    const keys = f.slice(-+f[2]).map((o) => pos + o)
      // Leave out senses that are proper names (Paris, Hercules).
      .filter((k) => synsets.get(k)?.words.includes(f[0]));
    if (keys.length) lemmas.set(f[0], [...(lemmas.get(f[0]) ?? []), ...keys]);
  }
}
const hasPos = (lemma, pos) => lemmas.get(lemma)?.some((k) => k[0] === pos) ?? false;

// ---------- Frequency ----------
const irregular = {};
for (const [pos, name] of [['n', 'noun'], ['v', 'verb'], ['a', 'adjective']]) {
  const source = require(`wink-lexicon/src/wn-${name}-exceptions.js`);
  irregular[pos] = {};
  for (const [form, base] of Object.entries(source)) if (SIMPLE.test(form) && form !== base && lemmas.has(base)) irregular[pos][form] = base;
}
const subtlex = require('subtlex-word-frequencies');
const counts = new Map();
const names = new Set();
for (const { word, count } of subtlex) {
  const w = word.toLowerCase();
  if (/^[A-Z]/.test(word)) names.add(w);
  const bases = new Set(baseForms(w, irregular).filter((c) => hasPos(c.lemma, c.pos)).map((c) => c.lemma));
  const own = lemmas.has(w);
  if (own) counts.set(w, (counts.get(w) ?? 0) + count);
  // "wedding" says little about how well known "wed" is, so share only part of it.
  for (const b of bases) counts.set(b, (counts.get(b) ?? 0) + count * (own ? 0.3 : 1));
}
const ordered = [...lemmas.keys()].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || (a < b ? -1 : 1));
const rank = new Map();
let shared = 0;
ordered.forEach((w, i) => {
  if (i === 0 || counts.get(w) !== counts.get(ordered[i - 1])) shared = i + 1;
  rank.set(w, shared);
});

// ---------- Difficulty: "unhappily" is rare, but easy if you know "happy" ----------
const EASY_SUFFIX = /^(ly|ness|er|or|less|ful|able|ing|ed|ish|y)$/;
const links = new Map();
for (const { words, pointers } of synsets.values()) {
  for (const { sym, key, from, to } of pointers) {
    if (!from || !['+', '\\', '!'].includes(sym)) continue;
    const word = words[from - 1], other = synsets.get(key)?.words[to - 1];
    if (!word || !other || !lemmas.has(word) || !lemmas.has(other)) continue;
    const stem = other.replace(/[ey]$/, '');
    let easy = null;
    if (/^(un|non|in|im|dis|ir|il)/.test(word) && word.endsWith(other) && word.length - other.length <= 3) easy = true;
    else if (stem.length >= 3 && word.length > other.length && word.startsWith(stem)) {
      easy = EASY_SUFFIX.test(word.slice(stem.length).replace(/^i(?=ly|ness|er|ful|less)/, '').replace(/^(.)(?=er$|ing$|ed$|y$)/, (c) => (c === stem.at(-1) ? '' : c)));
    }
    if (easy !== null) links.set(word, [...(links.get(word) ?? []), [other, easy]]);
  }
}
const difficulty = new Map(rank);
for (let pass = 0; pass < 3; pass++) {
  for (const [word, bases] of links) {
    for (const [base, easy] of bases) {
      const viaBase = Math.round(easy ? difficulty.get(base) * 1.5 + 1000 : difficulty.get(base) * 2 + 2000);
      if (viaBase < difficulty.get(word)) difficulty.set(word, viaBase);
    }
  }
}

// ---------- Meanings, each written as one plain sentence ----------
const RUDE = /fuck|shit|cunt|cock|dick|bitch|whore|nigg|fag|slut|pussy|arse|asshole|tits|piss|bastard|puss|retard|spic|kike|dyke|crap|turd|twat|wank|prick|screw|bang|hump/;
const mainPos = new Map(); // part of speech a word is mostly used as
for (const [w, keys] of lemmas) {
  const n = {};
  for (const k of keys) n[k[0]] = (n[k[0]] ?? 0) + (tagCount.get(`${w}|${k}`) ?? 0) + 0.01;
  mainPos.set(w, Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]);
}
const finish = (raw) => { const text = raw.replace(/, \(/g, ' ('); return `${text[0].toUpperCase()}${text.slice(1).replace(/[.;:,\s]+$/, '')}${/[.!?…]$/.test(text) ? text.at(-1) : '.'}`; };
const clean = (gloss) => gloss.replace(/[;:,]?\s*"[\s\S]*$/, '').replace(/`([^']*)'/g, '$1').replace(/\s+/g, ' ').replace(/[;:,\s(-]+$/, '') || gloss.replace(/"/g, '');
const unbracket = (text) => { while (/\([^()]*\)/.test(text)) text = text.replace(/\s*\([^()]*\)/g, ''); return text; };

/** A very common word with the same meaning, to help out definitions of two or three words. */
function commonTwin(lemma, key) {
  return synsets.get(key).words
    .filter((w) => w !== lemma && SIMPLE.test(w) && rank.get(w) < Math.min(2500, difficulty.get(lemma) * 0.5) && senseNo.get(`${w}|${key}`) === 1
      && mainPos.get(w) === key[0] && !w.startsWith(lemma.slice(0, 4)) && !RUDE.test(w))
    .sort((a, b) => rank.get(a) - rank.get(b))[0];
}
/** Adds the second half of a definition: as another way to say it, or in brackets when it is only a note ("of rulers", "in logic"). */
function join(first, next, pos) {
  next = next.replace(/^or\b[\s-]*/, '');
  if (/^(e\.g\.|i\.e\.)$/.test(next) || /^[\w' ]+ (is|are) (formal|often|sometimes) /.test(next)) return first; // about another word, or cut off before its example
  const [word, after] = next.split(/[^a-z-]+/);
  if (pos === 'v' ? (hasPos(word, 'v') && word !== 'like') || (word.endsWith('ly') && hasPos(after, 'v')) : !/^(e\.g\.|i\.e\.|also|and|hence)[\s,]/.test(next)) return `${first}, or ${pos === 'v' ? 'to ' : ''}${next}`;
  if (first.endsWith(' of') && next.startsWith('of ')) return first + next.slice(2);
  return /[()]/.test(next) ? `${first}, ${next}` : `${first} (${next})`;
}
const LONG = 125;
function sentence(lemma, key) {
  const pos = key[0];
  let text = clean(synsets.get(key).gloss).replace(/^\((?:[^()]|\([^()]*\))*\)\s*/, '') || clean(synsets.get(key).gloss);
  if (text.length > LONG) text = unbracket(text);
  const parts = text.split(/;\s+/).map((p) => (pos === 'v' ? p.replace(/^to /, '') : p)).filter(Boolean);
  let out = (pos === 'v' ? 'to ' : '') + parts[0];
  if (parts[1] && !/^(especially|usually|often|sometimes|used|not |the |it |they )/.test(parts[1]) && pos !== 'n' && out.length + parts[1].length < LONG) out = join(out, parts[1], pos);
  else if (parts[1] && out.length + parts[1].length < LONG) out += `; ${parts[1]}`;
  if (out.length > LONG + 20) out = `${out.slice(0, out.lastIndexOf(' ', LONG)).replace(/[,;\s]+$/, '')}…`;
  const twin = out.length < 48 && commonTwin(lemma, key);
  return finish(twin && !out.includes(twin) ? `${out}; similar to “${twin}”` : out);
}
/** "betrayal: an act of deliberate betrayal", "restrict: place restrictions on" */
const circular = (w, gloss) => new RegExp(`\\b${w.length > 5 ? w.slice(0, Math.max(5, w.length - 3)) : `${w}\\b`}`).test(gloss);

const shards = {};
for (const w of ordered) {
  if (w.length < 2 || (w.length <= 3 && (counts.get(w) ?? 0) < 20)) continue;
  const total = {}, size = {};
  const senses = lemmas.get(w).map((k) => ({ k, n: tagCount.get(`${w}|${k}`) ?? 0, s: senseNo.get(`${w}|${k}`) ?? 9, circular: Number(k[0] !== 'r' && circular(w, clean(synsets.get(k).gloss))) }));
  for (const { k, n } of senses) { total[k[0]] = (total[k[0]] ?? 0) + n; size[k[0]] = (size[k[0]] ?? 0) + 1; }
  const count = {};
  const kept = senses
    .sort((a, b) => total[b.k[0]] - total[a.k[0]] || size[b.k[0]] - size[a.k[0]] || 'avnr'.indexOf(a.k[0]) - 'avnr'.indexOf(b.k[0]) || a.circular - b.circular || b.n - a.n || a.s - b.s)
    .filter((s) => (count[s.k[0]] = (count[s.k[0]] ?? 0) + 1) <= 3)
    .map((s) => [s.k[0], sentence(w, s.k)]);
  (shards[w[0]] ??= {})[w] = names.has(w) ? [difficulty.get(w), kept, 1] : [difficulty.get(w), kept];
}

// Meanings written for this project come before the dictionary's own.
const written = new Map();
const write = (w, pos, text) => written.get(w)?.some((s) => s[0] === pos) ? (() => { throw new Error(`"${w} ${pos}" is in the meanings list twice`); })() : written.set(w, [...(written.get(w) ?? []), [pos, finish(pos === 'v' && !text.startsWith('to ') ? `to ${text}` : text)]]);
for (const file of fs.readdirSync(path.join(root, 'data-src')).filter((n) => /^meanings.*\.txt$/.test(n)).sort()) {
  for (const [i, line] of fs.readFileSync(path.join(root, 'data-src', file), 'utf8').split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const m = /^([a-z-]+) ([nvarx]) (.+)$/.exec(line);
    if (!m) throw new Error(`${file}:${i + 1} should look like "word n meaning": ${line}`);
    write(m[1], m[2], m[3]);
  }
}
const surfaceRank = new Map(subtlex.map((x, i) => [x.word.toLowerCase(), i + 1]));
for (const [w, senses] of written) {
  const entry = ((shards[w[0]] ??= {})[w] ??= [Math.min(surfaceRank.get(w) ?? 25000, 25000), []]);
  entry[1].unshift(...senses);
}

// ---------- Level check words ----------
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const bins = new Map();
for (const w of ordered) {
  const r = rank.get(w);
  if (r < 400 || r > 36000 || links.has(w) || names.has(w) || w.length < 4 || w.length > 12 || w.includes('-') || RUDE.test(w) || /naked|breast|booby|sexual|pubescent/.test(w)) continue;
  if (baseForms(w, irregular).some((c) => hasPos(c.lemma, c.pos))) continue;
  if ((counts.get(w) ?? 0) < 2 || !lemmas.get(w).some((k) => tagCount.get(`${w}|${k}`))) continue; // must appear in real text
  const bin = Math.floor(Math.log(r / 400) / 0.12);
  bins.set(bin, [...(bins.get(bin) ?? []), w]);
}
const quiz = [...bins.entries()].sort((a, b) => a[0] - b[0])
  .flatMap(([, words]) => words.sort((a, b) => hash(a) - hash(b)).slice(0, 8))
  .map((w) => [w, rank.get(w)]).sort((a, b) => a[1] - b[1]);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (const [letter, shard] of Object.entries(shards)) {
  const text = JSON.stringify(shard);
  bytes += text.length;
  fs.writeFileSync(path.join(out, `${letter}.json`), text);
}
const common = subtlex.slice(0, 3000).map((x) => x.word.toLowerCase());
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ common, irregular, quiz }));
fs.copyFileSync(path.join(root, 'node_modules/wordnet-db/LICENSE'), path.join(out, 'WORDNET-LICENSE.txt'));
console.log(`${Object.values(shards).reduce((n, s) => n + Object.keys(s).length, 0)} words (${written.size} with hand-written meanings), ${(bytes / 1e6).toFixed(1)} MB, ${quiz.length} level-check words`);
