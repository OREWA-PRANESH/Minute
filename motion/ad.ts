// The ad: every picture is a function of the time t, so any moment can be drawn again exactly.
import css from '../src/content/overlay.css';
import { fillCard, fillKnown } from '../src/shared/card.ts';
import E from './edit.json';

interface Clip { id: string; film: string; from: number; to: number; run?: number; line: string; lineAt?: number; hard?: string; word?: string; cardAt?: number; em?: number; grow?: number[]; light?: number; lift?: number; press?: [string, number]; keyAt?: number[]; focus: number[]; zoom: number[] }
const clips = E.clips as unknown as Clip[];
const $ = (id: string) => document.getElementById(id)!;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const part = (t: number, a: number, d: number) => clamp((t - a) / d);
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const smooth = (x: number) => x * x * x * (x * (6 * x - 15) + 10);
const out = (x: number) => 1 - (1 - x) ** 4;
const inn = (x: number) => x ** 3;
const back = (x: number, s = 1.9) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
const css_ = (el: HTMLElement, style: Record<string, string | number>) => { for (const [k, v] of Object.entries(style)) el.style.setProperty(k, String(v)); };
const show = (el: HTMLElement, on: boolean) => { el.style.visibility = on ? 'visible' : 'hidden'; };

// ---------- The real card ----------
const host = $('card'), root = host.attachShadow({ mode: 'open' }), sheet = new CSSStyleSheet(), stack = document.createElement('div'), card = document.createElement('div');
sheet.replaceSync(css + '.card, .saved .save svg { animation: none; } button { transition: none; } .card { box-shadow: inset 0 0 0 1px rgb(255 255 255 / .12), inset 0 1px 0 rgb(255 255 255 / .18), 0 .5em 1.8em rgb(0 0 0 / .42); }');
root.adoptedStyleSheets = [sheet];
stack.className = 'stack'; stack.append(card); root.append(stack);
css_(host, { display: 'block', position: 'absolute', '--shade': 0.66 });

const pic = $('pic') as HTMLCanvasElement, ctx = pic.getContext('2d')!;
const frames: Record<string, Blob[]> = {};
let held = { name: '', img: null as ImageBitmap | null };
let cards: Record<string, { word: string; pos: string; def: string; saved: boolean }> = {};
let state = '';

const M = '<svg viewBox="0 0 64 64"><g transform="translate(32 32) scale(.84) translate(-34 -30)"><path fill="none" stroke="#111" stroke-width="8" d="M12 52V24M12 36c0-6 3-9 8-9s8 3 8 9v16M28 36c0-6 3-9 8-9s8 3 8 9v16"/><path d="M52 8h8l-4 16h-8z" fill="#111"/></g></svg>';
$('mark').innerHTML = M;
$('credit').textContent = 'Film clips: Tears of Steel, (CC) Blender Foundation, mango.blender.org. Sintel, © Blender Foundation, durian.blender.org. Both CC BY 3.0, shortened and cropped.';

async function drawFilm(c: Clip, t: number) {
  const run = c.run ?? c.to - c.from, at = Math.min(t - c.from, run - 1 / 24), list = frames[c.id];
  const n = Math.min(list.length - 1, Math.max(0, Math.floor(at * 24 + 1e-6))), name = `${c.id}/${n}`;
  if (held.name !== name) { held.img?.close(); held = { name, img: await createImageBitmap(list[n]) }; }
  const img = held.img!;
  const p = clamp(at / run), z = mix(c.zoom[0], c.zoom[1], p), cover = Math.max(1920 / img.width, 1080 / img.height) * z;
  const w = 1920 / cover, h = 1080 / cover, x = (img.width - w) * c.focus[0], y = (img.height - h) * c.focus[1];
  const stop = c.run === undefined ? 0 : out(part(t, c.from + run, 0.12));
  // Some shots fade in from black in the film. lift evens that out, so a cut does not flash dark.
  const light = (c.light ?? 1) * (c.lift ? mix(c.lift, 1, part(t, c.from, 0.5)) : 1);
  ctx.filter = stop || light !== 1 ? `saturate(${1 - 0.85 * stop}) brightness(${light * (1 - 0.5 * stop)})` : 'none';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h, 0, 0, 1920, 1080);
}

function drawLine(c: Clip, t: number) {
  const el = $('line'), on = !!c.line && t >= (c.lineAt ?? c.from);
  show(el, on); show($('low'), !!c.line);
  const html = c.hard ? c.line.replace(c.hard, `<b${c.run && t >= c.from + c.run ? ' class="hard"' : ''}>${c.hard}</b>`) : c.line.replace('\n', '<br>');
  if (el.innerHTML !== html) el.innerHTML = html;
}

function drawCard(c: Clip, t: number) {
  const on = !!c.word && t >= c.cardAt!;
  show(host, on);
  if (!on) return;
  const info = cards[c.word!], pressed = !!c.press && t >= c.press[1], now = `${c.id}${pressed}`;
  if (now !== state) {
    state = now;
    if (pressed && c.press![0] === 'know') fillKnown(card, info.word); else fillCard(card, { ...info, saved: pressed }, pressed);
  }
  // Over a real video the card is small. Here it comes closer, so it can be read on a phone.
  const near = c.grow ? smooth(part(t, c.grow[0], c.grow[1] - c.grow[0])) : 1, em = mix(c.em ?? 46, 46, near), p = part(t, c.cardAt!, 0.34), k = back(p, 1.5);
  const hit = c.press ? part(t, c.press[1], 0.3) : 1, bump = c.press && t >= c.press[1] ? Math.sin(Math.PI * hit) * 0.025 * (1 - hit) * 2 : 0;
  const edge = c.em ? mix(30, 76, near) : 76, x = 1920 - 22.5 * em - edge, y = edge;
  css_(host, { left: `${x}px`, top: `${y}px`, 'font-size': `${em}px`, transform: `translateY(${(k - 1) * 1.6}em) scale(${mix(0.9, 1, k) - bump})`, 'transform-origin': '80% 0', opacity: clamp(p * 3) });
  const icon = card.querySelector<SVGElement>('.saved .save svg');
  if (icon) icon.style.transform = `scale(${mix(0.4, 1, back(part(t, c.press![1], 0.35), 3))})`;
}

/** The player's own bar. It stands still when the film does. */
function drawBar(c: Clip | undefined, t: number) {
  show($('bar'), !!c);
  let watched = 0;
  for (const k of clips) if (t > k.from) watched += Math.min(t - k.from, k.run ?? k.to - k.from);
  ($('bar').firstElementChild as HTMLElement).style.width = `${22 + watched * 4.2}%`;
}

function drawKey(c: Clip | undefined, t: number) {
  const key = $('key'), note = $('note'), on = !!c?.press;
  show(key, on); show(note, on);
  if (!on) return;
  const [name, at] = c!.press!, inAt = c!.from + 0.55, p = part(t, inAt, 0.42), down = t < at ? smooth(part(t, at - 0.09, 0.09)) : 1 - back(part(t, at + 0.05, 0.28), 2.4);
  const text = name === 'save' ? 'to keep it' : 'if you know it';
  key.textContent = name === 'save' ? 'B' : 'V';
  note.textContent = text;
  const k = back(p, 1.4), lift = 1 - down, [kx, ky] = c!.keyAt ?? [96, 596], side = kx > 900 ? -1 : 1;
  css_(note, { left: `${kx + 208}px`, top: `${ky + 32}px`, transform: `translateX(${(k - 1) * 300 * side}px)`, opacity: clamp(p * 2.5) });
  css_(key, { left: `${kx}px`, top: `${ky}px`, opacity: clamp(p * 2.5), transform: `translate(${(k - 1) * 300 * side}px, ${down * 20}px) rotate(${(1 - k) * -14}deg)`,
    'box-shadow': `inset 0 -6px 0 #e6e2f3, 0 ${mix(3, 23, lift)}px 0 #a9a2c8, 0 ${mix(12, 50, lift)}px 60px rgb(0 0 0 / .5)` });
}

/** The pause sign grows into two doors, the doors open on the show, and close again at the end. */
function drawSlabs(t: number) {
  const L = $('slabL'), R = $('slabR'), stopped = clips.find((c) => c.run !== undefined && t >= c.from + c.run && t < Math.min(c.to, 4.5));
  let w = 0, h = 0, gap = 0, r = 0, on = false;
  if (stopped) { const k = back(part(t, stopped.from + stopped.run!, 0.14), 2.6); on = true; w = 128 * k; h = 430 * k; gap = 104 * k; r = 26; }
  if (t >= 4.5 && t < 6.6) {
    const g = smooth(part(t, 4.5, 0.26)), o = inn(part(t, 6, 0.42));
    on = o < 1; w = mix(128, 960, g); h = mix(430, 1080, g); gap = mix(104, 0, g) + o * 1930; r = mix(26, 0, g);
  }
  if (t >= 17.7 && t < 18.75) { const g = inn(part(t, 17.7, 0.3)); on = true; w = 961; h = 1080; gap = (1 - g) * 1930; }
  show(L, on); show(R, on);
  if (!on) return;
  for (const [el, x] of [[L, 960 - gap / 2 - w], [R, 960 + gap / 2]] as const) css_(el, { left: `${x}px`, top: `${540 - h / 2}px`, width: `${w + (gap ? 0 : 0.5)}px`, height: `${h}px`, 'border-radius': `${r}px` });
}

function drawSay(t: number) {
  const el = $('say').firstElementChild as HTMLElement, on = t >= 4.75 && t < 6.02, second = t >= 5.25;
  show($('say'), on);
  if (!on) return;
  const html = second ? '<span>Keep</span><span>watching.</span>' : '<span>Stop</span><span>pausing.</span>';
  if (el.innerHTML !== html) el.innerHTML = html;
  const k = back(part(t, second ? 5.25 : 4.75, 0.2), 2.2);
  el.style.transform = `scale(${mix(1.35, 1, k) * (1 + 0.02 * (t - 4.75))})`;
  el.style.opacity = String(clamp((t - (second ? 5.25 : 4.75)) * 30 + 0.5));
}

function drawEnd(t: number) {
  const on = t >= 18, night = $('night'), mark = $('mark'), g = smooth(part(t, 18.75, 0.55));
  for (const id of ['night', 'mark']) show($(id), on);
  for (const id of ['name', 'pitch', 'free', 'sites', 'credit']) show($(id), t >= 18.75);
  if (!on) return;
  night.style.opacity = '1';
  const S = 236, X = 440, Y = 146;
  const x = mix(0, X, g), y = mix(0, Y, g), w = mix(1920, S, g), h = mix(1080, S, g);
  css_(mark, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px`, 'border-radius': `${mix(0, S * 0.2586, g)}px` });
  const big = mix(1180, S * 64 / 58, g) * mix(1.25, 1, back(part(t, 18, 0.22), 2));
  css_(mark.firstElementChild as HTMLElement, { width: `${big}px`, height: `${big}px`, left: `${(w - big) / 2}px`, top: `${(h - big) / 2}px` });
  const n = out(part(t, 19.15, 0.5));
  css_($('name'), { left: `${X + S + 52}px`, top: `${Y - 8}px`, transform: `translateX(${(1 - n) * -260}px)`, 'clip-path': `inset(-20% -5% -20% ${(1 - n) * 280}px)`, opacity: clamp(n * 4) });
  const rise = (id: string, at: number, left: string, top: number) => { const p = out(part(t, at, 0.5)); css_($(id), { left, top: `${top}px`, transform: `translateY(${(1 - p) * 46}px)`, opacity: p }); };
  rise('pitch', 19.45, `${X + 6}px`, 446); rise('free', 19.7, `${X + 4}px`, 662); rise('sites', 19.85, `${X + 6}px`, 846);
  $('credit').style.opacity = String(part(t, 20.1, 0.4));
}

async function seek(t: number) {
  const c = clips.find((c) => t >= c.from && t < c.to);
  show($('cam'), !!c && t < 18.05);
  if (c) { await drawFilm(c, t); drawLine(c, t); drawCard(c, t); } else show(host, false);
  if (!c) for (const id of ['line', 'low']) show($(id), false);
  drawBar(c, t); drawKey(c, t); drawSlabs(t); drawSay(t); drawEnd(t);
}

const ready = (async () => {
  const info = await (await fetch('/.tmp/ad/ready.json')).json();
  cards = info.cards;
  await Promise.all(clips.map(async (c) => {
    frames[c.id] = await Promise.all(Array.from({ length: info.frames[c.id] }, async (_, i) => (await fetch(`/.tmp/ad/clips/${c.id}/${String(i + 1).padStart(4, '0')}.jpg`)).blob()));
  }));
  await Promise.all(['800 100px Bricolage', '600 60px Hanken', '400 20px Hanken'].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
})();
Object.assign(window, { studio: { width: 1920, height: 1080, fps: E.fps, duration: E.length, ready, seek } });
