import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyDecoys, estimate, nextWord, shiftFor } from '../../src/engine/level.ts';

const { quiz } = JSON.parse(fs.readFileSync(new URL('../../src/static/data/meta.json', import.meta.url)));
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('22 questions place simulated viewers close to their true level', () => {
  for (const truth of [1500, 3000, 6000, 12000, 22000]) {
    const errors = [];
    for (let run = 0; run < 40; run++) {
      const used = new Set(), answers = [];
      for (let i = 0; i < 22; i++) {
        const [w, rank] = nextWord(quiz, used, answers, random);
        used.add(w);
        answers.push({ rank, known: random() < 0.04 + 0.92 / (1 + (rank / truth) ** 2.5) });
      }
      errors.push(Math.abs(Math.log(estimate(answers) / truth)));
    }
    errors.sort((a, b) => a - b);
    console.log(`true ${truth}: typical error ${Math.round((Math.exp(errors[20]) - 1) * 100)}%`);
    assert.ok(errors[20] < 0.3, `median error at ${truth}`);
  }
});
test('marks move the level the right way, by a little', () => {
  assert.ok(shiftFor(5000, 9000, 'known') > 0 && shiftFor(5000, 90000, 'known') <= 150);
  assert.ok(shiftFor(5000, 6000, 'saved') < 0);
  assert.equal(shiftFor(5000, 20000, 'saved'), 0);
  assert.ok(applyDecoys(8000, 2) < 8000);
});
