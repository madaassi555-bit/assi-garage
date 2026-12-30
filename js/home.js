// Home screen. A new section of the app is one more entry in SECTIONS (and its screen in app.js).
import { t, lang, setLang } from './lang.js';
import { app, APK, LATEST } from './native.js';
import { withCar } from './connect.js';
import { SERVICES } from './shop.js';
import { go, icon } from './ui.js';

const isAndroid = /Android/.test(navigator.userAgent);
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

const SECTIONS = [
  { id: 'check', look: 'main', name: 'افحص السيارة', text: 'أعطال، حرارة وبطارية', photo: 'scanner', car: true },
  { id: 'clips', look: 'half', name: 'كبسات', photo: 'clips' },
  { id: 'filter', look: 'half', name: 'فلتر المكيف', photo: 'filter' },
  { id: 'lamps', look: 'half', name: 'لمبات الضو', photo: 'lamps' },
  { id: 'battery', look: 'half', name: 'البطارية', photo: 'batteries' },
  { id: 'belts', look: 'wide', name: 'قشاطات الموتور', photo: 'belts' },
  { id: 'search', look: 'wide dark', name: 'شرح الأكواد', word: 'P0301' },
];

export function homeScreen(el) {
  // The same in the app and on the website. The website asks about the phone only when a car is needed (connect.js).
  el.innerHTML = `<button id="lang">${lang === 'en' ? 'عربي' : 'English'}</button>
    <header class="sign"><img class="car" src="img/car.svg" alt=""><h1><img src="img/name.svg" alt="${t('عاصي للمكيفات')}"></h1><p class="ribbon"><span>${t('لخدمات السيارات المتكاملة')}</span></p></header>
    <nav class="sections">${SECTIONS.map((s) => `<button class="section ${s.look}" data-id="${s.id}"><span><b>${t(s.name)}</b>${s.text ? `<small>${t(s.text)}</small>` : ''}</span>
      ${s.photo ? `<img src="img/${s.photo}.svg" alt="">` : `<bdi class="code">${s.word}</bdi>`}</button>`).join('')}</nav>
    ${!app && isApple && !installed ? `<p class="panel">${t('لتحطها عالشاشة متل تطبيق: اكبس زر المشاركة تحت، وبعدين «إضافة إلى الشاشة الرئيسية».')}</p>` : ''}
    <button class="shop" id="shop"><h2 class="pill">${t('خدمات المحل')}${icon('flake')}</h2><span class="strip">${SERVICES.map((s) => `<span><img src="img/${s.photos[0]}.svg" alt=""><small>${t(s.name)}</small></span>`).join('')}</span></button>
    <p class="since">${t('خدمتكم شرف لنا')} · ${t('تأسست سنة 1955')}</p>
    ${app ? `<a class="update" href="${LATEST}">${t('شوف إذا في نسخة أجدد')}</a>` : isAndroid ? `<a class="update" href="${APK}">${t('نزّل تطبيق الأندرويد')}</a>` : ''}`;
  el.querySelector('#lang').onclick = () => setLang(lang === 'en' ? 'ar' : 'en');
  el.querySelector('#shop').onclick = () => go('shop');
  el.querySelectorAll('.section').forEach((b) => b.addEventListener('click', () => {
    const s = SECTIONS.find((x) => x.id === b.dataset.id);
    if (s.car) withCar(s.id); else go(s.id, {});
  }));
}
