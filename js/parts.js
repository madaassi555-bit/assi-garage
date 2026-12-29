// "Clips": say or type the car and the place, get 4 real pictures of different shapes. "A/C filter": say or type the car, get its size in cm and 2 pictures.
import { t } from './lang.js';
import { understand } from './gemini.js';
import { filterSizes, pictures, site } from './find.js';
import { record } from './voice.js';
import { esc, icon, top } from './ui.js';

const KINDS = {
  clips: { title: 'كبسات', photo: 'clips', example: 'مثلاً: كبسات باب مرسيدس C250 2003', what: 'plastic or metal trim clips (fasteners) that hold a piece of the car' },
  filter: { title: 'فلتر المكيف', photo: 'filter', example: 'مثلاً: مرسيدس C250 2003', what: 'the cabin air filter of the air conditioning (so the part is always the cabin air filter)' },
};
const WRONG = {
  offline: 'ما في إنترنت. هالقسم بدو إنترنت.',
  limit: 'خلص الحد المجاني هلّق. نطور شوي وجرّب، وإذا ضل هيك جرّب بكرا.', busy: 'ما إجا جواب. جرّب مرة تانية.',
  mic: 'ما قدرنا نفتح المايك. اسمحلو من إعدادات التلفون وجرّب.', silent: 'ما سمعنا شي. قرّب التلفون واحكي.',
};
const red = (e) => `<div class="alert red"><b>${t(WRONG[e.code] ?? WRONG.busy)}</b>${e.status ? `<small><bdi>${e.status}</bdi></small>` : ''}</div>`;

const partScreen = (id) => (el, args) => {
  const kind = KINDS[id];
  let recording = null, work = null, alive = true;
  el.innerHTML = `${top(t(kind.title))}
    <img class="part" src="img/${kind.photo}.svg" alt="">
    <button class="mic" id="mic">${icon('mic')}<b></b></button>
    <form class="search">${icon('search')}<input type="search" placeholder="${t(kind.example)}" aria-label="${t('السيارة والقطعة')}" maxlength="200" autocomplete="off" enterkeyhint="search"><button id="go">${t('فتّش')}</button></form>
    <div id="answer" role="status"></div>
    <p class="note">${t('الصوت والكتابة بيروحوا لغوغل ليفهمهن. ما تقول أسامي زباين.')}</p>`;
  const mic = el.querySelector('#mic'), input = el.querySelector('input'), answer = el.querySelector('#answer');
  const label = (on) => { mic.classList.toggle('on', on); mic.querySelector('b').textContent = t(on ? 'عم إسمعك… اكبس بس تخلص' : 'اكبس واحكي'); };
  const say = (html) => { answer.innerHTML = html; };
  const wait = (text) => say(`<p class="thinking"><i></i>${t(text)}</p>`);
  const wrong = (e, box = answer) => {
    if (!alive || e.code === 'cancel') return;
    if (!e.code) console.error(e);
    box.innerHTML = red(e);
  };
  const drop = () => { recording?.cancel(); recording = null; label(false); work?.abort(); };
  label(false);

  el.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    input.blur();
    drop();
    args.text = input.value;
    find({ text: input.value.trim() });
  };
  let opening = false;
  mic.onclick = async () => {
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
      if (id === 'clips') { await part_of(box, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal, [`${car} ${part}`, `${car.split(' ')[0]} plastic trim clip retainer`]); return () => photos(box, list, 4); }); return; }
      box.innerHTML = '<div></div><div></div>';
      const [one, two] = box.children;
      await part_of(one, 'عم نفتّش عالقياس…', async () => { const sizes = await filterSizes(car, signal); return () => size(one, sizes); });
      if (!signal.aborted) await part_of(two, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal); return () => photos(two, list, 2); });
    } catch (e) { if (!signal.aborted) wrong(e); }
  }

  // Up to `count` pictures. One that does not open is replaced by the next. A press makes it big.
  function photos(box, list, count) {
    const spare = list.slice(count);
    box.innerHTML = `<h2 class="pill">${t(id === 'clips' ? 'أشكال الكبسة' : 'شكل الفلتر')}</h2><div class="photos-found"></div>
      <p class="note">${id === 'clips' && list.length > 1 ? `${t('الأولى هي الأقرب لطلبك.')} ` : ''}${t('قارنها مع القديمة قبل ما تشتري. اكبس عالصورة لتكبر.')}</p>`;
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

  if (args.text) input.value = args.text; // the language was changed
  return () => { alive = false; drop(); document.removeEventListener('visibilitychange', hidden); };
};
export const clipsScreen = partScreen('clips');
export const filterScreen = partScreen('filter');
