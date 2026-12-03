import test from 'node:test';
import assert from 'node:assert/strict';
import {readPage} from '../worker/src/live.js';

test('when publisher and proxy are unavailable, uses only the exact snapshot match', async t => {
  const url = 'https://lenta.ru/news/2000/01/01/mock-story/';
  const date = new Date().toISOString();
  const body = 'В коротком фрагменте уточнили, что решение приняли на заседании в понедельник.';
  t.mock.method(globalThis, 'fetch', async address => {
    if (address === 'https://raw.githubusercontent.com/aleksdevhub/lumi-ai/news-context/latest.json') {
      return Response.json([
        {url:url+'different/',title:'Другая новость',snippet:'Совершенно другой текст, который не имеет отношения к выбранной новости.',date},
        {url,title:'Точная новость',snippet:body,date},
      ]);
    }
    return new Response('', {status:403});
  });
  const result = await readPage(url);
  assert.equal(result.reader,'snapshot');
  assert.equal(result.url,url);
  assert.equal(result.snippet,body);
  assert.equal(result.snapshotExcerpt,true);
  assert.equal(await readPage(url.replace('mock-story','not-present')),null);
});

test('accepts a bounded same-article excerpt from the mini app, not an unrelated passage', async t => {
  const url = 'https://lenta.ru/news/2000/01/01/mock-client/';
  const supplied = {url,title:'Точный заголовок',date:new Date().toISOString(),
    snippet:'Контекст, найденный в свежей копии ленты, передан из мини-приложения.'};
  t.mock.method(globalThis, 'fetch', async () => new Response('', {status:403}));
  const context = await readPage(url, null, supplied);
  assert.equal(context.reader,'client-context');
  assert.equal(context.snippet,supplied.snippet);
  assert.equal(await readPage(url.replace('mock-client','different'), null, supplied),null);
});
