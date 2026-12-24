export const MIN_LEVEL = 800;
export const MAX_LEVEL = 32000;
const clamp = (n: number) => Math.round(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, n)));

export interface Answer { rank: number; known: boolean }

const STEPS = 90;
const GRID = Array.from({ length: STEPS }, (_, i) => Math.log(MIN_LEVEL) + (i * Math.log(MAX_LEVEL / MIN_LEVEL)) / (STEPS - 1));

/** Chance that someone with this level knows a word of this rank, allowing for slips and lucky guesses. */
const chance = (logRank: number, logLevel: number) => 0.04 + 0.92 / (1 + Math.exp((logRank - logLevel) / 0.4));

/** Most likely level given the answers so far. */
export function estimate(answers: Answer[]): number {
  const weights = GRID.map((g) => {
    let logP = -0.5 * ((g - Math.log(5500)) / 1.1) ** 2;
    for (const a of answers) {
      const p = chance(Math.log(a.rank), g);
      logP += Math.log(a.known ? p : 1 - p);
    }
    return logP;
  });
  const top = Math.max(...weights);
  let sum = 0, total = 0;
  weights.forEach((w, i) => { const p = Math.exp(w - top); sum += p * GRID[i]; total += p; });
  return clamp(Math.exp(sum / total));
}

/** Picks the next level-check word: near the current estimate, where an answer tells us most. */
export function nextWord(bank: [string, number][], used: Set<string>, answers: Answer[], random = Math.random): [string, number] {
  const target = Math.log(estimate(answers)) + (random() - 0.5) * 1.1;
  const left = bank.filter(([w]) => !used.has(w)).sort((a, b) => Math.abs(Math.log(a[1]) - target) - Math.abs(Math.log(b[1]) - target));
  return left[Math.floor(random() * Math.min(4, left.length))];
}

/** Invented words. Claiming to know them means the other answers are a little generous too. */
export const DECOYS = ['plindle', 'morvish', 'trunting', 'cabrost', 'velquid', 'snarrow', 'dreskin', 'oblimate'];
export const applyDecoys = (level: number, claimed: number) => clamp(level * 0.85 ** claimed);

/** Each mark nudges the level, gently, so one odd word cannot throw it off. */
export function shiftFor(level: number, rank: number, status: 'saved' | 'known'): number {
  if (status === 'known' && rank > level) return clamp(level + Math.min(level * 0.03, (rank - level) * 0.05)) - level;
  if (status === 'saved' && rank < level * 1.4) return clamp(level * 0.98) - level;
  return 0;
}

export function levelName(level: number): string {
  if (level < 2500) return 'Beginner';
  if (level < 5000) return 'Intermediate';
  if (level < 9000) return 'Upper intermediate';
  if (level < 16000) return 'Advanced';
  return 'Near native';
}
