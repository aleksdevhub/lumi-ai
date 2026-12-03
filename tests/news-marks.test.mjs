import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewsMarks, newsMarkUrl} from '../news-marks.mjs';

const online = 'https://lenta.ru/news/story/';
const marked = {url:online+'?utm_source=feed#top', title:'Новость', date:'2026-12-03T11:00:00Z', sourceName:'Лента.ру',
  topic:'world', imageUrl:'https://icdn.lenta.ru/photo.jpg'};
const sameArticle = {...marked,url:online.slice(0,-1)+'?fbclid=extra'};
const memory = (records=new Map()) => ({getItem:key=>records.get(key) ?? null,setItem:(key,value)=>records.set(key,value)});
const fakeCloud = (records=new Map()) => ({
  getKeys: cb => cb(null,[...records.keys()]),
  getItems: (keys,cb) => cb(null,Object.fromEntries(keys.map(key=>[key,records.get(key)]))),
  setItem: (key,value,cb) => {records.set(key,value);cb(null,true);},
  removeItem: (key,cb) => {records.delete(key);cb(null,true);},
});

test('same story across feeds normalizes tracking links but retains meaningful queries', () => {
  assert.equal(newsMarkUrl(marked.url),newsMarkUrl(sameArticle.url));
  assert.equal(newsMarkUrl(online+'?b=1&a=2'),newsMarkUrl(online+'?a=2&b=1&at_medium=rss'));
  assert.notEqual(newsMarkUrl(online+'?story=1'),newsMarkUrl(online+'?story=2'));
  assert.equal(newsMarkUrl('javascript:alert(1)'),'');
  assert.equal(newsMarkUrl('https://name:pass@lenta.ru/news/'),'');
});

test('local fallback is separate per Telegram account and does not create guest marks', async () => {
  const storage = memory();
  const account = id => createNewsMarks({id,storage});
  assert.equal(account(null),null);
  await account(100).set('like',marked,true);
  await account(100).set('save',marked,true);
  assert.equal((await account(100).load()).liked.has(newsMarkUrl(sameArticle.url)),true);
  assert.equal((await account(100).load()).saved.get(newsMarkUrl(sameArticle.url)).title,'Новость');
  assert.equal((await account(200).load()).liked.size,0);
  assert.equal((await account(200).load()).saved.size,0);
});

test('cloud bookmark and like persist independently; unsaving leaves the like intact', async () => {
  const records = new Map([['lumi_news_sources_v1','["lentadnya"]']]);
  const cloud = fakeCloud(records);
  const connect = () => createNewsMarks({id:42,cloud,storage:{getItem(){throw Error('must not use device fallback');}}});
  const key = newsMarkUrl(marked.url);
  await Promise.all([connect().set('like',marked,true),connect().set('save',marked,true)]);
  const state = await connect().load();
  assert.ok(state.liked.has(key));
  assert.equal(state.saved.get(key).imageUrl,marked.imageUrl);
  assert.equal(state.saved.get(key).url,marked.url);
  assert.equal(records.size,3);
  assert.equal(records.get('lumi_news_sources_v1'),'["lentadnya"]');
  await connect().set('save',sameArticle,false);
  assert.ok((await connect().load()).liked.has(key));
  assert.equal((await connect().load()).saved.size,0);
  await connect().set('like',sameArticle,false);
  assert.equal((await connect().load()).liked.size,0);
});

test('modern cloud failures are surfaced and never silently written to this device', async () => {
  const cloud = {...fakeCloud(),setItem:(key,value,cb)=>cb('denied',false)};
  const marks = createNewsMarks({id:42,cloud,storage:{setItem(){throw Error('unexpected local state');}}});
  await assert.rejects(marks.set('save',marked,true),/Telegram storage unavailable/);
  assert.equal((await marks.load()).saved.size,0);
});

test('confirmed cloud marks are readable immediately on reopen, with a separate cache per account', async () => {
  const storage = memory();
  const cloud = fakeCloud();
  const current = createNewsMarks({id:42,cloud,storage});
  assert.equal(current.cached(),null);
  await current.set('save',marked,true);
  const reopened = createNewsMarks({id:42,cloud:{...cloud,getKeys(){throw Error('offline');}},storage});
  assert.equal(reopened.cached().saved.get(newsMarkUrl(sameArticle.url)).title,'Новость');
  await assert.rejects(reopened.load(),/offline/);
  assert.equal(createNewsMarks({id:43,cloud,storage}).cached(),null);
  await current.set('save',marked,false);
  assert.equal(reopened.cached().saved.size,0);
});
