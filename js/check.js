// "Check the car": reads the faults, shows them, and clears them.
import { t } from './lang.js';
import { car } from './car.js';
import { explain } from './codes.js';
import { ask, go, icon, replace, top } from './ui.js';
import { SENSORS, show as showValue, batteryState, keepReading, HOT } from './live.js';

export function checkScreen(el, args = {}) {
  let alive = true;
  el.innerHTML = `${top(t('فحص السيارة'))}<div class="wait"><img src="img/car.svg" alt=""><p role="status"></p><progress max="5" value="0"></progress></div>`;
  const say = el.querySelector('.wait p'), bar = el.querySelector('progress');
  const texts = ['', 'لمبة المحرك…', 'الأعطال الموجودة…', 'أعطال عم تبلّش…', 'الحرارة والبطارية…'];
  (async () => {
    const { obd } = car;
    try {
      if (!obd) throw Object.assign(new Error(), { code: 'closed' });
      const r = await obd.check((n) => { say.textContent = t(texts[n]); bar.value = n; });
      const has = (p) => obd.supported.has(p);
      r.heat = has('05') ? await obd.value('05') : null;
      r.rpm = has('0C') ? await obd.value('0C') : null;
      r.volts = await obd.volts();
      r.cleared = args.cleared;
      if (alive) replace('result', r);
    } catch (e) {
      if (!e.code) console.error(e);
      if (alive) replace('connect', { next: 'check', error: 'closed' });
    }
  })();
  return () => { alive = false; };
}

const row = (code, kind) => {
  const c = explain(code);
  return `<button class="fault" data-code="${code}"><bdi class="code">${code}</bdi><span><b>${name(c)}</b><small>${kind}</small></span>${icon('next')}</button>`;
};
export const name = (c) => (c.known ? c.name : c.company ? t('كود خاص بشركة السيارة') : c.area);

export function resultScreen(el, r) {
  const found = r.stored.length + r.pending.length + r.permanent.length;
  const [tone, title, text] = r.stored.length ? ['red', t(r.stored.length === 1 ? 'في عطل واحد' : 'في {n} أعطال', { n: r.stored.length }), t('اكبس على العطل لتشوف شو معناه.')]
    : !r.sure ? ['amber', t('ما قدرنا نتأكد'), t(r.count ? 'السيارة عم تقول في عطل، بس ما عطتنا الكود. عيد الفحص.' : 'السيارة ما عطتنا جواب واضح عن الأعطال. عيد الفحص.')]
    : found || r.light ? ['amber', t('ما في عطل ثابت'), t(found ? 'بس في شي لازم تنتبهلو.' : 'بس لمبة المحرك مضوية. عيد الفحص.')]
    : ['green', t('ما في أعطال'), t('كمبيوتر السيارة ما مسجّل ولا عطل.')];
  el.innerHTML = `${top(t('نتيجة الفحص'))}
    ${r.cleared ? `<p class="note">${t('انمسحت الأعطال، وهيدا الفحص الجديد.')}</p>` : ''}
    <section class="verdict ${tone}">${icon(tone === 'green' ? 'ok' : 'bad')}<h2>${title}</h2><p>${text}</p></section>
    ${r.stored.map((c) => row(c, t('عطل ثابت'))).join('')}
    ${r.pending.map((c) => row(c, t('عم يبلّش، بعدو مش ثابت'))).join('')}
    ${r.permanent.map((c) => row(c, t('بينمحى لحالو بعد التصليح والمشي'))).join('')}
    <h2 class="pill">${t('هلّق بالسيارة')}</h2>
    <div class="alert red" id="hot" hidden><b>${t('المحرك حامي كتير!')}</b><p>${t('طفّي المحرك، وما تفتح غطا الرادياتور وهو حامي.')}</p></div>
    <div class="facts">${[['heat', 'حرارة المحرك'], ['volts', 'البطارية والشحن'], ['rpm', 'دورات المحرك'], ['light', 'لمبة المحرك']].map(([id, label]) =>
      `<div id="${id}"><small>${t(label)}</small><b><bdi>--</bdi></b><small class="hint"></small></div>`).join('')}</div>
    <p class="note" id="lost" hidden>${t('السيارة مش مشبوكة هلّق.')}</p>
    <button class="big quiet" id="more">${t('كل الحساسات')}</button>
    <button class="big" id="again">${t('افحص مرة تانية')}</button>
    ${r.stored.length || r.pending.length ? `<button class="big danger" id="clear">${t('امسح الأعطال')}</button>` : ''}
    <p class="note">${t('هالفحص للمحرك والجير بس، ما بيشمل الإيرباغ والـ ABS.')}</p>`;
  el.querySelectorAll('.fault').forEach((b) => b.addEventListener('click', () => go('code', { code: b.dataset.code, frame: r.frame?.code === b.dataset.code ? r.frame : null })));
  el.querySelector('#again').onclick = () => (car.obd ? replace('check') : replace('connect', { next: 'check' }));
  el.querySelector('#clear')?.addEventListener('click', () => clear());
  el.querySelector('#more').onclick = () => (car.obd ? go('sensors') : replace('connect', { next: 'check' }));

  // The numbers keep changing while the result is open.
  const put = (id, text, tone = '', hint = '') => {
    const box = el.querySelector(`#${id}`);
    box.querySelector('b').className = tone;
    box.querySelector('bdi').textContent = text;
    box.querySelector('.hint').textContent = hint;
  };
  const heat = (v) => {
    el.querySelector('#hot').hidden = !(v >= HOT);
    if (v == null) put('heat', '--'); else put('heat', showValue('05', v), v >= HOT ? 'red' : v < 70 ? '' : 'green', t(v >= HOT ? 'حامي كتير' : v < 70 ? 'بعدو بارد' : 'طبيعي'));
  };
  const rpm = (v) => { if (v == null) put('rpm', '--'); else put('rpm', String(Math.round(v)), '', v < 300 ? t('المحرك مطفي') : ''); };
  const volts = (v, speed) => { if (v == null) put('volts', '--'); else { const s = batteryState(v, speed); put('volts', `${v.toFixed(1)} V`, s.tone, s.text); } };
  if (r.light != null) put('light', t(r.light ? 'مضوية' : 'مطفية'), r.light ? 'red' : '');
  if (car.obd) { heat(r.heat); rpm(r.rpm); volts(r.volts, r.rpm); }
  let round = 0, missed = 0, speed = r.rpm;
  r.heat = r.rpm = r.volts = null; // coming back to this screen must not show old numbers
  const stop = keepReading(async (obd, alive) => {
    if (obd.supported.has('0C')) {
      const v = await obd.value('0C');
      if (!alive()) return;
      missed = v == null ? missed + 1 : 0;
      if (v != null) { speed = v; rpm(v); } else if (missed >= 3) { speed = null; rpm(null); }
    }
    if (round++ % 4 === 0) {
      const h = obd.supported.has('05') ? await obd.value('05') : null;
      const v = await obd.volts();
      if (alive()) { heat(h); volts(v, speed); }
    }
  }, () => { heat(null); rpm(null); volts(null); el.querySelector('#lost').hidden = false; }); // the faults stay on the screen

  return stop;

  async function clear() {
    if (!car.obd) { replace('connect', { next: 'check', error: 'closed' }); return; }
    if (!await ask(t('تمسح الأعطال؟'), t('صلّح العطل قبل. المسح بيمحي كمان القراءات المحفوظة، وإذا العطل ما تصلّح بيرجع. طفّي المحرك وخلّي السويتش ON.'), t('إيه، امسح'))) return;
    const button = el.querySelector('#clear');
    button.disabled = true;
    button.textContent = t('عم نمسح…');
    let done = false;
    try { done = await car.obd.clear(); } catch (e) { if (el.contains(button)) replace('connect', { next: 'check', error: 'closed' }); return; }
    if (!el.contains(button)) return;
    if (done) { replace('check', { cleared: true }); return; }
    button.disabled = false;
    button.textContent = t('امسح الأعطال');
    button.insertAdjacentHTML('beforebegin', `<div class="alert red"><b>${t('السيارة ما قبلت المسح')}</b><p>${t('طفّي المحرك، خلّي السويتش ON، وجرّب مرة تانية.')}</p></div>`);
  }
}

// The values the car saved when the fault happened.
export const frameTable = (frame) => `<h2 class="pill">${t('وقت صار العطل')}</h2><dl class="values">${frame.values.map(([pid, v]) =>
  `<div><dt>${t(SENSORS[pid][0])}</dt><dd><bdi>${showValue(pid, v)}</bdi></dd></div>`).join('')}</dl>`;
