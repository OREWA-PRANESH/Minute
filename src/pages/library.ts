import { levelName } from '../engine/level.ts';
import { icon } from '../shared/card.ts';
import type { Settings, WordRecord } from '../shared/types.ts';
import { $, bindChoice, bindSites, el, ExampleCard, getSettings, getWords, roundLevel, saveSettings } from './common.ts';
import { arrange, bump, enter, revive } from './motion.ts';
import { DAWN, drawScene, NIGHT, SUNSET, type Look } from './scene.ts';

type Row = WordRecord & { word: string };
type View = 'saved' | 'known' | 'settings';
let rows: Row[] = [];
let view: View = 'saved';
let tab: 'saved' | 'known' = 'saved';
let shown: Row[] = []; // the words in the list now, in order
let chosen = ''; // the word on the screen
let at = 0; // its place in the list
let leaveTo = 0; // which way the next removed word leaves
let toastTimer = 0;

const visible = () => {
  const q = $<HTMLInputElement>('filter').value.trim().toLowerCase();
  const sort = $<HTMLSelectElement>('sort').value;
  const list = rows.filter((r) => r.status === tab && (!q || `${r.word} ${r.def} ${r.line} ${r.source}`.toLowerCase().includes(q)));
  if (sort === 'az') list.sort((a, b) => a.word.localeCompare(b.word));
  if (sort === 'hard') list.sort((a, b) => b.rank - a.rank);
  if (sort === 'show') {
    const newest = new Map<string, number>(); // shows in the order they were last watched
    for (const r of list) newest.set(r.source, Math.max(newest.get(r.source) ?? 0, r.at));
    list.sort((a, b) => Number(!a.source) - Number(!b.source) || newest.get(b.source)! - newest.get(a.source)! || a.source.localeCompare(b.source) || b.at - a.at);
  }
  return list;
};
const midnight = () => new Date().setHours(0, 0, 0, 0);
/** The heading a word goes under. */
function groupOf(r: Row): string {
  const sort = $<HTMLSelectElement>('sort').value;
  if (sort === 'show') return r.source || 'Looked up by you';
  if (sort !== 'new') return '';
  return r.at >= midnight() ? 'Today' : r.at >= midnight() - 6 * 86_400_000 ? 'This week' : 'Earlier';
}

/** The subtitle line with the word picked out, matching inflected forms by their shared start. */
function quote(r: Row): Node[] {
  const stem = r.word.slice(0, Math.max(3, r.word.length - 2)).replace(/[^\w]/g, '\\$&');
  const m = new RegExp(`\\b${stem}[\\w'’-]*`, 'i').exec(r.line);
  if (!m) return [document.createTextNode(r.line)];
  return [document.createTextNode(r.line.slice(0, m.index)), el('mark', { textContent: m[0] }), document.createTextNode(r.line.slice(m.index + m[0].length))];
}

async function put(word: string, record: WordRecord | null) {
  if (record) await chrome.storage.local.set({ [`w:${word}`]: record }); else await chrome.storage.local.remove(`w:${word}`);
}
function change(r: Row, next: WordRecord | null, message: string) {
  const { word, ...before } = r;
  leaveTo = next ? 70 : -70;
  void put(word, next);
  notify(message, el('button', { textContent: 'Undo', onclick: () => { chosen = word; void put(word, before); hideToast(); } }));
}
function move(r: Row) {
  const { word, ...record } = r;
  const status = r.status === 'saved' ? 'known' : 'saved';
  change(r, { ...record, status, at: Date.now() }, status === 'known' ? `MeanIt won't explain “${word}” any more` : `“${word}” is saved again`);
}
function notify(message: string, ...action: Node[]) {
  $('toast').replaceChildren(message, ...action);
  $('toast').hidden = false;
  enter([$('toast')], 40);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, 6000);
}
const hideToast = () => { clearTimeout(toastTimer); $('toast').hidden = true; };

// ---------- The list ----------
const nodes = new Map<string, HTMLElement>(); // reused, so words can glide when the order changes
function rowFor(r: Row): HTMLElement {
  let li = nodes.get(r.word);
  if (!li) {
    const pick = el('button', { className: 'pick', onclick: () => choose(r.word) }, el('span', { className: 'name', textContent: r.word }), el('span', { className: 'short' }));
    const quick = el('button', { className: 'round quick' });
    li = el('li', { className: 'row' }, pick, quick);
    nodes.set(r.word, li);
  }
  revive(li);
  li.querySelector('.short')!.textContent = r.def;
  const quick = li.querySelector<HTMLButtonElement>('.quick')!;
  const label = r.status === 'saved' ? `I know “${r.word}” now` : `Save “${r.word}” again`;
  if (quick.title !== label) {
    quick.title = label;
    quick.setAttribute('aria-label', label);
    quick.replaceChildren(icon(r.status === 'saved' ? 'know' : 'save'));
  }
  quick.onclick = () => move(rows.find((x) => x.word === r.word)!);
  return li;
}
const headings = new Map<string, HTMLElement>();
function heading(text: string) {
  let li = headings.get(text);
  if (!li) headings.set(text, (li = el('li', { className: 'group', textContent: text, title: text })));
  revive(li);
  return li;
}
function count(id: string, n: number) {
  if ($(id).textContent === String(n)) return;
  if ($(id).textContent) bump($(id));
  $(id).textContent = String(n);
}
function render() {
  const n = (status: string) => rows.filter((r) => r.status === status).length;
  count('n-saved', n('saved'));
  count('n-known', n('known'));
  const total = n(tab), week = rows.filter((r) => r.status === 'saved' && r.at >= midnight() - 6 * 86_400_000).length;
  $('title').textContent = tab === 'saved' ? 'My vocabulary' : 'Words you know';
  $('intro').textContent = tab === 'known' ? "MeanIt doesn't explain these any more" : total ? `${total} saved, ${week} new this week` : 'Words you save while watching land here';
  $('tools').hidden = !total;

  shown = visible();
  const items: HTMLElement[] = [];
  let group = '';
  for (const r of shown) {
    const name = groupOf(r);
    if (name && name !== group) items.push(heading((group = name)));
    items.push(rowFor(r));
  }
  arrange($('list'), items, leaveTo);
  leaveTo = 0;
  $<HTMLButtonElement>('export').disabled = !shown.length;
  // Keep the same word on the screen. If it left, show the one that took its place.
  const same = shown.findIndex((r) => r.word === chosen);
  show(same >= 0 ? same : Math.min(at, shown.length - 1));
}

// ---------- The screen ----------
const scenes = [drawScene($('scene-a') as HTMLCanvasElement, 0.76), drawScene($('scene-b') as HTMLCanvasElement, 0.76)];
let front = 0, look = '', drawn = '';
/** Every show gets its own city and its own time of day. */
function setLook(source: string) {
  if (source === look) return;
  look = source;
  let hash = 7;
  for (const c of source) hash = (hash * 31 + c.charCodeAt(0)) % 99991;
  const base: Look = source ? [SUNSET, NIGHT, DAWN][(hash >> 4) % 3] : SUNSET;
  front = 1 - front;
  scenes[front](source ? { ...base, seed: hash + 1 } : base);
  $('scene-a').style.opacity = String(1 - front);
  $('scene-b').style.opacity = String(front);
}
function choose(word: string) { show(shown.findIndex((r) => r.word === word)); }
function show(index: number) {
  const r = shown[index], forward = index >= at;
  for (const b of $('list').querySelectorAll('.pick[aria-current]')) b.removeAttribute('aria-current');
  $('screen').classList.toggle('blank', !r);
  if (!r) { $('list').style.setProperty('--tall', '0px'); return blank(); }
  at = index;
  chosen = r.word;
  const li = nodes.get(r.word)!;
  li.querySelector('.pick')!.setAttribute('aria-current', 'true');
  $('list').style.setProperty('--at', `${li.offsetTop}px`);
  $('list').style.setProperty('--tall', `${li.offsetHeight}px`);
  $('count').textContent = `${index + 1} of ${shown.length}`;
  $('through').style.setProperty('--part', String((index + 1) / shown.length));
  $<HTMLButtonElement>('back').disabled = index === 0;
  $<HTMLButtonElement>('forward').disabled = index === shown.length - 1;

  const now = JSON.stringify(r);
  if (now === drawn) return;
  drawn = now;
  setLook(r.source);
  $('from').replaceChildren(/^https?:/.test(r.url) && r.source ? el('a', { href: r.url, target: '_blank', rel: 'noreferrer', title: 'Open this video', textContent: r.source }) : r.source);
  $('word').textContent = r.word;
  $('pos').textContent = r.pos;
  $('def').textContent = r.def;
  $('links').replaceChildren();
  $('said').replaceChildren(...(r.line ? [el('span', { className: 'subtitle' }, ...quote(r))] : []));
  $('move').replaceChildren(icon(r.status === 'saved' ? 'know' : 'save'), r.status === 'saved' ? 'I know it now' : 'Save again');
  $('move').onclick = () => move(r);
  $('remove').onclick = () => change(r, null, `Removed “${r.word}”`);
  enter([$('word'), $('pos'), $('def'), $('said')], forward ? 26 : -26);
}
/** Nothing to show: say what to do next. */
function blank() {
  const searching = rows.some((r) => r.status === tab);
  const [title, text] = searching ? ['No match', 'No word, meaning or show matches your search.']
    : tab === 'saved' ? ['No saved words yet', 'Play something with English subtitles. When a card explains a word you want to keep, press the bookmark, and it appears here with the line it came from.']
    : ['Nothing here yet', 'Press the tick on a card and MeanIt stops explaining that word.'];
  if (drawn === title) return;
  drawn = title;
  setLook('');
  $('word').textContent = title;
  $('pos').textContent = '';
  $('def').textContent = text;
  $('links').replaceChildren(...(searching ? [el('button', { className: 'main', textContent: 'Clear the search', onclick: () => { $<HTMLInputElement>('filter').value = ''; render(); } })] : [
    el('button', { className: 'main', textContent: 'Open YouTube', onclick: () => { location.href = 'https://www.youtube.com/'; } }),
    el('button', { className: 'act', textContent: "See the card's shortcut keys", onclick: () => { location.href = 'welcome.html?guide'; } })]));
  enter([$('word'), $('def'), $('links')]);
}
function step(by: number) {
  const to = Math.min(shown.length - 1, Math.max(0, at + by));
  if (!shown.length || to === at) return;
  const inList = document.activeElement?.closest('#list');
  show(to);
  const pick = nodes.get(chosen)!.querySelector<HTMLElement>('.pick')!;
  if (inList) pick.focus({ preventScroll: true });
  const r = pick.getBoundingClientRect();
  if (r.top < 160 || r.bottom > innerHeight - 40) scrollBy({ top: r.top - innerHeight * 0.4, behavior: 'smooth' });
}
document.addEventListener('keydown', (e) => {
  if (view === 'settings' || e.ctrlKey || e.altKey || e.metaKey) return;
  const typing = e.target instanceof HTMLInputElement, listing = e.target instanceof HTMLSelectElement;
  if (e.key === '/' && !typing) { e.preventDefault(); $('filter').focus(); }
  if (e.key === 'Escape' && typing) { $<HTMLInputElement>('filter').value = ''; $('filter').blur(); render(); }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !listing) { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1); }
});

function exportCsv() {
  // A leading "-" or "=" would make a spreadsheet treat a subtitle as a formula.
  const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = visible().map((r) => [r.word, r.pos, r.def, r.line, r.source, new Date(r.at).toISOString().slice(0, 10)].map(cell).join(','));
  const url = URL.createObjectURL(new Blob([`\ufeffWord,Type,Meaning,Subtitle,From,Date\n${lines.join('\n')}\n`], { type: 'text/csv' }));
  el('a', { href: url, download: `meanit-${tab}-words.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------- Settings ----------
const example = new ExampleCard();
const EXAMPLES = [
  { word: 'preposterous', pos: 'adjective', def: 'So unreasonable that it is ridiculous.', saved: false },
  { word: 'audacious', pos: 'adjective', def: 'Brave and willing to take shocking risks.', saved: true },
  { word: 'futile', pos: 'adjective', def: 'Having no chance of success.', saved: false },
];
/** Slide, or type an exact number. Saved when you are done, so a half-typed number never counts. */
function bindSeconds(now: number) {
  const slide = $<HTMLInputElement>('seconds-slide'), box = $<HTMLInputElement>('seconds');
  const set = (n: number) => { slide.value = box.value = String(n); };
  set(now);
  slide.oninput = () => { box.value = slide.value; };
  slide.onchange = () => void saveSettings({ seconds: Number(slide.value) });
  box.onchange = () => {
    const seconds = box.value ? Math.min(Number(box.max), Math.max(Number(box.min), Math.round(Number(box.value)))) : now;
    set(seconds);
    void saveSettings({ seconds });
  };
}
let previewed = '';
async function settings() {
  const s = await getSettings();
  $('level').replaceChildren(...(s.levelChecked ? ['You know about ', el('b', { textContent: `${roundLevel(s.level)} words` })] : [el('b', { textContent: 'Check my level' })]));
  $('check').title = s.levelChecked ? `${levelName(s.level)}. Press to check again` : 'A one-minute check';
  const bars = [2500, 5000, 9000, 16000].filter((n) => s.level >= n).length;
  $('gauge').querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('on', i <= bars));
  bindChoice('amount', s.amount, (v) => void saveSettings({ amount: v as Settings['amount'] }));
  bindChoice('shade', s.shade, (v) => void saveSettings({ shade: v as Settings['shade'] }));
  bindSeconds(s.seconds);
  for (const key of ['maxCards', 'scale'] as const) bindChoice(key, String(s[key]), (v) => void saveSettings({ [key]: Number(v) }));
  $('preview-card').style.setProperty('--x', String(s.x));
  $('preview-card').style.setProperty('--y', String(s.y));
  $<HTMLButtonElement>('corner').disabled = s.x === 1 && s.y === 0;
  const key = [s.maxCards, s.shade, s.scale].join();
  if (key !== previewed) example.show(EXAMPLES.slice(0, s.maxCards), s, innerWidth < 860 ? 12 : 14.5);
  previewed = key;
}

function slideTabs() {
  const on = document.querySelector<HTMLElement>('nav a[aria-current]');
  if (!on) return; // the first load, before the page is chosen
  const nav = on.parentElement!;
  nav.style.setProperty('--at', `${on.offsetLeft}px`);
  nav.style.setProperty('--wide', `${on.offsetWidth}px`);
}
function route() {
  const name = location.hash.slice(1), before = view;
  view = name === 'known' || name === 'settings' ? name : 'saved';
  if (view !== 'settings' && view !== tab) { tab = view; at = 0; chosen = ''; $<HTMLInputElement>('filter').value = ''; }
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.getAttribute('href') === `#${view}`);
  $('words').hidden = view === 'settings';
  $('settings').hidden = view !== 'settings';
  scrollTo(0, 0);
  slideTabs();
  if ((before === 'settings') !== (view === 'settings')) enter([...$(view === 'settings' ? 'settings' : 'words').children], 18);
  render();
}

async function load() { rows = await getWords(); render(); slideTabs(); await settings(); }
drawScene($('preview-scene') as HTMLCanvasElement, 0.8);
$('preview-card').append(example.host);
$('back').append(icon('back'));
$('forward').append(icon('forward'));
$('remove').append(icon('remove'), 'Remove');
$('back').onclick = () => step(-1);
$('forward').onclick = () => step(1);
addEventListener('hashchange', route);
addEventListener('resize', () => { if (view !== 'settings') show(at); });
$('filter').oninput = render;
$('sort').onchange = render;
$('export').onclick = exportCsv;
$('check').onclick = () => { location.href = 'welcome.html'; };
$('corner').onclick = () => { void saveSettings({ x: 1, y: 0 }); notify('The card is back at the top right'); };
void bindSites($<HTMLInputElement>('sites'));
chrome.storage.onChanged.addListener((_, area) => { if (area === 'local') void load(); });
void load().then(route);
