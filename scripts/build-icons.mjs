// Draws the toolbar icons. Only needed when the icon design changes.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const out = path.resolve(import.meta.dirname, '../src/static/icons');
fs.mkdirSync(out, { recursive: true });
// m′: the letter, and a small mark, like the ones in a dictionary. The small sizes are drawn bolder so they stay sharp.
const svg = (size) => {
  const bold = size <= 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%" style="display:block">
<rect x="${bold ? 0 : 3}" y="${bold ? 0 : 3}" width="${bold ? 64 : 58}" height="${bold ? 64 : 58}" rx="${bold ? 14 : 15}" fill="#ffd84a"/>
<g ${bold ? '' : 'transform="translate(32 32) scale(.84) translate(-34 -30)"'}><path fill="none" stroke="#111" stroke-width="8" d="M12 52V24M12 36c0-6 3-9 8-9s8 3 8 9v16M28 36c0-6 3-9 8-9s8 3 8 9v16"/>
<path d="M52 8h8l-4 16h-8z" fill="#111"/></g></svg>`;
};
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(`<style>body{margin:0;background:none}</style>${svg(size)}`);
  await page.screenshot({ path: path.join(out, `${size}.png`), omitBackground: true });
}
await browser.close();
