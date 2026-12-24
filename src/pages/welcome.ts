import { applyDecoys, DECOYS, estimate, levelName, nextWord, type Answer } from '../engine/level.ts';
import type { Meta } from '../shared/types.ts';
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
  $('explain').textContent = `That's ${levelName(level).toLowerCase()} level. Minute explains words rarer than that, and keeps adjusting as you save words and mark the ones you know.`;
  await bindSites($<HTMLInputElement>('sites'));
  show('done');
}

$('start').onclick = begin;
$('again').onclick = begin;
$('skip').onclick = () => show('manual');
$('yes').onclick = () => answer(true);
$('no').onclick = () => answer(false);
$('mine').onclick = () => { location.href = 'library.html'; };
$('watch').onclick = () => { location.href = 'https://www.youtube.com/'; };
document.addEventListener('keydown', (e) => {
  if (e.repeat || $('quiz').hidden) return;
  if (e.key === 'ArrowRight') answer(true); else if (e.key === 'ArrowLeft') answer(false);
});
for (const [name, text, level] of LEVELS) $('levels').append(el('button', { onclick: () => finish(level) }, name, el('span', { className: 'dim', textContent: text })));

// The first screen shows what Minute does: subtitles go by, and the card explains them.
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
