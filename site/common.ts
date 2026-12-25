// Shared by both versions of the landing page.
import { $, ExampleCard } from '../src/pages/common.ts';
import { buttonFor, KEYS, type CardButton } from '../src/shared/card.ts';

export const all = <T extends HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];
export const word = (name: string, pos: string, def: string) => ({ word: name, pos, def, saved: false });
export type Word = ReturnType<typeof word>;
export const LOOK = { shade: 'medium', scale: 1 } as const;

/** Puts the real card inside an element, as large as fits it. solid: there is nothing behind it to see through to. */
export function cardIn(at: HTMLElement, { live = false, solid = false } = {}) {
  const card = new ExampleCard(live);
  at.append(card.host);
  const show = (w: Word) => {
    card.show([w], LOOK, Math.min(21, Math.max(14.5, innerWidth * 0.0145), (innerWidth - 40) / 22.5));
    if (solid) card.host.style.setProperty('--shade', '1');
  };
  return { card, show };
}

/** Adds to a timeline: a big key comes up under the button it belongs to, and is pressed. */
export function pressKey(act: gsap.core.Timeline, card: ExampleCard, name: 'save' | 'know', entry: Word, at: number) {
  const key = $('key'), area = key.parentElement!;
  const spot = () => {
    const b = card.button(name)!.getBoundingClientRect(), c = card.host.getBoundingClientRect(), a = area.getBoundingClientRect();
    return { x: b.x + b.width / 2 - a.x - key.offsetWidth / 2, y: c.bottom - a.y + 22 };
  };
  act.add(() => { key.textContent = KEYS[name]; }, at)
    .fromTo(key, { x: () => spot().x, y: () => spot().y + 170, rotation: 16, autoAlpha: 0, '--up': 1 }, { x: () => spot().x, y: () => spot().y, rotation: 0, autoAlpha: 1, duration: 0.6, ease: 'back.out(1.5)' }, at)
    .to(key, { '--up': 0, duration: 0.09, ease: 'power2.in' }, '+=.35')
    .add(() => { if (name === 'save') card.saved(entry); else card.known(entry); })
    .to(key, { '--up': 1, duration: 0.32, ease: 'back.out(3)' }, '+=.06')
    .to(key, { y: '+=120', rotation: -9, autoAlpha: 0, duration: 0.4, ease: 'power2.in' }, '+=1.3');
}
/** Visitors can press the card's keys themselves. */
export function wireKeys(find: () => ExampleCard | undefined, before = () => {}) {
  addEventListener('keydown', (e) => {
    const name: CardButton | null = buttonFor(e), button = name && find()?.button(name);
    if (button?.querySelector('kbd')) { before(); button.click(); }
  });
}

export function wireButtons() {
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText('chrome://extensions'); $('copy').textContent = 'Copied. Paste it in the address bar'; }
    catch { $('copy').textContent = 'Type chrome://extensions'; }
  };
  // On a phone the download is no use, so offer to send the page to a computer instead.
  if (matchMedia('(pointer: coarse) and (max-width: 860px)').matches) for (const link of all<HTMLAnchorElement>('[data-get]')) {
    link.textContent = 'Send to my computer';
    link.href = '#install';
    link.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const url = location.href.split('#')[0];
      try {
        if (navigator.share) await navigator.share({ title: 'Minute for Chrome', url });
        else { await navigator.clipboard.writeText(url); link.textContent = 'Link copied'; }
      } catch { /* the visitor closed the share sheet */ }
    };
  }
}
