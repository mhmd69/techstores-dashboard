/*
 * Arabic / English. When Arabic is on, the page is right-to-left and every interface
 * text is translated as it appears (pages, dialogs, panels, toasts, menus).
 * Data you typed (names, products, notes, numbers) is left exactly as entered.
 * Loads right after ui.js so dates use the right locale everywhere.
 */
const I18N = (() => {
  'use strict';
  const isAr = () => document.documentElement.lang === 'ar';
  const LATIN = /[A-Za-z]/;
  const NUM = /[-+]?(?:A\$|€|\$|£)?\d[\d,.]*(?:\s?[KM]\b)?%?/g;
  let dict = {}, lower = {}, tpl = {}, countries = {};

  function build() {
    dict = I18N_AR;
    Object.keys(dict).forEach((k) => {
      lower[k.toLowerCase()] = dict[k];
      if (k.includes('{n}')) tpl[k] = dict[k];
    });
    // Country names from the browser's own Arabic data (no hand-typed list needed).
    try {
      const dn = new Intl.DisplayNames(['ar'], { type: 'region' });
      (typeof TSTransfers !== 'undefined' ? TSTransfers.COUNTRY_CATALOG : []).forEach((c) => { const code = c[0] || c.code, name = c[1] || c.name; const ar = dn.of(code); if (ar && ar !== code) countries[name] = ar; });
    } catch (e) { /* older browser: country names stay in English */ }
  }
  const look = (t) => dict[t] ?? lower[t.toLowerCase()] ?? countries[t] ?? null;

  /** Translate one string, or return null when nothing applies (data stays as typed). */
  function tr(raw) {
    if (!dict.Overview) build();
    const t = String(raw).replace(/\s+/g, ' ').trim();
    if (!t || !LATIN.test(t)) return null;
    let r = look(t);
    if (r != null) return r;
    // keep surrounding punctuation:  "BOB Finance ·"  "(optional)"
    const m = t.match(/^([·—:→(\s•]+)?(.*?)([·—:.)…\s]+)?$/);
    if (m && (m[1] || m[3]) && m[2]) { const c = tr(m[2]); if (c != null) return (m[1] || '') + c + (m[3] || ''); }
    // templates with numbers / amounts
    const nums = t.match(NUM);
    if (nums) {
      const key = t.replace(NUM, '{n}');
      const v = tpl[key] ?? lower[key.toLowerCase()];
      if (v) { let i = 0; return v.replace(/\{n\}/g, () => nums[i++] ?? ''); }
    }
    // flag + country
    const fl = t.match(/^(\p{RI}\p{RI})\s(.+)$/u);
    if (fl) { const c = tr(fl[2]); if (c != null) return fl[1] + ' ' + c; }
    // "<number/amount> <phrase>"  /  "<phrase> <number>"
    let s = t.match(/^((?:[-+↗↘]\s?)?(?:A\$|€|\$|£)?\d[\d,.]*\s?[KM]?%?(?:\s(?:LBP|USD|EUR|AUD|SAR|USDT))?)\s(.+)$/);
    if (s && !LATIN.test(s[1].replace(/LBP|USD|EUR|AUD|SAR|USDT/, ''))) { const c = look(s[2]) ?? tpl['{n} ' + s[2]]; if (c != null) return c.includes('{n}') ? c.replace('{n}', s[1]) : s[1] + ' ' + c; }
    // known words + a part without Latin letters (dates/numbers already localised)
    const words = t.split(' ');
    for (let i = words.length - 1; i > 0; i--) {
      const L = words.slice(0, i).join(' '), R = words.slice(i).join(' ');
      if (!LATIN.test(R)) { const c = look(L); if (c != null) return c + ' ' + R; }
      if (!LATIN.test(L)) { const c = look(R); if (c != null) return L + ' ' + c; }
    }
    // prefix word + name, name + suffix word
    for (const p of Object.keys(I18N_AR_PREFIX).sort((a, b) => b.length - a.length)) {
      if (t.startsWith(p + ' ') && t.length > p.length + 1) { const rest = t.slice(p.length + 1); return I18N_AR_PREFIX[p] + ' ' + (tr(rest) ?? rest); }
    }
    for (const [sfx, ar] of Object.entries(I18N_AR_SUFFIX)) {
      if (t.endsWith(' ' + sfx) || t.endsWith(sfx)) { const head = t.slice(0, t.length - sfx.length).trim(); if (head) return sfx.startsWith(':') ? (tr(head) ?? head) + ar : ar + ' ' + (tr(head) ?? head); }
    }
    // "<name> covers <rule>"
    const cv = t.match(/^(.+?) covers (.+)$/);
    if (cv) return cv[1] + ' يغطي ' + (tr(cv[2]) ?? cv[2]);
    // segments
    for (const sep of [' · ', ' — ', ' → ', ' / ', ', ']) {
      if (!t.includes(sep)) continue;
      const parts = t.split(sep);
      const out = parts.map((x) => tr(x) ?? x);
      if (out.some((x, i) => x !== parts[i])) return out.join(sep === ' → ' ? ' ← ' : sep === ', ' ? '، ' : sep);
    }
    return null;
  }

  const hits = new WeakMap();
  const SKIP = 'script,style,textarea,code,.mono,[translate="no"],[data-notr]';
  const PHONE = /^\s*\+?\(?\d[\d()]*(?:[\s-]+\(?\d[\d()]*){1,5}\s*$/;
  function textNode(n) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    const v = n.nodeValue;
    // phone numbers like "03 123 456": keep left-to-right inside Arabic text (else the digit groups show reversed)
    if (v && PHONE.test(v) && !v.includes('\u2066')) { n.nodeValue = v.replace(/\S.*\S/, (m) => '\u2066' + m + '\u2069'); return; }
    if (!v || !LATIN.test(v)) return;
    const r = tr(v);
    if (r == null || r === v.trim()) return;
    // <option> without value="": its value IS its text, so keep the English value before showing Arabic
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.textContent);
    const k = (hits.get(n) || 0) + 1; hits.set(n, k);
    if (k > 4) { if (k === 5) console.warn('i18n: stopped re-translating', JSON.stringify(v)); return; } // safety: never loop
    n.nodeValue = (/^\s/.test(v) ? ' ' : '') + r + (/\s$/.test(v) ? ' ' : '');
  }
  function attrs(el) {
    for (const a of ['placeholder', 'title', 'aria-label']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && LATIN.test(v)) { const r = tr(v); if (r != null && r !== v) el.setAttribute(a, r); }
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 || root.closest('script,style,textarea,[translate="no"]')) return;
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 3) textNode(n); else attrs(n); }
  }

  let obs = null, busy = false;
  function start() {
    if (!isAr()) return;
    build();
    walk(document.body);
    document.title = tr(document.title) || document.title;
    obs = new MutationObserver((list) => {
      if (busy) return;
      busy = true;
      try {
        for (const m of list) {
          if (m.type === 'childList') m.addedNodes.forEach(walk);
          else if (m.type === 'characterData') textNode(m.target);
          else if (m.type === 'attributes') attrs(m.target);
        }
      } finally { busy = false; }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
  }

  /* Arabic relative time; dates already follow LOC() in fmt. */
  if (isAr()) {
    fmt.rel = (iso) => {
      const s = (Date.now() - new Date(iso).getTime()) / 1000;
      if (s < 60) return 'الآن';
      if (s < 3600) return 'منذ ' + Math.floor(s / 60) + ' د';
      if (s < 86400) return 'منذ ' + Math.floor(s / 3600) + ' س';
      if (s < 86400 * 7) return 'منذ ' + Math.floor(s / 86400) + ' ي';
      return fmt.date(iso);
    };
    const toastOrig = window.toast;
    if (typeof toastOrig === 'function') window.toast = (msg, ...rest) => toastOrig(typeof msg === 'string' ? (tr(msg) ?? msg) : msg, ...rest);
  }

  function set(lang) {
    Prefs.set('lang', lang);
    location.reload(); // clean re-render in the new direction
  }
  const toggle = () => set(isAr() ? 'en' : 'ar');
  return { tr, start, set, toggle, isAr, walk };
})();
