import {newsImageUrl} from './news-media.mjs';

const prefix = 'lumi_news_mark_v1_';
const keyPattern = /^lumi_news_mark_v1_[ls]_[a-f0-9]{32}$/;
const acceptedTopics = ['world', 'technology', 'sport', 'culture'];
const recognized = ['like', 'save'];
const maximumMarks = 750;

function publicUrl(input) {
  if (typeof input !== 'string' || input.length > 2200) return null;
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch { return null; }
}

export function newsMarkUrl(input) {
  const url = publicUrl(input);
  if (!url) return '';
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(?:utm_|fbclid$|gclid$|at_medium$|at_campaign$)/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/$/, '') || '/';
  return url.href;
}

function savedArticle(item) {
  const url = publicUrl(item?.url);
  if (!url || typeof item.title !== 'string' || !item.title.trim() || !Number.isFinite(Date.parse(item.date))) return null;
  const title = Array.from(item.title.trim()).slice(0,240).join('');
  const sourceName = typeof item.sourceName === 'string' ? Array.from(item.sourceName.trim()).slice(0,65).join('') : '';
  const image = typeof item.imageUrl === 'string' && item.imageUrl.length <= 640 ? newsImageUrl(item.imageUrl) : '';
  return {url:url.href, title, sourceName, date:new Date(item.date).toISOString(),
    topic:acceptedTopics.includes(item.topic) ? item.topic : 'world', ...(image && {imageUrl:image})};
}

async function entryKey(kind, url) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)));
  return prefix + (kind === 'like' ? 'l_' : 's_') + Array.from(digest.subarray(0,16), b => b.toString(16).padStart(2,'0')).join('');
}

function decodeEntries(records) {
  const liked = new Set(), saved = new Map();
  for (const [key, value] of Object.entries(records)) {
    if (!keyPattern.test(key) || typeof value !== 'string' || value.length > 4096) continue;
    try {
      const row = JSON.parse(value);
      if (key.startsWith(prefix+'l_')) {
        const url = newsMarkUrl(row);
        if (url) liked.add(url);
      } else {
        const item = savedArticle(row?.item);
        if (item && Number.isFinite(row.savedAt)) saved.set(newsMarkUrl(item.url), {...item, savedAt:row.savedAt});
      }
    } catch { /* An individual corrupted entry must not hide the rest. */ }
  }
  return {liked,saved};
}

export function pendingBookmark(item) {
  const snapshot = savedArticle(item);
  return snapshot ? {...snapshot,savedAt:Date.now()} : null;
}

export function createNewsMarks({id, cloud, storage}) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const deviceKey = 'lumi:news-marks:' + id;
  const cloudReady = ['getKeys','getItems','setItem','removeItem'].every(name => typeof cloud?.[name] === 'function');
  const cacheKey = deviceKey + ':cloud-cache';
  const readRecords = (key) => {
    const raw = storage.getItem(key);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  };
  const writeCache = (records) => {
    try { storage.setItem(cacheKey,JSON.stringify(records)); } catch {}
  };
  const call = (method, args, isValid) => new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(Error('Telegram storage timeout')), 5500);
    try {
      cloud[method](...args, (error,result) => {
        clearTimeout(timer);
        if (error || !isValid(result)) reject(Error('Telegram storage unavailable'));
        else resolve(result);
      });
    } catch (error) {
      clearTimeout(timer);
      reject(error);
    }
  });
  return {
    synced: cloudReady,
    cached() {
      try {
        const records = readRecords(cloudReady ? cacheKey : deviceKey);
        return records ? decodeEntries(records) : null;
      } catch {
        return null;
      }
    },
    async load() {
      if (!cloudReady) return decodeEntries(readRecords(deviceKey) || {});
      const keys = (await call('getKeys', [], Array.isArray)).filter(key => keyPattern.test(key)).slice(0,1024);
      const data = Object.create(null);
      for (let i=0; i<keys.length; i+=80) {
        const group = keys.slice(i,i+80);
        const values = await call('getItems',[group], result => result && typeof result === 'object' && !Array.isArray(result));
        for (const key of group) if (Object.hasOwn(values,key)) data[key] = values[key];
      }
      writeCache(data);
      return decodeEntries(data);
    },
    async set(kind, item, enabled) {
      const url = newsMarkUrl(item?.url);
      if (!recognized.includes(kind) || !url) throw Error('Некорректная ссылка на новость');
      const key = await entryKey(kind,url);
      const saved = kind === 'save' && enabled ? savedArticle(item) : null;
      if (kind === 'save' && enabled && !saved) throw Error('Не удалось сохранить карточку');
      const value = !enabled ? null : JSON.stringify(saved ? {item:saved,savedAt:Date.now()} : url);
      if (value?.length > 4096) throw Error('Карточка слишком большая');
      if (cloudReady) {
        if (enabled) await call('setItem',[key,value], success=>success===true);
        else await call('removeItem',[key], success=>success===true);
        try {
          const cache = readRecords(cacheKey) || {};
          if (enabled) cache[key] = value;
          else delete cache[key];
          writeCache(cache);
        } catch { /* Remote save succeeded even if this session cannot write a cache. */ }
      } else {
        const data = readRecords(deviceKey) || {};
        if (enabled) data[key] = value;
        else delete data[key];
        storage.setItem(deviceKey, JSON.stringify(data));
      }
      return decodeEntries(value ? {[key]:value} : {});
    },
  };
}

export const newsMarkLimit = maximumMarks;
