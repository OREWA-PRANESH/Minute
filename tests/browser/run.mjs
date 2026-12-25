// Runs every browser scenario at the same time, each in its own browser.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { chromium, makeVideo } from './lib.mjs';

if (!chromium) throw new Error('Set CHROMIUM to a Chromium executable (Chrome itself cannot load extensions from the command line).');
await makeVideo();
const only = process.argv.slice(2);
const files = ['streaming', 'players', 'sites', 'pages', 'site'].filter((f) => !only.length || only.includes(f));
const codes = await Promise.all(files.map((f) => new Promise((done) => {
  const p = spawn(process.execPath, [path.join(import.meta.dirname, `${f}.mjs`)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => { console.log(out.trimEnd()); done(code); });
})));
process.exitCode = codes.some(Boolean) ? 1 : 0;
