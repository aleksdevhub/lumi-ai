export const newsSourceLimit = 12;
const storageKey = 'lumi_news_sources_v1';
const reserved = new Set(['joinchat', 'share', 'addlist', 'addstickers', 'addemoji', 'addtheme',
  'setlanguage', 'proxy', 'socks', 'boost', 'contact', 'login', 'invoice']);
export const newsSourceCatalog = Object.freeze({
  lentadnya: Object.freeze({name: 'Лента дня', topic: 'world', feed: 'https://lenta.ru/rss/news'}),
  rbc_news: Object.freeze({name: 'РБК. Новости', topic: 'world', feed: 'https://rssexport.rbc.ru/rbcnews/news/30/full.rss'}),
  bbcrussian: Object.freeze({name: 'BBC News | Русская служба', topic: 'world', feed: 'https://feeds.bbci.co.uk/russian/rss.xml'}),
  habr_com_news: Object.freeze({name: 'Хабр Новости', topic: 'technology', feed: 'https://habr.com/ru/rss/news/?fl=ru'}),
});

export function normalizeNewsSource(value) {
  if (typeof value !== 'string' || value.length > 200) return '';
  let name = value.trim().toLowerCase();
  if (/^(?:https:\/\/)?(?:www\.)?t\.me\//.test(name)) {
    const link = name.match(/^(?:https:\/\/)?(?:www\.)?t\.me\/(?:s\/)?([a-z][a-z0-9_]{2,31})\/?(?:[?#][^\s]*)?$/);
    name = link?.[1] || '';
  } else {
    name = name.replace(/^@/, '');
  }
  return /^[a-z][a-z0-9_]{2,31}$/.test(name) && !reserved.has(name) ? name : '';
}

export function normalizeNewsSources(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.slice(0, 100).map(normalizeNewsSource).filter(Boolean))].slice(0, newsSourceLimit);
}

export function connectedNewsSource(name) {
  return typeof name === 'string' && Object.hasOwn(newsSourceCatalog, name) ? newsSourceCatalog[name] : null;
}

function decodeSources(value) {
  if (!value) return [];
  return normalizeNewsSources(JSON.parse(value));
}

// CloudStorage is owned by the current Telegram account and bot. On older
// clients, the on-device fallback is namespaced by Telegram user ID.
export function createNewsSourcePreferences({id, cloud, storage}) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const deviceKey = 'lumi:' + storageKey + ':' + id;
  const cloudReady = typeof cloud?.getItem === 'function' && typeof cloud?.setItem === 'function';
  const cloudCall = (invoke, validate) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('Telegram storage timeout')), 5500);
    try {
      invoke((error, result) => {
        clearTimeout(timeout);
        if (error || !validate(result)) reject(Error('Telegram storage unavailable'));
        else resolve(result);
      });
    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
  return {
    synced: cloudReady,
    async load() {
      if (!cloudReady) return decodeSources(storage.getItem(deviceKey));
      const data = await cloudCall(cb => cloud.getItem(storageKey, cb), x => typeof x === 'string' || x == null);
      return decodeSources(data);
    },
    async save(values) {
      const encoded = JSON.stringify(normalizeNewsSources(values));
      if (!cloudReady) storage.setItem(deviceKey, encoded);
      else await cloudCall(cb => cloud.setItem(storageKey, encoded, cb), x => x === true);
    },
  };
}

export function mergePersonalNews(groups, limit = 24) {
  const seen = new Set(), result = [];
  for (const item of groups.flat().sort((a,b) => Date.parse(b.date) - Date.parse(a.date))) {
    const url = new URL(item.url);
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_|fbclid$|gclid$|at_medium$|at_campaign$)/i.test(key)) url.searchParams.delete(key);
    }
    const key = url.href;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= limit) break;
  }
  return result;
}
