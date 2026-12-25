export type Pos = 'n' | 'v' | 'a' | 'r' | 'x';

/** [part of speech, meaning in one sentence] */
export type Sense = [Pos, string];
/** [difficulty rank (1 = easiest), senses, 1 when the word is mostly used as a name] */
export type Entry = [number, Sense[], 1?];
export type Shard = Record<string, Entry>;

export interface Meta {
  /** Most common spoken word forms, in order. */
  common: string[];
  irregular: { n: Record<string, string>; v: Record<string, string>; a: Record<string, string> };
  /** [word, difficulty rank] pairs for the level check, easiest first. */
  quiz: [string, number][];
}

export interface Card {
  word: string;
  surface: string;
  pos: string;
  def: string;
  rank: number;
  saved: boolean;
}

export type Status = 'saved' | 'known';

export interface WordRecord {
  status: Status;
  pos: string;
  def: string;
  rank: number;
  /** Subtitle line the word came from. */
  line: string;
  source: string;
  url: string;
  at: number;
  /** How far this mark moved the level, so undo can put it back. */
  shift: number;
}

export type Amount = 'fewer' | 'balanced' | 'more';
export type Shade = 'light' | 'medium' | 'dark';

export interface Settings {
  enabled: boolean;
  /** Roughly how many words the viewer knows. */
  level: number;
  levelChecked: boolean;
  amount: Amount;
  maxCards: number;
  seconds: number;
  scale: number;
  /** How dark the see-through black behind the text is. */
  shade: Shade;
  /** Card position as a fraction of the free space over the video. */
  x: number;
  y: number;
}

export const DEFAULTS: Settings = {
  enabled: true, level: 5000, levelChecked: false, amount: 'balanced',
  maxCards: 2, seconds: 7, scale: 1, shade: 'medium', x: 1, y: 0,
};

export type Request =
  | { type: 'line'; text: string }
  | { type: 'mark'; card: Card; status: Status | null; line: string; source: string; url: string }
  /** Puts a word back as it was before a mark. */
  | { type: 'restore'; word: string; record: WordRecord | null }
  /** The rest of a line that was still being written when its word was marked. */
  | { type: 'longer'; word: string; line: string }
  | { type: 'lookup'; word: string }
  | { type: 'tab'; tabId: number };
