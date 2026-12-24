import overlayCss from '../content/overlay.css';
import { fillCard, SHADES } from '../shared/card.ts';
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

/** Wires a group of radio buttons to one setting. */
export function bindChoice(name: string, value: string, save: (v: string) => void) {
  for (const input of document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)) {
    input.checked = input.value === value;
    input.onchange = () => save(input.value);
  }
}
/** Wires a switch to the optional "all video sites" permission. */
export async function bindSites(input: HTMLInputElement) {
  input.checked = await chrome.permissions.contains(ALL_SITES);
  input.onchange = async () => {
    try { await (input.checked ? chrome.permissions.request(ALL_SITES) : chrome.permissions.remove(ALL_SITES)); } catch { /* shown by the state below */ }
    input.checked = await chrome.permissions.contains(ALL_SITES);
  };
}

/** The real card, drawn with the same styles as over a video, for examples on Minute's own pages. */
export class ExampleCard {
  readonly host = document.createElement('div');
  private stack = document.createElement('div');
  constructor() {
    const root = this.host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(overlayCss);
    root.adoptedStyleSheets = [sheet];
    this.stack.className = 'stack';
    root.append(this.stack);
    Object.assign(this.host.style, { display: 'block', position: 'static', pointerEvents: 'none' });
    this.host.inert = true; // only a picture of the card: its buttons do nothing here
  }
  show(cards: Pick<Card, 'word' | 'pos' | 'def' | 'saved'>[], look: Pick<Settings, 'shade' | 'scale'>, fontSize = 14) {
    this.host.style.setProperty('--shade', String(SHADES[look.shade]));
    this.host.style.fontSize = `${fontSize * look.scale}px`;
    this.stack.replaceChildren(...cards.map((card) => { const el = document.createElement('div'); fillCard(el, card); return el; }));
  }
}
