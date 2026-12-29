// Searching the internet with Firecrawl, through our server: pictures of a part, or the size of a cabin filter.
import { choose, json, SERVER, sizesIn } from './gemini.js';

const search = async (body, signal) => (await json('/search', body, signal, 60000)).data ?? {};
export const site = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

// A small copy of a shop's picture for the model to look at. Nothing if it does not open.
async function small(url, signal) {
  // The two biggest shops have smaller copies: much faster on a phone.
  const light = url.replace(/(ebayimg\.com\/.*\/s-l)\d+\./, '$1400.').replace(/(amazon\.com\/images\/I\/[^./]+)\..*(\.\w+)$/, '$1._SL400_$2');
  try {
    const res = await fetch(`${SERVER}/image?url=${encodeURIComponent(light)}`, { signal });
    if (!res.ok) return '';
    const bitmap = await createImageBitmap(await res.blob());
    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; // see-through pictures would turn black
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
  } catch (e) { return ''; }
}

// Pictures of the part, best first, each another shape: [{ image, page, title }]. Every 10 searched cost 2 of the 1000 free credits a month.
// queries: what to search, 10 pictures each.
export async function pictures(car, part, signal, queries = [`${car} ${part}`]) {
  const found = await Promise.all(queries.map((query) => search({ query, sources: ['images'], limit: 10 }, signal)));
  const images = found.flatMap((x) => x.images ?? []);
  const seen = new Set();
  const fresh = (x) => !seen.has(x.imageUrl) && seen.add(x.imageUrl);
  const list = images.filter((x) => /^https:/.test(x.imageUrl ?? '') && !(x.imageWidth < 150) && !/ytimg\.com/.test(x.imageUrl) && fresh(x)).map((x) => ({ image: x.imageUrl, page: x.url ?? '', title: x.title ?? '' }));
  const late = new AbortController(), stop = () => late.abort();
  signal?.addEventListener('abort', stop);
  const timer = setTimeout(stop, 7000); // slow pictures are left out
  await Promise.all(list.map(async (x) => { x.small = await small(x.image, late.signal); }));
  clearTimeout(timer);
  const seenByModel = list.filter((x) => x.small), good = seenByModel.length >= 4 ? seenByModel : list;
  return good.length ? (await choose(car, part, good, signal)).map((i) => good[i]) : [];
}

const words = (x) => (typeof x === 'string' ? (/^https?:\S+$/.test(x) ? '' : x) : x && typeof x === 'object' ? Object.values(x).map(words).join('\n') : '');
// Long pages: only the parts around measurements.
export function around(text, most = 6000) {
  if (text.length <= most) return text;
  let out = text.slice(0, 500), end = 500;
  for (const m of text.matchAll(/\d\s*mm\b|\bmm\b|length|width|height|thickness|dimension|länge|breite|höhe/gi)) {
    if (m.index < end) continue;
    end = m.index + 300;
    out += `\n${text.slice(Math.max(0, m.index - 150), end)}`;
    if (out.length > most) break;
  }
  return out.slice(0, most);
}

// The model only points at sizes. A size counts only if all its numbers are really written in that page.
export function checked(sizes, pages) {
  const groups = [];
  for (const { page, a, b, c, number } of sizes) {
    const from = pages[page], mm = [a, b, c];
    if (!from || !mm.every((n) => n >= 8 && n <= 600 && new RegExp(`(^|[^\\d.,])${String(n).replace('.', '[.,]')}(?![\\d]|[.,][1-9])`).test(from.text))) continue;
    mm.sort((x, y) => y - x);
    let g = groups.find((x) => x.mm.every((n, i) => Math.abs(n - mm[i]) <= 3));
    if (!g) groups.push(g = { mm, numbers: [], sites: [] });
    const where = site(from.url), name = String(number ?? '').trim().slice(0, 50);
    if (where && !g.sites.includes(where)) g.sites.push(where);
    if (name && !/^(19|20)\d\d$/.test(name) && !g.numbers.includes(name)) g.numbers.push(name);
  }
  return groups.sort((x, y) => y.sites.length - x.sites.length); // the size most sites agree on comes first
}

export async function filterSizes(car, signal) {
  const query = `${car} cabin air filter dimensions length width height mm`;
  const look = async (more) => {
    const { web = [] } = await search({ query, sources: ['web'], ...more }, signal);
    const pages = web.map((x) => ({ url: x.url ?? '', text: around(words(x)) })).filter((x) => /\d/.test(x.text));
    return pages.length ? checked(await sizesIn(car, pages, signal), pages) : [];
  };
  const quick = await look({ limit: 10 });
  return quick.length ? quick : look({ limit: 5, pages: true }); // read the whole pages
}
