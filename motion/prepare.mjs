// Cuts the film frames the ad needs, and asks Minute's own engine what it says about each word.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Engine, newTabState } from '../src/engine/engine.ts';

const root = path.resolve(import.meta.dirname, '..'), work = path.join(root, '.tmp/ad');
const E = JSON.parse(fs.readFileSync(path.join(root, 'motion/edit.json')));
const data = (n) => JSON.parse(fs.readFileSync(path.join(root, `dist/data/${n}.json`)));
const engine = new Engine(data('meta'), async (l) => data(l));
const cards = {};
for (const c of E.clips) if (c.word) {
  for (const amount of ['balanced', 'more']) cards[c.word] ??= (await engine.analyse(c.line.replace('\n', ' '), { level: 5000, amount, status: () => undefined }, newTabState())).find((x) => x.word === c.word);
  if (!cards[c.word]) throw new Error(`Minute does not explain "${c.word}" in: ${c.line}`);
}
const frames = {};
await Promise.all(E.clips.map((c) => new Promise((done, fail) => {
  const seconds = (c.run ?? c.to - c.from) + 0.05, dir = path.join(work, 'clips', c.id), key = JSON.stringify([c.film, c.in, seconds]), stamp = path.join(dir, 'key.txt');
  const count = () => { frames[c.id] = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).length; done(); };
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === key) return count();
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  spawn('ffmpeg', ['-nostdin', '-v', 'error', '-ss', c.in, '-t', seconds, '-i', path.join(work, E.films[c.film]), '-vf', c.film === 'sintel' ? 'crop=1920:816,fps=24' : 'fps=24', '-q:v', '2', path.join(dir, '%04d.jpg')], { stdio: 'inherit' })
    .on('exit', (code) => { if (code) return fail(new Error(c.id)); fs.writeFileSync(stamp, key); count(); });
})));
fs.writeFileSync(path.join(work, 'ready.json'), JSON.stringify({ cards, frames }, null, 1));
for (const c of Object.values(cards)) console.log(`${c.word} (${c.pos}): ${c.def}`);
console.log(JSON.stringify(frames));
