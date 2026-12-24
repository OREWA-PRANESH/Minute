import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAss, textAt } from '../../src/content/subtitle-file.ts';

const file = `[Script Info]\r
Title: x\r
[V4+ Styles]\r
Format: Name, Fontname\r
Style: main,Trebuchet MS\r
[Events]\r
Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\r
Dialogue: 0,0:00:05.50,0:00:07.00,main,A,0,0,0,,{\\i1}Well, you\\Nloathe{\\i0} him, right?\r
Dialogue: 0,0:00:01.00,0:00:03.00,italics,B,0,0,0,,An\\hominous sign.\r
Dialogue: 0,0:00:06.00,0:00:08.00,flashback,B,0,0,0,,{\\an8}Never!\r
Dialogue: 0,0:00:01.00,0:00:09.00,sign_12_Clover,,0,0,0,,Clover Kingdom\r
Dialogue: 0,0:00:01.00,0:00:09.00,Ep Title,,0,0,0,,{\\fad(250,750)}The Exam\r
Dialogue: 0,0:00:01.00,0:00:09.00,main,,0,0,0,,{\\pos(10,20)}A shop board\r
Dialogue: 0,0:00:01.00,0:00:09.00,main,,0,0,0,,{\\p1}m 0 0 l 10 0\r
Comment: 0,0:00:01.00,0:00:09.00,main,,0,0,0,,note to self\r
Dialogue: 0,1:02:03.50,1:02:04.00,main,,0,0,0,,Late.\r
`;

test('reads spoken lines from an .ass file, in order, without signs or drawings', () => {
  assert.deepEqual(parseAss(file), [
    { from: 1, to: 3, text: 'An ominous sign.' },
    { from: 5.5, to: 7, text: 'Well, you\nloathe him, right?' },
    { from: 6, to: 8, text: 'Never!' },
    { from: 3723.5, to: 3724, text: 'Late.' },
  ]);
});
test('gives the text on screen at a moment', () => {
  const cues = parseAss(file);
  assert.equal(textAt(cues, 0.5), '');
  assert.equal(textAt(cues, 6.5), 'Well, you\nloathe him, right?\nNever!');
  assert.equal(textAt(cues, 7), 'Never!');
});
test('anything that is not an .ass file gives nothing', () => {
  assert.deepEqual(parseAss(''), []);
  assert.deepEqual(parseAss('<html>Dialogue: 0,0:00:01.00</html>'), []);
});
