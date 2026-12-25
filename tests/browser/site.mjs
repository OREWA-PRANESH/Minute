// The landing page in docs/.
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { checks, chromium, root, shots, sleep, until } from './lib.mjs';

const t = checks('site');
const browser = await puppeteer.launch({ executablePath: chromium, headless: true, args: ['--allow-file-access-from-files'] });
const errors = [], outside = [];
const open = async (width, height, calm = false, phone = false, file = 'classic/index.html') => {
  const p = await (await browser.createBrowserContext()).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => /^http/.test(r.url()) && outside.push(r.url()));
  await p.setViewport({ width, height, isMobile: phone, hasTouch: phone });
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }]);
  await p.goto(pathToFileURL(path.join(root, 'docs', file)).href);
  await sleep(300);
  return p;
};
const cardText = (p, sel) => p.$eval(`${sel} > div`, (h) => h.shadowRoot.querySelector('.stack').innerText);
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const p = await open(1280, 720);
await t.step('classic: headline moves on to the next word, and the card explains it', async () => {
  await until(async () => (await p.$eval('#hero-word', (e) => e.textContent)) === 'Ruthless?' && /ruthless/.test(await cardText(p, '#hero-card')), 'second word', 9000);
});
await t.step('scrolling plays the film: a word is explained, saved, then known', async () => {
  const top = await p.$eval('.pin-spacer', (e) => e.getBoundingClientRect().top + scrollY);
  const at = async (share, i, done) => {
    await p.evaluate((y) => scrollTo(0, y), top + 720 * 3 * share);
    await until(() => p.evaluate((n, d) => { const s = document.querySelectorAll('.shot')[n]; return getComputedStyle(s).visibility === 'visible' && new RegExp(d).test(s.querySelector('.card-at > div').shadowRoot.querySelector('.stack').innerHTML); }, i, done), `shot ${i + 1}`, 8000);
  };
  await at(0.1, 0, 'ruthless'); await at(0.5, 1, 'card saved'); await at(0.9, 2, 'You know');
});
await t.step('tapping words counts them and shows the meaning', async () => {
  await p.evaluate(() => { [...document.querySelectorAll('#words button')].filter((b) => /nemesis|smug/.test(b.textContent)).forEach((b) => b.click()); });
  assert.match(await cardText(p, '#game-card'), /An enemy who is very hard to defeat/);
  assert.match(await p.$eval('#score', (e) => e.textContent), /You picked 2\. .* other 10\./);
});
await t.step('links inside the page lead somewhere, and nothing sticks out sideways', async () => {
  assert.deepEqual(await p.$$eval('a[href^="#"]', (a) => a.map((x) => x.getAttribute('href')).filter((h) => !document.querySelector(h))), []);
  assert.ok(await fits(p));
});
await t.step('moves for everybody, also where the computer has animations off', async () => {
  const c = await open(1280, 720, true);
  await until(() => c.$('.pin-spacer'), 'scroll animations');
  await until(async () => (await c.$eval('#hero-word', (e) => e.textContent)) === 'Ruthless?', 'second word', 9000);
});
await t.step('phone: fits, and offers to send the page to a computer', async () => {
  const m = await open(390, 844, false, true);
  assert.ok(await fits(m));
  assert.equal(await m.$eval('.hero .acts [data-get]', (a) => a.textContent), 'Send to my computer');
  await m.screenshot({ path: `${shots}/site-phone.png` });
});
await t.step('the flight explains, saves and knows a word, also with animations off', async () => {
  const f = await open(960, 540, true, false, 'index.html');
  await until(() => f.$eval('h1', (h) => getComputedStyle(h.closest('.beat')).visibility === 'visible'), 'headline');
  assert.ok(await f.$eval('#city', (c) => c.width > 300), 'the city is drawn');
  const at = async (share, done, heading) => {
    await f.evaluate((v) => { const e = document.querySelector('.flight'); scrollTo(0, v * (e.offsetHeight - innerHeight)); }, share);
    await until(() => f.evaluate((d, h) => {
      const beat = [...document.querySelectorAll('.beat')].find((b) => b.querySelector('h1, h2').textContent.replace(/\s+/g, ' ').includes(h));
      return getComputedStyle(beat).visibility === 'visible' && new RegExp(d).test(document.querySelector('#card > div').shadowRoot.querySelector('.stack').innerHTML);
    }, done, heading), heading, 12000);
  };
  await at(0.25, 'ruthless', 'The meaning'); await at(0.46, 'card saved', 'Press B'); await at(0.66, 'You know', 'Know it already');
  await f.keyboard.press('KeyZ');
  await until(() => f.evaluate(() => document.querySelector('#card > div').shadowRoot.querySelector('.know')), 'a visitor can press the keys too');
  await at(1, '', 'Every word you learn');
  assert.deepEqual(await f.$$eval('a[href^="#"]', (a) => a.map((x) => x.getAttribute('href')).filter((h) => !document.querySelector(h))), []);
  assert.ok(await fits(f));
});
await t.step('the answer about the Web Store leads to the install steps, on both pages', async () => {
  for (const file of ['classic/index.html', 'index.html']) {
    const f = await open(1280, 720, false, false, file);
    await sleep(700);
    await f.evaluate(() => { const d = [...document.querySelectorAll('details')].find((x) => /Web Store/.test(x.textContent)); d.open = true; d.scrollIntoView({ block: 'center', behavior: 'instant' }); });
    await sleep(300);
    const says = await f.evaluate(() => {
      const link = [...document.querySelectorAll('details a[href="#install"]')][0], steps = document.querySelector('#install ol');
      return [link.textContent, link.getBoundingClientRect().top > steps.getBoundingClientRect().top ? 'above' : 'below'];
    });
    assert.ok(says[0].endsWith(says[1]), `${file}: ${says}`);
    await f.click('details a[href="#install"]');
    await until(() => f.evaluate(() => { const r = document.querySelector('#install').getBoundingClientRect(); return Math.abs(r.top) < 90; }), `${file} reaches the steps`, 6000);
    await sleep(900);
    if (file === 'index.html') assert.ok(await f.$eval('.top', (e) => e.getBoundingClientRect().bottom <= 0), 'the menu is out of the way');
    if (file === 'index.html') { await f.evaluate(() => scrollTo({ top: 1e7, behavior: 'instant' })); await sleep(900); assert.ok(await f.$eval('.top', (e) => e.getBoundingClientRect().bottom <= 0), 'nor does it come back at the end'); }
    await f.screenshot({ path: `${shots}/steps-${file === 'index.html' ? 'main' : 'classic'}.png` });
  }
});
await t.step('the flight on a phone: fits', async () => {
  const m = await open(390, 844, false, true, 'index.html');
  await until(() => m.$eval('.hello [data-get]', (a) => a.textContent === 'Send to my computer'), 'phone button');
  assert.ok(await fits(m));
});
await t.step('no page errors, and nothing loaded from other servers', async () => { assert.deepEqual(errors, []); assert.deepEqual(outside, []); });
await browser.close();
t.end();
