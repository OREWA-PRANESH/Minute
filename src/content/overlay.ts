import css from './overlay.css';
import { addFlag, cardFontSize, fillCard, fillKnown, SHADES, type CardButton, type CardKey } from '../shared/card.ts';
import type { Card, Settings, Status } from '../shared/types.ts';

/** was: whether the word was saved before this card. changed: when a button was last pressed, to undo the latest first. reported: its meaning was flagged as wrong. */
interface Item { card: Card; line: string; el: HTMLElement; left: number; done: boolean; was: boolean; changed: number; reported: boolean }

export interface OverlayEvents {
  /** back: the word is again as it was before this card. */
  mark(card: Card, status: Status | null, line: string, back: boolean): void;
  /** More of the line has arrived since the word was marked. */
  longer?(word: string, line: string): void;
  /** The meaning is wrong, or on second thought it is not. Without this, the card has no flag. */
  report?(card: Card, line: string, on: boolean): void;
  moved(x: number, y: number): void;
}

/** What the card sits on: a video, or the practice picture in the guide. */
export type Screen = Pick<HTMLVideoElement, 'paused' | 'getBoundingClientRect'>;

const TICK = 200;
const TIME_TO_UNDO = 4000;
const MARGIN = 14;

/** The small see-through card. It lives in the browser's top layer, so it also shows in fullscreen. */
export class Overlay {
  private host = document.createElement('div');
  private stack = document.createElement('div');
  private items: Item[] = [];
  private timer = 0;
  private hovering = false;
  private dragging = false;
  private presses = 0;
  private video: Screen | null = null;
  private settings: Settings;
  private events: OverlayEvents;

  constructor(settings: Settings, events: OverlayEvents) {
    this.settings = settings;
    this.events = events;
    this.host.setAttribute('popover', 'manual');
    this.host.setAttribute('data-meanit-overlay', '');
    const root = this.host.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
    this.stack.className = 'stack';
    root.append(this.stack);

    // Keep clicks and keys on the card away from the player underneath.
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'contextmenu', 'wheel', 'keydown', 'keyup']) {
      this.host.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    }
    this.host.addEventListener('pointerenter', () => { this.hovering = true; });
    this.host.addEventListener('pointerleave', () => { this.hovering = false; });
    this.stack.addEventListener('mousedown', (e) => e.preventDefault()); // the player keeps keyboard focus
    this.stack.addEventListener('pointerdown', (e) => this.startDrag(e));
    document.addEventListener('fullscreenchange', this.raise);
    window.addEventListener('resize', this.place);
  }

  setVideo(video: Screen | null) {
    if (video === this.video) return;
    this.video = video;
    this.clear();
  }

  setSettings(settings: Settings) { this.settings = settings; this.place(); }

  /** Shows words from a new line. Words already on screen just stay a little longer. */
  show(cards: Card[], line: string) {
    if (!this.video) return;
    const { maxCards, seconds } = this.settings;
    for (const card of cards.slice(0, maxCards)) {
      const same = this.items.find((i) => i.card.word === card.word && !i.done);
      if (same) { same.left = seconds * 1000; continue; }
      const item: Item = { card, line, el: document.createElement('div'), left: seconds * 1000, done: false, was: card.saved, changed: 0, reported: false };
      this.render(item);
      this.items.unshift(item);
      this.stack.prepend(item.el);
    }
    // Never cover more of the picture than asked for; the word under the pointer stays.
    while (this.items.length > maxCards) {
      const oldest = this.items.findLastIndex((i) => !i.el.matches(':hover'));
      this.remove(this.items[oldest < 0 ? this.items.length - 1 : oldest], true);
    }
    this.showKeys();
    this.open();
  }

  /** Some players write a line word by word: keep the whole of it. */
  extend(line: string) {
    for (const i of this.items) {
      if (line === i.line || !line.startsWith(i.line)) continue;
      i.line = line;
      if (i.changed) this.events.longer?.(i.card.word, line);
      if (i.reported) this.events.report?.(i.card, line, true);
    }
  }

  /** Presses a button by its key, or closes all the cards. False when there is nothing on screen to press. */
  press(name: CardKey): boolean {
    if (!this.visible || this.host.style.visibility === 'hidden') return false;
    if (name === 'close') { for (const i of [...this.items]) this.remove(i); return true; }
    const button = this.target(name);
    button?.click();
    return !!button;
  }

  /** The button a key acts on: the newest word that still has it, or for Undo the latest change. */
  private target(name: CardButton): HTMLButtonElement | undefined {
    const items = name === 'undo' ? [...this.items].sort((a, b) => b.changed - a.changed) : this.items;
    return items.map((i) => i.el.querySelector<HTMLButtonElement>(`.${name}`)).find((b) => b?.querySelector('kbd')) ?? undefined;
  }
  /** Each key is shown only on the button it acts on. */
  private showKeys() {
    for (const { el } of this.items) for (const key of el.querySelectorAll('kbd')) key.hidden = key.parentElement !== this.target(key.parentElement!.className as CardButton);
  }

  /** Makes one button pulse, for the guide. */
  hint(button: CardButton | null) { if (button) this.stack.dataset.hint = button; else delete this.stack.dataset.hint; }

  get visible() { return this.items.length > 0; }

  clear() {
    for (const i of [...this.items]) this.remove(i, true);
    this.close();
  }

  destroy() {
    this.clear();
    document.removeEventListener('fullscreenchange', this.raise);
    window.removeEventListener('resize', this.place);
    this.host.remove();
  }

  private render(item: Item) {
    const { card, el, was } = item;
    let undo: HTMLButtonElement | null = null;
    if (item.done) undo = fillKnown(el, card.word);
    else {
      const changed = card.saved !== was;
      const { save, other } = fillCard(el, card, changed);
      save.addEventListener('click', () => this.change(item, !card.saved));
      if (changed) undo = other; else other.addEventListener('click', () => this.change(item, card.saved, true));
      if (this.events.report) addFlag(el, item.reported).addEventListener('click', () => this.report(item));
    }
    undo?.addEventListener('click', () => this.change(item, item.done ? card.saved : was));
  }

  private change(item: Item, saved: boolean, done = false) {
    const back = item.done && !done;
    item.card = { ...item.card, saved };
    item.done = done;
    item.changed = ++this.presses;
    item.left = done ? TIME_TO_UNDO : Math.max(item.left, back ? this.settings.seconds * 1000 : TIME_TO_UNDO);
    this.events.mark(item.card, done ? 'known' : saved ? 'saved' : null, item.line, !done && saved === item.was);
    this.render(item);
    this.showKeys();
    this.place();
  }

  private report(item: Item) {
    item.reported = !item.reported;
    item.left = Math.max(item.left, TIME_TO_UNDO);
    this.events.report?.(item.card, item.line, item.reported);
    this.render(item);
    this.showKeys();
  }

  private remove(item: Item, now = false) {
    const at = this.items.indexOf(item);
    if (at < 0) return;
    this.items.splice(at, 1);
    this.showKeys();
    const finish = () => { item.el.remove(); if (!this.items.length && !this.stack.childElementCount) this.close(); };
    if (now) return finish();
    item.el.classList.add('leaving');
    setTimeout(finish, 260);
  }

  private tick = () => {
    // Paused or pointing at the card: take your time reading.
    if (!this.hovering && !this.dragging && !this.video?.paused) {
      for (const i of [...this.items]) if ((i.left -= TICK) <= 0) this.remove(i);
    }
    this.place();
  };

  private open() {
    this.settle();
    if (!this.host.matches(':popover-open')) this.host.showPopover();
    if (!this.timer) this.timer = window.setInterval(this.tick, TICK);
    this.place();
  }

  private close() {
    clearInterval(this.timer);
    this.timer = 0;
    this.hovering = false;
    if (this.host.isConnected && this.host.matches(':popover-open')) this.host.hidePopover();
  }

  /**
   * In fullscreen, the browser ignores clicks on anything outside the fullscreen element,
   * so the card has to live inside it. A bare <video> cannot hold it: there the card is
   * still visible on top, and shows only what a key can press.
   */
  private settle() {
    let full = document.fullscreenElement;
    while (full?.shadowRoot?.fullscreenElement) full = full.shadowRoot.fullscreenElement;
    const bare = full instanceof HTMLVideoElement;
    const home = !full || bare ? document.documentElement : full.shadowRoot ?? full;
    if (this.host.parentNode !== home) home.append(this.host);
    this.stack.classList.toggle('keys', bare);
  }

  /** Whatever enters the top layer last is on top, so step back in after fullscreen changes. */
  private raise = () => {
    if (!this.timer) return;
    if (this.host.matches(':popover-open')) this.host.hidePopover();
    this.settle();
    this.host.showPopover();
    this.place();
  };

  private area() {
    const r = this.video!.getBoundingClientRect();
    const left = Math.max(0, r.left), top = Math.max(0, r.top);
    return { left, top, width: Math.min(innerWidth, r.right) - left, height: Math.min(innerHeight, r.bottom) - top };
  }

  private place = () => {
    if (!this.video || !this.timer || this.dragging) return;
    const a = this.area();
    this.host.style.visibility = a.width < 200 || a.height < 110 ? 'hidden' : 'visible'; // scrolled away
    this.host.style.fontSize = cardFontSize(a.width, this.settings.scale);
    this.host.style.setProperty('--shade', String(SHADES[this.settings.shade]));
    const { offsetWidth: w, offsetHeight: h } = this.host;
    const freeX = Math.max(0, a.width - w - MARGIN * 2), freeY = Math.max(0, a.height - h - MARGIN * 2);
    this.host.style.left = `${a.left + MARGIN + freeX * this.settings.x}px`;
    this.host.style.top = `${a.top + MARGIN + freeY * this.settings.y}px`;
  };

  private startDrag(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    const box = this.host.getBoundingClientRect();
    const dx = e.clientX - box.left, dy = e.clientY - box.top;
    const a = this.area();
    this.dragging = true;
    this.stack.classList.add('dragging');
    this.stack.setPointerCapture(e.pointerId);
    const freeX = Math.max(1, a.width - box.width - MARGIN * 2), freeY = Math.max(1, a.height - box.height - MARGIN * 2);
    const at = (ev: PointerEvent) => ({
      x: Math.min(1, Math.max(0, (ev.clientX - dx - a.left - MARGIN) / freeX)),
      y: Math.min(1, Math.max(0, (ev.clientY - dy - a.top - MARGIN) / freeY)),
    });
    const move = (ev: PointerEvent) => {
      const p = at(ev);
      this.settings = { ...this.settings, ...p };
      this.host.style.left = `${a.left + MARGIN + freeX * p.x}px`;
      this.host.style.top = `${a.top + MARGIN + freeY * p.y}px`;
    };
    const end = () => {
      this.stack.removeEventListener('pointermove', move);
      this.stack.removeEventListener('lostpointercapture', end);
      this.dragging = false;
      this.stack.classList.remove('dragging');
      this.events.moved(this.settings.x, this.settings.y);
    };
    this.stack.addEventListener('pointermove', move);
    this.stack.addEventListener('lostpointercapture', end);
  }
}
