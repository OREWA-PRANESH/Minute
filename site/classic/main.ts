import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { $ } from '../../src/pages/common.ts';
import { all, cardIn, pressKey, wireButtons, wireKeys, word, type Word } from '../common.ts';
import { DAWN, drawScene, NIGHT, SUNSET, type Look } from '../../src/pages/scene.ts';

// ---------- Headline ----------
const HERO = [
  word('ominous', 'adjective', 'Making you feel that something bad is going to happen.'),
  word('ruthless', 'adjective', 'Cruel and not caring who gets hurt.'),
  word('treacherous', 'adjective', 'Not to be trusted, or full of hidden danger.'),
  word('audacious', 'adjective', 'Brave and willing to take shocking risks.'),
  word('relentless', 'adjective', 'Never stopping or getting weaker.'),
];
const heroCard = cardIn($('hero-card'), { live: true, solid: true });
heroCard.show(HERO[0]);

// ---------- Film ----------
const BEATS: { look: Look; entry: Word; press?: 'save' | 'know' }[] = [
  { look: SUNSET, entry: HERO[1] },
  { look: NIGHT, entry: HERO[0], press: 'save' },
  { look: DAWN, entry: word('truce', 'noun', 'An agreement between enemies to stop fighting for a time.'), press: 'know' },
];
const shots = all('.shot').map((el, i) => {
  drawScene(el.querySelector('canvas')!, 0.74, BEATS[i].look);
  return { el, ...BEATS[i], ...cardIn(el.querySelector('.card-at')!) };
});
drawScene($('night') as HTMLCanvasElement, 0.8);

// ---------- Tap the words ----------
const GAME = [
  word('grudge', 'noun', 'A feeling of anger you keep for a long time against someone who hurt you.'),
  word('thwart', 'verb', 'To stop a plan from succeeding.'),
  word('reckless', 'adjective', 'Not caring about danger or consequences.'),
  word('sycophant', 'noun', 'A person who praises powerful people to get something from them.'),
  word('alibi', 'noun', 'Proof that someone was elsewhere when a crime happened.'),
  word('insolent', 'adjective', 'Rude and showing no respect.'),
  word('stubborn', 'adjective', 'Refusing to change your mind even when others disagree.'),
  word('penchant', 'noun', 'A strong liking for something.'),
  word('heinous', 'adjective', 'Extremely evil and shocking.'),
  word('smug', 'adjective', 'Annoyingly pleased with yourself.'),
  word('nemesis', 'noun', 'An enemy who is very hard to defeat.'),
  word('preposterous', 'adjective', 'So unreasonable that it is ridiculous.'),
];
const gameCard = cardIn($('game-card'), { live: true, solid: true });
gameCard.show(GAME[1]);
for (const w of GAME) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: w.word });
  button.setAttribute('aria-pressed', 'false');
  button.onclick = () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    if (on) gameCard.show(w);
    const n = all('#words [aria-pressed=true]').length, rest = GAME.length - n;
    $('score').textContent = !n ? 'None? Then MeanIt would stay quiet, and wait for a rarer word.'
      : !rest ? 'All of them? MeanIt would explain every one, until you tell it which you know.'
      : `You picked ${n}. MeanIt would explain ${n === 1 ? 'that one' : `those ${n}`} and stay quiet about the other ${rest}.`;
  };
  $('words').append(button);
}

wireButtons();
const seen = new Set<Element>();
const watcher = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target);
  $('float').classList.toggle('on', !seen.size);
});
for (const s of all('.hero, .film, .next')) watcher.observe(s);

animate();

function animate() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const lenis = new Lenis({ anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  // After pressing Download, the steps to add it are what the visitor needs next.
  for (const link of all('.hero [data-get]')) link.addEventListener('click', () => lenis.scrollTo('#install', { duration: 2 }));
  void document.fonts.ready.then(() => { headline(); film(); tabs(); headings(); reel(); sites(); ScrollTrigger.refresh(); });
}

/** The first line rolls through hard words, and the card explains each one. */
function headline() {
  const slot = $('hero-word');
  let at = 0, onScreen = true, out: Element[] = [];
  const letters = (el: HTMLElement) => new SplitText(el, { type: 'chars' }).chars;
  const enter = { yPercent: 0, rotation: 0, duration: 0.7, ease: 'back.out(1.5)', stagger: 0.028 };
  gsap.fromTo([...(out = letters(slot)), ...letters($('hero-line'))], { yPercent: 115, rotation: 9 }, enter);
  gsap.from('.hero .under > *', { y: 34, autoAlpha: 0, duration: 0.7, stagger: 0.12, delay: 0.45, ease: 'power3.out' });
  ScrollTrigger.create({ trigger: '.hero', start: 'top bottom', end: 'bottom 30%', onToggle: (t) => { onScreen = t.isActive; } });
  const next = () => {
    // Wait while the page is away, or somebody is using the card.
    if (!onScreen || document.hidden || $('hero-card').matches(':hover, :focus-within')) return void gsap.delayedCall(1, next);
    at = (at + 1) % HERO.length;
    gsap.to(out, { yPercent: -120, rotation: -7, duration: 0.42, ease: 'power3.in', stagger: 0.018, onComplete: () => {
      const { word: w } = HERO[at];
      // A new element each time: SplitText puts the old text back when it is used twice on one.
      const text = Object.assign(document.createElement('span'), { textContent: `${w[0].toUpperCase()}${w.slice(1)}?` });
      text.style.display = 'inline-block';
      slot.replaceChildren(text);
      gsap.fromTo(out = letters(text), { yPercent: 115, rotation: 9 }, enter);
      gsap.delayedCall(0.3, () => heroCard.show(HERO[at]));
      gsap.delayedCall(3.1, next);
    } });
  };
  gsap.delayedCall(3.4, next);
}

/** The screen grows to fill the window, then scrolling cuts from shot to shot. */
function film() {
  const screen = $('screen'), key = $('key');
  gsap.fromTo(screen, { clipPath: 'inset(0% 7% 0% 7% round 34px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', scrollTrigger: { trigger: screen, start: 'top bottom', end: 'top top', scrub: true } });
  const captions = shots.map((s) => new SplitText(s.el.querySelector('h2')!, { type: 'lines', mask: 'lines', linesClass: 'cut' }));
  let now = -1, act: gsap.core.Timeline | undefined;
  const cut = (to: number) => {
    if (to === now) return;
    now = to;
    act?.kill();
    const shot = shots[to];
    shots.forEach((s, i) => gsap.set(s.el, { autoAlpha: i === to ? 1 : 0 }));
    shot.show(shot.entry);
    gsap.set(key, { autoAlpha: 0 });
    act = gsap.timeline().fromTo(captions[to].lines, { yPercent: 108 }, { yPercent: 0, duration: 0.65, ease: 'power4.out', stagger: 0.07 });
    if (shot.press) pressKey(act, shot.card, shot.press, shot.entry, 0.4);
  };
  cut(0);
  // The keys act on whichever card is in the window.
  const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top > -20 && r.bottom < innerHeight + 20; };
  wireKeys(() => (inView($('hero-card')) ? heroCard : inView($('game-card')) ? gameCard : inView(shots[now].el) ? shots[now] : undefined)?.card, () => { act?.kill(); gsap.set(key, { autoAlpha: 0 }); });
  ScrollTrigger.create({
    trigger: screen, start: 'top top', end: '+=300%', pin: true,
    onUpdate: (t) => { cut(Math.min(shots.length - 1, Math.floor(t.progress * shots.length))); gsap.set('#played', { scaleX: t.progress }); },
  });
  gsap.fromTo('.shot canvas', { scale: 1 }, { scale: 1.14, transformOrigin: '60% 70%', ease: 'none', scrollTrigger: { trigger: screen, start: 'top bottom', end: '+=400%', scrub: true } });
}

/** Search windows pile up while the pause gets longer. */
function tabs() {
  const time = { s: 0 }, clock = $('clock');
  const tick = () => { const s = Math.round(time.s); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick();
  gsap.timeline({ scrollTrigger: { trigger: '#tabs', start: 'top top', end: '+=190%', pin: true, scrub: 0.4 } })
    .from('#pile li', { y: () => innerHeight * 1.1, rotation: (i) => (i % 2 ? 38 : -34), duration: 1, ease: 'power3.out', stagger: 0.42 }, 0)
    .to(time, { s: 702, duration: 3.5, ease: 'power1.in', onUpdate: tick }, 0)
    .to({}, { duration: 0.4 });
}

function headings() {
  for (const h of all('[data-lines]')) {
    const { lines } = new SplitText(h, { type: 'lines', mask: 'lines', linesClass: 'cut' });
    gsap.from(lines, { yPercent: 108, duration: 0.9, ease: 'power4.out', stagger: 0.09, scrollTrigger: { trigger: h, start: 'top 82%' } });
  }
  gsap.from('#words button', { scale: 0, rotation: () => gsap.utils.random(-25, 25), duration: 0.6, ease: 'back.out(2)', stagger: 0.045, clearProps: 'all', scrollTrigger: { trigger: '#words', start: 'top 80%' } });
}

/** Saved subtitle lines slide past each other as you scroll. */
function reel() {
  all('#reel p').forEach((p, i) => {
    const far = () => -Math.max(0, p.scrollWidth - innerWidth * 0.86);
    gsap.fromTo(p, { x: () => (i % 2 ? far() : 0) }, { x: () => (i % 2 ? 0 : far()), ease: 'none', scrollTrigger: { trigger: '#reel', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true } });
  });
}

/** Each name stretches to full width in the middle of the window. */
function sites() {
  for (const name of all('#sites b')) {
    gsap.timeline({ scrollTrigger: { trigger: name, start: 'top 98%', end: 'bottom 8%', scrub: true } })
      .fromTo(name, { '--w': 75 }, { '--w': 100, ease: 'power2.out' }).to(name, { '--w': 75, ease: 'power2.in' }, '+=.25');
  }
}
