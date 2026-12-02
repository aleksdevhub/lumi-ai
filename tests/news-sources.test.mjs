import test from 'node:test';
import assert from 'node:assert/strict';
import {
  connectedNewsSource, createNewsSourcePreferences, mergePersonalNews, normalizeNewsSource,
  normalizeNewsSources, newsSourceCatalog, newsSourceLimit,
} from '../news-sources.mjs';
import worker from '../worker/src/index.js';

test('normalizes public channel links and rejects invite links, posts, and unrelated URLs', () => {
  for (const [value, expected] of [['@LentaDnya','lentadnya'], ['https://t.me/s/Habr_com_news?x=1', 'habr_com_news'],
    ['t.me/rbc_news/', 'rbc_news'], ['My_public_channel', 'my_public_channel'],
    ['https://t.me/+PrivateInvite',''], ['https://t.me/joinchat',''], ['https://t.me/c/123',''],
    ['t.me/rbc_news/234',''], ['https://example.test/t.me/lentadnya',''], ['https://t.me@fake.test/name','']]) {
    assert.equal(normalizeNewsSource(value), expected);
  }
  assert.deepEqual(normalizeNewsSources(['@rbc_news', 't.me/rbc_news', 'bogus!']), ['rbc_news']);
  assert.equal(normalizeNewsSources(Array.from({length: 40},(_,i) => 'channel' + i)).length, newsSourceLimit);
  assert.equal(connectedNewsSource('constructor'), null);
});

test('older Telegram clients store separate lists per account and never store a guest list', async () => {
  const values = new Map(), storage = {getItem: key => values.get(key), setItem: (key,v) => values.set(key,v)};
  const userA = createNewsSourcePreferences({id: 11, storage}), userB = createNewsSourcePreferences({id: 22, storage});
  assert.equal(createNewsSourcePreferences({id: null, storage}), null);
  await userA.save(['@lentadnya']);
  await userB.save(['@rbc_news','@custom_channel']);
  assert.deepEqual(await userA.load(), ['lentadnya']);
  assert.deepEqual(await userB.load(), ['rbc_news','custom_channel']);
  await userA.save([]);
  assert.deepEqual(await userA.load(), []);
  assert.deepEqual(await userB.load(), ['rbc_news','custom_channel']);
});

test('modern Telegram uses its account-scoped cloud store, saves removals, and does not fall back silently', async () => {
  const saved = new Map();
  const cloud = {getItem: (key, cb) => cb(null, saved.get(key)), setItem: (key, value, cb) => { saved.set(key,value); cb(null,true); }};
  const local = {getItem: () => { throw Error('not used'); }, setItem: () => { throw Error('not used'); }};
  const deviceA = createNewsSourcePreferences({id:31, cloud, storage:local});
  const deviceB = createNewsSourcePreferences({id:31, cloud, storage:local});
  await deviceA.save(['bbcrussian']);
  assert.deepEqual(await deviceB.load(), ['bbcrussian']);
  await deviceB.save([]);
  assert.deepEqual(await deviceA.load(), []);
  const denied = createNewsSourcePreferences({id:31, cloud:{...cloud,setItem: (_,__,cb)=>cb(null,false)}, storage:local});
  await assert.rejects(denied.save(['bbcrussian']));
});

test('personal cards merge only received sources and are ordered and deduplicated', () => {
  const list = mergePersonalNews([
    [{title:'new',url:'https://lenta.ru/news/story?utm_source=feed',date:'2026-12-02T18:00Z'}],
    [{title:'old duplicate',url:'https://lenta.ru/news/story',date:'2026-12-02T17:00Z'},
     {title:'older',url:'https://www.bbc.com/russian/story',date:'2026-12-02T16:00Z'}],
  ]);
  assert.deepEqual(list.map(i=>i.title), ['new','older']);
});

test('publisher endpoint fetches only supported fixed editorial feeds and exposes attribution', async t => {
  const articleDate = new Date(Date.now() - 3_600_000).toUTCString();
  const oldDate = new Date(Date.now() - 8*86400000).toUTCString();
  const img = 'https://icdn.lenta.ru/images/test.jpg';
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    if (url === newsSourceCatalog.habr_com_news.feed) return new Response('Unavailable', {status:503});
    assert.equal(url,newsSourceCatalog.lentadnya.feed);
    return new Response(`<rss><channel>
      <item><title>Свежая новость</title><link>https://lenta.ru/news/fresh</link><pubDate>${articleDate}</pubDate><enclosure type="image/jpeg" url="${img}"/></item>
      <item><title>Старая новость</title><link>https://lenta.ru/news/old</link><pubDate>${oldDate}</pubDate></item>
    </channel></rss>`);
  });
  const call = source => worker.fetch(new Request('https://worker.example/news?' + new URLSearchParams({source})), {});
  const [a,b] = await Promise.all([call('lentadnya'),call('lentadnya')]);
  assert.equal(a.status,200);
  assert.equal(b.status,200);
  const result = await a.json();
  assert.equal(result.source,'lentadnya');
  assert.equal(result.items.length,1);
  assert.deepEqual(result.items[0],{title:'Свежая новость', url:'https://lenta.ru/news/fresh',
    date:articleDate,imageUrl:img,source:'lentadnya',topic:'world'});
  assert.equal(mock.mock.callCount(),1);
  assert.equal((await call('my_public_channel')).status,404);
  assert.equal(mock.mock.callCount(),1);
  assert.equal((await call('habr_com_news')).status,503);
  assert.equal(mock.mock.callCount(),2);
});
