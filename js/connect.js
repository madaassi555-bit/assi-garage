// Choosing the OBD adapter and connecting to the car. Afterwards it opens the screen in args.next.
// The website first asks: iPhone or Android? An iPhone gets the code search instead, everything else is the same.
import { t } from './lang.js';
import { app, APK } from './native.js';
import { canSerial } from './serial.js';
import { searchBox } from './code.js';
import { car, connect, connectDemo, connectWeb, disconnect, lastAdapter, onBluetoothState } from './car.js';
import { esc, go, icon, isTop, replace, top } from './ui.js';

// Opens a screen that needs the car, through the connect screen when there is no car yet.
export const withCar = (next) => (car.obd ? go(next) : go('connect', { next }));

const PHONE = 'assi.phone'; // the answer is remembered, a small button changes it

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
    const phone = app ? 'app' : localStorage.getItem(PHONE);
    if (!phone) { askPhone(); return; }
    if (phone === 'iphone') { iphone(); return; }
    const state = app ? app.btState() : 'web';
    let body = '';
    if (state === 'denied') body = `<button class="big" id="allow">${icon('blue')}${t('اسمح بالبلوتوث')}</button>`;
    else if (state === 'off') body = `<button class="big" id="allow">${icon('blue')}${t('شغّل البلوتوث')}</button>`;
    else if (state === 'ready') body = devices();
    else if (state === 'web') body = website();
    else body = `<p class="note">${t('ما في بلوتوث على هالجهاز.')}</p>`;
    el.innerHTML = `${top(t('شبك السيارة'))}
      ${failed ? `<div class="alert red"><b>${t(ERRORS[failed][0])}</b><p>${t(ERRORS[failed][1])}</p></div>` : ''}
      <ol class="steps"><li>${t('شبك قطعة الـ OBD تحت الدركسيون')}</li><li>${t('دوّر السويتش (ON) أو شغّل المحرك')}</li><li>${t('اختار القطعة من هون')}</li></ol>
      ${body}
      <button class="big quiet" id="demo-go">${t('جرّب التطبيق بدون سيارة')}</button>${app ? '' : change()}`;
    el.querySelector('#allow')?.addEventListener('click', () => app.btAsk());
    el.querySelector('#pair')?.addEventListener('click', () => app.btSettings());
    el.querySelectorAll('[data-to]').forEach((b) => b.addEventListener('click', () => start((p) => connect(b.dataset.to, p))));
    el.querySelector('#web')?.addEventListener('click', () => start((p) => connectWeb(p)));
    listenChange();
    el.querySelector('#demo-go').onclick = () => start((p) => connectDemo(p));
  }

  function askPhone() {
    el.innerHTML = `${top(t('شبك السيارة'))}<h2 class="ask">${t('شو نوع تلفونك؟')}</h2>
      <div class="phones"><button class="big" data-phone="iphone">${t('آيفون')}</button><button class="big" data-phone="android">${t('أندرويد')}</button></div>`;
    el.querySelectorAll('[data-phone]').forEach((b) => b.addEventListener('click', () => { localStorage.setItem(PHONE, b.dataset.phone); draw(null); }));
  }
  const change = () => `<button class="link" id="change">${t('غيّر نوع التلفون')}</button>`;
  const listenChange = () => el.querySelector('#change')?.addEventListener('click', () => { localStorage.removeItem(PHONE); askPhone(); });

  function iphone() {
    el.innerHTML = `${top(t('شو الكود يلي طلع؟'))}<p class="note">${t('الآيفون ما بيقدر يشبك عالـ OBD. حط الكود هون لتعرف شو العطل.')}</p><div id="box"></div>${change()}`;
    searchBox(el.querySelector('#box'));
    listenChange();
  }

  function website() {
    const get = `<a class="big ${canSerial() ? 'quiet' : ''}" href="${APK}">${t('نزّل تطبيق الأندرويد')}</a>`;
    if (!canSerial()) return `<div class="panel"><p>${t('المتصفح على هالتلفون ما بيقدر يشبك عالقطعة. نزّل التطبيق، هو ذاتو وبيشبك.')}</p>${get}</div>`;
    return `<button class="big" id="web">${icon('blue')}${t('اختار القطعة')}</button>
      <div class="panel"><p>${t('أول مرة: لازم تعرّف التلفون على القطعة.')}</p>
      <p>${t('افتح البلوتوث، اختار OBDII، والرقم السري 1234 أو 0000، وبعدين ارجع لهون.')}</p>
      <p>${t('إذا ما مشي الحال من الموقع، استعمل التطبيق.')}</p>${get}</div>`;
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
      if (e.code === 'cancel') { if (alive) draw(null); return; }
      if (!ERRORS[e.code]) console.error(e);
      if (alive) draw(ERRORS[e.code] ? e.code : 'closed');
    }
  }

  const refresh = () => { if (app && alive && !busy && isTop('connect') && document.visibilityState === 'visible') draw(); };
  onBluetoothState(refresh);
  document.addEventListener('visibilitychange', refresh); // back from the Bluetooth settings
  draw();
  return () => { alive = false; document.removeEventListener('visibilitychange', refresh); if (busy) disconnect(); };
}
