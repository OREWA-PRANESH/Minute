// Runs inside Crunchyroll's own page. Crunchyroll paints its subtitles into the picture, so there is
// no text to read there. When the player starts an episode, though, the site's answer names the matching
// subtitle file, and the video the player then loads tells which language is painted in.
// Only the subtitle file's address is passed on; nothing else in that answer is kept.

declare global { interface Window { __minutePage?: boolean } }

interface Playback { subtitles?: Record<string, { url?: string }>; hardSubs?: Record<string, { url?: string }>; url?: string }

const PLAY = /\/playback\/v\d+\/.+\/play$/;
const files = new Map<string, string | null>(); // video manifest path → English subtitle file, or null for other languages
let manifest = '';

const pathOf = (url: unknown) => { try { return new URL(String(url), location.href).pathname; } catch { return ''; } };
const tell = () => {
  if (files.has(manifest)) window.postMessage({ minute: 'subtitles', url: files.get(manifest) }, location.origin);
};
function requested(url: unknown) {
  const path = pathOf(url);
  if (!path.endsWith('.mpd') && !path.endsWith('.m3u8')) return;
  // Playlists inside an already chosen video are not a new choice.
  if (path.endsWith('.m3u8') && !files.has(path)) return;
  manifest = path;
  tell();
}
function started(play: Playback) {
  if (play.url) files.set(pathOf(play.url), null);
  for (const [language, video] of Object.entries(play.hardSubs ?? {})) {
    if (video?.url) files.set(pathOf(video.url), (/^en\b/.test(language) && play.subtitles?.[language]?.url) || null);
  }
  tell();
}

if (!window.__minutePage) {
  window.__minutePage = true;
  const { fetch } = window;
  window.fetch = function (this: unknown, ...args: Parameters<typeof fetch>) {
    const input = args[0];
    const url = input instanceof Request ? input.url : input;
    requested(url);
    const answer = fetch.apply(this as Window, args);
    if (PLAY.test(pathOf(url))) answer.then((r) => (r.ok ? r.clone().json().then(started) : undefined)).catch(() => {});
    return answer;
  };
  const { open } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    requested(args[1]);
    if (PLAY.test(pathOf(args[1]))) this.addEventListener('load', () => { try { started(this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); } catch { /* not the answer we know */ } });
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof open;
  // The reader may start after the episode did, and asks then.
  window.addEventListener('message', (e) => { if (e.source === window && e.data?.minute === 'ask') tell(); });
}

export {};
