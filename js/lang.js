// Interface language. The Arabic text itself is the key, English lives in en.js.
import { EN } from './en.js';
const KEY = 'assi.lang';
export const lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar';
document.documentElement.lang = lang;
document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';

export const missing = new Set(); // texts without English, checked by the tests
// t('من {n}', { n: 5 })
export function t(text, data) {
  if (!(text in EN)) missing.add(text);
  const out = lang === 'en' ? EN[text] ?? text : text;
  return data ? out.replace(/\{(\w+)\}/g, (all, key) => data[key] ?? all) : out;
}
export function setLang(next) { localStorage.setItem(KEY, next); location.reload(); }
