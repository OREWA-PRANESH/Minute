import type { Meta, Pos } from '../shared/types.ts';

export interface Candidate { lemma: string; pos: Pos }

const RULES: Record<'n' | 'v' | 'a', [string, string][]> = {
  n: [['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'], ['ies', 'y'], ['s', '']],
  v: [['ies', 'y'], ['ied', 'y'], ['es', 'e'], ['es', ''], ['s', ''], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', '']],
  a: [['ier', 'y'], ['iest', 'y'], ['er', ''], ['er', 'e'], ['est', ''], ['est', 'e']],
};

/**
 * Possible base forms of an inflected word. These are guesses from spelling:
 * callers must keep only those the dictionary has with the given part of speech.
 */
export function baseForms(word: string, irregular: Meta['irregular']): Candidate[] {
  const out: Candidate[] = [];
  const add = (lemma: string, pos: Pos) => {
    if (lemma.length > 1 && lemma !== word && !out.some((c) => c.lemma === lemma && c.pos === pos)) out.push({ lemma, pos });
  };
  for (const pos of ['v', 'n', 'a'] as const) {
    const special = Object.hasOwn(irregular[pos], word) ? irregular[pos][word] : undefined;
    if (special) { add(special, pos); continue; }
    if (pos === 'n' && /(ss|us|is)$/.test(word)) continue;
    for (const [suffix, replacement] of RULES[pos]) {
      if (!word.endsWith(suffix) || word.length - suffix.length < 2) continue;
      const stem = word.slice(0, -suffix.length);
      add(stem + replacement, pos);
      // stopped -> stop, bigger -> big
      if (!replacement && suffix !== 's' && suffix !== 'es' && /([b-df-hj-np-tv-z])\1$/.test(stem)) add(stem.slice(0, -1), pos);
    }
  }
  return out;
}
