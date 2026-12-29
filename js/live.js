// Live values: three big dials, and all other sensors on their own screen.
import { t } from './lang.js';
import { app } from './native.js';
import { car } from './car.js';
import { go, replace, top } from './ui.js';

export const HOT = 110; // °C, engine too hot
// pid: [name, unit, digits after the point]
export const SENSORS = {
  '0C': ['دورات المحرك', 'RPM', 0], '05': ['حرارة المحرك', '°C', 0], '0D': ['السرعة', 'km/h', 0], '04': ['حمل المحرك', '%', 0],
  '06': ['تصحيح البنزين السريع (جهة 1)', '%', 1], '07': ['تصحيح البنزين الطويل (جهة 1)', '%', 1],
  '08': ['تصحيح البنزين السريع (جهة 2)', '%', 1], '09': ['تصحيح البنزين الطويل (جهة 2)', '%', 1],
  '14': ['حساس الأكسجين 1 (جهة 1)', 'V', 2], '15': ['حساس الأكسجين 2 (جهة 1)', 'V', 2], '16': ['حساس الأكسجين 3', 'V', 2], '17': ['حساس الأكسجين 4', 'V', 2],
  '18': ['حساس الأكسجين 5', 'V', 2], '19': ['حساس الأكسجين 6', 'V', 2], '1A': ['حساس الأكسجين 7', 'V', 2], '1B': ['حساس الأكسجين 8', 'V', 2],
  '24': ['خلطة الهوا (لامبدا، جهة 1)', 'λ', 2], '28': ['خلطة الهوا (لامبدا، حساس 5)', 'λ', 2],
  '10': ['كمية الهوا (MAF)', 'g/s', 1], '0B': ['ضغط الهوا (MAP)', 'kPa', 0], '0F': ['حرارة الهوا الداخل', '°C', 0], '46': ['حرارة الجو', '°C', 0],
  '11': ['فتحة الثروتل', '%', 0], '0E': ['توقيت الشرار', '°', 1], '0A': ['ضغط البنزين', 'kPa', 0], '23': ['ضغط البنزين العالي', 'kPa', 0],
  '2F': ['مستوى البنزين', '%', 0], '5E': ['صرف البنزين', 'L/h', 1], '5C': ['حرارة الزيت', '°C', 0], '33': ['ضغط الجو', 'kPa', 0], '42': ['فولت الكمبيوتر', 'V', 1],
};
const ORDER = ['0C', '05', '0D', '04', '06', '07', '08', '09', '14', '15', '16', '17', '18', '19', '1A', '1B', '24', '28', '10', '0B', '0F', '46', '11', '0E', '0A', '23', '2F', '5E', '5C', '33', '42'];
export const show = (pid, v) => `${v.toFixed(SENSORS[pid][2])} ${SENSORS[pid][1]}`;

// What the voltage means, with the engine running or not.
export function batteryState(v, rpm) {
  if (rpm > 300) {
    return v > 15.2 ? { tone: 'red', text: t('الشحن عالي') } : v < 12.8 ? { tone: 'red', text: t('الشحن ضعيف') }
      : v < 13.2 ? { tone: 'amber', text: t('الشحن خفيف') } : { tone: 'green', text: t('الشحن منيح') };
  }
  return v < 11.8 ? { tone: 'red', text: t('البطارية ضعيفة') } : v < 12.3 ? { tone: 'amber', text: t('البطارية بدها شحن') } : { tone: 'green', text: t('البطارية منيحة') };
}

// Repeats `work` while the screen is open, and leaves it when the car is gone.
function keepReading(name, work) {
  let alive = true;
  app?.keepAwake(true);
  (async () => {
    try {
      while (alive) {
        if (!car.obd) throw Object.assign(new Error(), { code: 'closed' });
        await work(car.obd, () => alive);
        await new Promise((ok) => setTimeout(ok, 60));
      }
    } catch (e) {
      if (!e.code) console.error(e);
      if (alive) replace('connect', { next: name, error: 'closed' });
    }
  })();
  return () => { alive = false; app?.keepAwake(false); };
}

const ARC = 'M20 84A46 46 0 1 1 100 84'; // three quarters of a circle
const dial = (id, label, wide) => `<div class="dial ${wide}" id="${id}"><svg viewBox="0 0 120 92" aria-hidden="true"><path class="track" pathLength="100" d="${ARC}"/><path class="fill" pathLength="100" d="${ARC}"/></svg>
  <b><bdi>--</bdi></b><bdi class="unit"></bdi><span>${label}</span><em></em></div>`;
function turn(el, id, text, unit, part, tone, hint = '') {
  const d = el.querySelector(`#${id}`);
  d.dataset.tone = tone;
  d.querySelector('b bdi').textContent = text;
  d.querySelector('.unit').textContent = unit;
  d.querySelector('.fill').style.strokeDasharray = `${Math.max(0, Math.min(1, part)) * 100} 200`;
  d.querySelector('em').textContent = hint;
}

export function liveScreen(el) {
  el.innerHTML = `${top(t('قراءات مباشرة'))}<div class="alert red" id="hot" hidden><b>${t('المحرك حامي كتير!')}</b><p>${t('طفّي المحرك، وما تفتح غطا الرادياتور وهو حامي.')}</p></div>
    <div class="dials">${dial('heat', t('حرارة المحرك'), 'wide')}${dial('volts', t('البطارية والشحن'), '')}${dial('rpm', t('دورات المحرك'), '')}</div>
    <button class="big quiet" id="more">${t('كل الحساسات')}</button>`;
  el.querySelector('#more').onclick = () => go('sensors');
  let round = 0, rpm = null, missed = 0;
  const none = (id, supported) => turn(el, id, '--', '', 0, '', t(supported ? 'السيارة ما عم تجاوب' : 'السيارة ما بتعطي هالقراءة'));
  return keepReading('live', async (obd, alive) => {
    const has = (p) => obd.supported.has(p);
    if (has('0C')) {
      rpm = await obd.value('0C');
      missed = rpm == null ? missed + 1 : 0;
      if (alive() && missed >= 3) none('rpm', true); // never leave an old number on the screen
      else if (alive() && rpm != null) turn(el, 'rpm', String(Math.round(rpm)), 'RPM', rpm / 7000, rpm > 6000 ? 'red' : 'blue', rpm < 300 ? t('المحرك مطفي') : '');
    } else if (!round) none('rpm');
    if (round % 4 === 0) {
      const heat = has('05') ? await obd.value('05') : null;
      if (alive() && heat != null) {
        turn(el, 'heat', String(Math.round(heat)), '°C', (heat - 20) / 110, heat >= HOT ? 'red' : heat < 70 ? 'blue' : 'green', t(heat >= HOT ? 'حامي كتير' : heat < 70 ? 'بعدو بارد' : 'طبيعي'));
        el.querySelector('#hot').hidden = heat < HOT;
      } else if (alive()) none('heat', has('05'));
      const volts = await obd.volts();
      if (alive() && volts != null) {
        const s = batteryState(volts, rpm);
        turn(el, 'volts', volts.toFixed(1), 'V', (volts - 10) / 6, s.tone, s.text);
      }
    }
    round++;
  });
}

export function sensorsScreen(el) {
  const pids = ORDER.filter((p) => car.obd?.supported.has(p));
  el.innerHTML = `${top(t('كل الحساسات'))}<p class="note">${t('هودي الحساسات اللي بتعطيها هالسيارة.')}</p>
    <dl class="values">${pids.map((p) => `<div data-pid="${p}"><dt>${t(SENSORS[p][0])}</dt><dd><bdi>--</bdi></dd></div>`).join('')}</dl>
    <p class="note">${t('تصحيح البنزين الطبيعي بين -10 و +10. أكتر من هيك الخلطة فقيرة، وأقل من هيك غنية.')}</p>`;
  return keepReading('sensors', async (obd, alive) => {
    for (const pid of pids) {
      const v = await obd.value(pid);
      if (!alive()) return;
      const cell = el.querySelector(`[data-pid="${pid}"] dd`);
      cell.firstChild.textContent = v == null ? '--' : show(pid, v);
      cell.className = (['06', '07', '08', '09'].includes(pid) && v != null && Math.abs(v) > 10) ? 'amber' : (pid === '05' && v != null && v >= HOT) ? 'red' : '';
    }
  });
}
