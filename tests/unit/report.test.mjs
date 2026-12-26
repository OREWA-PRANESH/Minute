import test from 'node:test';
import assert from 'node:assert/strict';
import { reportKey, reportPage } from '../../src/shared/report.ts';

const sage = { word: 'sage', pos: 'noun', def: 'A mentor in spiritual topics.', line: 'Just butter, garlic and a little sage.', at: 1 };
const bodyOf = (url) => new URL(url).searchParams.get('body');

test('report: the page has the word, the meaning shown, the line and the version, and opens on the project', () => {
  const { url, count } = reportPage([sage], '1.6.0'), u = new URL(url);
  assert.equal(u.origin + u.pathname, 'https://github.com/OREWA-PRANESH/MeanIt/issues/new');
  assert.equal(u.searchParams.get('title'), 'Wrong meaning: sage'); assert.equal(count, 1);
  for (const part of ['sage (noun)', sage.def, sage.line, '1.6.0']) assert.ok(bodyOf(url).includes(part), part);
});
test('report: several words go in one page', () => {
  const { url, count } = reportPage([sage, { ...sage, word: 'slick' }, { ...sage, word: 'viral' }, { ...sage, word: 'vent' }], '1.6.0');
  assert.equal(count, 4); assert.equal(new URL(url).searchParams.get('title'), 'Wrong meanings: sage, slick, viral and 1 more');
  for (const w of ['sage', 'slick', 'viral', 'vent']) assert.ok(bodyOf(url).includes(`${w} (noun)`), w);
});
test('report: short enough to survive signing in to GitHub; the rest waits for the next page', () => {
  for (const line of [sage.line, 'שלום עולם '.repeat(80), '\u{1F600}'.repeat(300)]) {
    const many = Array.from({ length: 200 }, (_, i) => ({ ...sage, word: `word${i}`, line }));
    const { url, count } = reportPage(many, '1.6.0'), signIn = encodeURIComponent(url).length; // GitHub puts the address inside another one
    assert.ok(signIn <= 6000, String(signIn)); assert.ok(count >= 1 && count < 200, String(count));
    assert.ok(bodyOf(url).includes(`word${count - 1} `) && !bodyOf(url).includes(`word${count} `));
  }
});
test('report: a subtitle cannot call people or change how the page looks', () => {
  const body = bodyOf(reportPage([{ ...sage, line: '```\n@someone <img src=x> # Big' }], '1.6.0').url);
  assert.equal(body.split('```').length, 3, 'one block, opened and closed'); // inside a block, GitHub shows text as it is
  assert.ok(body.indexOf('@someone') > body.indexOf('```') && body.indexOf('@someone') < body.lastIndexOf('```'));
});
test('report: half of an emoji at the cut does not break the page', () => {
  assert.doesNotThrow(() => reportPage([{ ...sage, line: `${'a'.repeat(199)}\u{1F600}` }], '1.6.0'));
});
test('report: the same word with another meaning is another report', () => {
  assert.notEqual(reportKey('sage', 'A herb.'), reportKey('sage', 'A mentor.'));
  assert.equal(reportKey('sage', 'A herb.').slice(0, 2), 'r:');
});
