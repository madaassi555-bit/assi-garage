// "Clips": say or type the car and the place, get 4 different shapes: a 3D drawing of the kind, and its real picture after a press. "A/C filter": say or type the car, get its size in cm and 2 pictures. "Bulbs": the code, name and picture of every front bulb. "Battery": its Ah and amps. "Belts": the size of every engine belt, with a drawing of its ribs.
import { t } from './lang.js';
import { CLIPS } from './clips.js';
import { understand } from './gemini.js';
import { bulbPictures, carBattery, engineBelts, filterSizes, frontBulbs, otherCode, pictures, site, xenon } from './find.js';
import { record } from './voice.js';
import { esc, icon, top } from './ui.js';

const KINDS = {
  clips: { title: 'كبسات', photo: 'clips', example: 'مثلاً: كبسات باب مرسيدس C250 2003', what: 'plastic or metal trim clips (fasteners) that hold a piece of the car' },
  filter: { title: 'فلتر المكيف', photo: 'filter', example: 'مثلاً: مرسيدس C250 2003', what: 'the cabin air filter of the air conditioning (so the part is always the cabin air filter)' },
  lamps: { title: 'لمبات الضو', photo: 'lamps', example: 'مثلاً: مرسيدس C250 2003', what: 'the bulbs of the front lights (so the part is always the headlight bulbs)' },
  battery: { title: 'البطارية', photo: 'batteries', example: 'مثلاً: مرسيدس C250 2003', what: 'the starter battery of the car (so the part is always the car battery)' },
  belts: { title: 'قشاطات الموتور', photo: 'belts', example: 'مثلاً: مرسيدس C180 2003 موتور 1.8', what: 'the drive belts on the engine (so the part is always the engine belts). Keep the engine size in the car name when it is said' },
};
const WRONG = {
  offline: 'ما في إنترنت. هالقسم بدو إنترنت.',
  limit: 'خلص الحد المجاني هلّق. نطور شوي وجرّب، وإذا ضل هيك جرّب بكرا.', busy: 'ما إجا جواب. جرّب مرة تانية.',
  mic: 'ما قدرنا نفتح المايك. اسمحلو من إعدادات التلفون وجرّب.', silent: 'ما سمعنا شي. قرّب التلفون واحكي.',
};
const red = (e) => `<div class="alert red"><b>${t(WRONG[e.code] ?? WRONG.busy)}</b>${e.status ? `<small><bdi>${e.status}</bdi></small>` : ''}</div>`;

const TURNS = { alternator: 'الدينمو', ac: 'الكمبرسور', steering: 'الدركسيون', pump: 'طرمبة المي', fan: 'المروحة' };
const LIGHTS = { low: 'الضو الواطي', high: 'الضو العالي', fog: 'ضو الضباب', side: 'الضو الصغير', turn: 'الغمّاز' };

// A piece of the belt seen from its end, with exactly as many ribs as it has.
function ribs({ ribs: n, both }) {
  const w = 22, wide = (n || 3) * w, teeth = (y, tip) => Array.from({ length: n }, (_, i) => `L${i * w + 4} ${tip}H${i * w + w - 4}L${(i + 1) * w} ${y}`).join('');
  const top = both ? 34 : 22, end = n ? `M0 ${top + 14}${teeth(top + 14, top + 32)}V${top}${both ? Array.from({ length: n }, (_, i) => `L${wide - i * w - 4} ${top - 16}H${wide - (i + 1) * w + 4}L${wide - (i + 1) * w} ${top}`).join('') : 'H0'}z` : `M0 ${top}H${wide}L${wide - 14} ${top + 38}H14z`;
  const back = both ? top - 16 : top;
  return `<svg class="ribs" viewBox="-4 -4 ${wide + 48} ${top + 48}" role="img" aria-label="${n}"><path d="M0 ${back}l40-${back}h${wide}L${wide} ${back}z" fill="#3a4859"/><path d="M${wide} ${back}l40-${back}v${top - back + 14}L${wide} ${top + 14}z" fill="#1b2532"/><path d="${end}" fill="#101821" stroke="#5ea9df" stroke-width="2.5" stroke-linejoin="round"/>${n ? Array.from({ length: n }, (_, i) => `<text x="${i * w + w / 2}" y="${top + 26}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">${i + 1}</text>`).join('') : ''}</svg>`;
}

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
      const part = id === 'filter' ? 'cabin air filter' : id === 'battery' ? '12V car battery' : r.part_en || 'trim clip';
      const hint = r.missing === 'year' ? t('ما ذكرت السنة. قولها لتطلع الصور أدق.') : r.missing === 'part' && id === 'clips' ? t('قول الكبسة لأي محل بالسيارة لتطلع الصور أدق.') : '';
      say(`<section class="meaning panel"><small>${t('فهمنا عليك')}</small><h2><bdi>${esc(car)}</bdi></h2>${id === 'clips' ? `<p>${esc(r.part_ar)} · <bdi>${esc(part)}</bdi></p>` : ''}${hint ? `<p class="amber">${hint}</p>` : ''}</section>
        <div id="result"></div>`);
      const box = answer.querySelector('#result');
      const part_of = async (place, text, work) => { // each part has its own waiting line and its own error
        place.innerHTML = `<p class="thinking"><i></i>${t(text)}</p>`;
        try { const show = await work(); if (!signal.aborted) show(); } catch (e) { if (!signal.aborted) wrong(e, place); }
      };
      if (id === 'clips') { await part_of(box, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal, [`${car} ${part}`, `${car.split(' ')[0]} ${part} plastic retainer`], { clips: true }); return () => photos(box, list, 4); }); return; }
      if (id === 'lamps') { await part_of(box, 'عم نفتّش عاللمبات…', async () => { const found = await frontBulbs(car, signal); return () => lamps(box, found, signal); }); return; }
      if (id === 'belts') { await part_of(box, 'عم نفتّش عالقشاطات…', async () => { const found = await engineBelts(car, signal); return () => beltCards(box, found); }); return; }
      box.innerHTML = '<div></div><div></div>';
      const [one, two] = box.children;
      if (id === 'battery') await part_of(one, 'عم نفتّش عالبطارية…', async () => { const found = await carBattery(car, signal); return () => batteryCard(one, found); });
      else await part_of(one, 'عم نفتّش عالقياس…', async () => { const sizes = await filterSizes(car, signal); return () => size(one, sizes); });
      if (!signal.aborted) await part_of(two, 'عم نفتّش عالصور…', async () => { const list = await pictures(car, part, signal); return () => photos(two, list, 2); });
    } catch (e) { if (!signal.aborted) wrong(e); }
  }

  // Up to `count` pictures. A clip we have a drawing of shows the drawing first. One that does not open is replaced by the next. A press makes it big.
  function photos(box, list, count) {
    const spare = list.slice(count);
    box.innerHTML = `<h2 class="pill">${t({ clips: 'أشكال الكبسة', filter: 'شكل الفلتر', battery: 'شكل البطارية' }[id])}</h2><div class="photos-found"></div>
      <p class="note">${id === 'clips' ? `${list.length > 1 ? `${t('الأولى هي الأقرب لطلبك.')} ` : ''}${t('الرسمة بتفرجي نوع الكبسة. اللون والقياس ممكن يختلفوا، فاكبس عليها وشوف صورتها الحقيقية قبل ما تشتري.')}` : t('قارنها مع القديمة قبل ما تشتري. اكبس عالصورة لتكبر.')}</p>`;
    const grid = box.querySelector('.photos-found');
    const none = () => { box.innerHTML = `<div class="alert amber"><b>${t('ما لقينا صور منيحة.')}</b>${id === 'clips' ? `<p>${t('جرّب قول محل الكبسة أوضح، متل: كبسات فرش الباب.')}</p>` : ''}</div>`; };
    const fill = (button, x) => {
      const drawn = CLIPS[x.type], sizes = [['للخرم', x.hole], ['الراس', x.head], ['الطول', x.length]].filter(([, n]) => n).map(([name, n]) => `${t(name)} <bdi>${n}</bdi> ${t('ملم')}`).join(' · ');
      button.className = drawn ? 'drawn' : '';
      button.innerHTML = `${drawn ? `<img class="drawing" src="img/clips/${x.type}.webp" alt=""><span class="name"><b>${t(drawn)}</b>${sizes ? `<small>${sizes}</small>` : ''}${x.sure ? '' : `<small class="amber">${t('مش أكيد لسيارتك')}</small>`}<small class="press">${t('اكبس للصورة الحقيقية')}</small></span>` : ''}
        <img class="real" alt="${esc(x.title)}" referrerpolicy="no-referrer"><span class="real"><bdi>${esc(x.title)}</bdi><small><bdi>${esc(site(x.page))}</bdi></small></span>`;
      const img = button.querySelector('img.real');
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

  // One card for each light. The codes come first, the pictures follow.
  function lamps(box, found, signal) {
    const lights = Object.keys(LIGHTS).filter((x) => found[x]);
    if (!lights.length) { box.innerHTML = `<div class="alert amber"><b>${t('ما لقينا كود أكيد.')}</b><p>${t('ما منحزر. الكود مكتوب عاللمبة القديمة.')}</p></div>`; return; }
    const sites = [...new Set(lights.flatMap((x) => found[x].flatMap((b) => b.sites)))];
    box.innerHTML = `${lights.map((x) => `<section class="panel lamp"><h2>${t(LIGHTS[x])}</h2>${found[x].map((b) => `<div><span class="photo" data-code="${esc(b.code)}"><i class="spin"></i></span><span><b><bdi>${esc(b.code)}</bdi></b>
        <small>${t(xenon(b.code) ? 'زينون' : 'لمبة عادية')}${otherCode(b.code) ? ` · <bdi>${otherCode(b.code)}</bdi>` : ''}</small></span></div>`).join(`<p class="amber">${t('أو')}</p>`)}</section>`).join('')}
      <p class="note">${t('من:')} <bdi>${sites.slice(0, 4).map(esc).join(' · ')}</bdi></p>
      <p class="note">${t('الكود من الإنترنت وممكن يغلط، وممكن يختلف بين السيارة الأميركية والأوروبية. تأكد من المكتوب عاللمبة القديمة قبل ما تشتري.')}</p>`;
    for (const code of new Set(lights.flatMap((x) => found[x].map((b) => b.code)))) {
      const places = [...box.querySelectorAll('.photo')].filter((x) => x.dataset.code === code);
      const none = (place) => place.remove(); // the code is the answer, a missing picture is no error
      bulbPictures(code, signal).then((list) => {
        for (const place of places) {
          const left = [...list], img = new Image();
          img.alt = code;
          img.referrerPolicy = 'no-referrer';
          img.onload = () => place.replaceChildren(img);
          img.onerror = () => { if (left.length) img.src = left.shift(); else none(place); };
          img.onerror();
        }
      }, () => places.forEach(none));
    }
  }

  function batteryCard(box, found) {
    if (!found.length) { box.innerHTML = `<div class="alert amber"><b>${t('ما لقينا بطارية أكيدة.')}</b><p>${t('ما منحزر. الأرقام مكتوبة عالبطارية القديمة.')}</p></div>`; return; }
    const row = (name, value) => (value ? `<p>${t(name)} <b><bdi dir="ltr">${esc(value)}</bdi></b></p>` : '');
    box.innerHTML = `${found.map((b) => `<section class="panel power">${b.ah ? `<b><bdi dir="ltr">${b.ah} Ah</bdi></b>` : `<b><bdi>${esc(b.size)}</bdi></b>`}
        ${row('قوة التشغيل:', b.cca && `${b.cca} A`)}${row('الحجم:', b.ah && b.size)}${row('القياس بالسنتي:', b.cm)}${b.kind === 'normal' ? '' : row('النوع:', b.kind.toUpperCase())}
        <small>${t('من:')} <bdi>${b.sites.slice(0, 3).map(esc).join(' · ')}</bdi></small></section>`).join(`<p class="amber or">${t('أو')}</p>`)}
      <p class="note">${t('الأرقام من الإنترنت وممكن تغلط. قارنها مع البطارية القديمة، وشوف الزايد عأي ميلة.')}</p>`;
  }

  function beltCards(box, found) {
    if (!found.length) { box.innerHTML = `<div class="alert amber"><b>${t('ما لقينا قياس قشاط أكيد.')}</b><p>${t('ما منحزر. الرقم مكتوب عضهر القشاط القديم. وجرّب قول قوة الموتور كمان، متل 1.8.')}</p></div>`; return; }
    box.innerHTML = `${found.map(({ drives, options }) => `<section class="panel belt"><h2>${t('قشاط')} ${drives.length ? drives.map((x) => t(TURNS[x])).join(' + ') : t('الموتور')}</h2>${options.map((b) => `<div>${ribs(b)}<b><bdi dir="ltr">${esc(b.name)}</bdi></b>
        <p>${b.ribs ? t('{n} خطوط من جوّا', { n: b.ribs }) : t('أملس، بلا خطوط')} · ${t('الطول')} <bdi dir="ltr">${b.mm / 10}</bdi> ${t('سم')}${b.both ? ` · ${t('خطوط من الميلتين')}` : ''}</p>
        ${b.engines.length ? `<small>${t('لموتور:')} <bdi>${b.engines.slice(0, 3).map(esc).join(' · ')}</bdi></small>` : ''}</div>`).join(`<p class="amber">${t('أو')}</p>`)}</section>`).join('')}
      <p class="note">${t('من:')} <bdi>${[...new Set(found.flatMap((x) => x.options.flatMap((b) => b.sites)))].slice(0, 4).map(esc).join(' · ')}</bdi></p>
      <p class="note">${t('القياس بيختلف حسب الموتور، ومن الإنترنت وممكن يغلط. تأكد من الرقم اللي عضهر القشاط القديم قبل ما تشتري.')}</p>`;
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
export const lampsScreen = partScreen('lamps');
export const batteryScreen = partScreen('battery');
export const beltsScreen = partScreen('belts');
