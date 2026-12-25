import type { Amount, Card, Entry, Meta, Pos, Sense, Shard, Status } from '../shared/types.ts';
import { baseForms } from './morph.ts';

export const POS_NAMES: Record<Pos, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb', x: '' };
const AMOUNT: Record<Amount, number> = { fewer: 1.5, balanced: 0.9, more: 0.55 };

const set = (words: string) => new Set(words.split(' '));
const BEFORE_NOUN = set('the a an this that these those my your his her its our their some any no every each another of with without for');
const BEFORE_VERB = set("to will would can could should shall must may might don't didn't doesn't won't can't cannot couldn't wouldn't shouldn't let's i you we they he she who i'll you'll we'll they'll he'll she'll i'd you'd we'd they'd gonna please never");
const BEFORE_ADJ = set("is are was were be been am being so very too pretty really more most quite feel feels felt look looks seem seems i'm you're he's she's it's we're they're that's");
/** What stands right before a verb in -s: "she loathes". After the others, as in "back to trenches", it is a noun. */
const BEFORE_VERB_S = set('he she it who that this which never');
const FUNCTION = set('the a an and or but if of in on at to from by with for as is are was were be been am it he she they we you i me him her them us that this who what when where why how not no so than then there here all just now up down out off over');
const DETERMINER = set('the a an my your his her its our their this that these those some any no every each another');

/** What has been learned about one tab's subtitles. */
export interface TabState { names: Set<string>; words: number; english: number }
export const newTabState = (): TabState => ({ names: new Set(), words: 0, english: 0 });

export interface Viewer {
  level: number;
  amount: Amount;
  status(word: string): Status | undefined;
}

interface Token { text: string; lower: string; start: boolean; shout: boolean }

export function tokenize(raw: string): Token[] {
  const text = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    // Speaker labels: "JOHN:", "- Mrs. Hudson:"
    .replace(/(^|\n)([\s\->]*)[A-Z][\w.']*(?: [A-Z][\w.']*){0,2}:(?=\s|$)/g, '$1$2');
  const tokens: Token[] = [];
  let end = 0;
  for (const m of text.matchAll(/[A-Za-z]+(?:['-][A-Za-z]+)*(?:(?<=in)'(?![A-Za-z]))?/g)) {
    const gap = text.slice(end, m.index);
    end = m.index + m[0].length;
    if (/[\w]$/.test(gap) || /^\d/.test(text.slice(end))) continue; // "3rd", "x264"
    tokens.push({
      text: m[0], lower: m[0].toLowerCase(),
      start: tokens.length === 0 || /[.?!:;"“”\n\-–—♪♫#*[\]()…]/.test(gap.replace(/\n(?!\s*[-–—♪[(])/g, ' ')),
      shout: m[0].length > 1 && m[0] === m[0].toUpperCase(),
    });
  }
  return tokens;
}

/** "you're" -> "you", "runnin'" -> "running", "well-worn" -> itself, then its parts */
function readings(lower: string): string[][] {
  if (lower.endsWith("in'")) return [[lower.slice(0, -1) + 'g']];
  const word = lower.replace(/(n't|'(s|d|m|ll|re|ve|em))$/, '');
  if (word.includes("'")) return [];
  return word.includes('-') ? [[word], word.split('-')] : [[word]];
}

export class Engine {
  private common: Map<string, number>;
  private shards = new Map<string, Promise<Shard>>();
  private meta: Meta;
  private load: (letter: string) => Promise<Shard>;

  constructor(meta: Meta, load: (letter: string) => Promise<Shard>) {
    this.meta = meta;
    this.load = load;
    this.common = new Map(meta.common.map((w, i) => [w, i + 1]));
  }

  private async entry(word: string): Promise<Entry | undefined> {
    const letter = word[0];
    if (!letter || letter < 'a' || letter > 'z') return undefined;
    let shard = this.shards.get(letter);
    if (!shard) {
      shard = this.load(letter);
      shard.catch(() => this.shards.delete(letter)); // try again next time
      this.shards.set(letter, shard);
    }
    const s = await shard;
    return Object.hasOwn(s, word) ? s[word] : undefined;
  }

  /** Finds the dictionary word behind a form seen in a subtitle. */
  private async resolve(word: string, hint: Pos | null, passive = false, before = '') {
    const own = await this.entry(word);
    const bases: { word: string; pos: Pos; entry: Entry }[] = [];
    for (const c of baseForms(word, this.meta.irregular)) {
      const entry = await this.entry(c.lemma);
      if (entry?.[1].some((s) => s[0] === c.pos)) bases.push({ word: c.lemma, pos: c.pos, entry });
    }
    bases.sort((a, b) => a.entry[0] - b.entry[0]);
    if (!own && !bases.length) return null;
    const rank = Math.min(own?.[0] ?? Infinity, bases[0]?.entry[0] ?? Infinity, this.common.get(word) ?? Infinity);
    const want = !word.endsWith('s') ? hint : BEFORE_VERB_S.has(before) ? 'v' : BEFORE_VERB.has(before) || hint === 'a' ? 'n' : hint;
    // Without a hint, take what the word mostly is.
    const base = bases.find((b) => b.pos === want) ?? bases.find((b) => b.word === bases[0].word && b.pos === b.entry[1][0][0]) ?? bases[0];
    const verb = bases.find((b) => b.pos === 'v');
    const inflected = /(ed|ing)$/.test(word) && verb && (!own || verb.entry[0] <= own[0] * 1.5);
    const ownFits = own && (!inflected || (hint !== 'v' && !passive && own[1].some((s) => s[0] === hint)));
    if (ownFits) return { word, entry: own, rank, pos: hint };
    const pick = inflected ? verb : base;
    if (!pick) return { word, entry: own!, rank, pos: hint };
    return { word: pick.word, entry: pick.entry, rank, pos: pick.pos };
  }

  private hint(tokens: Token[], i: number, before: string): Pos | null {
    const next = tokens[i + 1];
    const after = next && !next.start ? next.lower : '';
    if (tokens[i].lower.endsWith('ly')) return null;
    if (BEFORE_VERB.has(before)) return 'v';
    if (BEFORE_ADJ.has(before)) return DETERMINER.has(after) ? 'v' : 'a';
    if (BEFORE_NOUN.has(before)) return after && !FUNCTION.has(after) && !BEFORE_ADJ.has(after) && !BEFORE_VERB.has(after) ? 'a' : 'n';
    if (DETERMINER.has(after) || after === 'him' || after === 'them' || after === 'me' || after === 'us') return 'v';
    return null;
  }

  private card(found: { word: string; entry: Entry; rank: number; pos: Pos | null }, surface: string, viewer: Viewer): Card {
    const [, senses] = found.entry;
    const sense: Sense = senses.find((s) => s[0] === found.pos) ?? (found.pos === 'a' ? senses.find((s) => s[0] === 'n') : undefined) ?? senses[0];
    return {
      word: found.word, surface, pos: POS_NAMES[sense[0]], def: sense[1],
      rank: found.rank, saved: viewer.status(found.word) === 'saved',
    };
  }

  /** Words in a subtitle line this viewer probably does not know, hardest first. */
  async analyse(text: string, viewer: Viewer, tab: TabState = newTabState()): Promise<Card[]> {
    const tokens = tokenize(text);
    if (!tokens.length) return [];

    // Only explain English: nearly every word is either very common or in the dictionary.
    let hits = 0;
    for (const t of tokens) {
      const forms = readings(t.lower)[0] ?? [];
      if (this.common.has(t.lower) || forms.some((w) => this.common.has(w))) hits++;
      else if (forms.length && (await this.resolve(forms[0], null))) hits += 0.6;
    }
    const english = (tab.english + hits) / (tab.words + tokens.length);
    tab.words = tab.words * 0.85 + tokens.length;
    tab.english = tab.english * 0.85 + hits;
    if (english < 0.5) return [];

    const shouting = tokens.length > 1 && tokens.every((t) => t.shout || t.lower === 'i');
    const threshold = viewer.level * AMOUNT[viewer.amount];
    const cards = new Map<string, Card>();
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const capital = !shouting && t.text[0] !== t.lower[0];
      if (capital && !t.start && !t.shout) { tab.names.add(t.lower.replace(/'s$/, '')); continue; }
      const before = t.start ? '' : tokens[i - 1]?.lower ?? '';
      const hint = this.hint(tokens, i, before);
      for (const words of readings(t.lower)) {
        let matched = false;
        for (const w of words) {
          if (w.length < 3 || FUNCTION.has(w)) continue;
          const found = await this.resolve(w, words.length > 1 ? null : hint, tokens[i + 1]?.lower === 'by', words.length > 1 ? '' : before);
          if (!found) continue;
          matched = true;
          if (tab.names.has(w) && capital) continue;
          if (capital && found.entry[2]) continue; // "Hawk, run!"
          const status = viewer.status(found.word) ?? viewer.status(w);
          if (status === 'known' || (status !== 'saved' && found.rank <= threshold)) continue;
          if (!cards.has(found.word)) cards.set(found.word, this.card(found, w, viewer));
        }
        if (matched) break;
      }
    }
    return [...cards.values()].sort((a, b) => Number(b.saved) - Number(a.saved) || b.rank - a.rank);
  }

  /** The current meaning of a dictionary word, as the given part of speech if it has one. */
  async meaning(word: string, pos: string): Promise<string | undefined> {
    const senses = (await this.entry(word))?.[1];
    return (senses?.find((s) => POS_NAMES[s[0]] === pos) ?? senses?.[0])?.[1];
  }

  /** Dictionary search for any word, whatever the viewer's level. */
  async lookup(raw: string, viewer: Viewer): Promise<{ card: Card; senses: [string, string][] } | null> {
    const word = tokenize(raw.trim())[0]?.lower;
    if (!word) return null;
    for (const words of readings(word)) {
      const found = words.length === 1 ? await this.resolve(words[0], null) : null;
      if (found) return { card: this.card(found, words[0], viewer), senses: found.entry[1].map((s) => [POS_NAMES[s[0]], s[1]]) };
    }
    return null;
  }
}
