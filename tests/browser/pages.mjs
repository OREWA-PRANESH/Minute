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
await t.step('the guide lets you try the real card', async () => {
  await w.click('#learn');
  const spot = (sel) => until(() => w.evaluate((s) => { const r = document.querySelector('[data-meanit-overlay]')?.shadowRoot.querySelector(s)?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, sel), sel);
  const finished = (n) => until(() => w.evaluate((c) => document.querySelectorAll('#symbols .ok').length === c, n), `${n} tried`);
  const button = async (sel) => { await until(() => w.evaluate((s) => document.querySelector('[data-meanit-overlay]').shadowRoot.querySelector('.stack').dataset.hint === s, sel), `${sel} is next`); };
  await button('save'); await w.keyboard.press('KeyB'); await finished(1);
  await button('undo'); await w.screenshot({ path: `${shots}/guide-undo.png` }); await w.keyboard.press('KeyZ'); await finished(2);
  await button('know'); await w.mouse.click(...await spot('.know')); await finished(3); // clicking works as well
  await until(() => w.evaluate(() => /Press X/.test(document.querySelector('#say').innerText)), 'X is next');
  await w.keyboard.press('KeyX'); await finished(4);
  await until(() => w.evaluate(() => document.querySelector('[data-meanit-overlay]').shadowRoot.querySelector('.word')?.textContent === 'relentless'), 'last word');
  const [x, y] = await spot('.def');
  await w.mouse.move(x, y); await w.mouse.down(); await w.mouse.move(x - 150, y + 150, { steps: 5 }); await w.mouse.up();
  await finished(5);
  await w.screenshot({ path: `${shots}/guide.png` });
  assert.equal(await stored('w:ominous'), undefined); // practice words are not kept
});
await t.step('the guide says that you can also do nothing', async () => {
  assert.match(await w.$eval('#guide', (e) => e.innerText), /Do nothing, and the card goes away by itself\./);
});
await t.step('closing the practice card too early does not end the guide', async () => {
  const p = await open('welcome');
  const word = () => p.evaluate(() => document.querySelector('[data-meanit-overlay]')?.shadowRoot.querySelector('.card:not(.leaving) .word')?.textContent);
  const next = (w2, say) => until(async () => (await word()) === w2 && (await p.$eval('#say', (e) => e.innerText)).includes(say), `${w2}: ${say}`);
  try {
  await p.goto(`chrome-extension://${id}/welcome.html?guide`); await p.bringToFront();
  await next('ominous', 'Press B'); await p.keyboard.press('KeyX'); // before saving
  await next('ominous', 'Press B'); await p.keyboard.press('KeyB');
  await next('ominous', 'Press Z'); await p.keyboard.press('KeyX'); // before undoing: there is nothing left to undo, so save once more
  await next('ominous', 'Press B'); await p.keyboard.press('KeyB');
  await next('ominous', 'Press Z'); await p.keyboard.press('KeyZ');
  await next('truce', 'Press V'); await p.keyboard.press('KeyV');
  await next('relentless', 'drag'); // X was tried already
  } finally { await p.close(); }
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
  await popup.click('.found button'); await until(async () => !(await stored('w:recalcitrant')), 'save undone');
  await popup.click('.found button'); await until(() => stored('w:recalcitrant'), 'saved again');
  await popup.$eval('#query', (e) => { e.value = 'qqzzx'; }); await popup.click('#search button');
  await until(async () => /isn't in the dictionary/.test(await text(popup, '#result')), 'not found message');
});
await t.step('popup: undoing a save leaves a known word known', async () => {
  const known = { status: 'known', pos: 'adjective', def: 'Stubborn.', rank: 20000, line: 'An obdurate man.', source: 'Dark Harbor', url: '', at: 1000, shift: 150 };
  await worker.evaluate((r) => chrome.storage.local.set({ 'w:obdurate': r }), known);
  await popup.$eval('#query', (e) => { e.value = 'obdurate'; }); await popup.click('#search button');
  await until(async () => (await popup.$('.found .word')) && (await text(popup, '.found .word')) === 'obdurate', 'result');
  await popup.click('.found button'); await until(async () => (await stored('w:obdurate')).status === 'saved', 'saved');
  await popup.click('.found button'); await until(async () => (await stored('w:obdurate'))?.status !== 'saved', 'save undone');
  assert.deepEqual(await stored('w:obdurate'), known);
  await worker.evaluate(() => chrome.storage.local.remove('w:obdurate'));
});
await t.step('popup switches save', async () => {
  await popup.click('#enabled'); await until(async () => (await stored('settings')).enabled === false, 'off');
  await popup.click('#enabled'); await until(async () => (await stored('settings')).enabled === true, 'on');
  await popup.evaluate(() => document.querySelector('input[name=amount][value=more]').click());
  await until(async () => (await stored('settings')).amount === 'more', 'amount');
});
await t.step('popup sends the reported meanings to GitHub, and forgets them only when told', async () => {
  const report = (word, at) => ({ [`r:${word}|Wrong.`]: { word, pos: 'noun', def: 'Wrong.', line: `The ${word} was there.`, at } });
  const kept = () => worker.evaluate(() => chrome.storage.local.get(null).then((all) => Object.keys(all).filter((k) => k.startsWith('r:'))));
  assert.equal(await popup.$eval('#reports', (e) => e.hidden), true, 'nothing to send yet');
  await worker.evaluate((r) => chrome.storage.local.set(r), { ...report('sage', 1), ...report('slick', 2) });
  const p = await open('popup', 348, 640);
  await until(async () => /^2 wrong meanings/.test(await text(p, '#reports-text')), 'count');
  await p.screenshot({ path: `${shots}/popup-reports.png` });
  const urls = await p.evaluate(async () => { const urls = []; chrome.tabs.create = async ({ url }) => { urls.push(url); }; window.close = () => {}; document.getElementById('reports-yes').click(); await new Promise((r) => setTimeout(r, 400)); return urls; });
  assert.equal(urls.length, 1); const url = new URL(urls[0]);
  assert.equal(url.origin + url.pathname, 'https://github.com/OREWA-PRANESH/MeanIt/issues/new');
  assert.match(url.searchParams.get('body'), /sage \(noun\)[\s\S]*The slick was there\.[\s\S]*MeanIt \d+\.\d+\.\d+/);
  assert.equal((await kept()).length, 2, 'kept until the viewer says they were posted');
  assert.match(await text(p, '#reports-text'), /^Did you post/);
  await p.screenshot({ path: `${shots}/popup-posted.png` });
  await p.click('#reports-no'); await until(async () => /^2 wrong meanings/.test(await text(p, '#reports-text')), 'ready to send again');
  await p.evaluate(() => document.getElementById('reports-yes').click()); await until(async () => /^Did you post/.test(await text(p, '#reports-text')), 'asked again');
  await p.click('#reports-yes'); await until(async () => (await kept()).length === 0, 'forgotten');
  await until(() => p.$eval('#reports', (e) => e.hidden), 'row gone');
  await p.close();
});
await worker.evaluate(() => chrome.storage.local.set({
  'w:loathe': { status: 'saved', pos: 'verb', def: 'find repugnant', rank: 7632, line: 'I have always loathed the winters in this place.', source: 'The Siege of Winter - Episode 4', url: 'https://www.youtube.com/watch?v=x', at: Date.now() - 60_000, shift: 0 },
  'w:grovel': { status: 'saved', pos: 'verb', def: 'show submission or fear', rank: 9000, line: '- <b>Stop</b> grovelling, "please".', source: 'x', url: 'javascript:alert(1)', at: Date.now() - 120_000, shift: 0 },
  'w:deem': { status: 'known', pos: 'verb', def: 'keep in mind as a view', rank: 6000, line: '', source: '', url: '', at: Date.now(), shift: 0 },
}));
const lib = await open('library');
await t.step('vocabulary lists, searches, moves, removes and undoes', async () => {
  const items = () => lib.$$eval('#list .row:not([data-leaving]) .name', (n) => n.map((x) => x.textContent));
  const pick = (name) => lib.evaluate((n) => [...document.querySelectorAll('.pick')].find((b) => b.querySelector('.name').textContent === n).click(), name);
  assert.deepEqual(await items(), ['recalcitrant', 'loathe', 'grovel']);
  await pick('loathe');
  assert.equal(await text(lib, '#said mark'), 'loathed'); assert.equal(await text(lib, '#count'), '2 of 3');
  await lib.keyboard.press('ArrowDown'); // to grovel, whose address and line try to run code
  assert.equal(await text(lib, '#word'), 'grovel');
  assert.equal(await lib.evaluate(() => !document.querySelector('#from a') && !document.querySelector('#said b')), true);
  await sleep(500);
  await lib.screenshot({ path: `${shots}/library.png` });
  await lib.type('#filter', 'winter'); assert.deepEqual(await items(), ['loathe']); assert.equal(await text(lib, '#word'), 'loathe');
  await lib.keyboard.press('Escape'); assert.equal((await items()).length, 3);
  await lib.click('#remove');
  await until(async () => (await items()).length === 2, 'removed');
  assert.equal(await text(lib, '#word'), 'grovel'); // the next word takes its place
  await lib.click('#toast button');
  await until(async () => (await items()).includes('loathe'), 'undo');
  await pick('recalcitrant'); await lib.click('#move');
  await until(async () => (await stored('w:recalcitrant')).status === 'known', 'moved');
  await until(async () => (await text(lib, '#n-known')) === '2', 'count');
  await lib.select('#sort', 'show');
  assert.deepEqual(await lib.$$eval('#list .group:not([data-leaving])', (n) => n.map((x) => x.textContent)), ['The Siege of Winter - Episode 4', 'x']);
});
await t.step('changing the order glides, without jumps', async () => {
  await sleep(600);
  const path = await lib.evaluate(async () => {
    const row = [...document.querySelectorAll('.row')].find((r) => /grovel/.test(r.textContent)), sort = document.getElementById('sort'), seen = [];
    sort.value = 'az'; sort.dispatchEvent(new Event('change'));
    for (const end = performance.now() + 600; performance.now() < end; await new Promise(requestAnimationFrame)) seen.push(row.getBoundingClientRect().top);
    return seen;
  });
  const total = Math.abs(path.at(-1) - path[0]), step = Math.max(...path.slice(1).map((y, i) => Math.abs(y - path[i])));
  assert.ok(total > 30 && step < total * 0.6, `moved ${total}px, largest step ${step}px`);
});
await t.step('CSV export is safe for spreadsheets', async () => {
  const csv = await lib.evaluate(() => new Promise((done) => { const real = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then(done); return real.call(URL, b); }; document.getElementById('export').click(); }));
  assert.match(csv, /"loathe","verb","find repugnant","I have/);
  assert.match(csv, /"'- <b>Stop<\/b> grovelling, ""please""\."/);
});
await t.step('the time a card stays can be any number of seconds, by sliding or typing', async () => {
  await lib.click('nav a[href="#settings"]');
  await until(() => lib.$eval('#settings', (e) => !e.hidden), 'settings view');
  const seconds = async (n) => until(async () => (await stored('settings')).seconds === n, `${n} seconds saved`);
  const shown = () => lib.$$eval('#seconds, #seconds-slide', (all) => all.map((i) => i.value).join());
  const type = async (text) => { await lib.click('#seconds', { count: 3 }); await lib.keyboard.press('Backspace'); await lib.keyboard.type(text); await lib.keyboard.press('Enter'); };
  assert.equal(await shown(), '7,7');
  await lib.focus('#seconds-slide'); await lib.keyboard.press('ArrowRight'); await seconds(8);
  assert.equal(await shown(), '8,8');
  await type('23'); await seconds(23);
  assert.equal(await shown(), '23,23');
  for (const [text, n] of [['500', 60], ['0', 1], ['4.6', 5], ['', 5]]) { // outside the limits, or not a whole number
    await type(text); await seconds(n);
    await until(async () => (await shown()) === `${n},${n}`, `${n} shown after typing "${text}"`, 1500);
  }
  await lib.reload(); await until(async () => (await shown()) === '5,5', 'kept after a reload');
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
