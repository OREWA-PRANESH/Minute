// Finds the subtitles of whatever player is on the page and reports each new line.
import { FileFollower } from './subtitle-file.ts';

/** Where players put their subtitle text. Single sites first, then common web players. */
const CONTAINERS: { host?: RegExp; path?: RegExp; selector: string }[] = [
  { host: /(^|\.)youtube(-nocookie)?\.com$/, path: /^\/(watch|embed|live|shorts)/, selector: '.ytp-caption-window-container' },
  { host: /(^|\.)netflix\.com$/, selector: '.player-timedtext' },
  // Closed captions only. Crunchyroll's other subtitles are part of the picture: see subtitle-file.ts.
  { host: /(^|\.)crunchyroll\.com$/, path: /\/watch\//, selector: '.bitmovinplayer-container ul' },
  { selector: '.jw-captions, .jw-text-track-container' },          // JW Player
  { selector: '.vjs-text-track-display' },                         // Video.js
  { selector: '.shaka-text-container' },                           // Shaka Player, also Hotstar
  { selector: '.plyr__captions' },                                 // Plyr
  { selector: '.bmpui-ui-subtitle-overlay' },                      // Bitmovin
  { selector: '.art-subtitle' },                                   // ArtPlayer
  { selector: '.dplayer-subtitle' },                               // DPlayer
  { selector: '.vds-captions, media-captions' },                   // Vidstack
  { selector: '.fp-captions' },                                    // Flowplayer
  { selector: '.mejs__captions-layer' },                           // MediaElement.js
  { selector: '.vp-captions' },                                    // Vimeo
  { selector: '.clpp-text-container, .theoplayer-texttracks' },    // Clappr, THEOplayer
  { selector: '.atvwebplayersdk-captions-overlay' },               // Prime Video
  { selector: '.dss-subtitle-renderer-cue-window' },               // Disney+
];

function containers(): Element[] {
  const host = location.hostname;
  const site = CONTAINERS.filter((c) => c.host?.test(host));
  const use = site.length ? site.filter((c) => !c.path || c.path.test(location.pathname)) : CONTAINERS.filter((c) => !c.host);
  return use.flatMap((c) => [...document.querySelectorAll(c.selector)]);
}

/** Visible text with a break between pieces, so two subtitle rows never run together. */
function textOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? '';
  if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true' || node.tagName === 'STYLE') return '';
  if (node.tagName === 'BR') return '\n';
  const inner = [...node.childNodes].map(textOf).join('');
  return /^(B|I|U|EM|STRONG|C|V|RUBY)$/.test(node.tagName) ? inner : `${inner}\n`;
}
const tidy = (s: string) => s.replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\n ]*/g, '\n').trim();

export class SubtitleReader {
  private observers = new Map<Element, MutationObserver>();
  private tracks = new Map<TextTrack, () => void>();
  private recent: string[] = [];
  private video: HTMLVideoElement | null = null;
  private onLine: (text: string) => void;
  private file = /(^|\.)crunchyroll\.com$/.test(location.hostname) ? new FileFollower((text) => this.emit(text)) : null;

  constructor(onLine: (text: string) => void) { this.onLine = onLine; }

  /** Call regularly: players add and remove their subtitle boxes while you watch. */
  refresh(video: HTMLVideoElement | null) {
    if (video !== this.video) { this.dropTracks(); this.recent = []; this.video = video; }
    const found = video ? containers() : [];
    for (const [el, observer] of this.observers) {
      if (!el.isConnected || !found.includes(el)) { observer.disconnect(); this.observers.delete(el); }
    }
    for (const el of found) {
      if (this.observers.has(el)) continue;
      const read = () => this.emit(textOf(el));
      const observer = new MutationObserver(read);
      observer.observe(el, { childList: true, subtree: true, characterData: true });
      this.observers.set(el, observer);
      read();
    }
    if (video) this.watchTracks(video);
    this.file?.follow(video);
  }

  private watchTracks(video: HTMLVideoElement) {
    for (const track of video.textTracks) {
      if (this.tracks.has(track) || !/^(subtitles|captions)$/.test(track.kind)) continue;
      const read = () => {
        if (track.mode === 'disabled' || !track.activeCues) return;
        const text = [...track.activeCues].map((c) => ('text' in c ? String(c.text) : '')).join('\n');
        this.emit(text.replace(/<\/?[^>]*>/g, '').replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>' })[e as string] ?? ' '));
      };
      track.addEventListener('cuechange', read);
      this.tracks.set(track, read);
      read();
    }
  }

  private emit(raw: string) {
    const text = tidy(raw);
    if (!text) return;
    // The same line can arrive from both the video track and the player's own box.
    const key = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
    if (this.recent.includes(key)) return;
    this.recent = [key, ...this.recent].slice(0, 3);
    this.onLine(text);
  }

  private dropTracks() {
    for (const [track, read] of this.tracks) track.removeEventListener('cuechange', read);
    this.tracks.clear();
  }

  stop() {
    this.file?.stop();
    for (const o of this.observers.values()) o.disconnect();
    this.observers.clear();
    this.dropTracks();
    this.video = null;
    this.recent = [];
  }
}
