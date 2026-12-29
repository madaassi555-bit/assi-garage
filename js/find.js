// Searching the internet with Firecrawl: pictures of a part, or the size of a cabin filter.
// Works without a key from most phones (a small number a day). A free key (typed by the user, kept on the phone) gives more.
import { choose, fail, json, sizesIn } from './gemini.js';
const KEY = 'assi.find', BASE = 'https://api.firecrawl.dev/v2/';

export const getFindKey = () => localStorage.getItem(KEY) ?? '';
export const setFindKey = (k) => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));
const bearer = (key) => (key ? { Authorization: `Bearer ${key}` } : {});
export const testFindKey = (key) => json(`${BASE}team/credit-usage`, { headers: bearer(key), wait: 20000 });

// Without a key every refusal means the same: a key is needed ('findkey').
async function search(body, signal) {
  const key = getFindKey();
  try { return (await json(`${BASE}search`, { body, signal, headers: bearer(key), wait: 60000 })).data ?? {}; } catch (e) {
    throw (key ? e.code === 'key' : ['key', 'limit'].includes(e.code)) ? fail('findkey', e.status) : e;
  }
}
export const site = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

// Pictures of the part, best first, each another shape: [{ image, page, title }]. Every 10 searched cost 2 of the 1000 free credits a month.
export async function pictures(car, part, signal, limit = 20) {
  const { images = [] } = await search({ query: `${car} ${part}`, sources: ['images'], limit }, signal);
  const seen = new Set();
  const fresh = (x) => !seen.has(x.imageUrl) && seen.add(x.imageUrl);
  const list = images.filter((x) => /^https:/.test(x.imageUrl ?? '') && !(x.imageWidth < 150) && fresh(x)).map((x) => ({ image: x.imageUrl, page: x.url ?? '', title: x.title ?? '' }));
  return list.length ? (await choose(car, part, list, signal)).map((i) => list[i]) : [];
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
    if (name && !g.numbers.includes(name)) g.numbers.push(name);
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
  const quick = await look({ limit: 10, highlights: { maxCharacters: 2000 } });
  return quick.length ? quick : look({ limit: 5, scrapeOptions: { formats: ['markdown'] } }); // read the whole pages
}
