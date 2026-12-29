// What the shop does, taken from its sign. Add a service or a line here and it shows up by itself.
import { t } from './lang.js';
import { icon, top } from './ui.js';

export const SERVICES = [
  { icon: 'flake', name: 'المكيفات', photos: ['compressor', 'gas'], items: ['تصليح مكيفات', 'تعبئة غاز'] },
  { icon: 'bolt', name: 'كهرباء السيارات', photos: ['batteries', 'led'], items: ['بطاريات', 'لمبات LED'] },
  { icon: 'drop', name: 'صيانة واستهلاك', photos: ['oil', 'wiper'], items: ['زيوت', 'مساحات'] },
  { icon: 'car', name: 'إكسسوارات', photos: ['scanner', 'radiator'], items: ['زينة سيارات', 'كليبسات فرش', 'كبسات زجاج', 'فحص سكانر'] },
];
const VALUES = ['خبرة', 'أمانة', 'ضمان', 'جودة عالية', 'أسعار مناسبة', 'خدمة سريعة'];

export function shopScreen(el) {
  el.innerHTML = `${top(t('خدمات المحل'))}<img class="cool" src="img/cooling.jpg" alt="">
    ${SERVICES.map((s) => `<section class="service"><h2 class="pill">${t(s.name)}${icon(s.icon)}</h2>
      <div class="photos">${s.photos.map((p) => `<img src="img/${p}.jpg" alt="">`).join('')}</div>
      <ul>${s.items.map((i) => `<li>${t(i)}</li>`).join('')}</ul></section>`).join('')}
    <ul class="promise">${VALUES.map((v) => `<li>${t(v)}</li>`).join('')}</ul>
    <p class="since">${t('خدمتكم شرف لنا')}<br><b>${t('تأسست سنة 1955')}</b></p>`;
}
