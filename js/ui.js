// Screens and moving between them. A screen is a function (el, args) that fills el and may return a cleanup function.
import { t } from './lang.js';
import { app } from './native.js';

const el = document.getElementById('screen');
const screens = {};
const stack = [];
let cleanup;

export const addScreens = (more) => Object.assign(screens, more);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const isTop = (name) => stack.at(-1)?.name === name;

function show(scroll = 0) {
  cleanup?.();
  const { name, args } = stack.at(-1);
  el.dataset.screen = name;
  el.innerHTML = '';
  cleanup = screens[name](el, args);
  scrollTo(0, scroll);
}
export function go(name, args) {
  if (stack.length) {
    stack.at(-1).scroll = scrollY;
    if (!app) history.pushState(null, '');
  }
  stack.push({ name, args });
  show();
}
export function replace(name, args) { stack[stack.length - 1] = { name, args }; show(); }
export const redraw = () => show(scrollY);
function pop() {
  if (stack.length < 2) return false;
  stack.pop();
  show(stack.at(-1).scroll);
  return true;
}
export const back = () => (app ? pop() : history.back());
if (!app) addEventListener('popstate', pop);
globalThis.appBack = pop; // the phone's back button

const ICONS = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  back: '<path d="M9 5l7 7-7 7"/>', next: '<path d="M15 5l-7 7 7 7"/>', ok: '<path d="M5 13l4.5 4.5L19 7"/>',
  bad: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.2"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.6-4.6"/>',
  flake: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', drop: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  car: '<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2"/>', blue: '<path d="M7 7.500l10 9L12 21V3l5 4.500-10 9"/>',
};
export const icon = (name) => `<svg class="icon i-${name}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

// Top of every inner screen: back button and title.
export const top = (title) => `<header class="top"><button class="back" aria-label="${t('رجوع')}">${icon('back')}</button><h1>${title}</h1></header>`;
el.addEventListener('click', (e) => { if (e.target.closest('.back')) back(); });

// Question before something that cannot be undone. Resolves true or false.
export function ask(title, text, yes) {
  const box = document.createElement('dialog');
  box.innerHTML = `<h2>${title}</h2><p>${text}</p><button class="big danger" value="yes">${yes}</button><button class="big quiet" value="no">${t('لا، رجوع')}</button>`;
  document.body.append(box);
  box.showModal();
  const old = globalThis.appBack;
  return new Promise((ok) => {
    const end = (v) => { globalThis.appBack = old; box.remove(); ok(v); return true; };
    globalThis.appBack = () => end(false);
    box.addEventListener('cancel', () => end(false));
    box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) end(b.value === 'yes'); });
  });
}
