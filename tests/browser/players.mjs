// Real player libraries, the browser's own text tracks, and an embedded player.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cards, checks, launch, root, serve, shots, until, waitWord } from './lib.mjs';

const lib = (p) => fs.readFileSync(path.join(root, 'node_modules', p));
const vtt = 'WEBVTT\n\n00:00.500 --> 00:06.000\n<i>I loathe</i> this\nominous silence.\n\n00:06.500 --> 00:39.000\nHe tried to grovel for mercy.\n';
const head = '<style>body{margin:0;background:#000}video,.box{width:960px;height:540px}</style>';
const track = '<track kind="subtitles" srclang="en" label="English" src="/s.vtt" default>';
const routes = {
  'native.test/': `${head}<video src="/v.webm" autoplay loop muted controls>${track}</video>`,
  'videojs.test/': `${head}<link rel="stylesheet" href="/p.css"><script src="/p.js"></script><video id="v" class="video-js" width="960" height="540" muted autoplay controls><source src="/v.webm" type="video/webm">${track}</video><script>videojs('v',{html5:{nativeTextTracks:false}})</script>`,
  'plyr.test/': `${head}<link rel="stylesheet" href="/p.css"><script src="/p.js"></script><div class="box"><video id="v" src="/v.webm" muted autoplay playsinline>${track}</video></div><script>new Plyr('#v',{captions:{active:true,language:'en'},iconUrl:'/x.svg'})</script>`,
  'shaka.test/': `${head}<script src="/p.js"></script><div class="box" id="b" style="position:relative"><video id="v" muted autoplay style="width:100%;height:100%"></video></div><script>(async()=>{const p=new shaka.Player();p.setVideoTextDisplayer?.(0);await p.attach(v);p.setVideoContainer(b);await p.load('/v.webm');await p.addTextTrackAsync(location.origin+'/s.vtt','en','subtitles','text/vtt');const x=p.getTextTracks()[0];p.selectTextTrack(x);p.setTextTrackVisibility?.(true)})().catch(e=>document.title='ERR '+(e.code||e.message))</script>`,
  'site.test/': `<body style="margin:40px;background:#223"><h1 style="color:#fff">Episode 7</h1><iframe src="https://embed.test/" width="960" height="540" allow="autoplay; fullscreen" allowfullscreen style="border:0"></iframe>`,
  'embed.test/': `${head}<video src="/v.webm" autoplay loop muted>${track}</video>`,
  'off.test/': `${head}<video src="/v.webm" autoplay loop muted>${track.replace(' default', '')}</video>`,
  'small.test/': `${head}<video src="/v.webm" autoplay loop muted style="width:240px;height:135px">${track}</video>`,
  'videojs.test/p.js': lib('video.js/dist/video.min.js'), 'videojs.test/p.css': lib('video.js/dist/video-js.css'),
  'plyr.test/p.js': lib('plyr/dist/plyr.min.js'), 'plyr.test/p.css': lib('plyr/dist/plyr.css'),
  'shaka.test/p.js': lib('shaka-player/dist/shaka-player.compiled.js'),
};
for (const h of ['native', 'videojs', 'plyr', 'shaka', 'embed', 'off', 'small']) routes[`${h}.test/s.vtt`] = vtt;

const { browser, close } = await launch({ allSites: true });
const t = checks('players');
const page = await browser.newPage();
await serve(page, routes);
for (const [host, name] of [['native', "the browser's own subtitles"], ['videojs', 'Video.js'], ['plyr', 'Plyr'], ['shaka', 'Shaka Player'], ['site', 'player embedded from another site']]) {
  await t.step(name, async () => {
    await page.goto(`https://${host}.test/`);
    await page.bringToFront();
    const frame = host === 'site' ? await until(() => page.frames().find((f) => f.url().includes('embed.test')), 'iframe') : page.mainFrame();
    try {
      await waitWord(frame, 'loathe', 7000); await waitWord(frame, 'ominous', 1000);
      const later = await waitWord(frame, 'grovel', 9000);
      assert.ok(later.def);
    } catch (e) { throw new Error(`${e.message} (title: ${await page.title()}, cards: ${JSON.stringify(await cards(frame))})`); }
    await page.screenshot({ path: `${shots}/${host}.png` });
  });
}
await t.step('stays quiet when subtitles are off, or the video is a thumbnail', async () => {
  for (const host of ['off', 'small']) {
    await page.goto(`https://${host}.test/`);
    await new Promise((r) => setTimeout(r, 2500));
    assert.deepEqual(await cards(page), [], host);
  }
});
await close();
t.end();
