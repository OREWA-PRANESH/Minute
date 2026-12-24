import { levelName } from '../engine/level.ts';
import type { Settings, WordRecord } from '../shared/types.ts';
import { $, bindChoice, bindSites, el, ExampleCard, getSettings, getWords, roundLevel, saveSettings } from './common.ts';
import { drawScene } from './scene.ts';

type Row = WordRecord & { word: string };
let rows: Row[] = [];
type View = 'saved' | 'known' | 'settings';
let view: View = 'saved';
let tab: 'saved' | 'known' = 'saved';
let toastTimer = 0;

const visible = () => {
  const q = $<HTMLInputElement>('filter').value.trim().toLowerCase();
  const sort = $<HTMLSelectElement>('sort').value;
  const list = rows.filter((r) => r.status === tab && (!q || `${r.word} ${r.def} ${r.line} ${r.source}`.toLowerCase().includes(q)));
  if (sort === 'az') list.sort((a, b) => a.word.localeCompare(b.word));
  if (sort === 'hard') list.sort((a, b) => b.rank - a.rank);
  return list;
};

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
  void put(word, next);
  notify(message, el('button', { textContent: 'Undo', onclick: () => { void put(word, before); $('toast').hidden = true; } }));
}
function notify(message: string, ...action: Node[]) {
  $('toast').replaceChildren(message, ...action);
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { $('toast').hidden = true; }, 6000);
}

function render() {
  const n = (status: string) => rows.filter((r) => r.status === status).length;
  $('n-saved').textContent = String(n('saved'));
  $('n-known').textContent = String(n('known'));
  const week = rows.filter((r) => r.status === 'saved' && Date.now() - r.at < 7 * 86_400_000).length;
  $('title').textContent = { saved: 'My vocabulary', known: 'Words you know', settings: 'Settings' }[view];
  $('intro').textContent = {
    saved: n('saved') ? `${n('saved')} saved, ${week} in the last week` : 'Words you save while watching land here',
    known: 'Minute does not explain these any more', settings: 'How the card looks and behaves over your videos',
  }[view];
  for (const a of document.querySelectorAll('nav a')) a.toggleAttribute('aria-current', a.getAttribute('href') === `#${view}`);
  $('words').hidden = view === 'settings';
  $('settings').hidden = view !== 'settings';

  const list = visible();
  $('list').replaceChildren(...list.map((r) => {
    const { word, ...record } = r;
    const other = tab === 'saved' ? 'known' : 'saved';
    return el('li', {},
      el('h3', { className: 'word' }, el('span', { className: 'name', textContent: word }), el('span', { className: 'pos', textContent: r.pos })),
      el('p', { className: 'def', textContent: r.def }),
      r.line ? el('p', { className: 'line' }, el('span', { className: 'subtitle' }, ...quote(r))) : '',
      r.source ? el('p', { className: 'from', title: r.source }, /^https?:/.test(r.url) ? el('a', { href: r.url, target: '_blank', rel: 'noreferrer', textContent: r.source }) : r.source) : '',
      el('div', { className: 'acts' },
        el('button', { textContent: tab === 'saved' ? 'I know it now' : 'Save instead', onclick: () => change(r, { ...record, status: other, at: Date.now() }, other === 'known' ? `Minute won't explain “${word}” any more.` : `Moved “${word}” to Saved.`) }),
        el('button', { className: 'quiet', textContent: 'Remove', onclick: () => change(r, null, `Removed “${word}”.`) })));
  }));
  $('empty').hidden = list.length > 0;
  const [title, text] = n(tab) ? ['No match', 'No word, meaning or show matches your search.']
    : tab === 'saved' ? ['No saved words yet', 'Play something with English subtitles. When a card explains a word you want to keep, press Save, and it appears here with the line it came from.']
    : ['Nothing here yet', 'Press “Know it” on a card and Minute stops explaining that word.'];
  $('empty').replaceChildren(el('h2', { textContent: title }), el('p', { textContent: text }));
  $<HTMLButtonElement>('export').disabled = !list.length;
}

function exportCsv() {
  // A leading "-" or "=" would make a spreadsheet treat a subtitle as a formula.
  const cell = (v: string) => `"${v.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = visible().map((r) => [r.word, r.pos, r.def, r.line, r.source, new Date(r.at).toISOString().slice(0, 10)].map(cell).join(','));
  const url = URL.createObjectURL(new Blob([`\ufeffWord,Type,Meaning,Subtitle,From,Date\n${lines.join('\n')}\n`], { type: 'text/csv' }));
  el('a', { href: url, download: `minute-${tab}-words.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const example = new ExampleCard();
const EXAMPLES = [
  { word: 'preposterous', pos: 'adjective', def: 'So unreasonable that it is ridiculous.', saved: false },
  { word: 'audacious', pos: 'adjective', def: 'Brave and willing to take shocking risks.', saved: true },
  { word: 'futile', pos: 'adjective', def: 'Having no chance of success.', saved: false },
];
async function settings() {
  const s = await getSettings();
  $('level').textContent = `${roundLevel(s.level)} words`;
  $('level-name').textContent = s.levelChecked ? levelName(s.level) : 'Not checked yet';
  $('check').textContent = s.levelChecked ? 'Check again' : 'Check my level';
  const step = [2500, 5000, 9000, 16000].filter((n) => s.level >= n).length;
  $('gauge').querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('on', i <= step));
  bindChoice('amount', s.amount, (v) => void saveSettings({ amount: v as Settings['amount'] }));
  bindChoice('shade', s.shade, (v) => void saveSettings({ shade: v as Settings['shade'] }));
  for (const key of ['maxCards', 'seconds', 'scale'] as const) bindChoice(key, String(s[key]), (v) => void saveSettings({ [key]: Number(v) }));
  example.show(EXAMPLES.slice(0, s.maxCards), s, 12.5);
}

function route() {
  const name = location.hash.slice(1);
  view = name === 'known' || name === 'settings' ? name : 'saved';
  if (view !== 'settings') tab = view;
  render();
  scrollTo(0, 0);
}

async function load() { rows = await getWords(); render(); await settings(); }
drawScene($('scene') as HTMLCanvasElement, 0.86);
drawScene($('preview-scene') as HTMLCanvasElement);
$('preview-card').append(example.host);
addEventListener('hashchange', route);
$('filter').oninput = render;
$('sort').onchange = render;
$('export').onclick = exportCsv;
$('check').onclick = () => { location.href = 'welcome.html'; };
$('corner').onclick = () => { void saveSettings({ x: 1, y: 0 }); notify('The card is back at the top right.'); };
void bindSites($<HTMLInputElement>('sites'));
chrome.storage.onChanged.addListener((_, area) => { if (area === 'local') void load(); });
route();
void load();
