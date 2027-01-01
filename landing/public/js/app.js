// Wallycell landing page. Plain ES modules, no framework.
// All text from the API is put in with textContent (never innerHTML).

import { API_BASE } from './config.js';
import { createApi, ApiError } from './api.js';
import { t, categoryLabel, cartCountLabel, LANGS } from './i18n.js';
import { formatMoney, multiply } from './money.js';
import * as Cart from './cart.js';
import * as Order from './order.js';
import * as Content from './content.js';
import { pickDescription, valueDir } from './description.js';
import * as FX from './fx.js';
import { productDrawing, heroPhones, kindFor } from './art.js';

const api = createApi({ base: API_BASE, storage: safeStorage('session') });

// The single-file preview (opened from disk) has no server to answer /products,
// so there the route lives after the # (#/products?q=x). The deployed site uses real paths.
const PREVIEW = globalThis.WALLYCELL_PREVIEW || null;
const HASH = !!PREVIEW || location.protocol === 'file:';
function here() {
  if (!HASH) return { path: location.pathname, search: location.search };
  const raw = location.hash.slice(1) || '/';
  const i = raw.indexOf('?');
  return { path: i < 0 ? raw : raw.slice(0, i), search: i < 0 ? '' : raw.slice(i) };
}
function setUrl(path, replace) {
  const url = HASH ? '#' + path : path;
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}
const asset = (v) => (PREVIEW && PREVIEW.assets && PREVIEW.assets[v]) || api.resolve(v);

const S = {
  lang: 'en',
  theme: 'light',
  langs: LANGS.slice(),
  profile: null,
  content: Content.indexContent(null),
  cart: Cart.load(safeStorage('local') || memoryStorage()),
  categories: new Set(),
  busy: false,
  waitUntil: 0,
  renderToken: 0,
};

// ---------- small helpers ----------

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function safeStorage(kind) {
  try {
    const s = kind === 'local' ? window.localStorage : window.sessionStorage;
    const probe = '__w';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
const local = safeStorage('local') || memoryStorage();
const session = safeStorage('session') || memoryStorage();

const L = (key, vars) => t(S.lang, key, vars);

// h('a', { class: 'x', href: '/', on: { click } }, 'text', child)
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'href' && HASH && /^\/(?!\/)/.test(v)) el.setAttribute('href', '#' + v);
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
// Numbers, prices and phone numbers stay left to right inside Arabic text.
const bdi = (text, cls) => h('bdi', { class: cls, dir: 'ltr' }, text);
const money = (m, cls) => bdi(formatMoney(m, S.lang), cls || 'price');

function svg(tag, attrs, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  for (const k of kids) el.append(k);
  return el;
}
const ICONS = {
  cart: 'M3 4h2l2.4 10.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2M10 20.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm9 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  phone: 'M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2ZM11 18.5h2',
  headphones: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1v-5Zm16 0h-3v6h2a1 1 0 0 0 1-1v-5Z',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8Zm6 9v4',
  tablet: 'M6 2.5h12a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2ZM11 18.5h2',
  watch: 'M9 2h6l1 4H8l1-4Zm0 20h6l1-4H8l1 4ZM7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
  box: 'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Zm0 0L12 12m0 0 8.5-4.5M12 12v9',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm9 16-4-4',
  pin: 'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4.5V12l3 2',
  call: 'M5 4h3.5l1.7 4.3-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z',
  chat: 'M4 12a8 8 0 1 1 3.3 6.5L4 20l1.3-3.6A8 8 0 0 1 4 12Z',
  check: 'M5 12.5 10 17.5 19.5 7',
  back: 'M15 5l-7 7 7 7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  next: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  cash: 'M3 7h18v10H3V7Zm9 2.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM6 10v4m12-4v4',
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  shield: 'M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4',
  globe: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm-9 9h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z',
};
function icon(name, cls = 'ico') {
  return svg('svg', { viewBox: '0 0 24 24', class: cls, 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { d: ICONS[name] || ICONS.box, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
}

function productName(p) {
  return S.lang === 'ar' && p.nameAr ? p.nameAr : p.name;
}
// nameAr is Arabic: right to left. `name` can be in any script: let the browser decide.
const nameDir = (p) => (S.lang === 'ar' && p.nameAr ? 'rtl' : 'auto');
const nameEl = (tag, p, cls) => h(tag, { class: cls, dir: nameDir(p) }, productName(p));

function hue(id) {
  let x = 0;
  for (const ch of String(id)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x % 6;
}
// Product photos: `images` lists up to 6 paths on the API host, main photo first; [] means no photo.
// Paths get the API base in front (asset). No photo, or one that fails to load: the product's
// drawing is the placeholder, so a product is never shown with a broken or borrowed picture.
const imageUrls = (p) => (Array.isArray(p.images) ? p.images : []).filter((x) => typeof x === 'string').slice(0, 6).map(asset).filter(Boolean);
const drawingFor = (p) => productDrawing(kindFor(p.category), hue(p.id));
// Fills `box` with the photo at `src` (or the drawing). When there is no photo, `box` is labelled "no photo".
function fillArt(box, p, src, alt) {
  const noPhoto = () => {
    box.classList.remove('has-photo');
    box.replaceChildren(drawingFor(p));
    if (alt !== '') { box.setAttribute('role', 'img'); box.setAttribute('aria-label', L('product.noImage')); }
  };
  if (!src) { noPhoto(); return box; }
  const img = h('img', { class: 'pimg', src, alt, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', noPhoto, { once: true });
  box.classList.add('has-photo');
  box.removeAttribute('role'); box.removeAttribute('aria-label');
  box.replaceChildren(img);
  return box;
}
function productArt(p, big) {
  return fillArt(h('div', { class: 'art' + (big ? ' big' : '') }), p, imageUrls(p)[0], productName(p));
}
// Generic studio photos, one per kind of item (AI-made placeholders, see README "Design").
// They show a kind of item on the home page only, never a specific product, so cards keep drawings.
const PHOTO_KINDS = new Set(['phone', 'tablet', 'watch', 'earbuds', 'cable', 'charger', 'case', 'card', 'storage', 'box']);
const localImg = (file) => {
  const key = '/img/' + file;
  if (PREVIEW && PREVIEW.assets && PREVIEW.assets[key]) return PREVIEW.assets[key];
  return location.protocol === 'file:' ? 'img/' + file : key;
};
// If a photo fails to load, the drawing takes its place, so a tile is never empty.
function kindPhoto(kind, tone, cls) {
  if (!PHOTO_KINDS.has(kind)) return productDrawing(kind, tone);
  const img = h('img', { class: 'kind-photo' + (cls ? ' ' + cls : ''), src: localImg(kind + '.webp'), alt: '', loading: 'lazy', decoding: 'async', width: 560, height: 560 });
  img.addEventListener('error', () => img.replaceWith(productDrawing(kind, tone)), { once: true });
  return img;
}
const plainArt = (p, cls) => fillArt(h('div', { class: 'art' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' }), p, imageUrls(p)[0], '');
const cssVar = (el, name, value) => { el.style.setProperty(name, String(value)); return el; };

let toastTimer = 0;
function toast(text, linkText, href) {
  const el = document.getElementById('toast');
  el.replaceChildren(h('span', null, text), linkText ? h('a', { href, class: 'toast-link' }, linkText) : null);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

function storeName() {
  return (S.profile && S.profile.name) || L('site.fallbackName');
}
function setTitle(text) {
  document.title = text ? `${text} · ${storeName()}` : storeName();
}

function waDigits(n) {
  return String(n || '').replace(/\D/g, '');
}
function telHref(n) {
  return 'tel:' + String(n || '').replace(/[^0-9+]/g, '');
}

// ---------- routing ----------

function navigate(path, { replace = false } = {}) {
  setUrl(path, replace);
  route({ focus: true, scroll: true });
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.target || a.hasAttribute('download')) return;
  if (a.getAttribute('href') === '#main') { // skip link: move focus, keep the route
    e.preventDefault();
    document.getElementById('main').focus();
    return;
  }
  let target;
  if (HASH) {
    const raw = a.getAttribute('href') || '';
    if (!raw.startsWith('#/')) return;
    target = new URL(raw.slice(1), 'http://x');
  } else {
    target = new URL(a.href, location.href);
    if (target.origin !== location.origin) return;
  }
  if (!/^\/(products|cart|checkout|order|p\/|$)/.test(target.pathname)) return;
  e.preventDefault();
  closeMenu();
  navigate(target.pathname + target.search);
});
window.addEventListener('popstate', () => route({ focus: true, scroll: false }));

function matchRoute(path) {
  let m;
  if (path === '/' || path === '/index.html') return { name: 'home' };
  if (path === '/products' || path === '/products/') return { name: 'products' };
  if ((m = /^\/products\/([^/]{1,64})\/?$/.exec(path))) return { name: 'product', id: safeDecode(m[1]) };
  if (path === '/cart') return { name: 'cart' };
  if (path === '/checkout') return { name: 'checkout' };
  if (path === '/order/confirmed') return { name: 'done' };
  if ((m = /^\/p\/([A-Za-z0-9_-]{1,64})\/?$/.exec(path))) return { name: 'page', page: m[1] };
  return { name: 'notfound' };
}
function safeDecode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

const PAGES = { home: renderHome, products: renderProducts, product: renderProduct, cart: renderCart, checkout: renderCheckout, done: renderDone, page: renderContentPage, notfound: renderNotFound };

async function route({ focus = false, scroll = false } = {}) {
  const token = ++S.renderToken;
  const r = matchRoute(here().path);
  renderHeader(r.name);
  const main = document.getElementById('main');
  closeDrawer(true);
  document.body.classList.remove('has-buybar');
  if (scroll) window.scrollTo(0, 0);
  try {
    await PAGES[r.name](main, r, () => token === S.renderToken);
  } catch (err) {
    if (token !== S.renderToken) return;
    console.error(err);
    main.replaceChildren(h('div', { class: 'wrap' }, errorBox(err, () => route())));
  }
  if (token === S.renderToken) FX.reveal(main);
  if (focus && token === S.renderToken) {
    const h1 = main.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  }
}

// ---------- header and footer ----------

function closeMenu() {
  const top = document.getElementById('top');
  top.classList.remove('menu-open');
  const b = top.querySelector('.menu-btn');
  if (b) b.setAttribute('aria-expanded', 'false');
}

function renderHeader(current) {
  const top = document.getElementById('top');
  const logo = S.profile && asset(S.profile.logoUrl);
  const pages = Content.contentPages(S.content);
  const navLink = (href, label, active, fallback) =>
    h('a', { href, class: 'nav-link' + (active ? ' active' : ''), 'aria-current': active ? 'page' : null, lang: fallback ? 'en' : null, dir: fallback ? 'ltr' : null }, label);
  const count = Cart.count(S.cart);
  const other = S.langs.find((x) => x !== S.lang);

  const menuBtn = h('button', { class: 'menu-btn icon-btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'nav', 'aria-label': L('nav.menu'),
    on: { click: (e) => { const open = top.classList.toggle('menu-open'); e.currentTarget.setAttribute('aria-expanded', String(open)); } } }, icon('menu'));

  top.replaceChildren(topbar(), h('div', { class: 'wrap top-row' },
    h('a', { class: 'brand', href: '/' },
      logo ? h('img', { class: 'brand-logo', src: logo, alt: '', width: 36, height: 36, decoding: 'async' }) : h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, storeName().trim().charAt(0).toUpperCase()),
      h('span', { class: 'brand-name', dir: 'auto' }, storeName())),
    h('nav', { id: 'nav', class: 'nav', 'aria-label': L('nav.menu') },
      navLink('/', L('nav.home'), current === 'home'),
      navLink('/products', L('nav.products'), current === 'products' || current === 'product'),
      pages.slice(0, 4).map((p) => {
        const title = Content.pageTitle(S.content, p, S.lang);
        return navLink('/p/' + p, title.text, here().path === '/p/' + p, title.fallback);
      })),
    h('form', { class: 'top-search', role: 'search', on: { submit: (e) => {
      e.preventDefault();
      const v = e.currentTarget.elements.sq.value.trim().slice(0, 100);
      navigate('/products' + (v ? '?q=' + encodeURIComponent(v) : ''));
    } } },
      h('label', { for: 'site-q', class: 'sr-only' }, L('products.search')), icon('search', 'search-ico'),
      h('input', { id: 'site-q', name: 'sq', type: 'search', placeholder: L('products.searchPlaceholder'), autocomplete: 'off', maxlength: 100, enterkeyhint: 'search' })),
    h('div', { class: 'top-actions' },
      h('button', { class: 'icon-btn theme-btn', type: 'button', 'aria-label': L(S.theme === 'dark' ? 'theme.toLight' : 'theme.toDark'), on: { click: () => setTheme(S.theme === 'dark' ? 'light' : 'dark') } }, icon(S.theme === 'dark' ? 'sun' : 'moon')),
      other ? h('button', { class: 'lang-btn', type: 'button', lang: other, 'aria-label': L('lang.switchLabel'), on: { click: () => setLang(other) } }, icon('globe'), h('span', null, L('lang.switch'))) : null,
      h('a', { class: 'cart-btn' + (current === 'cart' ? ' active' : ''), href: '/cart', 'aria-label': cartCountLabel(S.lang, count) },
        icon('cart'), count ? h('span', { class: 'badge', 'aria-hidden': 'true' }, bdi(String(count))) : null),
      menuBtn)));
}

function updateCartBadge() {
  renderHeader(matchRoute(here().path).name);
}

function storeCard() {
  const p = S.profile;
  if (!p) return null;
  const rows = [];
  if (p.address) rows.push(h('li', null, icon('pin'), h('div', null, h('span', { class: 'k' }, L('store.address')), h('span', { class: 'v pre', dir: 'auto' }, p.address))));
  if (p.hours) rows.push(h('li', null, icon('clock'), h('div', null, h('span', { class: 'k' }, L('store.hours')), h('span', { class: 'v pre', dir: 'auto' }, p.hours))));
  if (p.phone) rows.push(h('li', null, icon('call'), h('div', null, h('span', { class: 'k' }, L('store.phone')), h('a', { class: 'v', href: telHref(p.phone) }, bdi(p.phone)))));
  if (p.whatsapp) rows.push(h('li', null, icon('chat'), h('div', null, h('span', { class: 'k' }, L('store.whatsapp')), h('a', { class: 'v', href: 'https://wa.me/' + waDigits(p.whatsapp), rel: 'noopener', target: '_blank' }, bdi(p.whatsapp)))));
  if (!rows.length) return null;
  return h('ul', { class: 'store-list' }, rows);
}

function renderFooter() {
  const foot = document.getElementById('foot');
  const pages = Content.contentPages(S.content);
  const footerBlocks = Content.keysOf(S.content, 'footer').map((k) => renderBlock('footer', k)).filter(Boolean);
  foot.replaceChildren(h('div', { class: 'wrap foot-grid' },
    h('div', null, h('p', { class: 'foot-name', dir: 'auto' }, storeName()), storeCard(), footerBlocks.length ? h('div', { class: 'foot-blocks' }, footerBlocks) : null),
    pages.length ? h('nav', { 'aria-label': L('footer.pages') }, h('p', { class: 'foot-h' }, L('footer.pages')),
      h('ul', { class: 'foot-links' }, pages.map((p) => {
        const title = Content.pageTitle(S.content, p, S.lang);
        return h('li', null, h('a', { href: '/p/' + p, lang: title.fallback ? 'en' : null, dir: title.fallback ? 'ltr' : null }, title.text));
      }))) : null,
    h('p', { class: 'foot-note' }, L('footer.rights'))));
}

// Light or dark: the visitor's choice, else the system setting.
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', S.theme === 'dark' ? '#0a0c12' : '#f5f6f8');
}
function setTheme(theme) {
  S.theme = theme;
  local.setItem('wallycell.theme', theme);
  applyTheme();
  updateCartBadge();
}

// Thin bar at the top of the sticky header: the ordering rules and the store phone.
function topbar() {
  const phone = S.profile && S.profile.phone;
  return h('div', { class: 'topbar' }, h('div', { class: 'wrap topbar-row' },
    h('ul', { class: 'topbar-facts' }, TRUST.slice(0, 3).map(([ic, key]) => h('li', null, icon(ic), L(key)))),
    phone ? h('a', { class: 'topbar-phone', href: telHref(phone) }, icon('call'), bdi(phone)) : null));
}

function applyLang() {
  document.documentElement.lang = S.lang;
  document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  const skip = document.getElementById('skip');
  if (skip) skip.textContent = L('nav.skip');
}

function setLang(lang) {
  if (!S.langs.includes(lang)) return;
  S.lang = lang;
  local.setItem('wallycell.lang', lang);
  applyLang();
  renderFooter();
  route({ focus: false });
}

// ---------- content blocks ----------

// Direction comes from the block's language, not from its first letter
// (an Arabic sentence may start with a Latin brand name).
function blockAttrs(b) {
  if (b.fallback) return { lang: 'en', dir: 'ltr' };
  return { lang: b.locale, dir: b.locale === 'ar' ? 'rtl' : 'ltr' };
}

// Render one block. Keys ending in .label / .alt belong to their partner block.
function renderBlock(page, key, { heading = 'h2' } = {}) {
  if (/\.(label|alt)$/.test(key) && Content.pick(S.content, page, key.replace(/\.(label|alt)$/, ''), S.lang)) return null;
  const b = Content.pick(S.content, page, key, S.lang);
  if (!b) return null;
  const a = blockAttrs(b);
  const last = key.slice(key.lastIndexOf('.') + 1);
  if (b.type === 'text') {
    if (!b.value.trim()) return null;
    if (last === 'title' || key === 'title') return h(heading, { ...a, class: 'block-title' }, b.value);
    if (last === 'subtitle' || last === 'lead') return h('p', { ...a, class: 'lead pre' }, b.value);
    return h('p', { ...a, class: 'block-text pre' }, b.value);
  }
  if (b.type === 'list') {
    return h('ul', { ...a, class: 'block-list' }, b.value.map((x) => h('li', null, x)));
  }
  if (b.type === 'image') {
    const src = asset(b.value);
    if (!src) return null;
    const alt = Content.pick(S.content, page, key + '.alt', S.lang);
    return h('img', { class: 'block-img', src, alt: alt && alt.type === 'text' ? alt.value : '', loading: 'lazy', decoding: 'async' });
  }
  if (b.type === 'link') {
    const href = Content.safeHref(b.value);
    if (!href) return null;
    const label = Content.pick(S.content, page, key + '.label', S.lang);
    const external = /^https?:/i.test(href) && !href.startsWith(location.origin);
    const text = label && label.type === 'text' ? label.value : b.value;
    return h('p', { class: 'block-link' }, h('a', { href, class: 'btn ghost', ...(label ? blockAttrs(label) : { dir: 'ltr' }), rel: external ? 'noopener' : null, target: external ? '_blank' : null }, text));
  }
  return null;
}

function renderSections(page, { skip = [], cls = 'block wrap' } = {}) {
  return Content.sections(S.content, page)
    .filter((s) => !skip.includes(s.name))
    .map((s) => {
      const parts = s.keys.map((k) => renderBlock(page, k)).filter(Boolean);
      return parts.length ? h('section', { class: cls, dataset: { section: s.name, reveal: '' } }, parts) : null;
    })
    .filter(Boolean);
}

// ---------- error and loading states ----------

function errorText(err) {
  if (!(err instanceof ApiError)) return L('err.generic');
  if (err.code === 'network') return L('err.network');
  if (err.code === 'rate_limited') return L('err.rate_limited', { n: err.retryAfter || 30 });
  if (err.status >= 500) return L('err.server');
  return L('err.generic');
}

// An error with a retry button. On 429 it counts down Retry-After and retries by itself.
function errorBox(err, retry) {
  const msg = h('p', null, errorText(err));
  const btn = h('button', { class: 'btn', type: 'button', on: { click: retry } }, L('state.retry'));
  const box = h('div', { class: 'notice error', role: 'alert' }, msg, btn);
  if (err instanceof ApiError && err.status === 429) {
    let n = err.retryAfter || 30;
    btn.disabled = true;
    const tick = () => {
      if (!box.isConnected) return;
      if (n <= 0) { retry(); return; }
      msg.textContent = L('state.waitRetry', { n });
      n -= 1;
      setTimeout(tick, 1000);
    };
    tick();
  }
  return box;
}

const loadingLine = (text) => h('p', { class: 'loading-line', role: 'status' }, text || L('state.loading'));

// ---------- product pieces ----------

function stockBadge(p) {
  return p.inStock
    ? h('span', { class: 'stock in' }, L('product.inStock'))
    : h('span', { class: 'stock out' }, L('product.outOfStock'));
}

function blockerText(why, product) {
  if (why === 'currency_mismatch') return L('product.otherCurrency', { cur: S.cart.currency, other: product.price.currency });
  if (why === 'max_qty') return L('product.maxQty');
  if (why === 'max_lines') return L('product.maxLines');
  if (why === 'out_of_stock') return L('product.outOfStock');
  return L('err.generic');
}

// from: the picture to fly into the cart button. drawer: open the mini cart after adding.
function addToCart(product, qty = 1, { from = null, drawer = false } = {}) {
  const { cart, error } = Cart.add(S.cart, product, qty);
  if (error) return error;
  S.cart = cart;
  Cart.save(local, S.cart);
  updateCartBadge();
  FX.flyToCart(from);
  if (drawer) openDrawer(product.id);
  else toast(L('product.added'), L('product.viewCart'), '/cart');
  return null;
}

function quickAdd(p, from) {
  const e = addToCart(p, 1, { from, drawer: true });
  if (e) toast(blockerText(e, p), e === 'currency_mismatch' ? L('product.viewCart') : null, '/cart');
}

// ---------- mini cart drawer ----------

let drawer = null;
function closeDrawer(instant) {
  if (!drawer) return;
  const { scrim, panel, back, onKey } = drawer;
  drawer = null;
  document.removeEventListener('keydown', onKey);
  document.body.classList.remove('drawer-open');
  scrim.classList.remove('open');
  panel.classList.remove('open');
  const done = () => { scrim.remove(); panel.remove(); };
  if (instant || !FX.motionOk()) done(); else setTimeout(done, 450);
  if (!instant && back && back.isConnected) back.focus({ preventScroll: true });
}

function openDrawer(freshId) {
  closeDrawer(true);
  const back = document.activeElement;
  const scrim = h('div', { class: 'scrim', on: { click: () => closeDrawer() } });
  const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dr-title', tabindex: '-1' });
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeDrawer(); return; }
    if (e.key !== 'Tab') return;
    const f = [...panel.querySelectorAll('a[href], button:not([disabled])')];
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  };
  drawer = { scrim, panel, back, onKey };

  function draw() {
    const c = S.cart;
    const problems = c.lines.map((l) => Cart.lineProblem(c, l));
    const total = Cart.previewTotal({ ...c, lines: c.lines.filter((l, i) => !problems[i]) });
    const change = (id, q) => { S.cart = Cart.setQty(S.cart, id, q); Cart.save(local, S.cart); updateCartBadge(); draw(); };
    const drop = (id) => { S.cart = Cart.remove(S.cart, id); Cart.save(local, S.cart); updateCartBadge(); draw(); };
    panel.replaceChildren(
      h('div', { class: 'dr-head' },
        h('h2', { id: 'dr-title' }, freshId ? icon('check') : icon('cart'), freshId ? L('drawer.title') : L('cart.title')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': L('drawer.close'), on: { click: () => closeDrawer() } }, icon('close'))),
      c.lines.length ? h('ul', { class: 'dr-lines' }, c.lines.map((l, i) => {
        const p = { id: l.id, ...l.item };
        return h('li', { class: 'dr-line' + (l.id === freshId ? ' fresh' : '') },
          plainArt(p),
          h('div', null,
            h('a', { class: 'dr-name', href: '/products/' + encodeURIComponent(l.id), dir: nameDir(p) }, productName(p)),
            problems[i] ? h('p', { class: 'line-warn' }, problems[i] === 'out_of_stock' ? L('cart.outOfStock') : L('cart.unavailable')) : null,
            h('div', { class: 'dr-row' },
              h('div', { class: 'stepper' },
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.decrease'), disabled: l.qty <= 1, on: { click: () => change(l.id, l.qty - 1) } }, '−'),
                h('output', { 'aria-live': 'polite' }, bdi(String(l.qty))),
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.increase'), disabled: l.qty >= Cart.MAX_QTY, on: { click: () => change(l.id, l.qty + 1) } }, '+')),
              l.item.price ? money(multiply(l.item.price, l.qty)) : null,
              h('button', { type: 'button', class: 'link-btn', 'aria-label': L('cart.removeItem', { name: productName(p) }), on: { click: () => drop(l.id) } }, L('cart.remove')))));
      })) : h('div', { class: 'dr-lines' }, h('p', { class: 'muted' }, L('cart.empty'))),
      h('div', { class: 'dr-foot' },
        c.lines.length ? h('div', { class: 'dr-total' }, h('span', null, L('cart.previewTotal')), total ? money(total) : null) : null,
        c.lines.length ? h('p', { class: 'muted small' }, L('cart.previewNote')) : null,
        c.lines.length && !problems.some(Boolean) ? h('a', { class: 'btn primary block', href: '/checkout' }, L('drawer.checkout'), icon('arrow', 'ico flip')) : null,
        c.lines.length ? h('a', { class: 'btn ghost block', href: '/cart' }, L('product.viewCart')) : null,
        h('button', { class: 'btn ghost block', type: 'button', on: { click: () => closeDrawer() } }, L('drawer.keep'))));
  }
  draw();
  document.body.append(scrim, panel);
  document.body.classList.add('drawer-open');
  document.addEventListener('keydown', onKey);
  void panel.offsetWidth;
  scrim.classList.add('open');
  panel.classList.add('open');
  panel.focus({ preventScroll: true });
}

function productCard(p) {
  rememberCategory(p.category);
  const desc = pickDescription(p.description, S.lang);
  const href = '/products/' + encodeURIComponent(p.id);
  const why = Cart.addBlocker(S.cart, p, 1);
  const art = productArt(p);
  const addBtn = h('button', { class: 'btn small', type: 'button', disabled: !p.inStock,
    on: { click: () => quickAdd(p, art) } }, icon('plus'), L('product.add'));
  if (why === 'currency_mismatch') addBtn.title = blockerText(why, p);
  return h('li', { class: 'card' + (p.inStock ? '' : ' is-out') },
    h('a', { class: 'card-link', href }, art,
      h('div', { class: 'card-body' },
        p.category ? h('span', { class: 'card-cat' }, categoryLabel(S.lang, p.category)) : null,
        nameEl('h3', p, 'card-name'),
        desc && desc.summary ? h('p', { class: 'card-sum', lang: desc.lang, dir: desc.dir }, desc.summary) : null)),
    h('div', { class: 'card-foot' }, h('div', { class: 'card-meta' }, money(p.price), stockBadge(p)), addBtn));
}

// Prev/next buttons for a horizontal shelf. In Arabic the shelf scrolls the other way.
function railButtons(rail) {
  const go = (dir) => {
    const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
    rail.scrollBy({ left: dir * rtl * rail.clientWidth * 0.8, behavior: FX.motionOk() ? 'smooth' : 'auto' });
  };
  return h('div', { class: 'rail-btns' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': L('rail.prev'), on: { click: () => go(-1) } }, icon('back')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': L('rail.next'), on: { click: () => go(1) } }, icon('next')));
}

function rememberCategory(c) {
  if (c) S.categories.add(c);
}

// ---------- pages ----------

// The facts every shop page can say without inventing anything (they come from the order rules).
// There is no categories endpoint, so walk the whole catalog once per visit and collect them.
// `onNew` runs when a page brings new ones. If it fails part way, the next visit to the list tries again.
let allCategories = null;
function loadCategories(onNew) {
  allCategories ||= (async () => {
    let cursor;
    do {
      const data = await api.products({ limit: 50, cursor });
      const before = S.categories.size;
      for (const p of data.items || []) if (validProduct(p)) rememberCategory(p.category);
      cursor = data.nextCursor || undefined;
      if (S.categories.size > before) onNew();
    } while (cursor);
  })().catch(() => { allCategories = null; });
}

const TRUST = [['cash', 'trust.pay'], ['globe', 'trust.currency'], ['call', 'trust.confirm'], ['clock', 'trust.order']];

const byStockFirst = (a, b) => (b.inStock === true) - (a.inStock === true);

function secHead(title, link) {
  return h('div', { class: 'sec-head' }, h('h2', null, title),
    link ? h('a', { href: link.href, class: 'more' }, link.text, icon('arrow', 'ico flip')) : null);
}

async function renderHome(main, r, alive) {
  setTitle('');
  const hero = Content.pick(S.content, 'home', 'hero.title', S.lang);
  // A photo published as the home "hero.image" block takes the place of the phone drawings.
  const heroPhoto = Content.pick(S.content, 'home', 'hero.image', S.lang);
  const heroBits = Content.keysOf(S.content, 'home').filter((k) => k.startsWith('hero.') && k !== 'hero.title' && !(heroPhoto && /^hero\.image(\.alt)?$/.test(k))).map((k) => renderBlock('home', k)).filter(Boolean);

  // ----- hero: text on the start side, two phones and a glass "in the shop" card on the other -----
  const spot = h('div', { class: 'spot glass', role: 'group', 'aria-label': L('home.spotlight'), hidden: true });
  const photo = heroPhoto && heroPhoto.type === 'image' ? renderBlock('home', 'hero.image') : null;
  if (photo) photo.className = 'hero-photo';
  let phones = photo;
  if (!phones) {
    // Default: the generic studio photo; the drawn phones stay as the fallback.
    phones = h('img', { class: 'hero-photo hero-stock', src: localImg('hero-phones.webp'), alt: '', width: 720, height: 900, decoding: 'async', fetchpriority: 'high' });
    phones.addEventListener('error', () => phones.replaceWith(h('div', { class: 'hero-phones' }, heroPhones(1))), { once: true });
  }
  const catCta = h('a', { class: 'btn glass-btn', href: '/products', hidden: true });
  const heroEl = h('section', { class: 'wrap hero-wrap' }, h('div', { class: 'hero' },
    h('div', { class: 'hero-text' },
      h('p', { class: 'eyebrow' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), L('trust.order')),
      hero ? h('h1', blockAttrs(hero), hero.value) : h('h1', { dir: 'auto' }, storeName()),
      hero ? null : h('p', { class: 'lead' }, L('home.title')),
      heroBits,
      h('p', { class: 'hero-cta' }, h('a', { class: 'btn primary', href: '/products' }, L('home.shopNow'), icon('arrow', 'ico flip')), catCta),
      h('ul', { class: 'hero-trust' }, TRUST.slice(0, 3).map(([ic, key]) => h('li', null, h('span', { class: 'trust-ico' }, icon(ic)), L(key))))),
    h('div', { class: 'hero-art' }, phones, spot)));

  // ----- sections filled once the catalog answers -----
  const cats = h('ul', { class: 'cats' });
  const catsSec = h('section', { class: 'wrap sec', hidden: true, dataset: { reveal: '' } }, secHead(L('home.categories'), { href: '/products', text: L('home.seeAll') }), cats);
  const collections = h('div', { class: 'collections' });
  const collSec = h('section', { class: 'wrap sec', hidden: true, dataset: { reveal: '' } }, collections);
  const grid = h('ul', { class: 'grid' }, Array.from({ length: 4 }, () => h('li', { class: 'skel', 'aria-hidden': 'true' })));
  const loading = h('p', { class: 'sr-only', role: 'status' }, L('products.loading'));
  const featured = h('section', { class: 'wrap sec featured' }, secHead(L('home.featured'), { href: '/products', text: L('home.seeAll') }), loading, grid);
  const blocks = renderSections('home', { skip: ['hero'], cls: 'block glass-panel' });
  const wa = S.profile && S.profile.whatsapp;
  const cta = h('section', { class: 'wrap sec', dataset: { reveal: '' } }, h('div', { class: 'cta-band' },
    h('div', null, h('h2', null, L('home.ctaTitle')), h('p', null, L('home.ctaText'))),
    h('div', { class: 'cta-actions' },
      h('a', { class: 'btn primary', href: '/products' }, L('home.shopNow'), icon('arrow', 'ico flip')),
      wa ? h('a', { class: 'btn wa', href: 'https://wa.me/' + waDigits(wa), rel: 'noopener', target: '_blank' }, icon('chat'), L('home.askWhatsapp')) : null)));
  const trustRow = h('section', { class: 'wrap sec' }, h('ul', { class: 'trust-row glass-panel' },
    TRUST.map(([ic, key]) => h('li', null, h('span', { class: 'trust-ico' }, icon(ic)), h('span', null, L(key))))));
  const card = storeCard();

  main.replaceChildren(
    heroEl,
    catsSec,
    collSec,
    featured,
    blocks.length ? h('div', { class: 'wrap home-blocks' }, blocks) : null,
    cta,
    trustRow,
    card ? h('section', { class: 'wrap visit', dataset: { reveal: '' } }, h('h2', null, L('home.visit')), card) : null);

  let data;
  try {
    data = await api.products({ limit: 50 });
  } catch (err) {
    if (!alive()) return;
    loading.remove();
    grid.replaceChildren(h('li', { class: 'grid-msg' }, errorBox(err, () => route())));
    return;
  }
  if (!alive()) return;
  loading.remove();
  const items = (data.items || []).filter(validProduct);
  if (!items.length) { grid.replaceChildren(h('li', { class: 'grid-msg' }, h('p', null, L('products.empty')))); return; }

  const sorted = items.slice().sort(byStockFirst);
  grid.replaceChildren(...sorted.slice(0, 8).map((p, i) => { const c = cssVar(productCard(p), '--d', i * 50 + 'ms'); c.classList.add('enter'); return c; }));

  // Categories. Counts only when the whole catalog came back in this one page.
  const groups = new Map();
  for (const p of items) if (p.category) groups.set(p.category, [...(groups.get(p.category) || []), p]);
  const order = [...groups.keys()].sort((a, b) => groups.get(b).length - groups.get(a).length || a.localeCompare(b));
  const complete = !data.nextCursor;
  const catHref = (c) => '/products?category=' + encodeURIComponent(c);
  const countText = (c) => (complete ? L('home.catCount', { n: groups.get(c).length }) : null);
  if (order.length > 1) {
    cats.replaceChildren(...order.map((c) => h('li', null, h('a', { class: 'cat glass-panel', href: catHref(c) },
      h('span', { class: 'cat-art' }, kindPhoto(kindFor(c), hue(groups.get(c)[0].id))),
      h('span', { class: 'cat-name' }, categoryLabel(S.lang, c), icon('next', 'ico chev'))))));
    catsSec.hidden = false;
  }
  if (order.length) {
    catCta.replaceChildren(L('home.shopCat', { name: categoryLabel(S.lang, order[0]) }));
    catCta.setAttribute('href', (HASH ? '#' : '') + catHref(order[0]));
    catCta.hidden = false;
  }
  // Collections: the biggest categories, each as a large panel.
  const top = order.slice(0, 3);
  if (top.length >= 2) {
    collections.replaceChildren(...top.map((c, i) => h('a', { class: 'coll coll' + i, href: catHref(c) },
      h('div', { class: 'coll-text' },
        h('h3', null, categoryLabel(S.lang, c)),
        countText(c) ? h('p', null, countText(c)) : null,
        h('span', { class: 'coll-btn' }, L('home.shopCat', { name: categoryLabel(S.lang, c) }), icon('arrow', 'ico flip'))),
      h('span', { class: 'coll-art' }, kindPhoto(kindFor(c), hue(groups.get(c)[0].id))))));
    collSec.hidden = false;
  }
  FX.reveal(main);

  // Spotlight: the glass card cycles through products in stock.
  const picks = sorted.filter((p) => p.inStock).slice(0, 5);
  if (!picks.length) return;
  const dots = h('div', { class: 'dots' });
  const show = (i) => {
    const p = picks[i];
    const art = plainArt(p, 'spot-art');
    const href = '/products/' + encodeURIComponent(p.id);
    spot.replaceChildren(
      art,
      h('div', { class: 'spot-body' },
        h('p', { class: 'spot-kicker' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), L('home.spotlight')),
        h('p', { class: 'spot-name' }, h('a', { href, dir: nameDir(p) }, productName(p))),
        h('p', { class: 'spot-price' }, money(p.price), stockBadge(p)),
        h('div', { class: 'spot-actions' },
          h('button', { class: 'btn primary small', type: 'button', on: { click: () => quickAdd(p, art) } }, icon('plus'), L('product.add')),
          h('a', { class: 'btn ghost small', href }, L('product.view'))),
        picks.length > 1 ? dots : null));
    spot.classList.remove('swap'); void spot.offsetWidth; spot.classList.add('swap');
    dots.replaceChildren(...picks.map((x, n) => h('button', { type: 'button', 'aria-label': L('spot.pick', { n: n + 1 }), 'aria-current': n === i ? 'true' : 'false', on: { click: () => carousel.go(n) } })));
  };
  spot.hidden = false;
  const carousel = FX.cycle(picks.length, show, { root: spot });
}

function validProduct(p) {
  return p && typeof p.id === 'string' && typeof p.name === 'string' && p.price && Number.isSafeInteger(p.price.amount) && (p.price.currency === 'USD' || p.price.currency === 'LBP');
}

async function renderProducts(main, r, alive) {
  setTitle(L('products.title'));
  const params = new URLSearchParams(here().search);
  const state = { q: (params.get('q') || '').slice(0, 100), category: (params.get('category') || '').slice(0, 100), cursor: null, items: [], done: false, loading: false };

  const input = h('input', { type: 'search', id: 'q', name: 'q', value: state.q, placeholder: L('products.searchPlaceholder'), autocomplete: 'off', maxlength: 100, enterkeyhint: 'search' });
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': L('products.categories') });
  const grid = h('ul', { class: 'grid' });
  const status = h('div', { class: 'list-status', 'aria-live': 'polite' });
  const countLine = h('p', { class: 'count-line', 'aria-hidden': 'true' });
  const skeletons = () => Array.from({ length: 8 }, () => h('li', { class: 'skel', 'aria-hidden': 'true' }));
  const moreBtn = h('button', { class: 'btn ghost', type: 'button', hidden: true, on: { click: () => load(false) } }, L('products.loadMore'));

  function syncUrl() {
    const q = new URLSearchParams();
    if (state.q) q.set('q', state.q);
    if (state.category) q.set('category', state.category);
    const s = q.toString();
    setUrl('/products' + (s ? '?' + s : ''), true);
  }

  function drawChips() {
    const all = [...new Set([...S.categories, state.category])].filter(Boolean)
      .sort((a, b) => categoryLabel(S.lang, a).localeCompare(categoryLabel(S.lang, b), S.lang));
    if (!all.length) { chips.replaceChildren(); return; }
    const chip = (value, label) => h('button', { type: 'button', class: 'chip' + (state.category === value ? ' on' : ''), 'aria-pressed': String(state.category === value),
      on: { click: () => { state.category = value; syncUrl(); drawChips(); load(true); } } }, label);
    chips.replaceChildren(chip('', L('products.allCategories')), ...all.map((c) => chip(c, categoryLabel(S.lang, c))));
  }

  let seq = 0;
  async function load(reset) {
    const my = ++seq;
    if (reset) { state.cursor = null; state.items = []; state.done = false; grid.replaceChildren(...skeletons()); countLine.textContent = ''; }
    state.loading = true;
    moreBtn.hidden = true;
    status.replaceChildren(loadingLine(L('products.loading')));
    try {
      const data = await api.products({ search: state.q || undefined, category: state.category || undefined, limit: 24, cursor: state.cursor || undefined });
      if (my !== seq || !alive()) return;
      const items = (data.items || []).filter(validProduct).filter((p) => !state.items.some((x) => x.id === p.id));
      state.items.push(...items);
      grid.querySelectorAll('.skel').forEach((x) => x.remove());
      grid.append(...items.map((p, i) => { const c = cssVar(productCard(p), '--d', Math.min(i, 12) * 45 + 'ms'); c.classList.add('enter'); return c; }));
      countLine.textContent = state.items.length ? L('products.count', { n: state.items.length }) : '';
      state.cursor = data.nextCursor || null;
      state.done = !state.cursor;
      moreBtn.hidden = state.done;
      if (!state.items.length) status.replaceChildren(h('p', { class: 'empty' }, state.q ? L('products.noneFor', { q: state.q }) : (state.category ? L('products.none') : L('products.empty'))));
      else status.replaceChildren(state.done && state.items.length > 24 ? h('p', { class: 'muted' }, L('products.endOfList')) : '');
      drawChips();
    } catch (err) {
      if (my !== seq || !alive()) return;
      grid.querySelectorAll('.skel').forEach((x) => x.remove());
      if (err instanceof ApiError && err.code === 'invalid_cursor') { load(true); return; }
      status.replaceChildren(errorBox(err, () => load(reset || !state.items.length)));
    } finally {
      if (my === seq) state.loading = false;
    }
  }

  let debounce = 0;
  input.addEventListener('input', () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const v = input.value.trim().slice(0, 100);
      if (v === state.q) return;
      state.q = v;
      syncUrl();
      load(true);
    }, 350);
  });

  main.replaceChildren(h('div', { class: 'wrap page' },
    h('div', { class: 'page-head' }, h('h1', null, L('products.title')), countLine),
    h('div', { class: 'toolbar' },
      h('form', { class: 'search', role: 'search', on: { submit: (e) => { e.preventDefault(); clearTimeout(debounce); state.q = input.value.trim().slice(0, 100); syncUrl(); load(true); } } },
        h('label', { for: 'q', class: 'sr-only' }, L('products.search')), icon('search', 'search-ico'), input),
      chips),
    grid, status, h('div', { class: 'more-row' }, moreBtn)));
  drawChips();
  loadCategories(() => { if (alive()) drawChips(); });
  await load(true);
}

// Summary, points, specs, then what is in the box. Empty parts are left out with their heading.
// Headings are in the language of the text, so a fallback block stays in one language.
function descriptionBlock(p) {
  const d = pickDescription(p.description, S.lang);
  if (!d) return null;
  const value = (text) => h('bdi', { dir: valueDir(text, d.dir) }, text);
  const title = (key) => h('h2', null, t(d.lang, key));
  return h('section', { class: 'desc', lang: d.lang, dir: d.dir, 'aria-label': t(d.lang, 'product.description') },
    d.summary ? h('p', { class: 'desc-sum' }, d.summary) : null,
    d.points.length ? h('ul', { class: 'block-list desc-points' }, d.points.map((x) => h('li', null, value(x)))) : null,
    d.specs.length ? [title('product.specs'), h('dl', { class: 'desc-specs' }, d.specs.map((s) =>
      h('div', null, h('dt', null, value(s.label)), h('dd', null, value(s.value)))))] : null,
    d.inBox.length ? [title('product.inBox'), h('ul', { class: 'desc-box' }, d.inBox.map((x) => h('li', null, value(x))))] : null);
}

async function renderProduct(main, r, alive) {
  main.replaceChildren(h('div', { class: 'wrap page' }, loadingLine()));
  let p;
  try {
    p = await api.product(r.id);
  } catch (err) {
    if (!alive()) return;
    if (err instanceof ApiError && err.status === 404) {
      setTitle(L('product.notFound'));
      main.replaceChildren(h('div', { class: 'wrap page narrow' }, h('h1', null, L('product.notFound')), h('p', null, h('a', { class: 'btn', href: '/products' }, L('product.back')))));
      return;
    }
    main.replaceChildren(h('div', { class: 'wrap page' }, errorBox(err, () => route())));
    return;
  }
  if (!alive()) return;
  if (!validProduct(p)) throw new Error('Bad product');
  rememberCategory(p.category);
  setTitle(productName(p));

  const qty = h('input', { type: 'number', id: 'qty', min: 1, max: Cart.MAX_QTY, step: 1, value: 1, inputmode: 'numeric' });
  const readQty = () => { const n = Math.max(1, Math.min(Cart.MAX_QTY, Math.trunc(Number(qty.value)) || 1)); qty.value = String(n); return n; };
  const stepQty = (d) => { qty.value = String(Math.max(1, Math.min(Cart.MAX_QTY, readQty() + d))); };
  const note = h('p', { class: 'add-note', role: 'status' });
  const inCart = S.cart.lines.find((l) => l.id === p.id);
  const why = Cart.addBlocker(S.cart, p, 1);
  const blocked = !p.inStock || why === 'currency_mismatch';

  // Main photo on a glass panel, with thumbnails when there are more photos. No photo: the drawing.
  const photos = imageUrls(p);
  const front = fillArt(h('div', { class: 'art big' }), p, photos[0], productName(p));
  let thumbs = null;
  if (photos.length > 1) {
    const pick = (i) => {
      fillArt(front, p, photos[i], productName(p));
      thumbs.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    };
    thumbs = h('div', { class: 'thumbs', role: 'group', 'aria-label': L('product.photos') }, photos.map((src, i) =>
      h('button', { type: 'button', class: 'thumb', 'aria-pressed': String(i === 0), 'aria-label': L('product.photoN', { n: i + 1, total: photos.length }), on: { click: () => pick(i) } },
        h('img', { src, alt: '', loading: 'lazy', decoding: 'async', on: { error: (e) => e.currentTarget.closest('.thumb').remove() } }))));
  }
  const pstage = h('div', { class: 'pstage glass-panel' }, front, thumbs);

  const doAdd = () => {
    const e = addToCart(p, readQty(), { from: front });
    note.className = 'add-note' + (e ? ' warn' : ' ok');
    note.replaceChildren(e ? blockerText(e, p) : L('product.added'), ' ', h('a', { href: '/cart' }, L('product.viewCart')));
    return e;
  };
  const add = h('button', { class: 'btn primary', type: 'button', disabled: blocked, on: { click: doAdd } }, icon('cart'), L('product.add'));
  // Buy now: add, then straight to the order form. Already at the limit in the cart is fine too.
  const buy = h('button', { class: 'btn ghost', type: 'button', disabled: blocked, on: { click: () => {
    const e = doAdd();
    if (!e || (e === 'max_qty' && S.cart.lines.some((l) => l.id === p.id))) navigate('/checkout');
  } } }, icon('bolt'), L('product.buyNow'));
  if (why === 'currency_mismatch') note.replaceChildren(h('span', { class: 'warn-text' }, blockerText(why, p)), ' ', h('a', { href: '/cart' }, L('product.viewCart')));
  else if (inCart) note.replaceChildren(h('a', { href: '/cart' }, L('product.viewCart')));

  const addRow = p.inStock ? h('div', { class: 'add-row' },
    h('label', { for: 'qty' }, L('product.qty')),
    h('div', { class: 'qty-step' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.decrease'), on: { click: () => stepQty(-1) } }, '−'),
      qty,
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.increase'), on: { click: () => stepQty(1) } }, '+')),
    add, buy) : null;

  // Sticky bar on phones, shown while the main button is off screen (a long description can push it down).
  const bar = p.inStock && !blocked ? h('div', { class: 'buybar' },
    h('div', { class: 'buybar-info' }, h('div', { class: 'buybar-name', dir: nameDir(p) }, productName(p)), money(p.price)),
    h('button', { class: 'btn primary', type: 'button', on: { click: () => { const e = addToCart(p, 1, { from: front, drawer: true }); if (e) toast(blockerText(e, p)); } } }, icon('plus'), L('product.add'))) : null;

  const related = h('div');
  main.replaceChildren(h('div', { class: 'wrap page' },
    h('p', { class: 'crumb' }, h('a', { href: '/products' }, icon('back', 'ico flip'), L('product.back'))),
    h('article', { class: 'detail' },
      pstage,
      h('div', { class: 'detail-info' },
        p.category ? h('a', { class: 'card-cat', href: '/products?category=' + encodeURIComponent(p.category) }, categoryLabel(S.lang, p.category)) : null,
        nameEl('h1', p),
        S.lang === 'ar' && p.nameAr && p.name !== p.nameAr ? h('p', { class: 'alt-name', lang: 'en', dir: 'ltr' }, p.name) : null,
        descriptionBlock(p),
        h('div', { class: 'buybox' },
          h('p', { class: 'detail-price' }, money(p.price, 'price big'), stockBadge(p)),
          h('p', { class: 'muted small' }, L('product.priceNote')),
          addRow,
          note))),
    related), bar);

  if (bar && addRow && typeof IntersectionObserver === 'function') {
    document.body.classList.add('has-buybar');
    const io = new IntersectionObserver(([en]) => {
      if (!bar.isConnected) { io.disconnect(); return; }
      bar.classList.toggle('show', !en.isIntersecting);
    });
    io.observe(addRow);
  }

  // More from the same category, as a shelf.
  if (!p.category) return;
  try {
    const data = await api.products({ category: p.category, limit: 12 });
    if (!alive()) return;
    const others = (data.items || []).filter(validProduct).filter((x) => x.id !== p.id).sort(byStockFirst);
    if (!others.length) return;
    const rail = h('ul', { class: 'rail' }, others.map(productCard));
    related.replaceChildren(h('section', { class: 'related', dataset: { reveal: '' } },
      h('div', { class: 'sec-head' }, h('h2', null, L('product.related')), railButtons(rail)),
      rail));
    FX.reveal(related);
  } catch {
    // The shelf is extra: if it fails, the product page still works.
  }
}

async function renderCart(main, r, alive) {
  setTitle(L('cart.title'));
  const wrap = h('div', { class: 'wrap page' });
  main.replaceChildren(wrap);
  draw(false);
  if (!S.cart.lines.length) return;

  // Re-check every line against the live catalog (price and stock may have changed).
  const status = wrap.querySelector('.cart-check');
  const ids = S.cart.lines.map((l) => l.id);
  const queue = ids.slice();
  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      try {
        const p = await api.product(id);
        if (validProduct(p)) S.cart = Cart.refresh(S.cart, id, p);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) S.cart = Cart.refresh(S.cart, id, null);
        // Other errors: keep the saved line; the server checks again at order time.
      }
    }
  }
  if (status) status.textContent = L('cart.checking');
  await Promise.all([worker(), worker(), worker()]);
  if (!alive()) return;
  Cart.save(local, S.cart);
  draw(true);

  function draw(checked) {
    const c = S.cart;
    if (!c.lines.length) {
      wrap.replaceChildren(h('h1', null, L('cart.title')), h('div', { class: 'empty-box' }, h('p', null, L('cart.empty')), h('a', { class: 'btn primary', href: '/products' }, L('cart.browse'))));
      updateCartBadge();
      return;
    }
    const problems = c.lines.map((l) => Cart.lineProblem(c, l));
    const blocked = problems.some(Boolean);
    const total = Cart.previewTotal({ ...c, lines: c.lines.filter((l, i) => !problems[i]) });
    const change = (id, q) => { S.cart = Cart.setQty(S.cart, id, q); Cart.save(local, S.cart); updateCartBadge(); draw(checked); };
    const drop = (id) => { S.cart = Cart.remove(S.cart, id); Cart.save(local, S.cart); updateCartBadge(); draw(checked); };

    wrap.replaceChildren(
      h('h1', null, L('cart.title')),
      h('p', { class: 'muted' }, L('cart.currencyNote', { cur: c.currency })),
      h('div', { class: 'cart-layout' },
        h('ul', { class: 'lines' }, c.lines.map((l, i) => {
          const p = { id: l.id, ...l.item };
          const prob = problems[i];
          const line = l.item.price ? multiply(l.item.price, l.qty) : null;
          return h('li', { class: 'line' + (prob ? ' has-problem' : '') },
            productArt(p),
            h('div', { class: 'line-main' },
              h('a', { href: '/products/' + encodeURIComponent(l.id), class: 'line-name', dir: nameDir(p) }, productName(p)),
              h('div', { class: 'line-unit' }, l.item.price ? money(l.item.price) : null),
              prob === 'gone' ? h('p', { class: 'line-warn' }, L('cart.unavailable'))
                : prob === 'out_of_stock' ? h('p', { class: 'line-warn' }, L('cart.outOfStock'))
                : prob ? h('p', { class: 'line-warn' }, L('err.generic'))
                : l.priceChanged ? h('p', { class: 'line-info' }, L('cart.priceChanged')) : null),
            h('div', { class: 'line-side' },
              prob ? null : h('div', { class: 'stepper' },
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.decrease'), disabled: l.qty <= 1, on: { click: () => change(l.id, l.qty - 1) } }, '−'),
                h('output', { 'aria-live': 'polite' }, bdi(String(l.qty))),
                h('button', { type: 'button', class: 'icon-btn', 'aria-label': L('cart.increase'), disabled: l.qty >= Cart.MAX_QTY, on: { click: () => change(l.id, l.qty + 1) } }, '+')),
              line && !prob ? money(line, 'price line-total') : null,
              h('button', { type: 'button', class: 'link-btn', 'aria-label': L('cart.removeItem', { name: productName(p) }), on: { click: () => drop(l.id) } }, L('cart.remove'))));
        })),
        h('aside', { class: 'summary' },
          h('div', { class: 'sum-row' }, h('span', null, L('cart.previewTotal')), total ? money(total, 'price big') : null),
          h('p', { class: 'muted small' }, L('cart.previewNote')),
          blocked ? h('p', { class: 'line-warn', role: 'alert' }, L('cart.fixFirst')) : null,
          checked ? null : h('p', { class: 'muted small cart-check', role: 'status' }, L('cart.checking')),
          blocked ? h('span', { class: 'btn primary block disabled', 'aria-disabled': 'true' }, L('cart.checkout'))
            : h('a', { class: 'btn primary block', href: '/checkout' }, L('cart.checkout')),
          h('a', { class: 'btn ghost block', href: '/products' }, L('cart.browse')))));
  }
}

const DRAFT = 'wallycell.checkout.draft.v1';

async function renderCheckout(main) {
  setTitle(L('checkout.title'));
  const c = S.cart;
  if (!c.lines.length || c.lines.some((l) => Cart.lineProblem(c, l))) { navigate('/cart', { replace: true }); return; }

  let draft = {};
  try { draft = JSON.parse(session.getItem(DRAFT) || '{}') || {}; } catch { draft = {}; }

  const field = (id, labelKey, input, { optional, hint } = {}) =>
    h('div', { class: 'field', dataset: { field: id } },
      h('label', { for: id }, L(labelKey), optional ? h('span', { class: 'opt' }, ' (' + L('checkout.optional') + ')') : null),
      input,
      hint ? h('p', { class: 'hint', id: id + '-hint' }, hint) : null,
      h('p', { class: 'field-err', id: id + '-err', role: 'alert' }));

  const name = h('input', { id: 'name', name: 'name', type: 'text', autocomplete: 'name', required: true, maxlength: Order.LIMITS.name, value: draft.name || '' });
  const phone = h('input', { id: 'phone', name: 'phone', type: 'tel', autocomplete: 'tel', inputmode: 'tel', dir: 'ltr', required: true, maxlength: Order.LIMITS.phone, value: draft.phone || '', 'aria-describedby': 'phone-hint' });
  const address = h('textarea', { id: 'address', name: 'address', autocomplete: 'street-address', rows: 2, maxlength: Order.LIMITS.address, 'aria-describedby': 'address-hint' });
  address.value = draft.address || '';
  const notes = h('textarea', { id: 'notes', name: 'notes', rows: 3, maxlength: Order.LIMITS.notes });
  notes.value = draft.notes || '';
  // Honeypot: hidden from people (off screen, not focusable), filled only by bots.
  const website = h('input', { type: 'text', name: 'website', id: 'website', tabindex: '-1', autocomplete: 'off', value: '' });
  const trap = h('div', { class: 'hp', 'aria-hidden': 'true' }, h('label', { for: 'website' }, L('checkout.honeypot')), website);

  const msg = h('div', { class: 'form-msg', role: 'alert', 'aria-live': 'assertive' });
  const sendBtn = h('button', { class: 'btn primary block', type: 'submit' }, L('checkout.submit'));
  const summary = h('aside', { class: 'summary' });
  const form = h('form', { class: 'order-form', novalidate: true, on: { submit: onSubmit, input: onInput } },
    msg,
    field('name', 'checkout.name', name),
    field('phone', 'checkout.phone', phone, { hint: L('checkout.phoneHint') }),
    field('address', 'checkout.address', address, { optional: true, hint: L('checkout.addressHint') }),
    field('notes', 'checkout.notes', notes, { optional: true }),
    trap,
    sendBtn);

  function onInput(e) {
    saveDraft();
    const id = e.target && e.target.id;
    if (!id || e.target.getAttribute('aria-invalid') !== 'true') return;
    const errs = Order.validate({ name: name.value, phone: phone.value, address: address.value, notes: notes.value });
    if (!errs[id]) { e.target.removeAttribute('aria-invalid'); const out = form.querySelector('#' + id + '-err'); if (out) out.textContent = ''; }
  }

  function saveDraft() {
    try { session.setItem(DRAFT, JSON.stringify({ name: name.value, phone: phone.value, address: address.value, notes: notes.value })); } catch { /* ignore */ }
  }

  function drawSummary() {
    const cart = S.cart;
    const total = Cart.previewTotal(cart);
    summary.replaceChildren(
      h('h2', null, L('checkout.summary')),
      h('ul', { class: 'mini-lines' }, cart.lines.map((l) => h('li', null,
        h('span', { dir: nameDir(l.item) }, productName({ id: l.id, ...l.item })), ' ', bdi('× ' + l.qty, 'qty'),
        l.item.price ? money(multiply(l.item.price, l.qty)) : null))),
      h('div', { class: 'sum-row' }, h('span', null, L('cart.previewTotal')), total ? money(total, 'price big') : null),
      h('p', { class: 'muted small' }, L('cart.previewNote')),
      h('a', { href: '/cart', class: 'link-btn' }, L('checkout.backToCart')));
  }

  function showErrors(errors) {
    for (const id of ['name', 'phone', 'address', 'notes']) {
      const el = form.querySelector('#' + id);
      const out = form.querySelector('#' + id + '-err');
      if (errors[id]) {
        out.textContent = L(errors[id]);
        el.setAttribute('aria-invalid', 'true');
        el.setAttribute('aria-describedby', [id + '-err', el.id === 'phone' ? 'phone-hint' : null, el.id === 'address' ? 'address-hint' : null].filter(Boolean).join(' '));
      } else {
        out.textContent = '';
        el.removeAttribute('aria-invalid');
      }
    }
  }

  function setBusy(on, text) {
    S.busy = on;
    sendBtn.disabled = on || Date.now() < S.waitUntil;
    sendBtn.textContent = on ? text || L('checkout.sending') : L('checkout.submit');
    form.setAttribute('aria-busy', String(on));
  }

  function startWait(seconds) {
    const n0 = Math.max(1, seconds || 30);
    S.waitUntil = Date.now() + n0 * 1000;
    sendBtn.disabled = true;
    const tick = () => {
      if (!form.isConnected) return;
      const left = Math.ceil((S.waitUntil - Date.now()) / 1000);
      if (left <= 0) {
        msg.replaceChildren(h('p', { class: 'notice ok' }, L('checkout.waitDone')));
        sendBtn.disabled = S.busy;
        return;
      }
      msg.replaceChildren(h('p', { class: 'notice warn' }, L('checkout.wait', { n: left })));
      setTimeout(tick, 1000);
    };
    tick();
  }

  function removeLine(productId, key) {
    const line = S.cart.lines.find((l) => l.id === productId);
    const label = line ? productName({ id: line.id, ...line.item }) : null;
    if (line) {
      S.cart = Cart.remove(S.cart, productId);
      Cart.save(local, S.cart);
      updateCartBadge();
      drawSummary();
    }
    return label ? L('err.' + key, { name: label }) : L('err.' + key + '_generic');
  }

  function handleError(err) {
    const code = err instanceof ApiError ? err.code : 'generic';
    const pid = err && err.details && typeof err.details.productId === 'string' ? err.details.productId : null;
    let text;
    switch (code) {
      case 'out_of_stock':
        text = removeLine(pid, 'out_of_stock'); break;
      case 'unknown_product':
      case 'not_found':
        text = removeLine(pid, 'unknown_product'); break;
      case 'unpriced_product':
        text = removeLine(pid, 'unpriced_product'); break;
      case 'currency_mismatch':
        text = L('err.currency_mismatch'); break;
      case 'invalid_phone':
        showErrors({ phone: 'checkout.phoneInvalid' });
        phone.focus();
        text = L('err.invalid_phone'); break;
      case 'validation_failed':
        showErrors(fieldsFromDetails(err.details));
        text = L('err.validation_failed'); break;
      case 'too_many_open_orders':
        msg.replaceChildren(h('p', { class: 'notice warn' }, L('err.too_many_open_orders'),
          S.profile && S.profile.phone ? h('a', { class: 'btn small', href: telHref(S.profile.phone) }, icon('call'), bdi(S.profile.phone)) : null));
        return;
      case 'rate_limited':
        startWait(err.retryAfter);
        return;
      case 'rejected': text = L('err.rejected'); break;
      case 'payload_too_large':
        showErrors({ notes: 'checkout.tooLong' });
        text = L('err.payload_too_large'); break;
      case 'idempotency_conflict': text = L('err.idempotency_conflict'); break;
      case 'duplicate_line': text = L('err.duplicate_line'); break;
      case 'network': text = L('err.orderNetwork'); break;
      default:
        text = err instanceof ApiError && err.status >= 500 ? L('err.orderNetwork') : L('err.generic');
    }
    msg.replaceChildren(h('p', { class: 'notice error' }, text));
    if (!S.cart.lines.length) msg.append(h('p', null, h('a', { class: 'btn', href: '/products' }, L('cart.browse'))));
    msg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (S.busy || Date.now() < S.waitUntil) return; // a second click while sending does nothing
    msg.replaceChildren();
    const values = { name: name.value, phone: phone.value, address: address.value, notes: notes.value, website: website.value };
    const errors = Order.validate(values);
    showErrors(errors);
    const first = ['name', 'phone', 'address', 'notes'].find((k) => errors[k]);
    if (first) { form.querySelector('#' + first).focus(); return; }
    if (!S.cart.lines.length) { navigate('/cart'); return; }

    const body = Order.buildBody(S.cart, values);
    setBusy(true);
    try {
      const { order, replay } = await Order.submit(api, session, body, { onRetry: () => setBusy(true, L('checkout.retrying')) });
      session.setItem('wallycell.lastOrder.v1', JSON.stringify({ order, replay }));
      session.removeItem(DRAFT);
      S.cart = Cart.emptyCart();
      Cart.save(local, S.cart);
      setBusy(false);
      navigate('/order/confirmed', { replace: true });
    } catch (err) {
      setBusy(false);
      handleError(err);
    }
  }

  drawSummary();
  main.replaceChildren(h('div', { class: 'wrap page' },
    h('h1', null, L('checkout.title')),
    h('p', { class: 'muted' }, L('checkout.intro')),
    h('div', { class: 'cart-layout' }, form, summary)));
  if (Date.now() < S.waitUntil) startWait(Math.ceil((S.waitUntil - Date.now()) / 1000));
}

// validation_failed details are a list of problems; find which form fields they name.
function fieldsFromDetails(details) {
  const out = {};
  const text = JSON.stringify(details || '').toLowerCase();
  if (text.includes('name')) out.name = 'checkout.nameRequired';
  if (text.includes('phone')) out.phone = 'checkout.phoneInvalid';
  if (text.includes('address')) out.address = 'checkout.tooLong';
  if (text.includes('notes')) out.notes = 'checkout.tooLong';
  return out;
}

async function renderDone(main) {
  setTitle(L('done.title'));
  let saved = null;
  try { saved = JSON.parse(session.getItem('wallycell.lastOrder.v1') || 'null'); } catch { saved = null; }
  const o = saved && saved.order;
  if (!o || typeof o.reference !== 'string') {
    main.replaceChildren(h('div', { class: 'wrap page narrow' }, h('h1', null, L('done.missing')), h('a', { class: 'btn primary', href: '/products' }, L('done.again'))));
    return;
  }
  main.replaceChildren(h('div', { class: 'wrap page narrow' },
    h('div', { class: 'done' },
      h('div', { class: 'done-mark', 'aria-hidden': 'true' }, icon('check')),
      h('h1', null, L('done.title')),
      h('dl', { class: 'done-facts' },
        h('div', null, h('dt', null, L('done.reference')), h('dd', null, bdi(o.reference, 'ref'))),
        o.total ? h('div', null, h('dt', null, L('done.total')), h('dd', null, money(o.total, 'price big'))) : null),
      Array.isArray(o.lines) && o.lines.length ? h('ul', { class: 'mini-lines' }, o.lines.map((l) => h('li', null,
        h('span', { dir: 'auto' }, l.name), ' ', bdi('× ' + l.qty, 'qty'), l.lineTotal ? money(l.lineTotal) : null))) : null,
      saved.replay ? h('p', { class: 'notice ok' }, L('done.replay')) : null,
      h('p', null, L('done.next')),
      S.profile && S.profile.phone ? h('p', null, h('a', { class: 'btn ghost', href: telHref(S.profile.phone) }, icon('call'), L('store.callUs'))) : null,
      h('p', null, h('a', { class: 'btn primary', href: '/products' }, L('done.again'))))));
}

async function renderContentPage(main, r) {
  if (!Content.contentPages(S.content).includes(r.page)) return renderNotFound(main);
  const title = Content.pageTitle(S.content, r.page, S.lang);
  setTitle(title.text);
  const titleKey = ['nav.label', 'title', 'page.title', 'hero.title'].find((k) => Content.pick(S.content, r.page, k, S.lang));
  const skipKeys = new Set(['nav.label', titleKey]);
  const sections = Content.sections(S.content, r.page).map((s) => {
    const parts = s.keys.filter((k) => !skipKeys.has(k)).map((k) => renderBlock(r.page, k)).filter(Boolean);
    return parts.length ? h('section', { class: 'block', dataset: { section: s.name } }, parts) : null;
  }).filter(Boolean);
  main.replaceChildren(h('article', { class: 'wrap page content-page' },
    h('h1', title.fallback ? { lang: 'en', dir: 'ltr' } : { dir: 'auto' }, title.text),
    sections));
}

async function renderNotFound(main) {
  setTitle(L('page.notFound'));
  main.replaceChildren(h('div', { class: 'wrap page narrow' }, h('h1', null, L('page.notFound')), h('p', null, L('page.notFoundText')), h('a', { class: 'btn primary', href: '/' }, L('page.goHome'))));
}

// ---------- start ----------

async function boot() {
  const savedTheme = local.getItem('wallycell.theme');
  S.theme = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme
    : (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme();
  const saved = local.getItem('wallycell.lang');
  S.lang = LANGS.includes(saved) ? saved : (navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
  applyLang();

  // Store profile and content are small and shared by every page: load them first.
  const [store, content] = await Promise.allSettled([api.store(), api.content()]);
  if (store.status === 'fulfilled' && store.value && store.value.profile && typeof store.value.profile.name === 'string') {
    S.profile = store.value.profile;
    const langs = Array.isArray(S.profile.languages) ? S.profile.languages.filter((x) => LANGS.includes(x)) : [];
    if (langs.length) {
      S.langs = langs;
      if (!langs.includes(S.lang)) { S.lang = langs[0]; applyLang(); }
    }
  }
  if (content.status === 'fulfilled') S.content = Content.indexContent(content.value);

  const bar = h('div', { class: 'progress', 'aria-hidden': 'true' });
  document.body.append(bar);
  FX.scrollProgress(bar);
  FX.floatingHeader(document.getElementById('top'));
  renderFooter();
  await route({ focus: false });
}

// Keep the cart in step with other tabs.
window.addEventListener('storage', (e) => {
  if (e.key === 'wallycell.cart.v1') {
    S.cart = Cart.load(local);
    updateCartBadge();
  }
});

boot();
