import { Overlay } from './overlay.ts';
import { SubtitleReader } from './subtitles.ts';
import { DEFAULTS, type Card, type Request, type Settings } from '../shared/types.ts';

declare global { interface Window { __minute?: () => void } }

const COOLDOWN = 4 * 60_000; // the same word is not explained again for a while
const MIN_WIDTH = 340;       // ignore thumbnails and previews

async function start() {
  // After an update, the previous copy is still on the page: the newest one takes over.
  window.__minute?.();
  let stopped = false;
  const cancel = () => { stopped = true; };
  window.__minute = cancel;
  let settings: Settings = { ...DEFAULTS, ...(await chrome.storage.local.get('settings')).settings as Partial<Settings> };
  if (stopped) return;
  const shown = new Map<string, number>();
  let video: HTMLVideoElement | null = null;
  let latest = 0;

  const send = async <T>(message: Request): Promise<T | undefined> => {
    try { return await chrome.runtime.sendMessage(message); } catch { if (!chrome.runtime?.id) stop(); return undefined; }
  };

  const overlay = new Overlay(settings, {
    mark(card, status, line) {
      shown.set(card.word, Date.now());
      void send({ type: 'mark', card, status, line, source: sourceTitle(), url: location.href.split('#')[0] });
    },
    async moved(x, y) {
      const { settings: s } = await chrome.storage.local.get('settings');
      await chrome.storage.local.set({ settings: { ...DEFAULTS, ...s as object, x, y } });
    },
  });

  const reader = new SubtitleReader(async (text) => {
    const id = ++latest;
    const cards = await send<Card[]>({ type: 'line', text });
    if (!cards?.length || !settings.enabled || latest - id > 2) return; // too late to be useful
    const now = Date.now();
    const fresh = cards.filter((c) => now - (shown.get(c.word) ?? -COOLDOWN) >= COOLDOWN).slice(0, settings.maxCards);
    if (!fresh.length) return;
    for (const c of fresh) shown.set(c.word, now);
    overlay.show(fresh, text.replace(/\s*\n\s*/g, ' '));
  });

  const refresh = () => {
    if (!chrome.runtime?.id) return stop(); // the extension was updated or removed
    if (!settings.enabled || document.hidden) return;
    video = findVideo(video);
    overlay.setVideo(video);
    reader.refresh(video);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !overlay.visible) return;
    const status = e.code === 'KeyS' ? 'saved' : e.code === 'KeyK' ? 'known' : null;
    if (status && overlay.markLatest(status)) { e.preventDefault(); e.stopImmediatePropagation(); }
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
    if (window.__minute === stop) delete window.__minute;
  }
  window.__minute = stop;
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
