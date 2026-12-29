// Searching the internet with Firecrawl, through our server: pictures of a part, the size of a cabin filter, or the front bulbs.
import { BULBS } from './bulbs.js';
import { bulbsIn, choose, json, SERVER, sizesIn } from './gemini.js';

const search = async (body, signal, wait = 60000) => (await json('/search', body, signal, wait)).data ?? {};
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
export async function pictures(car, part, signal, queries = [`${car} ${part}`], same = false) {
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
  return good.length ? (await choose(car, part, good, signal, same)).map((i) => good[i]) : [];
}

const words = (x) => (typeof x === 'string' ? (/^https?:\S+$/.test(x) ? '' : x) : x && typeof x === 'object' ? Object.values(x).map(words).join('\n') : '');
// Long pages: only the parts around measurements, or around something else.
const MEASURES = /\d\s*mm\b|\bmm\b|length|width|height|thickness|dimension|länge|breite|höhe/gi;
export function around(text, most = 6000, what = MEASURES) {
  if (text.length <= most) return text;
  let out = text.slice(0, 500), end = 500;
  for (const m of text.matchAll(what)) {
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

// The same bulb has a European and an American code.
const SAME = { 9003: 'H4', 9005: 'HB3', 9006: 'HB4', 9007: 'HB5', 9008: 'H13', 9012: 'HIR2', 168: 'W5W', 194: 'W5W', 2825: 'W5W' };
export const otherCode = (code) => Object.keys(SAME).find((k) => SAME[k] === code && k > 9000) ?? '';
export const xenon = (code) => /^D\d/.test(code);
const CODE = /^(H\d{1,2}[A-Z]{0,2}|HB\d|HIR\d|D\d[SR]|90\d\d|P\d+(\/\d+)?W|PW?Y?\d+W|WY?\d+(\/\d+)?W|T\d+W|\d{3,4}(NA|A)?)$/;

// A code counts only if it is really written in that page. Returns { low: [{ code, sites }], high, fog, side, turn }:
// one bulb for each light, or two when there is a real difference (halogen and xenon, or two codes that several sites give).
export function bulbs(found, pages) {
  const places = {};
  for (const { page, place, code } of found) {
    const from = pages[page], raw = String(code ?? '').toUpperCase().replace(/\s/g, '');
    if (!from || !CODE.test(raw) || /^(19|20)\d\d$/.test(raw) || !new RegExp(`(^|[^A-Z0-9])${raw}(?![A-Z0-9])`, 'i').test(from.text)) continue;
    const list = places[place] ??= [], name = SAME[raw] ?? raw, where = site(from.url);
    let b = list.find((x) => x.code === name);
    if (!b) list.push(b = { code: name, sites: [] });
    if (where && !b.sites.includes(where)) b.sites.push(where);
  }
  for (const [place, list] of Object.entries(places)) {
    list.sort((x, y) => y.sites.length - x.sites.length);
    const [best, ...rest] = list;
    const second = rest.find((x) => xenon(x.code) !== xenon(best.code) || (x.sites.length > 1 && x.sites.length * 2 >= best.sites.length));
    places[place] = second ? [best, second] : [best];
  }
  return places;
}
export async function frontBulbs(car, signal) {
  const look = async (query, more) => {
    const { web = [] } = await search({ query, sources: ['web'], ...more }, signal, 30000);
    const pages = web.map((x) => ({ url: x.url ?? '', text: around(words(x), 30000, /\b(H\d{1,2}|HB\d|90\d\d|D\d[SR])\b/g) })).filter((x) => /\d/.test(x.text));
    return pages.length ? bulbs(await bulbsIn(car, pages, signal), pages) : {};
  };
  const first = await look(`${car} headlight bulb size chart low beam high beam fog light parking turn signal`, { limit: 5, pages: true })
    .catch((e) => { if (e.code === 'busy') return {}; throw e; }); // one slow site can hold everything: go on without it
  return first.low || first.high ? first : { ...await look(`${car} headlight bulb replacement type H4 H7 H11`, { limit: 10 }), ...first };
}

// Pictures of one bulb, at most 3. A bulb looks the same for every car, so the common ones are in bulbs.js, and others are kept on the phone and searched only once.
export async function bulbPictures(code, signal) {
  if (BULBS[code]) return BULBS[code];
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem('assi.bulbs')) ?? {}; } catch (e) { /* start again */ }
  if (kept[code]) return kept[code];
  const list = (await pictures('any car, this bulb is the same for all', `${code} car light bulb`, signal, [`${code} ${xenon(code) ? 'xenon' : 'halogen'} car bulb 12V`], true)).slice(0, 3).map((x) => x.image);
  if (list.length) {
    try { kept = JSON.parse(localStorage.getItem('assi.bulbs')) ?? {}; } catch (e) { /* start again */ }
    localStorage.setItem('assi.bulbs', JSON.stringify({ ...kept, [code]: list }));
  }
  return list;
}
