import test from 'node:test';
import assert from 'node:assert/strict';
import {lookup, readPage} from '../worker/src/live.js';

const habr = 'https://habr.com/ru/articles/123456/';
const rbc = 'https://www.rbc.ru/rbcfreenews/abcdef012345';
const old = 'https://www.bbc.com/russian/articles/cxy987';
const title = 'Электробусы начнут испытания в Казани';
const row = (url, details = {}) => ({
  url, title, date: new Date().toISOString(),
  snippet: 'Пилотные испытания электробусов в Казани начнутся весной, сообщает издание.', ...details,
});

test('public knowledge: topic matches the headlines, rejects stale and out-of-scope sources, and supports exact article fallback', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async address => {
    const url = String(address);
    calls.push(url);
    if (url.endsWith('/news-context/latest.json')) {
      return Response.json([
        row(habr),
        row(rbc, {title:'Весной испытания автобусов начнутся в Самаре'}),
        row(old, {date: new Date(Date.now() - 9 * 86400000).toISOString()}),
        row('https://unrelated.example/russian/articles/cxy987'),
        row('https://www.bbc.com/russian/articles/cxy988?query=foreign'),
        row('https://www.bbc.com/russian/articles/cxy989', {date: new Date(Date.now() + 2 * 86400000).toISOString()}),
      ]);
    }
    return new Response('', {status: 503});
  });
  const results = await lookup('news', 'электробусы Казани');
  assert.deepEqual(results.map(item => item.url), [habr]);
  assert.match(results[0].snippet, /начнутся весной/);

  const omitted = await lookup('news', 'керамика Владивостока');
  assert.deepEqual(omitted, []);
  const article = await readPage(habr + '?utm_source=test');
  assert.equal(article.url, habr);
  assert.equal(article.title, title);
  assert.equal(article.reader, 'snapshot');
  assert.equal(article.snapshotExcerpt, true);
  assert.equal(calls.filter(url => url.endsWith('/news-context/latest.json')).length, 1);
  assert.deepEqual(await lookup('news', 'как и что'), []);
});
