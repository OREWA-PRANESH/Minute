// Draws the ad frame by frame. node motion/shoot.mjs --at 0,1.5 | --frames [--fps 60] [--from 0 --to 22] [--scale 1]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import esbuild from 'esbuild';
import puppeteer from 'puppeteer-core';
import { chromium, root } from '../tests/browser/lib.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] ?? true; };
const work = path.join(root, '.tmp/ad'), out = path.join(work, arg('out', 'look/now'));
fs.mkdirSync(out, { recursive: true });
await esbuild.build({ entryPoints: [path.join(root, 'motion/ad.ts')], outfile: path.join(work, 'ad.js'), bundle: true, format: 'iife', target: 'chrome120', loader: { '.css': 'text' } });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const url = `http://127.0.0.1:${server.address().port}/motion/ad.html`, scale = +arg('scale', 1);
const browsers = [];
async function open() { // one browser each: tabs in the background would fall asleep
  const launch = () => puppeteer.launch({ executablePath: chromium, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const browser = await launch().catch(launch);
  browsers.push(browser);
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error', e.message)); page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: scale });
  await page.goto(url, { waitUntil: 'load' }); await page.evaluate(() => studio.ready);
  return page;
}
const shot = async (page, t, file, jpeg) => { await page.evaluate((t) => studio.seek(t), t); return page.screenshot({ path: file, ...(jpeg ? { type: 'jpeg', quality: 97 } : {}), optimizeForSpeed: !jpeg }); };
const first = await open(), length = await first.evaluate(() => studio.duration), start = Date.now();
if (process.argv.includes('--frames')) {
  const fps = +arg('fps', 60), from = Math.round(arg('from', 0) * fps), to = Math.min(Math.round(arg('to', length) * fps), Math.round(length * fps));
  let next = from, done = 0;
  const run = async (page) => { while (next < to) { const f = next++; await shot(page, f / fps, path.join(out, `f_${String(f).padStart(5, '0')}.png`)); done++; } };
  const pages = [first];
  while (pages.length < +arg('browsers', 4)) pages.push(await open()); // one after another: starting together can crash one
  await Promise.all(pages.map(run));
  console.log(`${done} frames, ${((Date.now() - start) / 1000).toFixed(0)} s`);
} else {
  const hash = (b) => crypto.createHash('md5').update(b).digest('hex');
  for (const t of String(arg('at', '0')).split(',').map(Number)) await shot(first, t, path.join(out, `t_${t.toFixed(2).padStart(5, '0')}.png`));
  if (arg('repeat')) { const t = +arg('repeat'); const a = hash(await shot(first, t)); await shot(first, 3); await shot(first, 20); console.log('same moment twice:', a === hash(await shot(first, t)) ? 'identical' : 'DIFFERENT'); }
  console.log(`${((Date.now() - start) / 1000).toFixed(1)} s`);
}
await Promise.all(browsers.map((b) => b.close())); server.close();
