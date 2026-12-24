import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
if (!fs.existsSync(at('src/static/data/meta.json'))) throw new Error('Word data is missing. Run: npm run data');
fs.rmSync(at('dist'), { recursive: true, force: true });
fs.cpSync(at('src/static'), at('dist'), { recursive: true });
for (const f of fs.readdirSync(at('src/pages'))) if (/\.(html|css)$/.test(f)) fs.copyFileSync(at('src/pages', f), at('dist', f));
fs.mkdirSync(at('dist/fonts'));
for (const name of ['bricolage-grotesque', 'hanken-grotesk']) {
  const dir = at('node_modules/@fontsource-variable', name);
  fs.copyFileSync(path.join(dir, `files/${name}-latin-wght-normal.woff2`), at('dist/fonts', `${name}.woff2`));
  fs.copyFileSync(path.join(dir, 'LICENSE'), at('dist/fonts', `${name}-LICENSE.txt`));
}
for (const [name, file] of [['subtlex-word-frequencies', 'license'], ['wink-lexicon', 'LICENSE']]) fs.copyFileSync(at('node_modules', name, file), at('dist/data', `${name}-LICENSE.txt`));
await esbuild.build({
  entryPoints: { content: at('src/content/main.ts'), background: at('src/background/main.ts'), crunchyroll: at('src/page/crunchyroll.ts'), popup: at('src/pages/popup.ts'), welcome: at('src/pages/welcome.ts'), library: at('src/pages/library.ts') },
  outdir: at('dist'), bundle: true, format: 'iife', target: 'chrome120', loader: { '.css': 'text' }, legalComments: 'none',
});
console.log('Built dist/');
