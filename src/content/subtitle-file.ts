// Subtitle files, for sites that paint the subtitles into the picture.

export interface Cue { from: number; to: number; text: string }

const seconds = (s: string) => s.trim().split(':').reduce((total, part) => total * 60 + Number(part), 0);

/** Reads the spoken lines of an .ass file. Translated signs and titles are left out. */
export function parseAss(file: string): Cue[] {
  let columns: string[] = [];
  let events = false;
  const cues: Cue[] = [];
  for (const row of file.split(/\r?\n/)) {
    if (row.startsWith('[')) { events = /^\[events\]/i.test(row); continue; }
    if (!events) continue;
    if (row.startsWith('Format:')) { columns = row.slice(7).split(',').map((c) => c.trim().toLowerCase()); continue; }
    if (!row.startsWith('Dialogue:') || !columns.length) continue;
    const parts = row.slice(9).split(',');
    const value = (name: string) => parts[columns.indexOf(name)] ?? '';
    const raw = parts.slice(columns.length - 1).join(','); // the text is last, and may contain commas
    if (/^sign|title|credit|^op\b|^ed\b/i.test(value('style').trim()) || /\\(pos|move|p[1-9]|clip)\b/.test(raw)) continue;
    const text = raw.replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ').trim();
    const from = seconds(value('start')), to = seconds(value('end'));
    if (text && to > from) cues.push({ from, to, text });
  }
  return cues.sort((a, b) => a.from - b.from);
}

export const textAt = (cues: Cue[], time: number) => cues.filter((c) => c.from <= time && time < c.to).map((c) => c.text).join('\n');

/** Follows the subtitle file of the episode being watched on Crunchyroll. */
export class FileFollower {
  private cues: Cue[] = [];
  private url: string | null = null;
  private last = '';
  private timer = 0;
  private video: HTMLVideoElement | null = null;
  private onText: (text: string) => void;

  constructor(onText: (text: string) => void) { this.onText = onText; }

  follow(video: HTMLVideoElement | null) {
    this.video = video;
    if (!this.timer) {
      window.addEventListener('message', this.hear);
      this.timer = window.setInterval(this.tick, 100);
      window.postMessage({ meanit: 'ask' }, location.origin);
    }
  }

  stop() {
    window.removeEventListener('message', this.hear);
    clearInterval(this.timer);
    this.timer = 0;
    this.cues = [];
    this.url = null;
    this.last = '';
  }

  private hear = (e: MessageEvent) => {
    if (e.source !== window || e.data?.meanit !== 'subtitles' || e.data.url === this.url) return;
    this.cues = [];
    this.url = typeof e.data.url === 'string' ? e.data.url : null;
    if (this.url) void this.load(this.url);
  };

  private async load(url: string) {
    // The page itself could send any address, so only Crunchyroll's own are opened.
    if (!/^https:\/\/([\w-]+\.)*crunchyroll(cdn)?\.com\//.test(url)) return;
    try {
      const answer = await fetch(url, { credentials: 'omit' });
      const cues = answer.ok ? parseAss(await answer.text()) : [];
      if (this.url === url) this.cues = cues;
    } catch { /* no subtitles for this episode */ }
  }

  private tick = () => {
    if (!this.video || !this.cues.length) return;
    const text = textAt(this.cues, this.video.currentTime);
    if (text === this.last) return;
    this.last = text;
    if (text) this.onText(text);
  };
}
