import { Overlay } from './overlay.ts';
import { SubtitleReader } from './subtitles.ts';
import { keyFor } from '../shared/card.ts';
import { reportKey, type Report } from '../shared/report.ts';
import { DEFAULTS, type Card, type Request, type Settings, type WordRecord } from '../shared/types.ts';

declare global { interface Window { __meanit?: () => void } }

const COOLDOWN = 4 * 60_000; // the same word is not explained again for a while
const MIN_WIDTH = 340;       // ignore thumbnails and previews

async function start() {
  // After an update, the previous copy is still on the page: the newest one takes over.
  window.__meanit?.();
  let stopped = false;
  const cancel = () => { stopped = true; };
  window.__meanit = cancel;
  let settings: Settings = { ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings as Partial<Settings> };
  if (stopped) return;
  const shown = new Map<string, number>();
  let video: HTMLVideoElement | null = null;
  let latest = 0, current = '';
  const before = new Map<string, WordRecord | null | undefined>(); // each marked word as it was, for Undo
  let marks: Promise<unknown> = Promise.resolve(); // one at a time, so Undo knows what to bring back

  const send = async <T>(message: Request): Promise<T | undefined> => {
    try { return await chrome.runtime.sendMessage(message); } catch { if (!chrome.runtime?.id) stop(); return undefined; }
  };

  const overlay = new Overlay(settings, {
    mark(card, status, line, back) {
      shown.set(card.word, Date.now());
      const source = sourceTitle(), url = location.href.split('#')[0];
      marks = marks.then(async () => {
        const record = back ? before.get(card.word) : undefined;
        if (record !== undefined) await send({ type: 'restore', word: card.word, record });
        else before.set(card.word, await send<WordRecord | null>({ type: 'mark', card, status, line, source, url }));
      });
    },
    longer(word, line) { marks = marks.then(() => send({ type: 'longer', word, line })); },
    report({ word, pos, def }, line, on) {
      const key = reportKey(word, def), report: Report = { word, pos, def, line, at: Date.now() };
      marks = marks.then(() => (on ? chrome.storage.local.set({ [key]: report }) : chrome.storage.local.remove(key))).catch(() => { if (!chrome.runtime?.id) stop(); });
    },
    async moved(x, y) {
      const { settings: s } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...DEFAULTS, ...s as object, x, y } });
    },
  });

  const reader = new SubtitleReader(async (text) => {
    const id = ++latest, line = text.replace(/\s*\n\s*/g, ' ');
    current = line;
    overlay.extend(line);
    const cards = await send<Card[]>({ type: 'line', text });
    if (!cards?.length || !settings.enabled || latest - id > 2) return; // too late to be useful
    const now = Date.now();
    const fresh = cards.filter((c) => now - (shown.get(c.word) ?? -COOLDOWN) >= COOLDOWN).slice(0, settings.maxCards);
    if (!fresh.length) return;
    for (const c of fresh) shown.set(c.word, now);
    overlay.show(fresh, current.startsWith(line) ? current : line);
  });

  const refresh = () => {
    if (!chrome.runtime?.id) return stop(); // the extension was updated or removed
    if (!settings.enabled || document.hidden) return;
    video = findVideo(video);
    overlay.setVideo(video);
    reader.refresh(video);
  };

  const onKey = (e: KeyboardEvent) => {
    const key = overlay.visible ? keyFor(e) : null;
    if (key && overlay.press(key)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  const onStorage = (changes: Record<string, chrome.storage.StorageChange>) => {
    if (!changes.settings) return;
    settings = { ...DEFAULTS, ...changes.settings.newValue as Partial<Settings> };
    overlay.setSettings(settings);
    if (settings.enabled) refresh(); else { overlay.clear(); reader.stop(); }
  };

  const timer = setInterval(refresh, 700);
  window.addEventListener('keydown', onKey, true);
  chrome.storage.onChanged.addListener(onStorage);
  document.addEventListener('visibilitychange', refresh);
  refresh();

  function stop() {
    clearInterval(timer);
    window.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', refresh);
    try { chrome.storage.onChanged.removeListener(onStorage); } catch { /* extension already gone */ }
    reader.stop();
    overlay.destroy();
    if (window.__meanit === stop) delete window.__meanit;
  }
  window.__meanit = stop;
}

/** The video being watched: the biggest one, keeping the current one unless another clearly wins. */
function findVideo(current: HTMLVideoElement | null): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null, bestScore = 0;
  for (const v of document.querySelectorAll('video')) {
    const r = v.getBoundingClientRect();
    if (r.width < MIN_WIDTH || r.height < 150) continue;
    const score = r.width * r.height * (v.paused ? 0.5 : 1) * (v === current ? 1.5 : 1);
    if (score > bestScore) { best = v; bestScore = score; }
  }
  return best;
}

function sourceTitle(): string {
  const netflix = document.querySelector('[data-uia="video-title"]')?.textContent;
  return (netflix || document.title.replace(/^\(\d+\)\s*/, '').replace(/ - (YouTube|JioHotstar|Watch on Crunchyroll)$/, '') || location.hostname).trim().slice(0, 160);
}

void start();
