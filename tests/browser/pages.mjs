// First run, level check, popup and vocabulary page.
import assert from 'node:assert/strict';
import { checks, launch, shots, sleep, until } from './lib.mjs';

const { browser, worker, id, close } = await launch();
const t = checks('pages');
const stored = (key) => worker.evaluate((k) => chrome.storage.local.get(k).then((v) => v[k]), key);
const errors = [];
const open = async (name, width = 1100, height = 760, dark = true) => {
  const p = await browser.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await p.setViewport({ width, height });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
  await p.goto(`chrome-extension://${id}/${name}.html`);
  await sleep(150);
  return p;
};
const text = (p, sel) => p.$eval(sel, (e) => e.textContent);

await t.step('welcome page opens after installing', async () => { await until(async () => (await browser.pages()).some((p) => p.url().endsWith('welcome.html')), 'welcome tab'); });
const meta = await worker.evaluate(() => fetch(chrome.runtime.getURL('data/meta.json')).then((r) => r.json()));
const ranks = new Map(meta.quiz);
const w = await open('welcome');
await t.step('level check places strong and weaker viewers correctly', async () => {
  await w.screenshot({ path: `${shots}/welcome.png` });
  const levels = [];
  for (const truth of [3000, 12000]) {
    await w.click(truth === 3000 ? '#start' : '#again');
    await until(() => w.$eval('#quiz', (e) => !e.hidden), 'quiz');
    for (let i = 0; i < 25; i++) {
      const word = await text(w, '#word');
      if (i === 8) await w.screenshot({ path: `${shots}/quiz.png` });
      await w.keyboard.press((ranks.get(word) ?? Infinity) <= truth ? 'ArrowRight' : 'ArrowLeft');
    }
    await until(() => w.$eval('#done', (e) => !e.hidden), 'result');
    levels.push((await stored('settings')).level);
  }
  await w.screenshot({ path: `${shots}/result.png` });
  assert.ok(levels[0] > 2100 && levels[0] < 4300 && levels[1] > 8500 && levels[1] < 17000, levels.join());
  return `true 3000 → ${levels[0]}, true 12000 → ${levels[1]}`;
});
await t.step('level can be chosen by hand', async () => {
  await w.reload(); await w.click('#skip'); await w.screenshot({ path: `${shots}/manual.png` });
  await w.click('#levels button:nth-child(2)');
  await until(async () => (await stored('settings')).level === 3800, 'level set');
});
const popup = await open('popup', 340, 520);
await t.step('popup looks up a word and saves it', async () => {
  await popup.type('#query', 'recalcitrant'); await popup.keyboard.press('Enter');
  await until(() => popup.$('.found'), 'result');
  await popup.screenshot({ path: `${shots}/popup.png` });
  await popup.click('.found button');
  await until(() => stored('w:recalcitrant'), 'saved');
  await popup.$eval('#query', (e) => { e.value = 'qqzzx'; }); await popup.click('#search button');
  await until(async () => /isn't in the dictionary/.test(await text(popup, '#result')), 'not found message');
});
await t.step('popup switches save', async () => {
  await popup.click('#enabled'); await until(async () => (await stored('settings')).enabled === false, 'off');
  await popup.click('#enabled'); await until(async () => (await stored('settings')).enabled === true, 'on');
  await popup.evaluate(() => document.querySelector('input[name=amount][value=more]').click());
  await until(async () => (await stored('settings')).amount === 'more', 'amount');
});
await worker.evaluate(() => chrome.storage.local.set({
  'w:loathe': { status: 'saved', pos: 'verb', def: 'find repugnant', rank: 7632, line: 'I have always loathed the winters in this place.', source: 'The Siege of Winter - Episode 4', url: 'https://www.youtube.com/watch?v=x', at: Date.now() - 1000, shift: 0 },
  'w:grovel': { status: 'saved', pos: 'verb', def: 'show submission or fear', rank: 9000, line: '- <b>Stop</b> grovelling, "please".', source: 'x', url: 'javascript:alert(1)', at: Date.now() - 2000, shift: 0 },
  'w:deem': { status: 'known', pos: 'verb', def: 'keep in mind as a view', rank: 6000, line: '', source: '', url: '', at: Date.now(), shift: 0 },
}));
const lib = await open('library');
await t.step('vocabulary lists, searches, moves, removes and undoes', async () => {
  const items = () => lib.$$eval('#list .name', (n) => n.map((x) => x.textContent));
  assert.deepEqual(await items(), ['recalcitrant', 'loathe', 'grovel']);
  assert.equal(await text(lib, '#list li:nth-child(2) mark'), 'loathed');
  assert.equal(await lib.$eval('#list li:nth-child(3)', (e) => e.querySelector('a') === null && e.querySelector('.line b') === null), true);
  await lib.screenshot({ path: `${shots}/library.png`, fullPage: true });
  await lib.type('#filter', 'winter'); assert.deepEqual(await items(), ['loathe']);
  await lib.$eval('#filter', (e) => { e.value = ''; e.dispatchEvent(new Event('input')); });
  await lib.click('#list li:nth-child(2) .acts button:nth-child(2)');
  await until(async () => (await items()).length === 2, 'removed');
  await lib.click('#toast button');
  await until(async () => (await items()).includes('loathe'), 'undo');
  await lib.click('#list li:nth-child(1) .acts button:nth-child(1)');
  await until(async () => (await stored('w:recalcitrant')).status === 'known', 'moved');
});
await t.step('CSV export is safe for spreadsheets', async () => {
  const csv = await lib.evaluate(() => new Promise((done) => { const real = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(done); return real.call(URL, b); }; document.getElementById('export').click(); }));
  assert.match(csv, /"loathe","verb","find repugnant","I have/);
  assert.match(csv, /"'- <b>Stop<\/b> grovelling, ""please""\."/);
});
await t.step('settings change the card in the preview', async () => {
  await lib.click('nav a[href="#settings"]');
  await until(() => lib.$eval('#settings', (e) => !e.hidden), 'settings view');
  await lib.screenshot({ path: `${shots}/settings.png` });
  await lib.evaluate(() => { document.querySelector('input[name=shade][value=dark]').click(); document.querySelector('input[name=maxCards][value="3"]').click(); });
  await until(async () => { const s = await stored('settings'); return s.shade === 'dark' && s.maxCards === 3; }, 'saved');
  await until(() => lib.evaluate(() => { const h = document.querySelector('#preview-card > div'); return h.style.getPropertyValue('--shade') === '0.82' && h.shadowRoot.querySelectorAll('.card').length === 3; }), 'preview');
});
await t.step('narrow window', async () => {
  const p = await open('library', 390, 800);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await p.screenshot({ path: `${shots}/library-narrow.png` });
});
await t.step('no page errors', async () => assert.deepEqual(errors, []));
await close();
t.end();
