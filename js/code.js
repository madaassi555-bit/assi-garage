// Fault code dictionary: search, and the page of one code. Works without a car.
import { t } from './lang.js';
import { cleanCode, explain, search } from './codes.js';
import { frameTable, name } from './check.js';
import { esc, go, icon, top } from './ui.js';

const COMMON = ['P0300', 'P0171', 'P0420', 'P0128', 'P0562', 'P0532'];
let last = ''; // stays when coming back from a code
const item = (c) => `<button class="fault" data-code="${c.code}"><bdi class="code">${c.code}</bdi><span><b>${name(c)}</b></span>${icon('next')}</button>`;

// Search field with its list. Used by the search screen and by iPhones (connect.js).
export function searchBox(el) {
  el.innerHTML = `<label class="search">${icon('search')}<input type="search" placeholder="${t('مثلاً P0301 أو مكيف')}" aria-label="${t('كود أو كلمة')}" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="search"></label><div class="found"></div>`;
  const input = el.querySelector('input'), list = el.querySelector('.found');
  const draw = () => {
    last = input.value;
    const exact = cleanCode(last);
    const hits = search(last);
    if (exact && !hits.some((h) => h.code === exact)) hits.unshift(explain(exact));
    list.innerHTML = !last.trim() ? `<h2 class="pill">${t('أكواد بتجي كتير')}</h2>${COMMON.map((c) => item(explain(c))).join('')}`
      : hits.length ? hits.map(item).join('') : last.trim().length < 2 ? '' : `<p class="note">${t('ما لقينا شي لـ «{q}». الكود حرف وأربع أرقام، متل P0301.', { q: esc(last.trim()) })}</p>`;
  };
  input.value = last;
  input.oninput = draw;
  input.onkeydown = (e) => { if (e.key === 'Enter') { input.blur(); const c = cleanCode(input.value); if (c) go('code', { code: c }); } };
  list.onclick = (e) => { const b = e.target.closest('[data-code]'); if (b) go('code', { code: b.dataset.code }); };
  draw();
}

export function searchScreen(el) {
  el.innerHTML = `${top(t('شرح الأكواد'))}<div id="box"></div>`;
  searchBox(el.querySelector('#box'));
}

export function codeScreen(el, { code, frame }) {
  const c = explain(code);
  el.innerHTML = `${top(`<bdi>${code}</bdi>`)}
    <section class="meaning"><small>${c.area}</small><h2>${name(c)}</h2></section>
    ${c.danger ? `<div class="alert red"><b>${t('ما تمشي بالسيارة قبل ما تفحصها')}</b></div>` : ''}
    ${c.known ? `<h2 class="pill">${t('شو ممكن يكون السبب')}</h2><ol class="causes">${c.causes.map((x) => `<li>${x}</li>`).join('')}</ol>
      <p class="note">${t('الكود بيدلّك وين تبلّش، مش دايماً أي قطعة تغيّر.')}</p>`
    : c.company ? `<p>${t('معنى هالكود بيختلف من شركة لشركة. فتّش عنو مع ماركة السيارة وموديلها وسنتها.')}</p>`
    : `<p>${t('هالكود مش بالقاموس بعد. فتّش عنو مع ماركة السيارة وموديلها.')}</p>`}
    ${frame?.values.length ? frameTable(frame) : ''}`;
}
