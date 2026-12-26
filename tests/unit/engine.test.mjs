import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Engine, newTabState, tokenize } from '../../src/engine/engine.ts';

const read = (n) => JSON.parse(fs.readFileSync(new URL(`../../src/static/data/${n}.json`, import.meta.url)));
const engine = new Engine(read('meta'), async (l) => read(l));
const viewer = (level = 5000, marks = {}, amount = 'balanced') => ({ level, amount, status: (w) => marks[w] });
const words = async (line, v = viewer(), tab) => (await engine.analyse(line, v, tab)).map((c) => c.word);

test('finds hard words and gives their base form', async () => {
  const [card] = await engine.analyse('I loathed every minute of it.', viewer());
  assert.equal(card.word, 'loathe'); assert.equal(card.pos, 'verb'); assert.equal(card.def, 'To hate someone or something very strongly.');
  assert.deepEqual(await words('He was flabbergasted by her sardonic tone.'), ['sardonic', 'flabbergast']);
});
test('stays quiet on everyday lines', async () => {
  for (const line of ["I don't know what you're talking about.", 'Where were you last night?', 'She went to the hospital with her teacher.', 'Those children ran away happily.', "We're gonna need a bigger boat."]) assert.deepEqual(await words(line), [], line);
});
test('level and amount change what is shown', async () => {
  const line = 'That was a reckless ambush.';
  assert.deepEqual((await words(line, viewer(3000))).sort(), ['ambush', 'reckless']);
  assert.deepEqual(await words(line, viewer(15000)), []);
  assert.ok((await words(line, viewer(6500, {}, 'more'))).length > (await words(line, viewer(6500, {}, 'fewer'))).length);
});
test('known words are hidden, saved words keep showing', async () => {
  assert.deepEqual(await words('I loathe him.', viewer(5000, { loathe: 'known' })), []);
  const [c] = await engine.analyse('I loathe him.', viewer(30000, { loathe: 'saved' }));
  assert.equal(c.saved, true);
});
test('ignores names, speaker labels and shouting is still read', async () => {
  assert.deepEqual(await words('Have you seen Hawk or Khaleesi today?'), []);
  assert.deepEqual(await words('SHERLOCK: Where is he?'), []);
  assert.deepEqual(await words('Hawk, come here!', viewer(1500)), []);
  assert.deepEqual(await words('YOU LOATHE ME, DO YOU NOT?'), ['loathe']);
  const tab = newTabState();
  await words('We must ask Bane about it.', viewer(), tab);
  assert.deepEqual(await words('Bane! Over here!', viewer(), tab), []);
});
test('uses the words around it to pick the part of speech', async () => {
  const pos = async (l, w) => (await engine.analyse(l, viewer(2000))).find((c) => c.word === w)?.pos;
  assert.equal(await pos('They plan to ambush us tonight.', 'ambush'), 'verb');
  assert.equal(await pos('We walked into an ambush.', 'ambush'), 'noun');
});
test('reads a plural as a noun, and -s after its subject as a verb', async () => {
  for (const [line, word, pos] of [
    ['They are digging trenches near the border.', 'trench', 'noun'], ['I love riddles.', 'riddle', 'noun'], ['He lied to tenants.', 'tenant', 'noun'], ['The breaches widened.', 'breach', 'noun'],
    ['She shackles him.', 'shackle', 'verb'], ['It was a dream that haunts me.', 'haunt', 'verb'], ['It spurs change.', 'spur', 'verb'],
  ]) assert.equal((await engine.analyse(line, viewer(2000))).find((c) => c.word === word)?.pos, pos, line);
});
test('handles apostrophes, hyphens, tags, curly quotes and accents', async () => {
  assert.deepEqual(await words("The wretch's <i>ominous</i> laugh"), ['ominous', 'wretch']);
  assert.deepEqual(await words('Stop grovelin’ now, would you?'), ['grovel']);
  assert.equal(tokenize('You’re here').length, 2);
  assert.deepEqual(await words('constructor prototype __proto__ hasOwnProperty', viewer(30000)), []);
});
test('skips subtitles in other languages', async () => {
  for (const line of ['Ich habe keine Ahnung, was hier passiert ist.', 'No tengo la menor idea de lo que dices.', "Je ne sais pas pourquoi il est parti d'ici.", 'Er hat die ganze Nacht auf dich gewartet.', 'Main tumse baat karna chahta hoon.', 'On va se faire tuer si on reste ici.']) assert.deepEqual(await words(line), [], line);
});
test('reads English lines made mostly of rare words', async () => {
  assert.deepEqual((await words('He squandered his inheritance on frivolous wagers.')).sort(), ['frivolous', 'inheritance', 'squander', 'wager']);
  assert.ok((await words('Ruthless pirates pillaged coastal villages.')).includes('pillage'));
});
test('gives film and TV meanings first', async () => {
  const of = async (w) => (await engine.lookup(w, viewer())).card;
  assert.equal((await of('scroll')).def, 'A roll of paper with writing on it.');
  assert.equal((await of('tobacco')).def, 'A plant whose dried leaves are smoked in cigarettes and cigars.');
});
test('gives the everyday meaning, not a rare or old one', async () => {
  const card = async (line, word) => (await engine.analyse(line, viewer(3000), newTabState())).find((c) => c.word === word)?.def;
  assert.equal(await card('The video went viral overnight.', 'viral'), 'Spreading very quickly on the internet, or caused by a virus.');
  assert.equal(await card('she speaks fluent mandarin and a little french', 'mandarin'), 'The main language of China, or a small sweet orange.');
  assert.equal(await card('We were married in a cathedral.', 'cathedral'), 'A very large and important church.');
  assert.equal(await card('He came crawling out of the vent.', 'vent'), 'An opening that lets air, smoke or gas pass through.');
  assert.equal(await card('The truck will flatten you.', 'flatten'), 'To make something flat, or to beat someone completely.');
});
test('shows the meaning written for MeanIt before the dictionary one', () => {
  const shards = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((l) => [l, read(l)])), seen = new Set(), wrong = [];
  for (const line of fs.readFileSync(new URL('../../data-src/meanings.txt', import.meta.url), 'utf8').split(/\r?\n/)) {
    const [, word, , text] = /^([a-z-]+) ([nvarx]) (.+)$/.exec(line) ?? [];
    if (!word || seen.has(word)) continue;
    seen.add(word);
    if (shards[word[0]][word]?.[1][0][1].replace(/[.!?]$/, '').toLowerCase() !== text.replace(/, \(/g, ' (').replace(/[.!?]$/, '').toLowerCase()) wrong.push(word);
  }
  assert.deepEqual(wrong, []);
});
test('knows words WordNet leaves out', async () => {
  assert.deepEqual(await words('Be quiet, lest they hear us.'), ['lest']);
});
test('looks up any word, and says so when there is none', async () => {
  assert.equal((await engine.lookup('went', viewer())).card.word, 'go');
  assert.equal(await engine.lookup('zzqx', viewer()), null);
  assert.equal(await engine.lookup('  ', viewer()), null);
});
test('meanings made of two parts still read as English', async () => {
  const def = async (w) => (await engine.lookup(w, viewer())).card.def;
  assert.equal(await def('overthrow'), 'To cause the downfall of rulers.');
  assert.equal(await def('whisper'), 'To speak softly (in a low voice).');
  assert.equal(await def('deduce'), 'To conclude by reasoning (in logic).');
  assert.ok((await engine.lookup('hover', viewer())).senses.some((s) => s[1] === 'To hang in the air, or to fly or be suspended above.'));
  const shards = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((l) => [l, read(l)]));
  const isVerb = (w) => shards[w[0]]?.[w]?.[1].some((s) => s[0] === 'v');
  const wrong = [];
  for (const shard of Object.values(shards)) for (const [w, [, senses]] of Object.entries(shard)) for (const [pos, text] of senses) {
    // "or to apply a primer", "or to happily accept an idea", but not "or to of rulers"
    const [, first, second] = (pos === 'v' && /, or to ([a-z-]+)[^a-z-]*([a-z-]*)/i.exec(text)) || [];
    if (first && (!isVerb(first) || first === 'like') && !(first.endsWith('ly') && isVerb(second))) wrong.push(`${w}: ${text}`);
    if (/, or (or|also|e\.g|i\.e)\b|, \(/.test(text) || text.split('(').length !== text.split(')').length) wrong.push(`${w}: ${text}`);
  }
  assert.deepEqual(wrong, []);
});
test('every meaning is one tidy sentence that fits the card', () => {
  for (const l of 'abcdefghijklmnopqrstuvwxyz') for (const [w, [, senses]] of Object.entries(read(l))) for (const [, def] of senses) {
    assert.match(def, /^[^a-z].*[.!?…]$/s, `${w}: ${def}`);
    assert.ok(def.length <= 175, `${w}: ${def}`);
  }
});
