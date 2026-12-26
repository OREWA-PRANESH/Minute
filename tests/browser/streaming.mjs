// YouTube and Netflix page structure, and everything the card does.
import assert from 'node:assert/strict';
import { cards, checks, launch, serve, shots, sleep, until, waitWord } from './lib.mjs';

const { browser, worker, close } = await launch();
const t = checks('streaming');
const youtube = `<title>(3) The Siege of Winter - Episode 4 - YouTube</title><style>body{margin:0;background:#0f0f0f}#movie_player{position:relative;width:1280px;height:720px}#movie_player:fullscreen{width:100vw;height:100vh}video{width:100%;height:100%;object-fit:cover}
.ytp-caption-window-container{position:absolute;inset:0;pointer-events:none}.caption-window{position:absolute;bottom:6%;width:100%;text-align:center;font:26px sans-serif;color:#fff}.ytp-caption-segment{background:rgb(8 8 8/.75);padding:2px 8px}</style>
<div id="movie_player"><video src="/v.webm" autoplay loop muted></video><div class="ytp-caption-window-container"></div></div>
<script>window.playerClicks=0;window.keys=0;movie_player.addEventListener('click',()=>playerClicks++);document.addEventListener('click',()=>playerClicks++);document.addEventListener('keydown',()=>keys++);
window.say=(...rows)=>{document.querySelector('.ytp-caption-window-container').innerHTML='<div class="caption-window"><span class="captions-text">'+rows.map(r=>'<span class="caption-visual-line" style="display:block"><span class="ytp-caption-segment">'+r+'</span></span>').join('')+'</span></div>'}</script>`;
const netflix = `<title>Netflix</title><style>body{margin:0;background:#000}video{width:1280px;height:720px}.player-timedtext{position:absolute;inset:0;pointer-events:none}.player-timedtext-text-container{position:absolute;bottom:10%;width:100%;text-align:center;color:#fff;font:28px sans-serif}</style>
<div class="watch-video"><video src="/v.webm" autoplay loop muted></video><div class="player-timedtext"></div><div data-uia="video-title">Dark Harbor</div></div>
<script>window.say=(...rows)=>{document.querySelector('.player-timedtext').innerHTML='<div class="player-timedtext-text-container"><span style="display:block">'+rows.map(r=>'<span>'+r+'</span>').join('<br>')+'</span></div>'}</script>`;

const page = await browser.newPage();
await serve(page, { 'www.youtube.com/watch': youtube, 'www.netflix.com/watch/1': netflix });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('https://www.youtube.com/watch?v=x');
await page.bringToFront();
await until(() => page.evaluate(() => document.querySelector('video').currentTime > 0), 'video plays');
const say = (...rows) => page.evaluate((r) => window.say(...r), rows);
const stored = (key) => worker.evaluate((k) => chrome.storage.local.get(k).then((v) => v[k]), key);
const click = (word, cls) => page.evaluate((w, c) => { const card = [...document.querySelector('[data-meanit-overlay]').shadowRoot.querySelectorAll('.card')].find((x) => x.innerText.includes(w)); const r = card.querySelector(c).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, word, cls).then(([x, y]) => page.mouse.click(x, y));

await sleep(900);
await t.step('YouTube: explains a hard word across two rows', async () => {
  await say('I have always loathed', 'the winters in this place.');
  const c = await waitWord(page, 'loathe');
  assert.equal(c.def, 'To hate someone or something very strongly.');
  assert.equal((await cards(page)).length, 1);
  await page.screenshot({ path: `${shots}/youtube.png` });
  return `${Math.round(c.w)}x${Math.round(c.h)}px on 1280x720 (${((c.w * c.h) / (1280 * 720) * 100).toFixed(1)}% of the picture)`;
});
await t.step('speed from subtitle change to card', async () => {
  const times = [];
  for (const [line, word] of [['That was a preposterous thing to say.', 'preposterous'], ['He is such a sycophant, you know.', 'sycophant'], ['It was a heinous thing to do.', 'heinous'], ['We need to thwart them now.', 'thwart'], ['She gave me an ominous look.', 'ominous']]) {
    times.push(await page.evaluate((l, w) => new Promise((done) => {
      const start = performance.now();
      window.say(l);
      const poll = () => { const h = document.querySelector('[data-meanit-overlay]'); [...h.shadowRoot.querySelectorAll('.word')].some((x) => x.textContent === w) ? done(performance.now() - start) : setTimeout(poll, 1); };
      poll();
    }), line, word));
    await sleep(60);
  }
  assert.ok(Math.max(...times) < 250, times.join());
  return times.map((x) => `${x.toFixed(0)}ms`).join(', ');
});
await t.step('never shows more than two words at once', async () => { assert.equal((await cards(page)).length, 2); });
await t.step('Save stores the word with its line and title; the player gets no click', async () => {
  await click('ominous', '.save');
  const w = await until(() => stored('w:ominous'), 'saved word');
  assert.equal(w.status, 'saved'); assert.equal(w.line, 'She gave me an ominous look.'); assert.equal(w.source, 'The Siege of Winter - Episode 4');
  assert.equal(await page.evaluate(() => window.playerClicks), 0);
  assert.equal((await cards(page)).find((c) => c.word === 'ominous').saved, true);
  await page.screenshot({ path: `${shots}/saved.png`, clip: { x: 880, y: 0, width: 400, height: 240 } });
});
await t.step('Know it, then Undo, puts everything back', async () => {
  const before = (await stored('settings'))?.level ?? 5000;
  await click('thwart', '.know');
  await until(async () => (await stored('w:thwart'))?.status === 'known', 'known word');
  await click('thwart', '.undo');
  await until(async () => !(await stored('w:thwart')), 'undone');
  assert.equal((await stored('settings')).level, before);
});
await t.step('cards leave by themselves, but stay while paused', async () => {
  await page.mouse.move(100, 400);
  await page.evaluate(() => document.querySelector('video').pause());
  await sleep(500);
  const n = (await cards(page)).length;
  await sleep(8000);
  assert.equal((await cards(page)).length, n); assert.ok(n > 0);
  await page.evaluate(() => document.querySelector('video').play());
  await until(async () => (await cards(page)).length === 0, 'cards gone', 9000);
});
await t.step('a card stays as long as the settings say', async () => {
  const { seconds, ...rest } = (await stored('settings')) ?? {};
  await worker.evaluate((s) => chrome.storage.local.set({ settings: { ...s, seconds: 2 } }), rest);
  await sleep(200);
  await say('What a garrulous old man.');
  await waitWord(page, 'garrulous');
  const from = Date.now();
  await until(async () => (await cards(page)).every((c) => c.word !== 'garrulous'), 'gone after 2 seconds', 4000);
  const stayed = Date.now() - from;
  await worker.evaluate((s) => chrome.storage.local.set({ settings: s }), seconds ? { ...rest, seconds } : rest);
  assert.ok(stayed > 1500, `${stayed} ms`);
  return `2 s chosen, stayed ${(stayed / 1000).toFixed(1)} s`;
});
await t.step('does not repeat a word it just explained', async () => {
  await say('What an ominous and preposterous idea.');
  await sleep(700);
  assert.deepEqual(await cards(page), []);
});
const letters = () => page.evaluate(() => [...document.querySelector('[data-meanit-overlay]').shadowRoot.querySelectorAll('.card:not(.leaving)')].map((c) => [...c.querySelectorAll('kbd:not([hidden])')].map((k) => k.textContent).join('')));
await t.step('B saves, Z undoes, V marks as known, without reaching the player', async () => {
  const level = async () => (await stored('settings'))?.level ?? 5000, before = await level();
  await say('You insolent child.');
  await waitWord(page, 'insolent');
  assert.deepEqual(await letters(), ['BV']);
  const keys = await page.evaluate(() => window.keys);
  await page.keyboard.press('KeyB');
  await until(async () => (await stored('w:insolent'))?.status === 'saved', 'saved');
  assert.deepEqual(await letters(), ['Z']);
  await page.screenshot({ path: `${shots}/undo-save.png`, clip: { x: 880, y: 0, width: 400, height: 240 } });
  await page.keyboard.press('KeyZ');
  await until(async () => !(await stored('w:insolent')), 'save undone');
  assert.equal(await level(), before);
  await page.keyboard.press('KeyV');
  await until(async () => (await stored('w:insolent'))?.status === 'known', 'marked known');
  await page.keyboard.press('KeyZ');
  await until(async () => !(await stored('w:insolent')), 'tick undone');
  assert.equal(await level(), before);
  assert.equal(await page.evaluate(() => window.keys), keys);
});
await t.step('with two cards, the keys go through them one by one, and undo the latest first', async () => {
  await say('This docile and obnoxious mule.');
  await until(async () => (await cards(page)).length === 2, 'two cards');
  const [first, second] = (await cards(page)).map((c) => c.word);
  const status = async (w) => (await stored(`w:${w}`))?.status;
  assert.deepEqual(await letters(), ['BV', '']);
  await page.screenshot({ path: `${shots}/two-cards.png`, clip: { x: 880, y: 0, width: 400, height: 240 } });
  await page.keyboard.press('KeyB'); await until(async () => (await status(first)) === 'saved', 'first saved');
  assert.deepEqual(await letters(), ['Z', 'BV']);
  await page.keyboard.press('KeyB'); await until(async () => (await status(second)) === 'saved', 'second saved');
  assert.deepEqual(await letters(), ['', 'Z']);
  await page.keyboard.press('KeyZ'); await until(async () => !(await status(second)), 'second undone');
  assert.equal(await status(first), 'saved');
  await page.keyboard.press('KeyZ'); await until(async () => !(await status(first)), 'first undone');
});
await t.step('X closes the cards without saving anything, and without reaching the player', async () => {
  const level = (await stored('settings'))?.level ?? 5000, keys = await page.evaluate(() => window.keys);
  await say('A pompous and belligerent guest.');
  const both = ['belligerent', 'pompous'];
  await until(async () => (await cards(page)).map((c) => c.word).sort().join() === both.join(), 'two new cards');
  await page.keyboard.press('KeyX');
  await until(async () => (await cards(page)).length === 0, 'both cards closed', 1000); // well before they leave by themselves
  for (const w of both) assert.equal(await stored(`w:${w}`), undefined);
  assert.equal((await stored('settings'))?.level ?? 5000, level);
  assert.equal(await page.evaluate(() => window.keys), keys);
  await page.keyboard.press('KeyX'); // nothing to close: the key belongs to the page again
  assert.equal(await page.evaluate(() => window.keys), keys + 1);
});
await t.step('X after a save closes the card and keeps the word', async () => {
  await say('What a morose fellow.');
  await waitWord(page, 'morose');
  await page.keyboard.press('KeyB'); await until(async () => (await stored('w:morose'))?.status === 'saved', 'saved');
  await page.keyboard.press('KeyX'); await until(async () => (await cards(page)).length === 0, 'closed', 1000);
  await sleep(200);
  assert.equal((await stored('w:morose')).status, 'saved');
});
await t.step('X closes a card while the video is paused', async () => {
  await say('An abhorrent idea.');
  await waitWord(page, 'abhorrent');
  await page.evaluate(() => document.querySelector('video').pause());
  await page.keyboard.press('KeyX'); await until(async () => (await cards(page)).length === 0, 'closed', 1000);
  await page.evaluate(() => document.querySelector('video').play());
});
await t.step('the keys leave typing alone, and reach the page when no card is up', async () => {
  await say('What a gullible man.');
  await waitWord(page, 'gullible');
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'search'; document.body.append(i); i.focus(); });
  await page.keyboard.type('bvzx');
  assert.equal(await page.$eval('#search', (i) => i.value), 'bvzx');
  assert.equal((await cards(page)).length, 1);
  await sleep(200);
  assert.equal(await stored('w:gullible'), undefined);
  await page.evaluate(() => document.getElementById('search').remove());
  await until(async () => (await cards(page)).length === 0, 'cards gone', 12000);
  const keys = await page.evaluate(() => window.keys);
  await page.keyboard.press('KeyB');
  assert.equal(await page.evaluate(() => window.keys), keys + 1);
});
await t.step('the flag reports a wrong meaning, a second click takes it back, and the word is not marked', async () => {
  await say('Such an insidious plan.');
  const { def } = await waitWord(page, 'insidious'), key = `r:insidious|${def}`, clicks = await page.evaluate(() => window.playerClicks);
  await page.screenshot({ path: `${shots}/flag.png`, clip: { x: 880, y: 0, width: 400, height: 240 } });
  await click('insidious', '.report');
  const r = await until(() => stored(key), 'report kept');
  assert.equal(r.word, 'insidious'); assert.equal(r.pos, 'adjective'); assert.equal(r.def, def); assert.equal(r.line, 'Such an insidious plan.');
  assert.deepEqual(Object.keys(r).sort(), ['at', 'def', 'line', 'pos', 'word'], 'nothing about the page or the viewer');
  await page.screenshot({ path: `${shots}/flagged.png`, clip: { x: 880, y: 0, width: 400, height: 240 } });
  await click('insidious', '.report'); await until(async () => !(await stored(key)), 'taken back');
  await say('Such an insidious plan. And so simple.'); // the rest of the line arrives after the report
  await click('insidious', '.report'); await until(async () => (await stored(key))?.line === 'Such an insidious plan. And so simple.', 'whole line');
  await say('Such an insidious plan. And so simple. My compliments.');
  await until(async () => /compliments/.test((await stored(key)).line), 'the rest of the line');
  await page.keyboard.press('KeyB'); await until(async () => (await stored('w:insidious'))?.status === 'saved', 'saved as well');
  assert.equal(await page.evaluate(() => document.querySelector('[data-meanit-overlay]').shadowRoot.querySelector('.report').getAttribute('aria-pressed')), 'true', 'still reported');
  assert.equal(await page.evaluate(() => window.playerClicks), clicks);
  await page.keyboard.press('KeyX');
  await until(async () => (await cards(page)).length === 0, 'closed');
});
await t.step('Alt+K from earlier versions still works', async () => {
  await say('She is so tenacious.');
  await waitWord(page, 'tenacious');
  assert.equal((await cards(page)).length, 1, JSON.stringify((await cards(page)).map((c) => c.word)));
  await page.keyboard.down('Alt'); await page.keyboard.press('KeyK'); await page.keyboard.up('Alt');
  await until(async () => (await stored('w:tenacious'))?.status === 'known', 'marked known');
});
const old = { status: 'saved', pos: 'adjective', def: 'Acting in a secret way.', rank: 14000, line: 'He gave a furtive nod.', source: 'Another Show', url: 'https://www.youtube.com/watch?v=old', at: 1000, shift: -100 };
await t.step('Undo gives a word saved in another show back exactly as it was', async () => {
  await worker.evaluate((r) => chrome.storage.local.set({ 'w:furtive': r }), old);
  const level = (await stored('settings'))?.level ?? 5000;
  await say('Such a furtive little man.');
  await waitWord(page, 'furtive');
  await click('furtive', '.know'); await until(async () => (await stored('w:furtive')).status === 'known', 'marked known');
  await click('furtive', '.undo'); await until(async () => (await stored('w:furtive')).status === 'saved', 'tick undone');
  assert.deepEqual(await stored('w:furtive'), old);
  await click('furtive', '.save'); await until(async () => !(await stored('w:furtive')), 'no longer saved');
  await click('furtive', '.undo'); await until(() => stored('w:furtive'), 'saved again');
  assert.deepEqual(await stored('w:furtive'), old);
  assert.equal((await stored('settings')).level, level);
});
await t.step('captions that arrive word by word are kept as the whole line, also when saved early', async () => {
  const type = async (line, from, to) => { const w = line.split(' '); for (let i = from; i <= (to ?? w.length); i++) { await say(w.slice(0, i).join(' ')); await sleep(80); } };
  const late = 'it was such a despicable thing to say to her', early = 'he has a voracious appetite for old books';
  await type(late, 1);
  await waitWord(page, 'despicable'); await click('despicable', '.save');
  assert.equal((await until(() => stored('w:despicable'), 'saved')).line, late);
  await type(early, 1, 4);
  await waitWord(page, 'voracious'); await click('voracious', '.save');
  await until(() => stored('w:voracious'), 'saved early');
  await type(early, 5);
  await until(async () => (await stored('w:voracious')).line === early, 'whole line kept', 2000);
  await say('And now for something else entirely.'); await sleep(200);
  assert.equal((await stored('w:voracious')).line, early);
});
await t.step('shows in player fullscreen', async () => {
  await page.evaluate(() => document.getElementById('movie_player').requestFullscreen());
  await until(() => page.evaluate(() => !!document.fullscreenElement), 'fullscreen');
  await say('A frivolous complaint, my lord.');
  const c = await waitWord(page, 'frivolous');
  const hit = await page.evaluate((x, y) => document.elementFromPoint(x, y)?.hasAttribute('data-meanit-overlay'), c.x + 10, c.y + 10);
  assert.equal(hit, true);
  await page.screenshot({ path: `${shots}/fullscreen.png` });
  await click('frivolous', '.save');
  await until(() => stored('w:frivolous'), 'saved in fullscreen');
  assert.equal(await page.evaluate(() => window.playerClicks), 0);
  await page.evaluate(() => document.exitFullscreen());
});
await t.step('shows when the video element itself is fullscreen, even if it enters later', async () => {
  await say('His penchant for lying is known.');
  await waitWord(page, 'penchant');
  await page.evaluate(() => document.querySelector('video').requestFullscreen());
  await until(() => page.evaluate(() => document.fullscreenElement?.tagName === 'VIDEO'), 'fullscreen');
  await sleep(400);
  const image = { path: `${shots}/video-fullscreen.png`, clip: { x: 900, y: 0, width: 380, height: 200 } };
  const withCard = await page.screenshot(image);
  await page.keyboard.press('KeyB');
  await until(() => stored('w:penchant'), 'saved by keyboard');
  await page.evaluate(() => { document.querySelector('[data-meanit-overlay]').style.opacity = 0; }); await sleep(150);
  assert.ok(!Buffer.from(withCard).equals(Buffer.from(await page.screenshot({ clip: image.clip })))); // it really was drawn on top
  await page.evaluate(() => { document.querySelector('[data-meanit-overlay]').style.opacity = ''; return document.exitFullscreen(); });
  await sleep(400);
});
await t.step('dragging moves the card and is remembered', async () => {
  await say('Such an audacious plan.');
  const c = await waitWord(page, 'audacious');
  await page.mouse.move(c.x + 20, c.y + c.h - 8); await page.mouse.down();
  await page.mouse.move(300, 400, { steps: 5 }); await page.mouse.move(40, 690, { steps: 5 }); await page.mouse.up();
  const s = await until(async () => { const v = await stored('settings'); return v?.x < 0.1 && v; }, 'position saved');
  assert.ok(s.y > 0.9);
  await sleep(300);
  const after = (await cards(page))[0];
  assert.ok(after.x < 60 && after.y > 500 && after.y + after.h <= 720, JSON.stringify(after));
});
await t.step('turning MeanIt off hides it, on brings it back', async () => {
  const set = (enabled) => worker.evaluate(async (e) => { const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, enabled: e } }); }, enabled);
  await set(false); await sleep(200);
  await say('Her resilient spirit never fades.'); await sleep(600);
  assert.deepEqual(await cards(page), []);
  await set(true);
  await waitWord(page, 'resilient');
});
await t.step('Netflix: explains words and records the show title', async () => {
  await page.goto('https://www.netflix.com/watch/1');
  await until(() => page.evaluate(() => document.querySelector('video').currentTime > 0), 'video plays');
  await sleep(900);
  await say('The prognosis is not good,', 'I am afraid.');
  await waitWord(page, 'prognosis');
  await click('prognosis', '.save');
  assert.equal((await until(() => stored('w:prognosis'), 'saved')).source, 'Dark Harbor');
});
await t.step('a newer copy takes over on a page that is already open, as after an update', async () => {
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://www.netflix.com/*' });
    const add = () => chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    await Promise.all([add(), add()]);
  });
  await sleep(900);
  await say('Such an egregious mistake.');
  await waitWord(page, 'egregious');
  assert.equal(await page.evaluate(() => document.querySelectorAll('[data-meanit-overlay]').length), 1);
});
await t.step('wakes up after Chrome puts the extension to sleep', async () => {
  await worker.close(); await sleep(500);
  const start = Date.now();
  await say('He is a recalcitrant boy.');
  await waitWord(page, 'recalcitrant');
  return `${Date.now() - start}ms`;
});
await t.step('no page errors', async () => assert.deepEqual(errors, []));
await close();
t.end();
