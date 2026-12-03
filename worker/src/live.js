import {rssImageUrl} from '../../news-media.mjs';
import {connectedNewsSource} from '../../news-sources.mjs';
import {newsContextSeed} from './news-context-seed.js';

const agent = 'LumiAssistant/1.0 (+https://github.com/aleksdevhub/lumi-ai)';

async function read(url, format, timeout = 7000) {
  const res = await fetch(url, {headers:{'User-Agent':agent}, signal:AbortSignal.timeout(timeout)});
  if (!res.ok) throw Error('Source unavailable');
  return format === 'json' ? res.json() : res.text();
}

function plain(xml) {
  const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  return xml.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,key)=>{
      if (key[0]!=='#') return entities[key] || ' ';
      const code=key[1]==='x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return code>0 && code<=0x10ffff ? String.fromCodePoint(code) : ' ';
    }).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
}

function rss(xml, withImages = false) {
  const rows=[];
  for(const [,item] of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const field = tag => plain(item.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>','i'))?.[1] || '');
    const title=field('title').slice(0,200),url=field('link');
    if(!title || !/^https:\/\/[^\s]+$/i.test(url) || url.length>2200) continue;
    const imageUrl = withImages ? rssImageUrl(item) : '';
    rows.push({title,url,snippet:field('description').slice(0,450),date:field('pubDate'),category:field('category'), ...(imageUrl && {imageUrl})});
  }
  return rows;
}

async function webSearch(query) {
  const url = new URL('https://www.bing.com/search');
  url.search = new URLSearchParams({q:query,format:'rss',setlang:'ru'});
  let results=[];
  try { results=rss(await read(url,'rss')).slice(0,4); } catch {}
  if (!results.length) {
    const wiki=new URL('https://ru.wikipedia.org/w/api.php');
    wiki.search=new URLSearchParams({action:'query',list:'search',srsearch:query,srlimit:'4',format:'json'});
    const found=(await read(wiki,'json')).query?.search || [];
    results=found.map(item=>({title:item.title,url:'https://ru.wikipedia.org/?curid='+item.pageid,snippet:plain(item.snippet)}));
  }
  // A search index date is not a publication date.
  return results.map(({title,url,snippet})=>({title,url,snippet}));
}

const newsCache = new Map();
async function recentFeed(url, timeout, withImages = false) {
  try {
    return rss(await read(url, 'rss', timeout), withImages).filter(item => {
      const age = Date.now() - Date.parse(item.date);
      return age >= -3600000 && age < 7 * 86400000;
    });
  } catch { return []; }
}

let worldNewsCache;
function noDuplicateHeadlines(rows, limit) {
  const picked = [];
  const urls = new Set();
  const titles = new Set();
  for (const item of rows) {
    let address;
    try { address = new URL(item.url); } catch { continue; }
    address.hash = '';
    for (const key of [...address.searchParams.keys()]) {
      if (/^(?:utm_|fbclid$|gclid$)/i.test(key)) address.searchParams.delete(key);
    }
    const url = address.href;
    const title = item.title.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (urls.has(url) || titles.has(title)) continue;
    urls.add(url);
    titles.add(title);
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
}

export async function worldNews(timeZone) {
  if (!worldNewsCache || Date.now() - worldNewsCache.at > 300000) {
    const sources = await Promise.all([
      recentFeed('https://www.interfax.ru/rss.asp', 3500, true).then(items => items.filter(item => item.url.includes('/world/'))),
      recentFeed('https://lenta.ru/rss/news', 3500, true).then(items => items.filter(item => /мир|международ/i.test(item.category))),
      recentFeed('https://feeds.bbci.co.uk/news/world/rss.xml', 3500, true),
      recentFeed('https://www.theguardian.com/world/rss', 3500, true),
    ]);
    if (sources.some(items => items.length)) worldNewsCache = {sources, at: Date.now()};
  }
  const sources = worldNewsCache?.sources || [];
  let formatter;
  try { formatter = new Intl.DateTimeFormat('sv-SE', {timeZone}); }
  catch { formatter = new Intl.DateTimeFormat('sv-SE', {timeZone: 'UTC'}); }
  const today = formatter.format();
  const items = noDuplicateHeadlines(sources.flat().sort((a,b) => Date.parse(b.date) - Date.parse(a.date)), 6)
    .map(item => ({...item, isToday: formatter.format(new Date(item.date)) === today}));
  return {items};
}

const digestFeeds = {
  technology: ['https://www.theguardian.com/technology/rss', 'https://feeds.bbci.co.uk/news/technology/rss.xml'],
  sport: ['https://www.theguardian.com/sport/rss', 'https://feeds.bbci.co.uk/sport/rss.xml'],
  culture: ['https://www.theguardian.com/culture/rss', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml'],
};
const digestCache = new Map();
async function digestTopic(category, timeZone) {
  if (category === 'world') {
    const {items} = await worldNews(timeZone);
    return items.map(item => ({...item, topic: 'world'}));
  }
  const cached = digestCache.get(category);
  if (cached && Date.now() - cached.at < 300000) return cached.items;
  const sources = await Promise.all(digestFeeds[category].map(url => recentFeed(url, 3500, true)));
  const items = noDuplicateHeadlines(sources.flat().sort((a,b) => Date.parse(b.date) - Date.parse(a.date)), 6)
    .map(item => ({...item, topic: category}));
  if (items.length) digestCache.set(category, {at: Date.now(), items});
  return items;
}

export async function digestNews(category, timeZone) {
  if (category === 'world' || Object.hasOwn(digestFeeds, category)) return digestTopic(category, timeZone);
  const groups = await Promise.all(['world', ...Object.keys(digestFeeds)].map(topic => digestTopic(topic, timeZone)));
  return noDuplicateHeadlines(groups.flat().sort((a,b) => Date.parse(b.date) - Date.parse(a.date)), 16);
}

const publisherNewsCache = new Map(), publisherNewsRequests = new Map();
export async function publisherNews(source) {
  const publisher = connectedNewsSource(source);
  if (!publisher) return null;
  const cached = publisherNewsCache.get(source);
  if (cached && Date.now() - cached.at < 300000) return cached.items;
  if (publisherNewsRequests.has(source)) return publisherNewsRequests.get(source);
  const request = read(publisher.feed, 'rss', 4500)
    .then(xml => {
      if (!/<rss(?:\s|>)/i.test(xml)) throw Error('Invalid publisher feed');
      const now = Date.now();
      const recent = rss(xml, true).filter(item => {
        const age = now - Date.parse(item.date);
        return age >= -3600000 && age < 7 * 86400000;
      });
      const items = noDuplicateHeadlines(recent.sort((a,b) => Date.parse(b.date) - Date.parse(a.date)), 12)
        .map(({title,url,date,imageUrl}) => ({title,url,date,imageUrl,source,topic:publisher.topic}));
      publisherNewsCache.set(source, {at: now, items});
      return items;
    })
    .finally(() => publisherNewsRequests.delete(source));
  publisherNewsRequests.set(source, request);
  return request;
}

async function news(query) {
  const key=query.toLowerCase().trim();
  const cached=newsCache.get(key);
  if(cached && Date.now()-cached.at<300000) return cached.rows;
  const google=new URL(key?'https://news.google.com/rss/search':'https://news.google.com/rss');
  google.search=new URLSearchParams({hl:'ru',gl:'RU',ceid:'RU:ru',...(key && {q:key+' when:7d'})});
  const feed = recentFeed;
  const [searchResults, ...feeds] = await Promise.all([google,'https://www.interfax.ru/rss.asp','https://feeds.bbci.co.uk/russian/rss.xml','https://lenta.ru/rss/news'].map(url => feed(url,3500)));
  const tokens=key.split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>=3 && !['про','для','что','или','как'].includes(w)).map(w=>w.slice(0,5));
  const matching = feeds.flat().filter(item=>!key || tokens.length && tokens.every(t=>(item.title+' '+item.snippet).toLowerCase().includes(t)));
  let picked = noDuplicateHeadlines([...matching, ...searchResults].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)), 6);
  if (key && picked.length < 6) {
    // Limit this dataset to topical requests; it is not the worldwide headlines feed.
    const extra = await relevantSnapshotItems(key);
    picked = noDuplicateHeadlines([...picked, ...extra], 6);
  }
  if(picked.length) {
    if(newsCache.size>=64) newsCache.delete(newsCache.keys().next().value);
    newsCache.set(key,{rows:picked,at:Date.now()});
  }
  return picked;
}

async function weather(city, coords) {
  let place = coords;
  if (city) {
    const locator = new URL('https://geocoding-api.open-meteo.com/v1/search');
    const find = async name => {
      locator.search = new URLSearchParams({name, count: '1', language: 'ru'});
      return (await read(locator, 'json')).results?.[0];
    };
    const mapped = {москве: 'Москва', казани: 'Казань', петербурге: 'Санкт-Петербург', 'санкт-петербурге': 'Санкт-Петербург', сочи: 'Сочи'};
    const normalized = mapped[city.toLowerCase()] || city;
    place = await find(normalized);
    if (!place && /(?:е|и|у)$/iu.test(normalized)) place = await find(normalized.slice(0, -1));
  }
  if (!place) return [];
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({latitude:place.latitude,longitude:place.longitude,timezone:'auto',forecast_days:'7',
    current:'temperature_2m,apparent_temperature,weather_code,wind_speed_10m',
    daily:'temperature_2m_min,temperature_2m_max,precipitation_probability_max,weather_code'});
  const data=await read(url,'json');
  if(!Number.isFinite(data.current?.temperature_2m) || !Array.isArray(data.daily?.time)) return [];
  const location=[...new Set([place.name,place.admin1,place.country].filter(Boolean))].join(', ') || 'Твоё местоположение';
  return [{title:'Open-Meteo · '+location,url:url.href,location,timezone:data.timezone,
    current:data.current,units:data.current_units,daily:data.daily,dailyUnits:data.daily_units}];
}

const articlePublishers = new Map([
  ['lenta.ru', [/^\/(?:news|articles)\//, ['https://lenta.ru/rss/news']]],
  ['www.interfax.ru', [/^\/[a-z-]+\/\d+\/?$/i, ['https://www.interfax.ru/rss.asp']]],
  ['www.bbc.com', [/^\/(?:news|sport|russian)\//, ['https://feeds.bbci.co.uk/russian/rss.xml', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'https://feeds.bbci.co.uk/news/technology/rss.xml', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', 'https://feeds.bbci.co.uk/sport/rss.xml']]],
  ['www.bbc.co.uk', [/^\/(?:news|sport|russian)\//, ['https://feeds.bbci.co.uk/news/world/rss.xml', 'https://feeds.bbci.co.uk/news/technology/rss.xml', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', 'https://feeds.bbci.co.uk/sport/rss.xml']]],
  ['www.theguardian.com', [/^\/[a-z-]+\/\d{4}\//, ['https://www.theguardian.com/world/rss', ...Object.values(digestFeeds).flat().filter(feed => feed.startsWith('https://www.theguardian.com/'))]]],
  ['www.rbc.ru', [/^\/(?:[a-z_]+\/\d{2}\/\d{2}\/\d{4}|rbcfreenews)\//i, [connectedNewsSource('rbc_news').feed]]],
  ['habr.com', [/^\/(?:ru|en)\/(?:news|articles)\/\d+/i, [connectedNewsSource('habr_com_news').feed]]],
]);

async function readBoundedBody(response, limit) {
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let raw = '', received = 0;
  try {
    while (received < limit) {
      const {value, done} = await reader.read();
      if (done) return raw + decoder.decode();
      const chunk = value.subarray(0, limit - received);
      received += chunk.length;
      raw += decoder.decode(chunk, {stream: true});
    }
    return raw + decoder.decode();
  } finally { await reader.cancel(); }
}

function sameArticle(left, right) {
  try {
    const a = new URL(left), b = new URL(right);
    return a.protocol === 'https:' && a.origin === b.origin &&
      a.pathname.replace(/\/$/, '') === b.pathname.replace(/\/$/, '');
  } catch { return false; }
}

function articleData(html, url) {
  for (const [, json] of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(json);
      const entries = Array.isArray(parsed) ? parsed : [parsed, ...(Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [])];
      for (const entry of entries) {
        const types = [entry?.['@type']].flat();
        if (!types.some(type => /^(?:Article|NewsArticle|ReportageNewsArticle|BlogPosting|AnalysisNewsArticle|LiveBlogPosting)$/.test(type))) continue;
        const id = typeof entry.url === 'string' ? entry.url : entry.mainEntityOfPage?.['@id'];
        if (typeof id === 'string' && !sameArticle(id, url)) continue;
        const title = typeof entry.headline === 'string' ? plain(entry.headline).slice(0, 200) : '';
        const value = typeof entry.articleBody === 'string' ? entry.articleBody : entry.text;
        const snippet = typeof value === 'string' ? plain(value).slice(0, 10000) : '';
        if (title && snippet.length >= 80) return {title, url, snippet};
      }
    } catch { /* Ignore malformed structured data. */ }
  }
  return null;
}

function lentaMobileData(html, url) {
  const title = plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').slice(0, 200);
  const body = html.match(/<div\b[^>]*class=["'][^"']*\bb-topic__body\b[^"']*["'][^>]*>([\s\S]*?)<div\b[^>]*class=["'][^"']*\bb-topic__footer\b/i)?.[1] || '';
  const snippet = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(match => plain(match[1])).filter(Boolean).join('\n').slice(0,10000);
  return title && snippet.length >= 80 ? {title, url, snippet, reader: 'publisher-mobile'} : null;
}

async function fromPublisher(url, mobile = false) {
  try {
    const address = mobile ? url.href.replace(/\/?$/, '/amp/') : url.href;
    const response = await fetch(address, {headers: {'User-Agent': agent, Accept: 'text/html'}, signal: AbortSignal.timeout(5500), redirect: 'error'});
    if (!response.ok || !response.body || !response.headers.get('Content-Type')?.toLowerCase().includes('text/html')) return null;
    const html = await readBoundedBody(response, 524288);
    if (mobile) return lentaMobileData(html, url.href);
    const article = articleData(html, url.href);
    return article ? {...article, reader: 'publisher'} : null;
  } catch { return null; }
}

function feedArticle(item, url) {
  if (!item) return null;
  const snippet = typeof item.snippet === 'string' && item.snippet.length >= 25 ? item.snippet : '';
  return {title: item.title, url: url.href, snippet, date: item.date,
    ...(snippet ? {rssExcerpt: true, reader: 'rss'} : {headlineOnly: true, reader: 'headline'})};
}

async function fromPublisherFeed(url, feeds) {
  const lists = await Promise.all(feeds.map(feed => recentFeed(feed, 3500)));
  const matches = lists.flat().filter(row => sameArticle(row.url, url.href));
  return feedArticle(matches.find(row => row.snippet.length >= 25) || matches[0], url);
}

const contextSnapshotUrl = 'https://raw.githubusercontent.com/aleksdevhub/lumi-ai/news-context/latest.json';
let snapshotCache = {at: 0, items: []};
let snapshotRequest;
const snapshotArticles = new Map([
  ['https://lenta.ru', /^\/news\/\d{4}\/\d{2}\/\d{2}\/[a-z0-9-]+\/?$/],
  ['https://www.rbc.ru', /^\/(?:[a-z_]+\/\d{2}\/\d{2}\/\d{4}|rbcfreenews)\/[a-f0-9]+\/?$/],
  ['https://www.bbc.com', /^\/russian\/(?:articles\/[a-z0-9]+|(?:news|features)-\d+)\/?$/],
  ['https://habr.com', /^\/ru\/(?:news|articles)\/\d+\/?$/],
]);

function snapshotAddress(address) {
  try {
    if (typeof address !== 'string' || address.length > 400) return null;
    const url = new URL(address);
    if (url.username || url.password || url.search || url.hash ||
        !snapshotArticles.get(url.origin)?.test(url.pathname)) return null;
    return url;
  } catch { return null; }
}

function snapshotRow(row) {
  const url = snapshotAddress(row?.url);
  const age = Date.now() - Date.parse(row?.date);
  if (!url || !(age >= -3600000 && age < 7 * 86400000) ||
      typeof row.title !== 'string' || typeof row.snippet !== 'string') return null;
  const title = plain(row.title).slice(0,200);
  const snippet = plain(row.snippet).slice(0,235).split(/\s+/).slice(0,22).join(' ');
  return title ? {title, url: url.href, date: row.date, snippet} : null;
}

function knownSnapshotItem(rows, url) {
  const match = rows.map(snapshotRow).find(row => row && sameArticle(row.url, url.href));
  return match && match.snippet.length >= 25 ?
    {...match, url: url.href, snapshotExcerpt: true, reader: 'snapshot'} : null;
}

async function currentSnapshot() {
  if (Date.now() - snapshotCache.at > 120000) {
    snapshotRequest ||= (async () => {
      try {
        const response = await fetch(contextSnapshotUrl, {headers: {Accept:'application/json'}, redirect:'error', signal: AbortSignal.timeout(2500)});
        if (!response.ok || !response.body) return;
        const decoded = JSON.parse(await readBoundedBody(response, 524288));
        if (Array.isArray(decoded)) snapshotCache.items = decoded.slice(0,240);
      } catch {
        // Keep the last snapshot on a transient error.
      } finally {
        snapshotCache.at = Date.now();
        snapshotRequest = null;
      }
    })();
    await snapshotRequest;
  }
  return snapshotCache.items;
}

const genericTerms = new Set(['где','как','какие','какая','какой','какую','что','про','для','или','есть',
  'найди','найти','новости','сейчас','сегодня','расскажи','покажи','последние','свежие','свежих','интернете',
  'когда','будет','этот','этой','этом','неделя','неделе','неделю','тема','теме']);
function snapshotTokens(value) {
  return value.toLowerCase().replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu) || [];
}

async function relevantSnapshotItems(query) {
  const terms = [...new Set(snapshotTokens(query).filter(t => t.length >= 3 && !genericTerms.has(t)))].slice(0,8);
  if (!terms.length) return [];
  const matches = term => candidate => term === candidate ||
    (term.length >= 6 && candidate.length >= 6 && term.slice(0,5) === candidate.slice(0,5));
  return (await currentSnapshot()).map(snapshotRow).filter(row => {
    if (!row) return false;
    const title = snapshotTokens(row.title);
    const all = [...title, ...snapshotTokens(row.snippet)];
    return terms.some(term => title.some(matches(term))) && terms.every(term => all.some(matches(term)));
  }).sort((a,b) => Date.parse(b.date) - Date.parse(a.date)).slice(0,6);
}

async function fromNewsSnapshot(url) {
  const seed = knownSnapshotItem(newsContextSeed, url);
  return seed || knownSnapshotItem(await currentSnapshot(), url);
}

export function archivedNewsContext(address) {
  const url = snapshotAddress(address);
  return url ? fromNewsSnapshot(url) : null;
}

async function proxyPage(url) {
  try {
    const res = await fetch('https://r.jina.ai/' + url.href, {
      headers: {Accept: 'text/plain'}, signal: AbortSignal.timeout(9000), redirect: 'error',
    });
    if (!res.ok || !res.body) return null;
    const raw = await readBoundedBody(res, 60000);
    const start = raw.indexOf('Markdown Content:');
    if (start < 0 || /Warning: Target URL returned error|checking your browser|verify you are human/i.test(raw.slice(0,1500))) return null;
    const snippet = raw.slice(start+17).trim().slice(0,10000);
    if (snippet.length < 40) return null;
    return {title: (raw.match(/^Title:\s*(.+)$/m)?.[1] || url.hostname).slice(0,160), url: url.href, snippet, reader: 'proxy'};
  } catch { return null; }
}

export async function readPage(address, feedItem = null, clientContext = null) {
  let url;
  try { url = new URL(address); } catch { return null; }
  const host = url.hostname;
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      address.length > 1800 || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ||
      /\.(localhost|local|internal|test|invalid|lan|home|onion)$/i.test(host) ||
      [...url.searchParams.keys()].some(k => /token|key|auth|sign|session|code|pass|secret/i.test(k))) return null;
  url.hash = '';
  const publisher = articlePublishers.get(host);
  if (!publisher || !publisher[0].test(url.pathname)) return proxyPage(url);

  // Try the publisher before an external reader. Direct requests never follow redirects
  // or forward arbitrary query parameters to recognized publishers.
  const canonical = new URL(url.origin + url.pathname);
  const article = await fromPublisher(canonical);
  if (article) return article;
  if (host === 'lenta.ru' && typeof clientContext?.title === 'string') {
    const supplied = knownSnapshotItem([clientContext], canonical);
    if (supplied) return {...supplied, reader: 'client-context'};
  }
  const [viaMobile, viaProxy, viaFeed, viaSnapshot] = await Promise.all([
    host === 'lenta.ru' ? fromPublisher(canonical, true) : null,
    proxyPage(canonical),
    feedItem && sameArticle(feedItem.url, canonical.href) ? feedArticle(feedItem, canonical) : fromPublisherFeed(canonical, publisher[1]),
    snapshotAddress(canonical.href) ? fromNewsSnapshot(canonical) : null,
  ]);
  return viaMobile || viaProxy || viaSnapshot || viaFeed;
}

export async function lookup(kind,query) {
  try {
    if (kind === 'weather' && query && typeof query === 'object') return await weather(query.city, query.coords);
    if(typeof query!=='string') return [];
    query=query.trim().slice(0,200);
    if(kind==='news') return await news(query);
    if(kind==='search' && query) return await webSearch(query);
  } catch { /* A missing feed must not turn into a model-generated live result. */ }
  return [];
}
