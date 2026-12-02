import test from 'node:test';
import assert from 'node:assert/strict';
import {newsImageUrl, rssImageUrl} from '../news-media.mjs';
import worker from '../worker/src/index.js';

const bbcImage = 'https://ichef.bbci.co.uk/ace/standard/240/article.jpg';
const guardianBase = 'https://i.guim.co.uk/img/media/example.jpg';
const lentaImage = 'https://icdn.lenta.ru/images/example.jpg';
const interfaxImage = 'https://www.interfax.ru/ftproot/textphotos/example.jpg';

test('extracts BBC thumbnails and both Russian publisher enclosures', () => {
  assert.equal(rssImageUrl(`<media:thumbnail width="240" url="${bbcImage}" />`), bbcImage);
  assert.equal(rssImageUrl(`<enclosure url='${lentaImage}' type='image/jpeg' />`), lentaImage);
  assert.equal(rssImageUrl(`<enclosure type="image/jpeg" url="${interfaxImage}" />`), interfaxImage);
});

test('picks a digest-sized Guardian variant and decodes escaped query params', () => {
  const item = [140, 460, 700].map(width =>
    `<media:content width="${width}" url="${guardianBase}?width=${width}&amp;quality=85&#38;s=example"/>`).join('');
  assert.equal(rssImageUrl(item), `${guardianBase}?width=460&quality=85&s=example`);
});

test('omits unsupported sources and non-image media; falls back to a later valid image', () => {
  const invalid = [
    '<media:thumbnail url="https://example.com/unknown.jpg" />',
    `<enclosure url="${bbcImage}" type="audio/mpeg" />`,
    `<media:content url="${bbcImage}" medium="video" />`,
    `<!-- <media:thumbnail url="${bbcImage}" /> -->`,
    `<![CDATA[<media:thumbnail url="${bbcImage}" />]]>`,
  ].join('');
  assert.equal(rssImageUrl(invalid), '');
  assert.equal(rssImageUrl(invalid + `<media:thumbnail url="${bbcImage}" />`), bbcImage);
  for (const value of [undefined, 'http://www.interfax.ru/image.jpg', 'https://www.interfax.ru:444/image.jpg',
    'https://other.invalid/?https://www.interfax.ru/image.jpg', 'https://user@ichef.bbci.co.uk/img.jpg']) {
    assert.equal(newsImageUrl(value), '');
  }
});

test('serves covers in categorized and legacy /news responses without extra article requests', async t => {
  const stamp = new Date(Date.now() - 3_600_000).toUTCString();
  const entry = (title, url, media = '', category = '') =>
    `<item><title>${title}</title><link>${url}</link><pubDate>${stamp}</pubDate><category>${category}</category>${media}</item>`;
  const mock = t.mock.method(globalThis, 'fetch', async url => {
    const source = new URL(url);
    const markup = source.hostname === 'feeds.bbci.co.uk'
      ? entry('BBC article', 'https://www.bbc.co.uk/news/example', `<media:thumbnail url="${bbcImage}"/>`)
      : source.hostname === 'www.theguardian.com'
      ? entry('Guardian article', 'https://www.theguardian.com/news/example', `<media:content url="${guardianBase}" width="460"/>`)
      : source.hostname === 'lenta.ru'
      ? entry('Lenta article', 'https://lenta.ru/news/example', '', 'Мир')
      : '';
    assert.match(source.pathname, /rss/);
    return new Response(`<rss><channel>${markup}</channel></rss>`);
  });
  const call = async query => {
    const res = await worker.fetch(new Request('https://worker.example/news' + query), {});
    assert.equal(res.status, 200);
    return res.json();
  };
  const technology = await call('?category=technology');
  assert.equal(technology.category, 'technology');
  assert.deepEqual(technology.items.map(i => [i.topic, i.imageUrl]), [
    ['technology', guardianBase], ['technology', bbcImage],
  ]);
  const legacy = await call('');
  const byTitle = Object.fromEntries(legacy.items.map(i => [i.title, i]));
  assert.equal(byTitle['BBC article'].imageUrl, bbcImage);
  assert.equal(byTitle['Guardian article'].imageUrl, guardianBase);
  assert.equal(Object.hasOwn(byTitle['Lenta article'], 'imageUrl'), false);
  assert.equal(mock.mock.callCount(), 6);
});
