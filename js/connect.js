// Choosing the OBD adapter and connecting to the car. Afterwards it opens the screen in args.next.
import { t } from './lang.js';
import { app } from './native.js';
import { car, connect, connectDemo, disconnect, lastAdapter, onBluetoothState } from './car.js';
import { esc, go, icon, isTop, replace, top } from './ui.js';

// Opens a screen that needs the car, through the connect screen when there is no car yet.
export const withCar = (next) => (car.obd ? go(next) : go('connect', { next }));

const ERRORS = {
  bluetooth: ['ما قدرنا نوصل لقطعة الـ OBD', 'تأكد إنها مشبوكة بالسيارة ولمبتها مضوية، وما في تلفون تاني شابك عليها.'],
  adapter: ['القطعة ما عم تجاوب', 'شيلها من السيارة، نطور ٥ ثواني، ورجّع شبكها.'],
  car: ['القطعة شغّالة، بس السيارة ما جاوبت', 'دوّر السويتش (ON) أو شغّل المحرك وجرّب مرة تانية.'],
  closed: ['انقطع الاتصال', 'تأكد إن القطعة ثابتة محلها وجرّب مرة تانية.'],
};

export function connectScreen(el, { next, error }) {
  let alive = true, busy = false;
  if (error) disconnect();

  function draw(failed = error) {
    const state = app ? app.btState() : 'none';
    let body = '';
    if (state === 'denied') body = `<button class="big" id="allow">${icon('blue')}${t('اسمح بالبلوتوث')}</button>`;
    else if (state === 'off') body = `<button class="big" id="allow">${icon('blue')}${t('شغّل البلوتوث')}</button>`;
    else if (state === 'ready') body = devices();
    else body = `<p class="note">${t('ما في بلوتوث على هالجهاز.')}</p>`;
    el.innerHTML = `${top(t('شبك السيارة'))}
      ${failed ? `<div class="alert red"><b>${t(ERRORS[failed][0])}</b><p>${t(ERRORS[failed][1])}</p></div>` : ''}
      <ol class="steps"><li>${t('شبك قطعة الـ OBD تحت الدركسيون')}</li><li>${t('دوّر السويتش (ON) أو شغّل المحرك')}</li><li>${t('اختار القطعة من هون')}</li></ol>
      ${body}
      <button class="big quiet" id="demo-go">${t('جرّب التطبيق بدون سيارة')}</button>`;
    el.querySelector('#allow')?.addEventListener('click', () => app.btAsk());
    el.querySelector('#pair')?.addEventListener('click', () => app.btSettings());
    el.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', () => start((p) => connect(b.dataset.to, p))));
    el.querySelector('#demo-go').onclick = () => start((p) => connectDemo(p));
  }

  function devices() {
    const looks = (d) => (d.address === lastAdapter() ? 2 : /OBD|ELM|V-?LINK|SCAN|KONNWEI/i.test(d.name) ? 1 : 0);
    const list = JSON.parse(app.btDevices()).sort((a, b) => looks(b) - looks(a));
    return `${list.map((d) => `<button class="big ${looks(d) ? '' : 'quiet'}" data-to="${esc(d.address)}">${icon('blue')}<bdi>${esc(d.name || d.address)}</bdi></button>`).join('')}
      <div class="panel"><p>${t(list.some(looks) ? 'القطعة مش هون؟' : 'أول مرة: لازم تعرّف التلفون على القطعة.')}</p>
      <p>${t('افتح البلوتوث، اختار OBDII، والرقم السري 1234 أو 0000، وبعدين ارجع لهون.')}</p>
      <button class="big quiet" id="pair">${t('افتح إعدادات البلوتوث')}</button></div>`;
  }

  async function start(work) {
    busy = true;
    el.innerHTML = `${top(t('شبك السيارة'))}<div class="wait"><img src="img/car.svg" alt=""><p role="status"></p></div>`;
    const say = el.querySelector('.wait p');
    try {
      await work((step) => { say.textContent = t(step === 1 ? 'عم نوصل للقطعة…' : 'عم نحكي مع السيارة… ممكن تاخد نص دقيقة'); });
      busy = false;
      if (alive) replace(next);
    } catch (e) {
      busy = false;
      if (!ERRORS[e.code]) console.error(e);
      if (alive) draw(ERRORS[e.code] ? e.code : 'closed');
    }
  }

  const refresh = () => { if (alive && !busy && isTop('connect') && document.visibilityState === 'visible') draw(); };
  onBluetoothState(refresh);
  document.addEventListener('visibilitychange', refresh); // back from the Bluetooth settings
  draw();
  return () => { alive = false; document.removeEventListener('visibilitychange', refresh); if (busy) disconnect(); };
}
