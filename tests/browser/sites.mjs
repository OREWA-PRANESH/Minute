// Crunchyroll and Hotstar page structure, as seen on the real sites in December 2026.
import assert from 'node:assert/strict';
import { cards, checks, launch, launchThenInstall, serve, shots, sleep, until, waitWord } from './lib.mjs';

const { browser, worker, id, close } = await launch();
const t = checks('sites');
const cdn = 'vod-fy-mod.crunchyrollcdn.com';
const ass = (lines) => `[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n${lines.map(([from, to, text, style = 'main']) => `Dialogue: 0,0:00:${from},0:00:${to},${style},,0,0,0,,${text}`).join('\n')}\n`;
const play = (id, languages = ['en-US', 'de-DE']) => JSON.stringify({
  audioLocale: 'ja-JP', burnedInLocale: '', token: 'secret', url: `https://${cdn}/${id}/raw/manifest.mpd?sig=1`,
  hardSubs: { ...Object.fromEntries(languages.map((l) => [l, { hlang: l, url: `https://${cdn}/${id}/${l}/manifest.mpd?sig=2` }])), none: { url: '' } },
  subtitles: { ...Object.fromEntries(languages.map((l) => [l, { format: 'ass', language: l, url: `https://${cdn}/${id}/${l}/subtitle.ass?sig=3` }])), none: {} }, captions: {},
});
// The player starts before MeanIt's reader does, and switches episodes without loading a new page.
const crunchyroll = `<title>Season 1 The Exam - Watch on Crunchyroll</title><style>body{margin:0;background:#000}video{width:1280px;height:720px}ul{position:absolute;top:600px;color:#fff}</style>
<div class="bitmovinplayer-container"><video src="/v.webm" autoplay loop muted></video><div class="bitmovinplayer-poster"></div><div><div><ul></ul></div></div></div>
<script>let now;const v=document.querySelector('video');
window.load=(l)=>{const x=new XMLHttpRequest();x.open('GET',l==='raw'?now.url:now.hardSubs[l].url);x.send()};
window.start=async(id,l)=>{now=await(await fetch('/playback/v4/'+id+'/web/chrome/play')).json();load(l);v.currentTime=0};
window.caption=(s)=>{document.querySelector('ul').innerHTML=s?'<li>'+s+'</li>':''};
start('E1','en-US')</script>`;
const hotstar = `<title>The Rescue - JioHotstar</title><style>body{margin:0;background:#000}video{width:1280px;height:720px}</style>
<div><div><video src="/v.webm" autoplay loop muted></video><div><div class="shaka-text-container upgraded"></div></div></div></div>
<script>window.say=(s)=>{document.querySelector('.shaka-text-container').innerHTML='<div><span>'+s+'</span></div>'}</script>`;
const routes = {
  'www.crunchyroll.com/watch/E1/exam': crunchyroll, 'www.hotstar.com/in/movies/x/1/watch': hotstar,
  'www.crunchyroll.com/playback/v4/E1/web/chrome/play': play('E1'), 'www.crunchyroll.com/playback/v4/E2/web/chrome/play': play('E2'),
  [`${cdn}/E1/en-US/subtitle.ass`]: ass([['00.50', '05.00', 'I {\\i1}loathe{\\i0} this\\Nominous silence.'], ['00.50', '30.00', 'Sycophant Street', 'sign_1'], ['05.50', '39.00', 'He tried to grovel for mercy.']]),
  [`${cdn}/E1/de-DE/subtitle.ass`]: ass([['00.10', '39.00', 'A heinous mistake.']]),
  [`${cdn}/E2/en-US/subtitle.ass`]: ass([['00.10', '39.00', 'What a preposterous plan.']]),
};
for (const id of ['E1', 'E2']) for (const v of ['raw', 'en-US', 'de-DE']) routes[`${cdn}/${id}/${v}/manifest.mpd`] = '<MPD/>';

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await serve(page, routes);
await page.goto('https://www.crunchyroll.com/watch/E1/exam');
await page.bringToFront();
const words = async () => (await cards(page)).map((c) => c.word);

await t.step('Crunchyroll: explains subtitles that are part of the picture, in time with the video', async () => {
  await waitWord(page, 'loathe'); await waitWord(page, 'ominous', 1000);
  assert.ok(!(await words()).includes('sycophant'), 'signs are left out');
  await page.screenshot({ path: `${shots}/crunchyroll.png` });
  await waitWord(page, 'grovel', 9000);
  const at = await page.evaluate(() => document.querySelector('video').currentTime);
  assert.ok(at >= 5.5 && at < 6.5, `shown at ${at}`);
  return `line starts at 5.50 s, card seen by ${at.toFixed(2)} s`;
});
await t.step('Crunchyroll: Save keeps the line and episode', async () => {
  await page.keyboard.press('KeyB');
  const w = await until(() => worker.evaluate(() => chrome.storage.local.get('w:grovel').then((v) => v['w:grovel'])), 'saved word');
  assert.equal(w.line, 'He tried to grovel for mercy.'); assert.equal(w.source, 'Season 1 The Exam');
});
await t.step('Crunchyroll: follows the next episode without a page load', async () => {
  await page.evaluate(() => start('E2', 'en-US'));
  await waitWord(page, 'preposterous');
});
await t.step('Crunchyroll: quiet with subtitles off or in another language', async () => {
  await until(async () => !(await words()).length, 'cards gone', 12000);
  for (const choice of ['raw', 'de-DE']) { await page.evaluate((c) => start('E1', c), choice); await sleep(1800); assert.deepEqual(await words(), [], choice); }
});
await t.step('Crunchyroll: closed captions', async () => {
  await page.evaluate(() => caption('We need to thwart them.'));
  await waitWord(page, 'thwart');
});
await t.step('Crunchyroll: ignores subtitle addresses on other sites', async () => {
  let asked = false;
  page.on('request', (r) => { if (r.url().includes('evil.test')) asked = true; });
  await page.evaluate(() => window.postMessage({ meanit: 'subtitles', url: 'https://evil.test/crunchyroll.com/s.ass' }, '*'));
  await sleep(500);
  assert.equal(asked, false);
});
await t.step('Hotstar: explains words without any extra permission', async () => {
  await page.goto('https://www.hotstar.com/in/movies/x/1/watch');
  await sleep(900);
  await page.evaluate(() => say('She gave me an ominous\nlook.'));
  await waitWord(page, 'ominous');
});
await t.step('Crunchyroll: the popup says to reload an episode that was open before MeanIt was added', async () => {
  const popup = await browser.newPage();
  await popup.evaluateOnNewDocument(() => { chrome.tabs.query = async () => [{ id: 999999, url: 'https://www.crunchyroll.com/watch/E1/exam' }]; });
  await popup.goto(`chrome-extension://${id}/popup.html`);
  assert.match(await until(() => popup.$eval('#status', (e) => e.textContent), 'status'), /reload/i);
  await popup.close();
});
await t.step('Crunchyroll: in a tab that was open before MeanIt was added, the next episode works', async () => {
  let tab;
  const late = await launchThenInstall(async (b) => { tab = await b.newPage(); await serve(tab, routes); await tab.goto('https://www.crunchyroll.com/watch/E1/exam'); await sleep(500); });
  try {
    await tab.bringToFront();
    await until(() => tab.evaluate(() => window.__meanitPage), 'MeanIt in the open tab', 10000); await sleep(900);
    await tab.evaluate(() => start('E2', 'en-US'));
    await waitWord(tab, 'preposterous');
  } finally { await late.close(); }
});
await t.step('no page errors', async () => { assert.deepEqual(errors, []); });
await close();
t.end();
