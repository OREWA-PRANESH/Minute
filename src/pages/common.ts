import overlayCss from '../content/overlay.css';
import { fillCard, fillKnown, SHADES, type CardButton } from '../shared/card.ts';
import { DEFAULTS, type Card, type Request, type Settings, type WordRecord } from '../shared/types.ts';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const send = <T>(message: Request): Promise<T> => chrome.runtime.sendMessage(message);

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings as Partial<Settings> };
}
let saving: Promise<void> = Promise.resolve();
/** Saves one after another, so two quick changes cannot overwrite each other. */
export function saveSettings(change: Partial<Settings>): Promise<void> {
  saving = saving.catch(() => {}).then(async () => chrome.storage.local.set({ settings: { ...(await getSettings()), ...change } }));
  return saving;
}
export async function getWords(): Promise<(WordRecord & { word: string })[]> {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all).filter(([k]) => k.startsWith('w:')).map(([k, v]) => ({ word: k.slice(2), ...(v as WordRecord) })).sort((a, b) => b.at - a.at);
}
export function el(tag: string, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElement {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
export const ALL_SITES = { origins: ['*://*/*'] };
export const roundLevel = (n: number) => (Math.round(n / 100) * 100).toLocaleString('en');

/** Wires a group of radio buttons to one setting. A light patch slides to the chosen one. */
export function bindChoice(name: string, value: string, save: (v: string) => void) {
  const inputs = [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];
  const box = inputs[0].closest<HTMLElement>('.choice')!;
  const slide = () => {
    const on = inputs.find((i) => i.checked)?.parentElement;
    if (!on?.offsetWidth) return; // not on screen yet
    box.style.setProperty('--at', `${on.offsetLeft}px`);
    box.style.setProperty('--wide', `${on.offsetWidth}px`);
  };
  for (const input of inputs) {
    input.checked = input.value === value;
    input.onchange = () => { slide(); save(input.value); };
  }
  slide();
  if (!box.dataset.watched) { box.dataset.watched = '1'; new ResizeObserver(slide).observe(box); }
}
/** Wires a switch to the optional "all video sites" permission. */
export async function bindSites(input: HTMLInputElement) {
  input.checked = await chrome.permissions.contains(ALL_SITES);
  input.onchange = async () => {
    try { await (input.checked ? chrome.permissions.request(ALL_SITES) : chrome.permissions.remove(ALL_SITES)); } catch { /* shown by the state below */ }
    input.checked = await chrome.permissions.contains(ALL_SITES);
  };
}

type ExampleWord = Pick<Card, 'word' | 'pos' | 'def' | 'saved'>;
/** The real card, drawn with the same styles as over a video, for examples on MeanIt's own pages. */
export class ExampleCard {
  readonly host = document.createElement('div');
  private stack = document.createElement('div');
  /** live: the buttons react as they do over a video. Otherwise it is only a picture of the card. */
  constructor(live = false) {
    const root = this.host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(overlayCss.replace('(prefers-reduced-motion: reduce)', 'not all')); // MeanIt's own pages always move
    root.adoptedStyleSheets = [sheet];
    this.stack.className = 'stack';
    root.append(this.stack);
    Object.assign(this.host.style, { display: 'block', position: 'static', pointerEvents: live ? '' : 'none' });
    this.host.inert = !live;
  }
  show(cards: ExampleWord[], look: Pick<Settings, 'shade' | 'scale'>, fontSize = 14) {
    this.host.style.setProperty('--shade', String(SHADES[look.shade]));
    this.host.style.fontSize = `${fontSize * look.scale}px`;
    this.stack.replaceChildren(...cards.map((card) => { const el = document.createElement('div'); this.fill(el, card); return el; }));
    for (const key of this.stack.querySelectorAll<HTMLElement>('.card:not(:first-child) kbd')) key.hidden = true; // keys act on the newest word
  }
  /** Shows the first word just after it was saved. */
  saved(card: ExampleWord) { this.fill(this.stack.firstElementChild as HTMLElement, { ...card, saved: true }, false); }
  /** Shows that the first word was marked as known. */
  known(card: ExampleWord, el = this.stack.firstElementChild as HTMLElement) { fillKnown(el, card.word).onclick = () => this.fill(el, card); }
  button(name: CardButton) { return this.stack.querySelector<HTMLElement>(`.${name}`); }
  private fill(el: HTMLElement, card: ExampleWord, was = card.saved) {
    const changed = card.saved !== was;
    const { save, other } = fillCard(el, card, changed);
    save.onclick = () => this.fill(el, { ...card, saved: !card.saved }, was);
    other.onclick = changed ? () => this.fill(el, { ...card, saved: was })
      : () => this.known(card, el);
  }
}
