import { Engine, newTabState, type TabState } from '../engine/engine.ts';
import { shiftFor } from '../engine/level.ts';
import { DEFAULTS, type Request, type Settings, type Shard, type Status, type WordRecord } from '../shared/types.ts';

const ALL_SITES = { origins: ['*://*/*'] };
const json = async (name: string) => (await fetch(chrome.runtime.getURL(`data/${name}.json`))).json();

// ---------- What the viewer knows ----------
let settings: Settings = DEFAULTS;
const words = new Map<string, WordRecord>();
const ready = (async () => {
  const all = await chrome.storage.local.get(null);
  settings = { ...DEFAULTS, ...all.settings as Partial<Settings> };
  for (const [key, value] of Object.entries(all)) if (key.startsWith('w:')) words.set(key.slice(2), value as WordRecord);
})();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (key === 'settings') settings = { ...DEFAULTS, ...newValue as Partial<Settings> };
    else if (key.startsWith('w:')) { if (newValue) words.set(key.slice(2), newValue as WordRecord); else words.delete(key.slice(2)); }
  }
});

let engine: Promise<Engine> | undefined;
const getEngine = () => (engine ??= json('meta').then((meta) => new Engine(meta, (letter) => json(letter) as Promise<Shard>)).catch((e) => { engine = undefined; throw e; }));
const viewer = () => ({ level: settings.level, amount: settings.amount, status: (w: string): Status | undefined => words.get(w)?.status });

// ---------- Messages ----------
const tabs = new Map<number, TabState>();
let writes: Promise<unknown> = Promise.resolve(); // one at a time, so quick taps cannot overwrite each other

async function handle(message: Request, sender: chrome.runtime.MessageSender): Promise<unknown> {
  await ready;
  switch (message.type) {
    case 'line': {
      const tabId = sender.tab?.id ?? -1;
      let state = tabs.get(tabId);
      if (!state) tabs.set(tabId, (state = newTabState()));
      void chrome.storage.session.set({ [`tab:${tabId}`]: Date.now() });
      return (await getEngine()).analyse(message.text.slice(0, 600), viewer(), state);
    }
    case 'mark': {
      const job = writes.then(() => mark(message));
      writes = job.catch(() => {});
      return job;
    }
    case 'lookup': return (await getEngine()).lookup(message.word, viewer());
    case 'tab': return (await chrome.storage.session.get(`tab:${message.tabId}`))[`tab:${message.tabId}`] ?? null;
  }
}

async function mark({ card, status, line, source, url }: Extract<Request, { type: 'mark' }>) {
  const key = `w:${card.word}`;
  const before = words.get(card.word);
  let level = settings.level - (before?.shift ?? 0); // take back what the previous mark did
  const update: Record<string, unknown> = {};
  if (status) {
    const shift = shiftFor(level, card.rank, status);
    level += shift;
    const record: WordRecord = {
      status, pos: card.pos, def: card.def, rank: card.rank,
      line: line || before?.line || '', source: (line ? source : before?.source) || '', url: (line ? url : before?.url) || '',
      at: Date.now(), shift,
    };
    update[key] = record;
    words.set(card.word, record);
  } else {
    words.delete(card.word);
    await chrome.storage.local.remove(key);
  }
  if (level !== settings.level) { settings = { ...settings, level }; update.settings = settings; }
  if (Object.keys(update).length) await chrome.storage.local.set(update);
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(reply, (e) => { console.error(e); reply(undefined); });
  return true;
});
chrome.tabs.onRemoved.addListener((id) => { tabs.delete(id); void chrome.storage.session.remove(`tab:${id}`); });
chrome.tabs.onUpdated.addListener((id, info) => { if (info.url) tabs.delete(id); }); // a new video has new character names

/** Saved words get the improved meanings that come with an update. */
async function refreshMeanings() {
  await ready;
  const update: Record<string, WordRecord> = {};
  for (const [word, record] of words) {
    const def = await (await getEngine()).meaning(word, record.pos);
    if (def && def !== record.def) update[`w:${word}`] = { ...record, def };
  }
  await chrome.storage.local.set(update);
}

// ---------- Other video sites, only if the viewer allows it ----------
async function syncSites() {
  const allowed = await chrome.permissions.contains(ALL_SITES);
  const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: ['all-sites'] })).length > 0;
  if (allowed && !registered) {
    await chrome.scripting.registerContentScripts([{
      id: 'all-sites', matches: ALL_SITES.origins, js: ['content.js'], allFrames: true, runAt: 'document_idle',
      excludeMatches: chrome.runtime.getManifest().content_scripts![0].matches!,
    }]);
  } else if (!allowed && registered) await chrome.scripting.unregisterContentScripts({ ids: ['all-sites'] });
}
/** Starts MeanIt in tabs that were already open, so nobody has to reload. */
async function injectOpenTabs() {
  for (const tab of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })) {
    if (tab.id && !tab.discarded) chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['content.js'] }).catch(() => {});
  }
}
let syncing: Promise<unknown> = Promise.resolve();
const sync = (inject: boolean) => { syncing = syncing.then(syncSites).then(() => (inject ? injectOpenTabs() : undefined)).catch(console.error); };
chrome.permissions.onAdded.addListener(() => sync(true));
chrome.permissions.onRemoved.addListener(() => sync(false));
chrome.runtime.onStartup.addListener(() => sync(false));
chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
  sync(true);
  if (reason === 'update') void refreshMeanings();
  if (reason === 'install') void chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
  // 1.3 replaced the words on the card's buttons with symbols, so show once what they mean.
  if (reason === 'update' && /^1\.[0-2]\./.test(previousVersion ?? '')) void chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html?guide') });
});
