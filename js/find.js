// Searching the internet with Firecrawl, through our server: pictures of a part, the size of a cabin filter, the front bulbs, the battery, or the engine belts.
import { BULBS } from './bulbs.js';
import { batteriesIn, beltsIn, bulbsIn, choose, json, SERVER, sizesIn } from './gemini.js';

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
export async function pictures(car, part, signal, queries = [`${car} ${part}`], more = {}) {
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
  if (!good.length) return [];
  const written = (x, n) => (n >= 3 && n <= 120 && new RegExp(`(^|[^\\d.])${n}(?![\\d]|\\.\\d)`).test(good[x.i].title) ? n : 0);
  return (await choose(car, part, good, signal, more)).map((x) => ({ ...good[x.i], type: x.type, sure: x.fits !== 'no', hole: written(x, x.hole), head: written(x, x.head), length: written(x, x.length) }));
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
  const list = (await pictures('any car, this bulb is the same for all', `${code} car light bulb`, signal, [`${code} ${xenon(code) ? 'xenon' : 'halogen'} car bulb 12V`], { same: true })).slice(0, 3).map((x) => x.image);
  if (list.length) {
    try { kept = JSON.parse(localStorage.getItem('assi.bulbs')) ?? {}; } catch (e) { /* start again */ }
    localStorage.setItem('assi.bulbs', JSON.stringify({ ...kept, [code]: list }));
  }
  return list;
}

// Pages for a question. more: { limit: 10 } for a quick look, { limit: 5, pages: true } reads them whole. A slow site is no error.
async function look(query, more, what, signal) {
  try {
    const { web = [] } = await search({ query, sources: ['web'], ...more }, signal, 30000);
    return web.map((x) => ({ url: x.url ?? '', text: around(words(x), 30000, what) })).filter((x) => /\d/.test(x.text));
  } catch (e) { if (e.code === 'busy') return []; throw e; }
}
const QUICK = { limit: 10 }, WHOLE = { limit: 5, pages: true };
// The best answer, and a second one only when several sites give it too, or when `other` says it is a real difference.
const bestTwo = (list, other = () => false) => {
  list.sort((x, y) => y.sites.length - x.sites.length);
  const [best, ...rest] = list, second = rest.find((x) => other(x, best) || (x.sites.length > 1 && x.sites.length * 2 >= best.sites.length));
  return best ? (second ? [best, second] : [best]) : [];
};
const most = (list) => list.sort((a, b) => list.filter((x) => x === b).length - list.filter((x) => x === a).length)[0];
const note = (list, x) => { if (x && !list.includes(x)) list.push(x); };

// Batteries: every number must be written in the page. Returns at most two: { ah, cca, size, kind, cm, sites }.
export function batteries(found, pages) {
  const groups = [];
  for (const x of found) {
    const text = pages[x.page]?.text;
    if (!text) continue;
    const has = (n, unit) => new RegExp(`(^|[^\\d.,])${n}\\s*[-–]?\\s*\\(?(${unit})(?![a-z])`, 'i').test(text);
    const ah = x.ah >= 30 && x.ah <= 130 && has(x.ah, 'Ah|A\\.h|amp[- ]?hours?|A/h') ? x.ah : 0;
    const cca = x.cca >= 200 && x.cca <= 1200 && (has(x.cca, 'A|CCA|EN|amps?|cold') || new RegExp(`(CCA|EN|cranking amps)\\W{0,12}${x.cca}(?!\\d)`, 'i').test(text)) ? x.cca : 0;
    const size = /^[A-Z0-9/ -]{2,12}$/i.test(x.size) && text.toLowerCase().includes(x.size.toLowerCase()) ? x.size.toUpperCase() : '';
    if (!ah && !(cca && size)) continue;
    const mm = [x.a, x.b, x.c], cm = mm.every((n) => n >= 100 && n <= 400 && new RegExp(`(^|\\D)${n}(?!\\d)`).test(text)) ? mm.map((n) => n / 10).join(' × ') : '';
    let g = groups.find((y) => (ah && y.ah ? Math.abs(y.ah - ah) <= 2 : !ah && !y.ah && y.size === size));
    if (!g) groups.push(g = { ah, size: '', cm: '', kinds: [], all: [], sites: [] });
    g.kinds.push(x.kind);
    if (cca) g.all.push(cca);
    g.size ||= size;
    g.cm ||= cm;
    note(g.sites, site(pages[x.page].url));
  }
  const known = groups.some((x) => x.ah) ? groups.filter((x) => x.ah) : groups;
  known.sort((x, y) => y.sites.length - x.sites.length);
  const real = known.filter((x, i) => !i || !x.ah || Math.abs(x.ah - known[0].ah) > 6); // 74 and 77 Ah are the same battery for the mechanic
  return bestTwo(real).map(({ all, kinds, ...x }) => ({ ...x, kind: most(kinds), cca: most(all) ?? 0 }));
}
export async function carBattery(car, signal) {
  const work = async (more) => {
    const pages = await look(`${car} car battery size Ah CCA`, more, /\d\s*Ah\b|CCA/gi, signal);
    return pages.length ? batteries(await batteriesIn(car, pages, signal), pages) : [];
  };
  const quick = await work(QUICK);
  return quick.length ? quick : work(WHOLE);
}

// "6PK1230" or the American "K060484" (6 ribs, 48.4 inches): { ribs, mm, both }, both = ribs on the two sides. Old smooth belts "13x1000" have ribs 0.
export function belt(code) {
  const c = code.toUpperCase().replace(/[\s-]/g, '');
  let m = c.match(/^0?(\d{1,2})(D?)P[KJ]X?(\d{3,4})$/);
  if (m) return { ribs: +m[1], mm: +m[3], both: !!m[2], name: `${+m[1]}${m[2]}PK${+m[3]}` };
  m = c.match(/^K(\d\d)(\d{4})$/);
  if (m) return { ribs: +m[1], mm: Math.round(m[2] * 2.54), both: false, name: `${+m[1]}PK${Math.round(m[2] * 2.54)}` };
  m = c.match(/^(?:AVX)?(\d{1,2})(?:AV|X|×)(\d{3,4})$/);
  return m ? { ribs: 0, mm: +m[2], both: false, name: `${+m[1]}x${+m[2]}` } : null;
}
// Belts really written in their page, each with what it turns: [{ drives, options: [{ name, ribs, mm, both, engines, sites }] }]
export function belts(found, pages) {
  const all = [];
  for (const { page, code, drives, engine } of found) {
    const from = pages[page], b = belt(String(code ?? ''));
    if (!from || !b || b.ribs > 14 || b.mm < 400 || b.mm > 3500 || !from.text.toUpperCase().replace(/[\s-]/g, '').includes(String(code).toUpperCase().replace(/[\s-]/g, ''))) continue;
    let g = all.find((x) => x.ribs === b.ribs && x.both === b.both && Math.abs(x.mm - b.mm) <= 12); // makers round the length a little differently
    if (!g) all.push(g = { ...b, drives: [], engines: [], sites: [] });
    for (const x of drives ?? []) note(g.drives, x);
    note(g.engines, String(engine ?? '').trim().slice(0, 24));
    note(g.sites, site(from.url));
  }
  const ORDER = ['alternator', 'ac', 'steering', 'pump', 'fan'], places = {};
  for (const b of all) (places[ORDER.find((x) => b.drives.includes(x)) ?? 'engine'] ??= []).push(b);
  if (places.engine && places.alternator) { places.alternator.push(...places.engine); delete places.engine; } // nothing said: the main belt
  // One belt that already turns the compressor leaves no place for a second one that fewer sites give.
  const main = bestTwo(places.alternator ?? [])[0];
  for (const x of ORDER.slice(1)) if (main?.drives.includes(x) && places[x]?.every((b) => b.sites.length < main.sites.length)) delete places[x];
  return ['engine', ...ORDER].filter((x) => places[x]).map((x) => {
    const options = bestTwo(places[x], (a, b) => a.engines[0] && b.engines[0] && !a.engines.some((e) => b.engines.includes(e)));
    return { drives: ORDER.filter((d) => options.some((o) => o.drives.includes(d))), options };
  });
}
export async function engineBelts(car, signal) {
  // The compressor often has a belt of its own that the general pages leave out, so it is searched apart, at the same time.
  const work = async (more, ...queries) => {
    const pages = (await Promise.all(queries.map((q) => look(`${car} ${q}`, more, /\d\s*D?PK\s*\d|\bK0\d{5}/g, signal)))).flat();
    return pages.length ? belts(await beltsIn(car, pages, signal), pages) : [];
  };
  const main = 'V-ribbed serpentine belt size 6PK alternator AC compressor power steering';
  const quick = await work(QUICK, main, 'air conditioning compressor drive belt size 4PK 5PK');
  return quick.length ? quick : work(WHOLE, main);
}
