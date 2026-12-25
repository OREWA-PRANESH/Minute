// The small movements of Minute's own pages. Each one starts from where things are now, so quick actions never jump.

const EASE = 'cubic-bezier(.2, .85, .25, 1)';
const inView = (r: DOMRect) => r.bottom > -80 && r.top < innerHeight + 80;

/** Puts these children in the list. Items that stay glide to their new place, new ones fade in, others leave to the side. */
export function arrange(list: HTMLElement, next: HTMLElement[], leaveTo = 0) {
  const keep = new Set(next), focus = document.activeElement;
  const old = [...list.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.dataset.leaving);
  const before = new Map(old.map((el) => [el, el.getBoundingClientRect()]));
  const box = list.getBoundingClientRect();
  const leaving = old.filter((el) => !keep.has(el) && inView(before.get(el)!));
  list.replaceChildren(...next);
  const after = next.map((el) => el.getBoundingClientRect()); // all measured before anything moves
  let fresh = 0;
  next.forEach((el, i) => {
    if (!inView(after[i]) && !(before.has(el) && inView(before.get(el)!))) return;
    const from = before.get(el);
    if (!from) el.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: Math.min(fresh++, 12) * 24, easing: EASE, fill: 'backwards' });
    else {
      const dy = from.top - after[i].top;
      if (Math.abs(dy) > 0.5) { stop(el); el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: EASE }); }
    }
  });
  for (const el of leaving) {
    const r = before.get(el)!;
    el.dataset.leaving = '1';
    el.inert = true;
    Object.assign(el.style, { position: 'absolute', left: '0', right: '0', top: `${r.top - box.top}px` });
    list.append(el);
    el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${leaveTo}px)` }], { duration: leaveTo ? 260 : 130, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => { if (el.dataset.leaving) el.remove(); }, () => {});
  }
  if (focus instanceof HTMLElement && focus !== document.activeElement && focus.isConnected && !focus.closest('[data-leaving]')) focus.focus({ preventScroll: true });
}
/** An item that left can come back, for example with Undo. */
export function revive(el: HTMLElement) {
  if (!el.dataset.leaving) return;
  delete el.dataset.leaving;
  el.inert = false;
  stop(el);
  el.removeAttribute('style');
}
const stop = (el: Element) => { for (const a of el.getAnimations()) if (!(a instanceof CSSTransition)) a.cancel(); };

/** New content rises (or drops) into place, one part after the other. */
export function enter(parts: Element[], from = 26) {
  parts.forEach((el, i) => {
    stop(el);
    el.animate([{ opacity: 0, transform: `translateY(${from}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 45, easing: EASE, fill: 'backwards' });
  });
}
export function bump(el: Element) {
  el.animate([{ transform: 'none' }, { transform: 'translateY(-4px) scale(1.25)' }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
}
