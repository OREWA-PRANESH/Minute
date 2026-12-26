import type { Card, Shade } from './types.ts';

export const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, textContent = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent });

const ICONS = {
  save: 'M7 4.5h10v15l-5-3.8-5 3.8z',
  know: 'M5 12.6l4.6 4.6L19 7.4',
  undo: 'M9 5.5 4.5 10 9 14.5M4.5 10h10a4.7 4.7 0 0 1 0 9.4H11',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  forward: 'M9.5 5.5 16 12l-6.5 6.5',
  remove: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.5 11v4.8M13.5 11v4.8',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  report: 'M6.5 20.5V4.5M6.5 5h11l-2.6 4 2.6 4h-11',
  move: 'M12 3v18M3 12h18M9.4 5.6 12 3l2.6 2.6M9.4 18.4 12 21l2.6-2.6M5.6 9.4 3 12l2.6 2.6M18.4 9.4 21 12l-2.6 2.6',
};
export type Icon = keyof typeof ICONS;

/**
 * B for bookmark, V because it looks like the tick, Z as in every undo, X as on every close button. The video sites leave these free.
 * Closing has a key only: a button for it would make the card bigger, and the card goes away by itself.
 */
export const KEYS = { save: 'B', know: 'V', undo: 'Z', close: 'X' };
export type CardKey = keyof typeof KEYS;
export type CardButton = Exclude<CardKey, 'close'>;

/** What a key press stands for. Never while somebody is typing. */
export function keyFor(e: KeyboardEvent): CardKey | null {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return null;
  if (e.altKey) return e.code === 'KeyS' ? 'save' : e.code === 'KeyK' ? 'know' : null; // the shortcuts of earlier versions
  const at = e.composedPath()[0];
  if (at instanceof HTMLElement && (at.isContentEditable || at.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit])'))) return null;
  // The letter printed on the key; on a keyboard without Latin letters, the key in the same place.
  const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : e.code.replace('Key', '');
  return (Object.keys(KEYS) as CardKey[]).find((b) => KEYS[b] === letter) ?? null;
}

/** Built node by node: some video sites do not allow HTML from text. */
export function icon(name: Icon): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** A round button with a symbol, and the key that presses it. Its name appears when you point at it, and is read out by screen readers. */
export function iconButton(name: Icon, label: string, key = ''): HTMLButtonElement {
  const button = make('button', name);
  button.append(icon(name));
  button.setAttribute('aria-label', label);
  button.dataset.tip = label;
  if (key) { button.append(make('kbd', '', key)); button.setAttribute('aria-keyshortcuts', key); }
  return button;
}

/** Fills a card with one word. Used over the video and for the examples on MeanIt's own pages. changed: it was just saved, so offer Undo. */
export function fillCard(el: HTMLElement, card: Pick<Card, 'word' | 'pos' | 'def' | 'saved'>, changed = false) {
  el.className = card.saved ? 'card saved' : 'card';
  const top = make('div', 'top'), marks = make('div', 'marks');
  const save = iconButton('save', card.saved ? 'Saved' : 'Save', card.saved ? '' : KEYS.save);
  const other = changed ? iconButton('undo', 'Undo', KEYS.undo) : iconButton('know', 'I know it', KEYS.know);
  save.setAttribute('aria-pressed', String(card.saved));
  marks.append(save, other);
  top.append(make('span', card.word.length > 14 ? 'word long' : 'word', card.word), make('span', 'pos', card.pos), marks);
  el.replaceChildren(top, make('p', 'def', card.def));
  return { save, other };
}

/** Adds the small flag for a wrong meaning, in the corner under the marks. It has no key, because it is needed far less often. */
export function addFlag(el: HTMLElement, reported: boolean) {
  const flag = iconButton('report', reported ? 'Reported. Send it from the MeanIt menu' : 'Wrong meaning?');
  flag.setAttribute('aria-pressed', String(reported));
  el.append(flag);
  return flag;
}

/** The short note that replaces a card once its word is marked as known. */
export function fillKnown(el: HTMLElement, word: string) {
  el.className = 'card';
  const row = make('div', 'done');
  const undo = iconButton('undo', 'Undo', KEYS.undo);
  row.append(make('span', '', `You know “${word}”`), undo);
  el.replaceChildren(row);
  return undo;
}

export const SHADES: Record<Shade, number> = { light: 0.5, medium: 0.66, dark: 0.82 };
export const cardFontSize = (videoWidth: number, scale: number) => `${(Math.min(19, Math.max(13, videoWidth * 0.0098)) * scale).toFixed(2)}px`;
