import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { $ } from '../src/pages/common.ts';
import { all, cardIn, pressKey, wireButtons, wireKeys, word, type Word } from './common.ts';
import { buildCity } from './city.ts';

gsap.registerPlugin(ScrollTrigger, SplitText);
wireButtons();
const LINES: [string, string, string][] = [['He is a ', 'ruthless', ' man, and he knows your name.'], ['Her last words were an ', 'ominous', ' warning.'], ['We signed a ', 'truce', '. We never signed a peace.']];
/** When each part of the text is on screen, as a share of the flight. The card arrives as its word lights up. */
const BEATS: { from: number; to: number; card?: { at: number; word: Word; press?: 'save' | 'know' } }[] = [
  { from: 0, to: 0.1 },
  { from: 0.165, to: 0.31, card: { at: 0.18, word: word('ruthless', 'adjective', 'Cruel and not caring who gets hurt.') } },
  { from: 0.365, to: 0.51, card: { at: 0.38, word: word('ominous', 'adjective', 'Making you feel that something bad is going to happen.'), press: 'save' } },
  { from: 0.565, to: 0.71, card: { at: 0.58, word: word('truce', 'noun', 'An agreement between enemies to stop fighting for a time.'), press: 'know' } },
  { from: 0.8, to: 0.905 },
  { from: 0.935, to: 2 },
];

const lenis = new Lenis({ anchors: true, lerp: 0.085 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
for (const link of all('.top [data-get], .beat [data-get]')) link.addEventListener('click', () => lenis.scrollTo('#install', { duration: 2.4 }));

void document.fonts.load('600 40px Hanken').then(() => document.fonts.ready).then(start);

function start() {
  const flight = document.querySelector<HTMLElement>('.flight')!, box = $('card'), key = $('key'), menu = document.querySelector('.top')!;
  const city = buildCity($('city') as HTMLCanvasElement, LINES, 'Hanken');
  const { card, show } = cardIn(box);

  // ---------- Text ----------
  const beats = all('.beat').map((el, i) => ({ el, ...BEATS[i], on: false, split: new SplitText(el.querySelector('h1, h2')!, { type: 'lines, chars', mask: 'lines', linesClass: 'cut' }), rest: [...el.querySelectorAll('.lead, .acts')] }));
  function text(b: (typeof beats)[number], on: boolean) {
    if (on === b.on) return;
    b.on = on;
    gsap.killTweensOf([...b.split.chars, ...b.rest, b.el]);
    if (on) {
      gsap.set(b.el, { visibility: 'visible' });
      gsap.fromTo(b.split.chars, { yPercent: 125, rotation: 14 }, { yPercent: 0, rotation: 0, duration: 0.85, ease: 'back.out(1.3)', stagger: { each: 0.013, from: 'start' } });
      if (b.rest.length) gsap.fromTo(b.rest, { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', delay: 0.3, stagger: 0.08 });
    } else {
      gsap.to(b.split.chars, { yPercent: -125, duration: 0.34, ease: 'power3.in', stagger: 0.004 });
      if (b.rest.length) gsap.to(b.rest, { y: -20, autoAlpha: 0, duration: 0.25, overwrite: true });
      gsap.set(b.el, { visibility: 'hidden', delay: 0.62 });
    }
  }

  // ---------- Card ----------
  let shown: (typeof BEATS)[number]['card'], act: gsap.core.Timeline | undefined;
  function hold(next: typeof shown) {
    if (next === shown) return;
    shown = next;
    act?.kill();
    act = gsap.timeline();
    gsap.set(key, { autoAlpha: 0 });
    if (!next) return void act.to(box, { x: 60, rotation: 5, autoAlpha: 0, duration: 0.3, ease: 'power2.in' });
    show(next.word);
    act.fromTo(box, { x: 0, y: -70, rotation: -7, scale: 0.8, autoAlpha: 0 }, { y: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 0.75, ease: 'elastic.out(1, .62)' });
    if (next.press) pressKey(act, card, next.press, next.word, 0.75);
  }

  wireKeys(() => (shown ? card : undefined), () => { act?.kill(); gsap.set(box, { y: 0, rotation: 0, scale: 1, autoAlpha: 1 }); gsap.set(key, { autoAlpha: 0 }); });

  // ---------- Flight ----------
  let place = 0, rush = 0, visible = true, last = 0, slow = 0, frames = 0;
  const intro = { by: 1 }; // the camera glides in when the page opens
  gsap.to(intro, { by: 0, duration: 2.6, ease: 'power3.out' });
  const measure = () => { const r = flight.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / (r.height - innerHeight))); };
  ScrollTrigger.create({ trigger: flight, start: 'top top', end: 'bottom top', onToggle: (t) => { visible = t.isActive || scrollY < innerHeight; } });
  function frame(time: number) {
    const before = place;
    place = measure();
    // The menu leaves before the yellow part reaches it: white on yellow cannot be read.
    menu.classList.toggle('away', flight.getBoundingClientRect().bottom < 110);
    const dt = Math.min(0.1, Math.max(0.001, time - last));
    last = time;
    const speed = Math.min(1, Math.abs(place - before) / dt / 0.13);
    rush += (speed - rush) * Math.min(1, dt * 5);
    for (const b of beats) text(b, place >= b.from && place < b.to);
    hold(BEATS.find((b) => b.card && place >= b.card.at && place < b.to)?.card);
    if (!visible || !city || document.hidden) return;
    city.draw(Math.max(0, place - intro.by * 0.02), time, rush + intro.by * 0.5);
    // A slower computer gets a slightly softer picture instead of a stuttering one.
    if (++frames > 60) { slow = slow * 0.95 + dt * 0.05; if (frames % 45 === 0 && slow > 0.0235 && city.quality > 0.5) { city.quality *= 0.82; city.resize(); slow = 0.016; } }
  }
  city?.resize();
  addEventListener('resize', () => city?.resize());
  gsap.ticker.add(frame);

  for (const h of all('[data-lines]')) {
    const { chars } = new SplitText(h, { type: 'lines, chars', mask: 'lines', linesClass: 'cut' });
    gsap.from(chars, { yPercent: 125, rotation: 14, duration: 0.85, ease: 'back.out(1.3)', stagger: 0.014, scrollTrigger: { trigger: h, start: 'top 84%' } });
  }
  gsap.from('.ready li', { y: 120, rotation: (i) => [-5, 3, -3][i], autoAlpha: 0, duration: 0.8, ease: 'back.out(1.4)', stagger: 0.12, scrollTrigger: { trigger: '.ready ol', start: 'top 82%' } });
}
