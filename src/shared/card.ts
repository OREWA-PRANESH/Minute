import type { Card, Shade } from './types.ts';

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, textContent = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent });

/** Fills a card with one word. Used over the video and for the examples on Minute's own pages. */
export function fillCard(el: HTMLElement, card: Pick<Card, 'word' | 'pos' | 'def' | 'saved'>) {
  el.className = card.saved ? 'card saved' : 'card';
  const top = make('div', 'top'), marks = make('div', 'marks');
  const save = make('button', 'save', card.saved ? 'Saved' : 'Save');
  const know = make('button', 'know', 'Know it');
  marks.append(save, know);
  top.append(make('span', 'word', card.word), make('span', 'pos', card.pos), marks);
  el.replaceChildren(top, make('p', 'def', card.def));
  return { save, know };
}

export const SHADES: Record<Shade, number> = { light: 0.5, medium: 0.66, dark: 0.82 };
export const cardFontSize = (videoWidth: number, scale: number) => `${(Math.min(19, Math.max(13, videoWidth * 0.0098)) * scale).toFixed(2)}px`;
