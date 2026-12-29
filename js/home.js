// Home screen. A new section of the app is one more entry in SECTIONS (and its screen in app.js).
import { t, lang, setLang } from './lang.js';
import { app } from './native.js';
import { canConnect } from './car.js';
import { withCar } from './connect.js';
import { searchBox } from './code.js';
import { SERVICES } from './shop.js';
import { go, icon } from './ui.js';

const LATEST = 'https://github.com/madaassi555-bit/assi-garage/releases/latest';
const isAndroid = /Android/.test(navigator.userAgent);
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

const SECTIONS = [
  { id: 'check', look: 'main', name: 'افحص السيارة', text: 'أعطال، حرارة وبطارية', photo: 'scanner', car: true },
  { id: 'live', look: 'half', name: 'قراءات مباشرة', photo: 'gauges', car: true },
  { id: 'search', look: 'half dark', name: 'شرح الأكواد', word: 'P0301' },
];

export function homeScreen(el) {
  // Without the Android app there is no Bluetooth, so the website is the code dictionary only.
  el.innerHTML = `<button id="lang">${lang === 'en' ? 'عربي' : 'English'}</button>
    <header class="sign"><img class="car" src="img/car.svg" alt=""><h1><img src="img/name.svg" alt="${t('عاصي للمكيفات')}"></h1><p class="ribbon"><span>${t('لخدمات السيارات المتكاملة')}</span></p></header>
    ${canConnect ? `<nav class="sections">${SECTIONS.map((s) => `<button class="section ${s.look}" data-id="${s.id}"><span><b>${t(s.name)}</b>${s.text ? `<small>${t(s.text)}</small>` : ''}</span>
      ${s.photo ? `<img src="img/${s.photo}.jpg" alt="">` : `<bdi class="code">${s.word}</bdi>`}</button>`).join('')}</nav>` : `<h2 class="ask">${t('شو الكود يلي طلع؟')}</h2><div id="box"></div>`}
    ${!app && isApple && !installed ? `<p class="panel">${t('لتحطها عالشاشة متل تطبيق: اكبس زر المشاركة تحت، وبعدين «إضافة إلى الشاشة الرئيسية».')}</p>` : ''}
    ${!app && isAndroid ? `<a class="big" href="${LATEST}/download/AssiGarage.apk">${t('نزّل تطبيق الأندرويد')}</a>` : ''}
    <button class="shop" id="shop"><h2 class="pill">${t('خدمات المحل')}${icon('flake')}</h2><span class="strip">${SERVICES.map((s) => `<span><img src="img/${s.photos[0]}.jpg" alt=""><small>${t(s.name)}</small></span>`).join('')}</span></button>
    <p class="since">${t('خدمتكم شرف لنا')} · ${t('تأسست سنة 1955')}</p>
    ${app ? `<a class="update" href="${LATEST}">${t('شوف إذا في نسخة أجدد')}</a>` : ''}`;
  el.querySelector('#lang').onclick = () => setLang(lang === 'en' ? 'ar' : 'en');
  el.querySelector('#shop').onclick = () => go('shop');
  el.querySelectorAll('.section').forEach((b) => b.addEventListener('click', () => {
    const s = SECTIONS.find((x) => x.id === b.dataset.id);
    if (s.car) withCar(s.id); else go(s.id);
  }));
  const box = el.querySelector('#box');
  if (box) searchBox(box);
}
