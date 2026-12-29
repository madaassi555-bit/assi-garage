// "Clips" and "A/C filter": say or type the car, get the real pictures (Google Images) and, for the filter, its size.
import { t } from './lang.js';
import { filterSize, getKey, setKey, testKey, understand } from './gemini.js';
import { record } from './voice.js';
import { ask, back, esc, go, icon, redraw, top } from './ui.js';

const KINDS = {
  clips: { title: 'كبسات', photo: 'clips', example: 'مثلاً: كبسات باب مرسيدس C250 2003', what: 'plastic or metal trim clips (fasteners) that hold a piece of the car', plain: 'كبسات سيارة' },
  filter: { title: 'فلتر المكيف', photo: 'filter', example: 'مثلاً: مرسيدس C250 2003', what: 'the cabin air filter of the air conditioning (so the part is always the cabin air filter)', plain: 'cabin air filter' },
};
const WRONG = {
  offline: 'ما في إنترنت. هالقسم بدو إنترنت.', key: 'المفتاح مش شغّال. إذا هلّق عملتو، نطور دقيقة وجرّب. وإلا حط مفتاح جديد.',
  limit: 'خلص الحد المجاني هلّق. نطور شوي وجرّب، وإذا ضل هيك جرّب بكرا.', busy: 'غوغل ما جاوب. جرّب مرة تانية.',
  mic: 'ما قدرنا نفتح المايك. اسمحلو من إعدادات التلفون وجرّب.', silent: 'ما سمعنا شي. قرّب التلفون واحكي.',
};
const images = (q) => `https://www.google.com/search?udm=2&q=${encodeURIComponent(q)}`;
const web = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const link = (url, text, look = '') => `<a class="big ${look}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;

const partScreen = (id) => (el, args) => {
  const kind = KINDS[id];
  let recording = null, work = null, alive = true;
  el.innerHTML = `${top(t(kind.title))}
    <img class="part" src="img/${kind.photo}.svg" alt="">
    <button class="mic" id="mic">${icon('mic')}<b></b></button>
    <form class="search">${icon('search')}<input type="search" placeholder="${t(kind.example)}" aria-label="${t('السيارة والقطعة')}" maxlength="200" autocomplete="off" enterkeyhint="search"><button id="go">${t('فتّش')}</button></form>
    <div id="answer" role="status"></div>
    ${getKey() ? `<p class="note">${t('الصوت والكتابة بيروحوا لغوغل ليفهمهن. ما تقول أسامي زباين.')}</p><button class="link" id="key">${t('المفتاح')}</button>`
      : `<section class="panel"><b>${t('الفويس بدو مفتاح مجاني من غوغل')}</b><p>${t('بتحطو مرة وحدة بس عهالتلفون. بلاه فيك تكتب وتشوف الصور.')}</p><button class="big quiet" id="key">${t('حط المفتاح')}</button></section>`}`;
  const mic = el.querySelector('#mic'), input = el.querySelector('input'), answer = el.querySelector('#answer');
  const label = (on) => { mic.classList.toggle('on', on); mic.querySelector('b').textContent = t(on ? 'عم إسمعك… اكبس بس تخلص' : 'اكبس واحكي'); };
  const say = (html) => { answer.innerHTML = html; };
  const wait = (text) => say(`<p class="thinking"><i></i>${t(text)}</p>`);
  const wrong = (e) => {
    if (!alive || e.code === 'cancel') return;
    if (!e.code) console.error(e);
    say(`<div class="alert red"><b>${t(WRONG[e.code] ?? WRONG.busy)}</b></div>${input.value.trim() ? link(images(plain()), t('شوف الصور بغوغل'), 'quiet') : ''}`);
  };
  const plain = () => (id === 'clips' && /كبس|كليبس|clip/i.test(input.value) ? input.value.trim() : `${input.value.trim()} ${kind.plain}`);
  const drop = () => { recording?.cancel(); recording = null; label(false); work?.abort(); };
  label(false);

  el.querySelector('#key').onclick = () => go('key');
  el.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    input.blur();
    drop();
    args.text = input.value;
    if (getKey()) find({ text: input.value.trim() });
    else say(link(images(plain()), t('شوف الصور بغوغل')));
  };
  let opening = false;
  mic.onclick = async () => {
    if (!getKey()) { go('key'); return; }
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
        <div id="size"></div>
        ${link(images(`${car} ${part}`), t(id === 'clips' ? 'شوف صور الكبسة' : 'شوف صور الفلتر'))}
        <p class="note">${t('الصور من غوغل. قارن القطعة مع القديمة قبل ما تشتري.')}</p>`);
      if (id === 'filter') await size(car, signal);
    } catch (e) { if (!signal.aborted) wrong(e); }
  }

  async function size(car, signal) {
    const box = answer.querySelector('#size');
    box.innerHTML = `<p class="thinking"><i></i>${t('عم نفتّش عالقياس…')}</p>`;
    let r;
    try { r = await filterSize(car, signal); } catch (e) {
      if (signal.aborted) return;
      box.innerHTML = `<div class="alert red"><b>${t(WRONG[e.code] ?? WRONG.busy)}</b></div>`;
      return;
    }
    if (signal.aborted) return;
    box.innerHTML = r.found.length ? `<h2 class="pill">${t('قياس الفلتر')}</h2>
      ${r.found.length > 1 ? `<div class="alert amber"><b>${t('لقينا أكتر من قياس. قيس القديم لتعرف أي واحد.')}</b></div>` : ''}
      ${r.found.map((f) => `<section class="panel size"><b><bdi>${esc(f.size)} mm</bdi></b>${f.numbers.map((n) => `<p><bdi>${esc(n)}</bdi></p>`).join('')}
        <small>${t('من:')} ${f.pages.slice(0, 3).map((p) => `<a href="${esc(p.uri)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(p.title)}</bdi></a>`).join(' · ')}</small></section>`).join('')}
      <p class="note">${t('القياس من الإنترنت وممكن يغلط. قيس الفلتر القديم قبل ما تشتري.')}</p>`
      : `<div class="alert amber"><b>${t('ما لقينا قياس أكيد.')}</b><p>${t('ما منحزر. قيس الفلتر القديم، أو فتّش بغوغل.')}</p></div>${link(web(`${car} cabin air filter dimensions mm`), t('فتّش عالقياس بغوغل'), 'quiet')}`;
    if (r.found.length && r.suggestions) { // Google's own box looks as Google made it, but nothing in it may run in our page
      const page = new DOMParser().parseFromString(r.suggestions, 'text/html');
      page.querySelectorAll('script, iframe, object, embed, link, meta, base, form').forEach((x) => x.remove());
      page.querySelectorAll('*').forEach((x) => [...x.attributes].forEach((at) => {
        if (/^on/i.test(at.name) || (/href|src/i.test(at.name) && !/^https:/i.test(at.value.trim()))) x.removeAttribute(at.name);
      }));
      page.querySelectorAll('a').forEach((x) => { x.target = '_blank'; x.rel = 'noopener noreferrer'; });
      const holder = document.createElement('div');
      holder.className = 'suggest';
      holder.dir = 'ltr';
      holder.attachShadow({ mode: 'open' }).append(...page.head.childNodes, ...page.body.childNodes);
      box.append(holder);
    }
  }

  if (args.text) input.value = args.text; // coming back from the key screen
  return () => { alive = false; drop(); document.removeEventListener('visibilitychange', hidden); };
};
export const clipsScreen = partScreen('clips');
export const filterScreen = partScreen('filter');

export function keyScreen(el) {
  let alive = true;
  el.innerHTML = `${top(t('المفتاح'))}
    <p>${t('المفتاح مجاني، وبتحطو مرة وحدة بس عهالتلفون.')}</p>
    <ol class="steps"><li><span>${t('افتح صفحة المفاتيح وفوت بحساب غوغل.')}</span></li><li><span>${t('اكبس Create API key.')}</span></li><li><span>${t('انسخ المفتاح، ارجع لهون وحطو تحت.')}</span></li></ol>
    ${link('https://aistudio.google.com/apikey', t('افتح صفحة المفاتيح'), 'quiet')}
    <form><label class="search"><input type="password" placeholder="${t('حط المفتاح هون')}" aria-label="${t('المفتاح')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="big">${t('احفظ')}</button></form>
    <div id="told" role="status"></div>
    <p class="note">${t('المفتاح بيضل بهالتلفون بس. ما تبعتو لحدا. لأنو مجاني، غوغل فيها تستعمل الصوت والكتابة لتحسّن شغلها.')}</p>
    ${getKey() ? `<button class="link" id="forget">${t('امحي المفتاح من هالتلفون')}</button>` : ''}`;
  const input = el.querySelector('input'), save = el.querySelector('form button'), told = el.querySelector('#told');
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const key = input.value.trim();
    if (!key || save.disabled) return;
    save.disabled = true;
    told.innerHTML = `<p class="thinking"><i></i>${t('عم نجرّب المفتاح…')}</p>`;
    try {
      if (/[^\x21-\x7e]/.test(key)) throw Object.assign(new Error(), { code: 'key' });
      await testKey(key);
      setKey(key);
      if (alive) back();
    } catch (err) {
      if (!alive) return;
      save.disabled = false;
      told.innerHTML = `<div class="alert red"><b>${t(WRONG[err.code] ?? WRONG.busy)}</b></div>`;
    }
  };
  el.querySelector('#forget')?.addEventListener('click', async () => {
    if (await ask(t('تمحي المفتاح؟'), t('الفويس بيوقف لحد ما تحط مفتاح جديد.'), t('إيه، امحي'))) { setKey(''); if (alive) redraw(); }
  });
  return () => { alive = false; };
}
