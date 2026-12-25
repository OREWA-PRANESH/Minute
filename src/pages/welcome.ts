import { Overlay } from '../content/overlay.ts';
import { applyDecoys, DECOYS, estimate, levelName, nextWord, type Answer } from '../engine/level.ts';
import { icon, keyFor, KEYS, type CardKey } from '../shared/card.ts';
import { DEFAULTS, type Card, type Meta } from '../shared/types.ts';
import { $, bindSites, el, ExampleCard, roundLevel, saveSettings } from './common.ts';
import { drawScene } from './scene.ts';

const REAL = 22, FAKE = 3, TOTAL = REAL + FAKE;
const LEVELS: [string, string, number][] = [
  ['Beginner', 'I follow simple, slow English', 1800],
  ['Intermediate', 'I follow most everyday talk', 3800],
  ['Upper intermediate', 'I watch series, with some gaps', 7000],
  ['Advanced', 'Only unusual words stop me', 12000],
  ['Near native', 'Only very rare words stop me', 22000],
];

const show = (id: string) => {
  document.body.dataset.step = id;
  for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id;
  scrollTo(0, 0);
};
let bank: Meta['quiz'] = [];
let answers: Answer[] = [], used = new Set<string>(), claimed = 0, asked = 0;
let current: [string, number] | null = null; // null while an invented word is showing
let fakeAt = new Set<number>(), fakes: string[] = [];

async function begin() {
  if (!bank.length) bank = ((await (await fetch(chrome.runtime.getURL('data/meta.json'))).json()) as Meta).quiz;
  answers = []; used = new Set(); claimed = 0; asked = 0;
  fakes = [...DECOYS].sort(() => Math.random() - 0.5);
  fakeAt = new Set([6, 13, 20].map((n) => n + Math.floor(Math.random() * 4)));
  show('quiz');
  ask();
}
function ask() {
  current = fakeAt.has(asked) ? null : nextWord(bank, used, answers);
  if (current) used.add(current[0]);
  $('word').textContent = current ? current[0] : fakes.pop()!;
  $('count').textContent = `${asked + 1} / ${TOTAL}`;
  $('progress').style.width = `${(asked / TOTAL) * 100}%`;
}
function answer(known: boolean) {
  if ($('quiz').hidden) return;
  if (current) answers.push({ rank: current[1], known }); else if (known) claimed++;
  if (++asked < TOTAL) ask(); else void finish(applyDecoys(estimate(answers), claimed));
}
async function finish(level: number) {
  await saveSettings({ level, levelChecked: true });
  $('result').textContent = `You know about ${roundLevel(level)} words`;
  $('explain').textContent = `That's ${levelName(level).toLowerCase()} level. MeanIt explains words rarer than that, and keeps adjusting as you save words and mark the ones you know.`;
  show('done');
}

// ---------- The guide: try each symbol on the real card ----------
type Task = CardKey | 'move';
const TASKS: { task: Task; name: string; text: string; say: [string, string, string] }[] = [
  { task: 'save', name: 'Save it', text: 'Keeps the word, its meaning and its line. B for bookmark.', say: ['Press ', 'B', ' on your keyboard to save this word.'] },
  { task: 'undo', name: 'Undo', text: 'Takes back your last save or tick.', say: ['Changed your mind? Press ', 'Z', ' to undo.'] },
  { task: 'know', name: 'I know it', text: 'MeanIt stops explaining that word. The V key looks like the tick.', say: ['Know this one? Press ', 'V', '.'] },
  { task: 'close', name: 'Not now', text: 'Not sure, or busy? Closes the card. The word can come back later.', say: ['Not now? Press ', 'X', ' and the card is gone.'] },
  { task: 'move', name: 'Drag the card', text: 'Put it anywhere over the video. It remembers the place.', say: ['Now ', 'drag', ' the card somewhere else.'] },
];
const PRACTICE: Record<Exclude<Task, 'undo'>, Card> = {
  save: { word: 'ominous', surface: 'ominous', pos: 'adjective', def: 'Making you feel that something bad is going to happen.', rank: 0, saved: false },
  know: { word: 'truce', surface: 'truce', pos: 'noun', def: 'An agreement between enemies to stop fighting for a time.', rank: 0, saved: false },
  close: { word: 'frantic', surface: 'frantic', pos: 'adjective', def: 'Hurried and excited, because there is little time.', rank: 0, saved: false },
  move: { word: 'relentless', surface: 'relentless', pos: 'adjective', def: 'Never stopping or getting weaker.', rank: 0, saved: false },
};
let tried = new Set<Task>(), practice: Overlay | null = null, nextTimer = 0;

function task() {
  const now = TASKS.find((t) => !tried.has(t.task));
  $('symbols').querySelectorAll('li').forEach((li, i) => {
    li.classList.toggle('ok', tried.has(TASKS[i].task));
    li.classList.toggle('now', TASKS[i] === now);
  });
  const [before, word, after] = now?.say ?? ["That's all. ", 'Enjoy', ' the show.'];
  $('say').replaceChildren(el('span', { className: 'subtitle' }, before, el('mark', { textContent: word }), after));
  practice!.hint(now && now.task !== 'move' && now.task !== 'close' ? now.task : null);
  // Undo needs the card that was just saved.
  if (now && now.task !== 'undo') { practice!.clear(); practice!.show([PRACTICE[now.task]], ''); }
}
function did(t: Task) {
  if (tried.has(t)) return;
  tried.add(t);
  goOn();
}
function goOn() {
  practice!.hint(null);
  clearTimeout(nextTimer);
  nextTimer = window.setTimeout(task, 1100); // leave time to see what the button did
}
function closed() {
  tried.add('close');
  if (!tried.has('undo')) tried.delete('save'); // the saved word is gone, so save it again to try Undo
  goOn();
}
async function guide() {
  show('guide');
  tried = new Set();
  practice?.destroy();
  practice = new Overlay({ ...DEFAULTS, maxCards: 1, scale: 1.3 }, {
    mark: (_, status) => { did(status === 'saved' ? 'save' : status ? 'know' : 'undo'); },
    moved: () => did('move'),
  });
  practice.setVideo({ paused: true, getBoundingClientRect: () => $('stage').getBoundingClientRect() });
  task();
  await bindSites($<HTMLInputElement>('sites'));
}
for (const { task: sign, name, text } of TASKS) {
  const mark = el('span', { className: 'sign' });
  mark.append(icon(sign));
  $('symbols').append(el('li', {}, mark, el('b', {}, name, ...(sign === 'move' ? [] : [el('kbd', { textContent: KEYS[sign] })])), el('p', { textContent: text })));
}
$('learn').onclick = guide;

$('start').onclick = begin;
$('again').onclick = begin;
$('skip').onclick = () => show('manual');
$('yes').onclick = () => answer(true);
$('no').onclick = () => answer(false);
$('mine').onclick = () => { location.href = 'library.html'; };
$('watch').onclick = () => { location.href = 'https://www.youtube.com/'; };
document.addEventListener('keydown', (e) => {
  const key = $('guide').hidden ? null : keyFor(e);
  if (key && practice?.press(key)) { if (key === 'close') closed(); return e.preventDefault(); }
  if (e.repeat || $('quiz').hidden) return;
  if (e.key === 'ArrowRight') answer(true); else if (e.key === 'ArrowLeft') answer(false);
});
for (const [name, text, level] of LEVELS) $('levels').append(el('button', { onclick: () => finish(level) }, name, el('span', { className: 'dim', textContent: text })));

// The first screen shows what MeanIt does: subtitles go by, and the card explains them.
drawScene($('scene') as HTMLCanvasElement);
const DEMO: [string, string, string, string, string][] = [
  ['He is a ', 'ruthless', ' man, and he knows your name.', 'adjective', 'Cruel and not caring who gets hurt.'],
  ['You would ', 'betray', ' your own brother?', 'verb', 'To be disloyal to someone who trusts you.'],
  ['Her last words were an ', 'ominous', ' warning.', 'adjective', 'Making you feel that something bad is going to happen.'],
  ['We signed a ', 'truce', '. We never signed a peace.', 'noun', 'An agreement between enemies to stop fighting for a time.'],
];
const example = new ExampleCard();
$('demo-card').append(example.host);
let scene = 0;
const play = () => {
  const [before, word, after, pos, def] = DEMO[scene++ % DEMO.length];
  $('demo-line').replaceChildren(el('span', { className: 'subtitle' }, before, el('mark', { textContent: word }), after));
  example.show([{ word, pos, def, saved: false }], { shade: 'medium', scale: 1 }, 16);
};
play();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => { if (!$('intro').hidden) play(); }, 4500);
if (location.search === '?guide') void guide();
