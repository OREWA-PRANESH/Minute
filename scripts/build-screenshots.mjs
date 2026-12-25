// Makes the pictures in docs/ from the built extension. Needs the same Chromium as the browser tests.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, makeVideo, root, serve, sleep, until, waitWord } from '../tests/browser/lib.mjs';

const docs = path.join(root, 'docs');
fs.mkdirSync(docs, { recursive: true });
await makeVideo();
const { browser, worker, id, close } = await launch({ args: ['--allow-file-access-from-files'] });
const line = 'That treacherous snake would sell his own brother.';
const day = 86_400_000, now = Date.now();
const word = (pos, def, text, source, ago, status = 'saved') => ({ pos, def, line: text, source, url: '', at: now - ago * day, status });
const meaning = (w, pos) => worker.evaluate(async (k, p) => { const d = await fetch(chrome.runtime.getURL(`data/${k[0]}.json`)).then((r) => r.json()); return d[k][1].find((s) => s[0] === p)[1]; }, w, pos);
const words = {};
for (const [w, p, pos, text, source, ago, status] of [
  ['ominous', 'a', 'adjective', 'Her last words were an ominous warning.', 'The Siege of Winter, Episode 4', 0],
  ['treacherous', 'a', 'adjective', line, 'The Siege of Winter, Episode 4', 0.1],
  ['truce', 'n', 'noun', 'We signed a truce. We never signed a peace.', 'The Siege of Winter, Episode 3', 1],
  ['ruthless', 'a', 'adjective', 'He is a ruthless man, and he knows your name.', 'Dark Harbor', 2],
  ['loathe', 'v', 'verb', 'I have always loathed the winters in this place.', 'Dark Harbor', 9],
  ['heir', 'n', 'noun', 'The old king died without an heir.', 'Dark Harbor', 10],
  ['custody', 'n', 'noun', 'They took him into custody last night.', 'Dark Harbor', 11, 'known'],
]) words[`w:${w}`] = word(pos, await meaning(w, p), text, source, ago, status);
await worker.evaluate((v) => chrome.storage.local.set(v), { ...words, settings: { level: 3800, levelChecked: true } });

const open = async (width, height) => { const p = await browser.newPage(); await p.setViewport({ width, height, deviceScaleFactor: 1.5 }); return p; };
const video = await open(1120, 630);
await serve(video, { 'www.youtube.com/watch': `<style>body{margin:0;background:#000;overflow:hidden}video{width:100vw;height:100vh;object-fit:cover}.ytp-caption-window-container{position:absolute;bottom:7%;width:100%;text-align:center;font:25px sans-serif;color:#fff}span{background:rgb(8 8 8/.75);padding:3px 10px}</style><video src="/v.webm" autoplay loop muted></video><div class="ytp-caption-window-container"></div>` });
await worker.evaluate(() => chrome.storage.local.remove('w:treacherous'));
await video.goto('https://www.youtube.com/watch?v=x');
await video.bringToFront();
await until(() => video.evaluate(() => document.querySelector('video').currentTime > 0.5), 'video plays');
await sleep(900);
await video.evaluate((l) => { document.querySelector('.ytp-caption-window-container').innerHTML = `<span>${l}</span>`; }, line);
await waitWord(video, 'treacherous');
await sleep(400);
await video.screenshot({ path: `${docs}/card.png` });
await worker.evaluate((v) => chrome.storage.local.set(v), { 'w:treacherous': words['w:treacherous'] });

for (const [name, address] of [['welcome', 'welcome.html'], ['guide', 'welcome.html?guide'], ['vocabulary', 'library.html'], ['settings', 'library.html#settings']]) {
  const p = await open(1200, 760);
  await p.goto(`chrome-extension://${id}/${address}`);
  await p.bringToFront();
  await sleep(500);
  await p.screenshot({ path: `${docs}/${name}.png` });
}
// The picture shown when somebody shares a link to the landing page.
const share = await browser.newPage();
await share.setViewport({ width: 1200, height: 630 });
await share.goto(pathToFileURL(path.join(docs, 'index.html')).href);
await share.addStyleTag({ content: '.top > :not(.logo), .acts { display: none !important; }' });
await sleep(3500); // the headline has arrived and the camera has settled
await share.screenshot({ path: `${docs}/share.png` });
await close();
console.log('Made docs/*.png');
