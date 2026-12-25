import type { Card, WordRecord } from '../shared/types.ts';
import { $, bindChoice, bindSites, el, getSettings, getWords, roundLevel, saveSettings, send } from './common.ts';
import { drawScene } from './scene.ts';

const open = (page: string) => { void chrome.tabs.create({ url: chrome.runtime.getURL(page) }); window.close(); };

async function showStatus(enabled: boolean) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ?? ''; // empty when MeanIt has no access to this site
  const builtIn = /^https?:\/\/([\w-]+\.)*(youtube|netflix|crunchyroll|hotstar|primevideo)\.com\//.test(url);
  const last = tab?.id ? await send<number | null>({ type: 'tab', tabId: tab.id }) : null;
  $('sites-row').hidden = builtIn;
  $('status').textContent = !enabled ? 'MeanIt is off. No words will be explained.'
    : last && Date.now() - last < 60_000 ? 'Reading the subtitles on this page.'
    : builtIn || $<HTMLInputElement>('sites').checked ? `No subtitles seen in this tab yet. Turn on English subtitles in the player${/crunchyroll\.com\/(.+\/)?watch\//.test(url) ? ', or reload the page if it was open before you added MeanIt' : ''}.`
    : 'MeanIt is not on for this site yet. Turn this on to use it on every video site.';
}

async function main() {
  drawScene($('scene') as HTMLCanvasElement, 0.94);
  const settings = await getSettings();
  const toggle = $<HTMLInputElement>('enabled');
  toggle.checked = settings.enabled;
  $('onoff').textContent = settings.enabled ? 'On' : 'Off';
  toggle.onchange = async () => {
    $('onoff').textContent = toggle.checked ? 'On' : 'Off';
    await saveSettings({ enabled: toggle.checked });
    await showStatus(toggle.checked);
  };
  await bindSites($<HTMLInputElement>('sites'));
  $('sites').addEventListener('change', () => setTimeout(() => showStatus(toggle.checked), 300));
  bindChoice('amount', settings.amount, (v) => void saveSettings({ amount: v as typeof settings.amount }));
  const saved = (await getWords()).filter((w) => w.status === 'saved').length;
  $('library').textContent = saved ? `My vocabulary (${saved})` : 'My vocabulary';
  $('library').onclick = () => open('library.html');
  $('check').textContent = settings.levelChecked ? `Level: ${roundLevel(settings.level)} words` : 'Check my level';
  $('check').onclick = () => open('welcome.html');
  $('guide').onclick = () => open('welcome.html?guide');
  await showStatus(settings.enabled);

  $('search').onsubmit = async (e) => {
    e.preventDefault();
    const word = $<HTMLInputElement>('query').value.trim();
    if (!word) return;
    const found = await send<{ card: Card; senses: [string, string][] } | null>({ type: 'lookup', word });
    if (!found) { $('result').replaceChildren(el('p', { className: 'dim', textContent: `“${word}” isn't in the dictionary. Check the spelling, or try one word at a time.` })); return; }
    const { card, senses } = found;
    const save = el('button', { textContent: card.saved ? 'Saved' : 'Save', disabled: card.saved });
    let saved = false, before: Promise<WordRecord | null> = Promise.resolve(null);
    save.onclick = () => {
      const on = (saved = !saved);
      save.textContent = on ? 'Undo save' : 'Save';
      before = before.then((record) => send(on ? { type: 'mark', card, status: 'saved', line: '', source: '', url: '' } : { type: 'restore', word: card.word, record }));
    };
    $('result').replaceChildren(el('div', { className: 'found' },
      el('div', { className: 'row' }, el('span', {}, el('span', { className: 'word', textContent: card.word }), ' ', el('span', { className: 'dim', textContent: card.pos })), save),
      el('p', { textContent: card.def }),
      ...senses.filter(([, d]) => d !== card.def).slice(0, 2).map(([p, d]) => el('p', { className: 'dim', textContent: p && p !== card.pos ? `${p}: ${d}` : d }))));
  };
}
void main();
