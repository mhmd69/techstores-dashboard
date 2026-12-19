// Published content blocks from GET /api/public/content.
// A block is page + key + locale. The server never translates, so for a block
// missing in the chosen language we show the English one (one rule everywhere),
// and hide it if there is no English one either.

export const TYPES = ['text', 'image', 'link', 'list'];

// Pages with these names are parts of the layout, not pages of their own.
export const LAYOUT_PAGES = ['home', 'footer', 'header', 'common', 'global', 'site', 'layout'];

function validBlock(b) {
  if (!b || typeof b.page !== 'string' || typeof b.key !== 'string' || !TYPES.includes(b.type)) return false;
  if (b.locale !== 'en' && b.locale !== 'ar') return false;
  if (b.type === 'list') return Array.isArray(b.value) && b.value.every((x) => typeof x === 'string');
  return typeof b.value === 'string';
}

export function indexContent(data) {
  const blocks = (data && Array.isArray(data.blocks) ? data.blocks : []).filter(validBlock);
  const byId = new Map();
  const order = new Map(); // page -> keys in the order they came
  for (const b of blocks) {
    byId.set(b.page + '\u0000' + b.key + '\u0000' + b.locale, b);
    if (!order.has(b.page)) order.set(b.page, []);
    const keys = order.get(b.page);
    if (!keys.includes(b.key)) keys.push(b.key);
  }
  return { version: Number(data && data.version) || 0, byId, order };
}

// The block to show for page/key in lang, with `fallback` true when it is the English one.
export function pick(index, page, key, lang) {
  const own = index.byId.get(page + '\u0000' + key + '\u0000' + lang);
  if (own) return { ...own, fallback: false };
  if (lang !== 'en') {
    const en = index.byId.get(page + '\u0000' + key + '\u0000en');
    if (en) return { ...en, fallback: true };
  }
  return null;
}

export function keysOf(index, page) {
  return index.order.get(page) || [];
}

export function contentPages(index) {
  return [...index.order.keys()].filter((p) => !LAYOUT_PAGES.includes(p) && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(p));
}

// Group keys into sections by the part before the first dot ("hero.title" -> "hero").
export function sections(index, page) {
  const out = [];
  for (const key of keysOf(index, page)) {
    const name = key.includes('.') ? key.slice(0, key.indexOf('.')) : key;
    let s = out.find((x) => x.name === name);
    if (!s) out.push((s = { name, keys: [] }));
    s.keys.push(key);
  }
  return out;
}

// Links may be a relative path, http(s), mailto: or tel:. Anything else is dropped.
export function safeHref(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (/^\/(?!\/)[^\s\\]*$/.test(v)) return v;
  if (/^https?:\/\/[^\s\\]+$/i.test(v)) return v;
  if (/^mailto:[^\s\\]+$/i.test(v)) return v;
  if (/^tel:[0-9+()\-\s]+$/i.test(v)) return v.replace(/\s+/g, '');
  return null;
}

// A title for a content page in the menu: its own title block if it has one.
export function pageTitle(index, page, lang) {
  for (const key of ['nav.label', 'title', 'page.title', 'hero.title']) {
    const b = pick(index, page, key, lang);
    if (b && b.type === 'text' && b.value.trim()) return { text: b.value.trim(), fallback: b.fallback };
  }
  return { text: page, fallback: true };
}
