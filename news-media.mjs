// The feed's image URLs become browser requests. Restrict them to the
// publisher/CDN hosts used by the curated digest, not arbitrary RSS URLs.
const newsImageHosts = new Set([
  'ichef.bbci.co.uk',
  'i.guim.co.uk',
  'icdn.lenta.ru',
  's0.rbk.ru',
  'www.interfax.ru',
]);

export function newsImageUrl(value) {
  if (typeof value !== 'string' || value.length > 2200 || /[\s\\]/u.test(value)) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !newsImageHosts.has(url.hostname)) return '';
    url.hash = '';
    return url.href;
  } catch {
    return '';
  }
}

function decodeAttribute(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (original, entity) => {
    const named = {amp:'&', quot:'"', apos:"'", lt:'<', gt:'>'};
    if (entity[0] !== '#') return named[entity.toLowerCase()] ?? original;
    const hex = entity[1].toLowerCase() === 'x';
    const point = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : original;
  });
}

// Standard RSS media fields only. Pick a useful size for the existing small
// digest tile, rather than downloading a full-resolution article image.
export function rssImageUrl(item) {
  const markup = item.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, '');
  let cover = '';
  let best = Infinity;
  for (const [, tag, raw] of markup.matchAll(/<(media:thumbnail|media:content|enclosure)(?=\s|\/?>)((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi)) {
    const attrs = new Map(Array.from(raw.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
      ([, key, double, single]) => [key.toLowerCase(), decodeAttribute(double ?? single)]));
    const url = newsImageUrl(attrs.get('url'));
    if (!url) continue;
    const type = (attrs.get('type') || '').toLowerCase();
    const medium = (attrs.get('medium') || '').toLowerCase();
    if (type ? !/^image\/(?:avif|gif|jpe?g|png|webp)(?:;|$)/.test(type) :
        medium ? medium !== 'image' :
        tag.toLowerCase() !== 'media:thumbnail' && !/\.(?:avif|gif|jpe?g|png|webp)$/i.test(new URL(url).pathname)) continue;
    const width = Number(attrs.get('width'));
    const score = width > 0 && Number.isFinite(width) ? Math.abs(width - 320) : 180;
    if (score < best) {
      best = score;
      cover = url;
    }
  }
  return cover;
}
