// Runs on Cloudflare Workers (free plan), not on the phones. It keeps the two keys, so nobody has to type them.
// Secrets, set only in the Cloudflare dashboard, never here: GEMINI_KEY, FIRECRAWL_KEY.
// It is not an open door: only our own pages, one Gemini model, small searches, and pictures.
const PAGES = ['https://madaassi555-bit.github.io', 'https://appassets.androidplatform.net', 'http://localhost:8123'];
const MODEL = 'gemini-3.5-flash-lite';
const MOST = 6e6; // characters of one question: 20 seconds of sound, or a dozen small pictures

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!PAGES.includes(origin)) return new Response('Not allowed', { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const say = (status, code) => Response.json({ error: code }, { status, headers: cors });
    const url = new URL(request.url);
    try {
      if (request.method === 'GET' && url.pathname === '/image') return await picture(url.searchParams.get('url'), cors, say);
      if (request.method !== 'POST') return say(404, 'not found');
      const text = await request.text();
      if (text.length > MOST) return say(413, 'too big');
      if (url.pathname === '/gemini') {
        return await pass(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { 'x-goog-api-key': env.GEMINI_KEY }, text, cors);
      }
      if (url.pathname === '/search') {
        const q = JSON.parse(text);
        const body = { query: String(q.query).slice(0, 300), sources: [q.sources?.[0] === 'images' ? 'images' : 'web'], limit: Math.min(20, Math.max(1, q.limit | 0)) };
        if (q.pages) { body.limit = Math.min(5, body.limit); body.scrapeOptions = { formats: ['markdown'] }; } else if (body.sources[0] === 'web') body.highlights = { maxCharacters: 2000 };
        return await pass('https://api.firecrawl.dev/v2/search', { Authorization: `Bearer ${env.FIRECRAWL_KEY}` }, JSON.stringify(body), cors);
      }
      return say(404, 'not found');
    } catch (e) {
      return say(e instanceof SyntaxError ? 400 : 502, 'failed');
    }
  },
};

// Sends the question on and gives the answer back with its status. The key never leaves in an answer.
async function pass(to, key, body, cors) {
  const res = await fetch(to, { method: 'POST', headers: { 'Content-Type': 'application/json', ...key }, body });
  if (res.ok) return new Response(res.body, { headers: { ...cors, 'Content-Type': 'application/json' } });
  console.log(new URL(to).hostname, res.status, (await res.text()).slice(0, 500));
  return Response.json({ error: 'refused' }, { status: res.status, headers: cors });
}

// A shop's picture, so the page may look at its shape (browsers do not let a page read other sites' pictures).
async function picture(address, cors, say) {
  let from;
  try { from = new URL(address); } catch (e) { return say(400, 'address'); }
  if (from.protocol !== 'https:' || from.port || !/\.[a-z]{2,}$/i.test(from.hostname)) return say(400, 'address');
  const res = await fetch(from, { headers: { Accept: 'image/webp,image/jpeg,image/png' }, signal: AbortSignal.timeout(8000) });
  const type = (res.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (!res.ok || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type) || Number(res.headers.get('Content-Length')) > 5e6) return say(404, 'no picture');
  return new Response(res.body, { headers: { ...cors, 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' } });
}
