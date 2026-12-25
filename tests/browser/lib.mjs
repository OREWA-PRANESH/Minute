import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

export const root = path.resolve(import.meta.dirname, '../..');
export const shots = path.join(root, '.tmp/shots');
fs.mkdirSync(shots, { recursive: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cache = path.join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
const find = (prefix, ...rest) => {
  const dir = fs.existsSync(cache) && fs.readdirSync(cache).filter((d) => d.startsWith(prefix)).sort().at(-1);
  return dir && path.join(cache, dir, ...rest);
};
/** Extensions can only be loaded from the command line in Chromium, not in branded Chrome. */
export const chromium = process.env.CHROMIUM ?? find('chromium-', 'chrome-win64', 'chrome.exe');

/** The welcome page opens in front after installing. Wait for it, or it can cover the page being tested, which then stops playing. */
const welcomed = (browser) => browser.waitForTarget((t) => t.url().endsWith('welcome.html'), { timeout: 15000 });

/** allSites: the same extension, with the optional permission already granted (its prompt cannot be automated). */
export async function launch({ allSites = false, args = [] } = {}) {
  let dir = path.join(root, 'dist');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'meanit-'));
  if (allSites) {
    dir = path.join(temp, 'ext');
    fs.cpSync(path.join(root, 'dist'), dir, { recursive: true });
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
    m.host_permissions.push('*://*/*');
    delete m.optional_host_permissions;
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m));
  }
  const browser = await puppeteer.launch({
    executablePath: chromium, headless: true, userDataDir: path.join(temp, 'profile'), defaultViewport: { width: 1280, height: 720 },
    ignoreDefaultArgs: ['--disable-extensions'],
    args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`, '--autoplay-policy=no-user-gesture-required', '--mute-audio', ...args],
  });
  const worker = await (await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'), { timeout: 15000 })).worker();
  const id = new URL(worker.url()).host;
  await welcomed(browser);
  await sleep(500);
  const close = async () => { await browser.close(); try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder */ } };
  return { browser, worker, id, close };
}

/** Opens pages first and adds the extension afterwards, as somebody does who installs it while watching. */
export async function launchThenInstall(open) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'meanit-'));
  const browser = await puppeteer.launch({
    executablePath: chromium, headless: true, pipe: true, enableExtensions: true, userDataDir: path.join(temp, 'profile'), defaultViewport: { width: 1280, height: 720 },
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });
  await open(browser);
  await browser.installExtension(path.join(root, 'dist'));
  await welcomed(browser);
  const close = async () => { await browser.close(); try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder */ } };
  return { browser, close };
}

export function testVideo() {
  const file = path.join(root, '.tmp/test.webm');
  if (!fs.existsSync(file)) throw new Error('Run tests/browser/run.mjs, which makes the test video.');
  return fs.readFileSync(file);
}
/** A 40 second clip made from one still picture. */
export async function makeVideo() {
  const file = path.join(root, '.tmp/test.webm');
  if (fs.existsSync(file)) return;
  const browser = await puppeteer.launch({ executablePath: chromium, headless: true, defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage();
  await page.setContent(`<body style="margin:0;height:100vh;background:linear-gradient(#f7c59f 0 30%,#e98a5b 45%,#6d4c6e 60%,#22304f 61%,#101a30)"><div style="position:absolute;left:62%;top:14%;width:150px;height:150px;border-radius:50%;background:#fff3d1"></div><div style="position:absolute;left:8%;bottom:39%;border:140px solid transparent;border-bottom-color:#4a3358"></div><div style="position:absolute;left:70%;bottom:39%;border:110px solid transparent;border-bottom-color:#3d2b4d"></div>`);
  const jpeg = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 80 }));
  await browser.close();
  const ffmpeg = process.env.FFMPEG ?? find('ffmpeg-', 'ffmpeg-win64.exe');
  const r = spawnSync(ffmpeg, ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '5', '-i', 'pipe:0', '-c:v', 'vp8', '-b:v', '600k', '-deadline', 'realtime', '-g', '10', file], { input: Buffer.concat(Array(200).fill(jpeg)) });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
}

/** Serves made-up pages at real addresses, so the extension's site rules apply. */
export async function serve(page, routes) {
  const video = testVideo();
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const url = new URL(req.url());
    const key = url.host + url.pathname;
    if (!/^https?:$/.test(url.protocol)) return void req.continue();
    if (url.pathname.endsWith('.webm')) return void req.respond({ status: 200, contentType: 'video/webm', headers: { 'Accept-Ranges': 'none', 'Access-Control-Allow-Origin': '*' }, body: video });
    const body = routes[key];
    if (body === undefined) return void req.respond({ status: 404, body: '' });
    const type = { js: 'text/javascript', css: 'text/css', vtt: 'text/vtt' }[url.pathname.split('.').at(-1)] ?? 'text/html; charset=utf-8';
    req.respond({ status: 200, contentType: type, headers: { 'Access-Control-Allow-Origin': '*' }, body });
  });
}

/** What the overlay is showing, read through the frame it lives in. */
export const cards = (frame) => frame.evaluate(() => {
  const host = document.querySelector('[data-meanit-overlay]');
  if (!host?.matches(':popover-open')) return [];
  return [...host.shadowRoot.querySelectorAll('.card:not(.leaving)')].map((c) => {
    const r = c.getBoundingClientRect();
    return { word: c.querySelector('.word')?.textContent, def: c.querySelector('.def')?.textContent, text: c.innerText, saved: c.classList.contains('saved'), x: r.x, y: r.y, w: r.width, h: r.height };
  });
});
export async function until(check, what, ms = 6000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await check();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await sleep(40);
  }
}
export const waitWord = (frame, word, ms) => until(async () => (await cards(frame)).find((c) => c.word === word), `card for "${word}"`, ms);

export function checks(name) {
  let failed = 0;
  return {
    async step(what, run) {
      try { const note = await run(); console.log(`  ok   [${name}] ${what}${note ? `: ${note}` : ''}`); }
      catch (e) { failed++; console.log(`  FAIL [${name}] ${what}\n       ${e.message.split('\n').slice(0, 12).join('\n       ')}`); }
    },
    end: () => { process.exitCode = failed ? 1 : 0; },
  };
}
