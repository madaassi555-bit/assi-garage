// "Clips": say or type the car and the place, get 4 real pictures of different shapes. "A/C filter": say or type the car, get its size in cm and 2 pictures.
import { t } from './lang.js';
import { getKey, setKey, testKey, understand } from './gemini.js';
import { filterSizes, getFindKey, pictures, setFindKey, site, testFindKey } from './find.js';
import { record } from './voice.js';
import { ask, back, esc, go, icon, redraw, top } from './ui.js';

const KINDS = {
  clips: { title: 'كبسات', photo: 'clips', example: 'مثلاً: كبسات باب مرسيدس C250 2003', what: 'plastic or metal trim clips (fasteners) that hold a piece of the car' },
  filter: { title: 'فلتر المكيف', photo: 'filter', example: 'مثلاً: مرسيدس C250 2003', what: 'the cabin air filter of the air conditioning (so the part is always the cabin air filter)' },
};
const WRONG = {
  offline: 'ما في إنترنت. هالقسم بدو إنترنت.', key: 'المفتاح مش شغّال. إذا هلّق عملتو، نطور دقيقة وجرّب. وإلا حط مفتاح جديد.',
  limit: 'خلص الحد المجاني هلّق. نطور شوي وجرّب، وإذا ضل هيك جرّب بكرا.', busy: 'ما إجا جواب. جرّب مرة تانية.',
  mic: 'ما قدرنا نفتح المايك. اسمحلو من إعدادات التلفون وجرّب.', silent: 'ما سمعنا شي. قرّب التلفون واحكي.',
};
const red = (e) => `<div class="alert red"><b>${t(WRONG[e.code] ?? WRONG.busy)}</b>${e.status ? `<small><bdi>${e.status}</bdi></small>` : ''}</div>`;
const link = (url, text, look = '') => `<a class="big ${look}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

const partScreen = (id) => (el, args) => {
  const kind = KINDS[id];
  let recording = null, work = null, alive = true;
  el.innerHTML = `${top(t(kind.title))}
    <img class="part" src="img/${kind.photo}.svg" alt="">
    <button class="mic" id="mic">${icon('mic')}<b></b></button>
    <form class="search">${icon('search')}<input type="search" placeholder="${t(kind.example)}" aria-label="${t('السيارة والقطعة')}" maxlength="200" autocomplete="off" enterkeyhint="search"><button id="go">${t('فتّش')}</button></form>
    <div id="answer" role="status"></div>
    ${getKey() ? `<p class="note">${t('الصوت والكتابة بيروحوا لغوغل ليفهمهن. ما تقول أسامي زباين.')}</p><button class="link" id="key">${t('المفاتيح')}</button>`
      : `<section class="panel"><b>${t('هالقسم بدو مفتاح مجاني من غوغل')}</b><p>${t('بتحطو مرة وحدة بس عهالتلفون.')}</p><button class="big quiet" id="key">${t('حط المفتاح')}</button></section>`}`;
  const mic = el.querySelector('#mic'), input = el.querySelector('input'), answer = el.querySelector('#answer');
  const label = (on) => { mic.classList.toggle('on', on); mic.querySelector('b').textContent = t(on ? 'عم إسمعك… اكبس بس تخلص' : 'اكبس واحكي'); };
  const say = (html) => { answer.innerHTML = html; };
  const wait = (text) => say(`<p class="thinking"><i></i>${t(text)}</p>`);
  const wrong = (e, box = answer) => {
    if (!alive || e.code === 'cancel') return;
    if (!e.code) console.error(e);
    box.innerHTML = e.code === 'findkey' ? `<div class="alert amber"><b>${t('التفتيش بدو مفتاح تاني مجاني.')}</b><p>${t('بتحطو مرة وحدة بس عهالتلفون.')}</p></div><button class="big" data-find>${t('حط المفتاح التاني')}</button>` : red(e);
  };
  answer.onclick = (e) => { if (e.target.closest('[data-find]')) go('key', { find: true }); };
  const drop = () => { recording?.cancel(); recording = null; label(false); work?.abort(); };
  label(false);

  el.querySelector('#key').onclick = () => go('key', {});
  el.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    input.blur();
    drop();
    args.text = input.value;
    if (getKey()) find({ text: input.value.trim() }); else go('key', {});
  };
  let opening = false;
  mic.onclick = async () => {
    if (!getKey()) { go('key', {}); return; }
    if (recording) { recording.stop(); return; }
    if (opening) return;
    opening = true;
    drop();
    say('');
    try {
      const mine = await record();
      opening = false;
      if (!alive) { mine.cancel(); return; }
      recording = mine;
      label(true);
      const audio = await mine.done;
      recording = null;
      label(false);
      input.value = args.text = '';
      await find({ audio });
    } catch (e) { opening = false; if (e.code !== 'cancel') { recording = null; if (alive) label(false); } wrong(e); }
  };
  // Another app or the lock screen came in front: stop listening.
  const hidden = () => { if (document.hidden && recording) drop(); };
  document.addEventListener('visibilitychange', hidden);

  async function find(question) {
    const { signal } = work = new AbortController();
    try {
      wait('عم نفهم عليك…');
      const r = await understand(question, kind.what, signal);
      if (signal.aborted) return;
      if (!r.understood) { say(`<div class="alert amber"><b>${t('ما فهمنا أي سيارة.')}</b><p>${t('قول الماركة والموديل والسنة. {example}', { example: t(kind.example) })}</p></div>`); return; }
      const body = r.body && !r.car.toLowerCase().includes(r.body.toLowerCase()) ? ` ${r.body}` : '';
      const car = `${r.car}${body}`.trim();
      const part = id === 'filter' ? 'cabin air filter' : r.part_en || 'trim clip';
      const hint = r.missing === 'year' ? t('ما ذكرت السنة. قولها لتطلع الصور أدق.') : r.missing === 'part' && id === 'clips' ? t('قول الكبسة لأي محل بالسيارة لتطلع الصور أدق.') : '';
      say(`<section class="meaning panel"><small>${t('فهمنا عليك')}</small><h2><bdi>${esc(car)}</bdi></h2>${id === 'clips' ? `<p>${esc(r.part_ar)} · <bdi>${esc(part)}</bdi></p>` : ''}${hint ? `<p class="amber">${hint}</p>` : ''}</section>
        <div id="result"></div>`);
      const box = answer.querySelector('#result');
      const part_of = async (place, text, work) => { // each part has its own waiting line and its own error
        place.innerHTML = `<p class="thinking"><i></i>${t(text)}</p>`;
        try { const show = await work(); if (!signal.aborted) show(); } catch (e) { if (!signal.aborted) wrong(e, place); }
      };
      if (id === 'clips') { await part_of(box, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal); return () => photos(box, list, 4); }); return; }
      box.innerHTML = '<div></div><div></div>';
      const [one, two] = box.children;
      await part_of(one, 'عم نفتّش عالقياس…', async () => { const sizes = await filterSizes(car, signal); return () => size(one, sizes); });
      if (!signal.aborted && !one.querySelector('[data-find]')) await part_of(two, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal, 10); return () => photos(two, list, 2); });
    } catch (e) { if (!signal.aborted) wrong(e); }
  }

  // Up to `count` pictures. One that does not open is replaced by the next. A press makes it big.
  function photos(box, list, count) {
    const spare = list.slice(count);
    box.innerHTML = `<h2 class="pill">${t(id === 'clips' ? 'أشكال الكبسة' : 'شكل الفلتر')}</h2><div class="photos-found"></div>
      <p class="note">${t('قارنها مع القديمة قبل ما تشتري. اكبس عالصورة لتكبر.')}</p>`;
    const grid = box.querySelector('.photos-found');
    const none = () => { box.innerHTML = `<div class="alert amber"><b>${t('ما لقينا صور منيحة.')}</b>${id === 'clips' ? `<p>${t('جرّب قول محل الكبسة أوضح، متل: كبسات فرش الباب.')}</p>` : ''}</div>`; };
    const fill = (button, x) => {
      button.innerHTML = `<img alt="${esc(x.title)}" referrerpolicy="no-referrer"><span><bdi>${esc(x.title)}</bdi><small><bdi>${esc(site(x.page))}</bdi></small></span>`;
      const img = button.querySelector('img');
      img.onerror = () => { const next = spare.shift(); if (next) fill(button, next); else { button.remove(); if (!grid.children.length) none(); } };
      img.src = x.image;
    };
    if (!list.length) { none(); return; }
    for (const x of list.slice(0, count)) {
      const button = document.createElement('button');
      button.onclick = () => button.classList.toggle('large');
      grid.append(button);
      fill(button, x);
    }
  }

  function size(box, [best, ...others]) {
    const text = (g) => `<bdi dir="ltr">${g.mm.map((n) => Number((n / 10).toFixed(2))).join(' × ')}</bdi> ${t('سم')}`;
    box.innerHTML = best ? `<section class="panel size"><small>${t('قياس الفلتر')}</small><b>${text(best)}</b>${best.numbers.slice(0, 2).map((n) => `<p><bdi>${esc(n)}</bdi></p>`).join('')}
        <small>${t('من:')} <bdi>${best.sites.slice(0, 3).map(esc).join(' · ')}</bdi></small></section>
      ${others.length ? `<div class="alert amber"><b>${t('في مواقع كاتبة قياس تاني:')}</b><p>${others.slice(0, 2).map(text).join('<br>')}</p></div>` : ''}
      <p class="note">${t('القياس من الإنترنت وممكن يغلط. قيس الفلتر القديم قبل ما تشتري.')}</p>`
      : `<div class="alert amber"><b>${t('ما لقينا قياس أكيد.')}</b><p>${t('ما منحزر. قيس الفلتر القديم.')}</p></div>`;
  }

  if (args.text) input.value = args.text; // coming back from the key screen
  return () => { alive = false; drop(); document.removeEventListener('visibilitychange', hidden); };
};
export const clipsScreen = partScreen('clips');
export const filterScreen = partScreen('filter');

const KEYS = {
  gemini: { page: 'https://aistudio.google.com/apikey', get: getKey, set: setKey, test: testKey,
    steps: ['افتح صفحة المفاتيح وفوت بحساب غوغل.', 'اكبس Create API key.', 'انسخ المفتاح، ارجع لهون وحطو تحت.'],
    note: 'المفتاح بيضل بهالتلفون بس. ما تبعتو لحدا. لأنو مجاني، غوغل فيها تستعمل الصوت والكتابة لتحسّن شغلها.' },
  find: { page: 'https://www.firecrawl.dev/app/api-keys', get: getFindKey, set: setFindKey, test: testFindKey,
    steps: ['افتح صفحة Firecrawl وفوت بحساب غوغل.', 'انسخ المفتاح اللي بيبلّش بـ fc-', 'ارجع لهون وحطو تحت.'],
    note: 'المفتاح بيضل بهالتلفون بس. ما تبعتو لحدا. بيوصلو بس اسم السيارة والقطعة.' },
};
export function keyScreen(el, args = {}) {
  let alive = true;
  const k = KEYS[args.find ? 'find' : 'gemini'];
  el.innerHTML = `${top(t(args.find ? 'مفتاح التفتيش' : 'مفتاح غوغل'))}
    <p>${t('المفتاح مجاني، وبتحطو مرة وحدة بس عهالتلفون.')}</p>
    <ol class="steps">${k.steps.map((x) => `<li><span>${t(x)}</span></li>`).join('')}</ol>
    ${link(k.page, t('افتح صفحة المفاتيح'), 'quiet')}
    <form><label class="search"><input type="password" placeholder="${t('حط المفتاح هون')}" aria-label="${t('حط المفتاح هون')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="big">${t('احفظ')}</button></form>
    <div id="told" role="status"></div>
    <p class="note">${t(k.note)}</p>
    ${k.get() ? `<p class="note green">${t('في مفتاح محفوظ عهالتلفون.')}</p><button class="link" id="forget">${t('امحي المفتاح من هالتلفون')}</button>` : ''}
    ${args.find ? '' : `<button class="big quiet" id="second">${t('مفتاح التفتيش (التاني)')}</button>`}`;
  const input = el.querySelector('input'), save = el.querySelector('form button'), told = el.querySelector('#told');
  el.querySelector('#second')?.addEventListener('click', () => go('key', { find: true }));
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const key = input.value.trim();
    if (!key || save.disabled) return;
    save.disabled = true;
    told.innerHTML = `<p class="thinking"><i></i>${t('عم نجرّب المفتاح…')}</p>`;
    try {
      if (/[^\x21-\x7e]/.test(key)) throw Object.assign(new Error(), { code: 'key' });
      await k.test(key);
      k.set(key);
      navigator.storage?.persist?.(); // asks the browser not to clean it up
      if (alive) back();
    } catch (err) {
      if (!alive) return;
      save.disabled = false;
      told.innerHTML = red(err);
    }
  };
  el.querySelector('#forget')?.addEventListener('click', async () => {
    if (await ask(t('تمحي المفتاح؟'), t('بدك تحط مفتاح جديد لترجع تستعملو.'), t('إيه، امحي'))) { k.set(''); if (alive) redraw(); }
  });
  return () => { alive = false; };
}
