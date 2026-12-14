/* Shared UI kit: DOM helpers, icons, toasts, modal, confirm, drawer, menus, formatting. */
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));

/** Escape user-supplied text before inserting into HTML. */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const ICONS = {
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M5 13v8h14v-8"/><path d="M10 21v-5h4v5"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 8H6"/>',
  trending: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  truck: '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  transfer: '<path d="M8 3L4 7l4 4"/><path d="M4 7h16"/><path d="M16 21l4-4-4-4"/><path d="M20 17H4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.1 10.4A6 6 0 1 1 10.4 18.1"/><path d="M7 6h1v4"/><path d="M16.7 13.9l.7.7-2.8 2.8"/>',
  bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z"/>',
  wallet: '<path d="M20 12V8H6a2 2 0 0 1 0-4h12v4"/><path d="M4 6v12a2 2 0 0 0 2 2h14v-4"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17V11M13 17V7M18 17v-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M17.9 17.9A10 10 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 5.1-5.9"/><path d="M9.9 4.2A9 9 0 0 1 12 4c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
  receive: '<path d="M17 7L7 17"/><path d="M16 17H7V8"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  chevleft: '<path d="M15 18l-6-6 6-6"/>',
  chevright: '<path d="M9 18l6-6-6-6"/>',
  chevdown: '<path d="M6 9l6 6 6-6"/>',
  dchevleft: '<path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/>',
  arrow: '<path d="M5 12h14M13 5l7 7-7 7"/>',
  swap: '<path d="M7 3v18M3 7l4-4 4 4"/><path d="M17 21V3M21 17l-4 4-4-4"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
  flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  tv: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M8 16h8"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  dollar: '<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  percent: '<path d="M19 5L5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.5"/>',
  barcode: '<path d="M3 5v14M7 5v14M11 5v14M14 5v14M18 5v14M21 5v14"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/><path d="M6 10v4M9.5 10v4"/>',
  zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>'
};
function icon(name, cls = '') {
  return `<svg class="svg-ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

/* ---------- preferences ---------- */
const Prefs = (() => {
  const KEY = 'techstore_ui_prefs';
  let p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { p = {}; }
  return {
    get: (k, d) => (k in p ? p[k] : d),
    set: (k, v) => { p[k] = v; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }
  };
})();

/* ---------- toasts ---------- */
function toast(msg, type = 'info', opts = {}) {
  let host = $('#toasts');
  if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.className = 'toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.setAttribute('role', type === 'bad' ? 'alert' : 'status');
  const ic = { ok: 'check', bad: 'alert', warn: 'alert', info: 'info' }[type] || 'info';
  el.innerHTML = `${icon(ic)}<span>${esc(msg)}</span>${opts.action ? `<button type="button">${esc(opts.action.label)}</button>` : ''}`;
  if (opts.action) el.querySelector('button').onclick = () => { opts.action.fn(); remove(); };
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  function remove() { el.classList.remove('show'); setTimeout(() => el.remove(), 220); }
  setTimeout(remove, opts.duration || (type === 'bad' ? 5200 : 3200));
  while (host.children.length > 4) host.firstChild.remove();
}

/* ---------- modal ---------- */
let modalCloseHook = null;
function openModal(title, body, buttons = '', opts = {}) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  $('#modalFoot').innerHTML = buttons;
  const m = $('#modalback .modal');
  m.className = 'modal' + (opts.size ? ' ' + opts.size : '') + (opts.printable ? ' printable' : '');
  $('#modalback').classList.add('open');
  modalCloseHook = opts.onClose || null;
  setTimeout(() => {
    const f = opts.focus ? $(opts.focus) : $('#modalBody input:not([type=hidden]):not([disabled]), #modalBody select, #modalBody textarea');
    if (f && window.matchMedia('(pointer:fine)').matches) f.focus();
  }, 30);
}
function closeModal() {
  $('#modalback').classList.remove('open');
  if (typeof paymentDraft !== 'undefined') paymentDraft = null; // legacy POS draft
  const h = modalCloseHook; modalCloseHook = null;
  if (h) h();
}
const modalOpen = () => $('#modalback').classList.contains('open');

/**
 * Styled confirm dialog. Resolves { ok, value }.
 * opts: { title, message, confirm, tone: 'primary'|'danger', input: { label, placeholder, required, value } }
 */
function confirmDialog(opts) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      const inp = $('#confirmInput');
      const value = inp ? inp.value.trim() : '';
      if (ok && opts.input && opts.input.required && !value) {
        $('#confirmErr').textContent = 'This field is required';
        inp.focus();
        return;
      }
      settled = true;
      closeModal();
      resolve({ ok, value });
    };
    openModal(opts.title || 'Are you sure?',
      `<p style="margin:0 0 ${opts.input ? 14 : 0}px;color:var(--text-2);line-height:1.6">${opts.message || ''}</p>` +
      (opts.input ? `<div class="field"><label for="confirmInput">${esc(opts.input.label)}</label>
        ${opts.input.multiline ? `<textarea id="confirmInput" placeholder="${esc(opts.input.placeholder || '')}">${esc(opts.input.value || '')}</textarea>` : `<input id="confirmInput" placeholder="${esc(opts.input.placeholder || '')}" value="${esc(opts.input.value || '')}">`}
        <div class="ferr" id="confirmErr"></div></div>` : ''),
      `<button class="btn" id="confirmNo">Cancel</button><button class="btn ${opts.tone === 'danger' ? 'danger solid' : 'primary'}" id="confirmYes">${esc(opts.confirm || 'Confirm')}</button>`,
      { size: 'narrow', onClose: () => { if (!settled) { settled = true; resolve({ ok: false, value: '' }); } }, focus: opts.input ? '#confirmInput' : '#confirmYes' });
    $('#confirmNo').onclick = () => done(false);
    $('#confirmYes').onclick = () => done(true);
    const inp = $('#confirmInput');
    if (inp && !opts.input.multiline) inp.onkeydown = (e) => { if (e.key === 'Enter') done(true); };
  });
}

/* ---------- drawer ---------- */
const Drawer = (() => {
  let renderFn = null;
  function show(fn) {
    renderFn = fn;
    paint();
    $('#drawer').classList.add('open');
    $('#drawerback').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
  }
  function paint() {
    if (!renderFn) return;
    const r = renderFn();
    if (!r) { hide(); return; }
    $('#drawerHead').innerHTML = r.head + `<button class="closex" aria-label="Close panel" onclick="Drawer.hide()">×</button>`;
    $('#drawerBody').innerHTML = r.body;
    $('#drawerFoot').innerHTML = r.foot || '';
    $('#drawerFoot').classList.toggle('hide', !r.foot);
  }
  function hide() {
    renderFn = null;
    $('#drawer').classList.remove('open');
    $('#drawerback').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
  }
  return { show, hide, refresh: () => { if (renderFn) paint(); }, isOpen: () => !!renderFn };
})();

/* ---------- menus ---------- */
function toggleMenu(id, ev) {
  if (ev) ev.stopPropagation();
  const m = document.getElementById(id);
  const open = m.classList.contains('open');
  $$('.menu.open').forEach((x) => x.classList.remove('open'));
  if (!open) m.classList.add('open');
}
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) $$('.menu.open').forEach((x) => x.classList.remove('open')); });

/* ---------- formatting ---------- */
/** Locale for dates: Arabic (Lebanon) with Western digits, or English. */
const LOC = () => (document.documentElement.lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB');
const fmt = {
  money: (minor, code, opts) => TSMoney.formatMinor(minor, code, opts),
  compact: (minor, code) => TSMoney.formatCompact(minor, code),
  usd: (minor) => TSMoney.formatMinor(minor, 'USD'),
  date: (iso) => new Date(iso).toLocaleDateString(LOC(), { day: '2-digit', month: 'short', year: 'numeric' }),
  time: (iso) => new Date(iso).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }),
  dateTime: (iso) => new Date(iso).toLocaleString(LOC(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
  month: (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(LOC(), { month: 'long', year: 'numeric' }); },
  monthShort: (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(LOC(), { month: 'short' }); },
  rel: (iso) => {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + 'd ago';
    return fmt.date(iso);
  },
  pct: (part, whole) => (whole ? ((part / whole) * 100).toFixed(1) + '%' : '—')
};
const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
const localDate = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/** Trend chip comparing two numbers. */
function trendChip(cur, prev, suffix = 'vs last month') {
  if (!prev && !cur) return `<span class="trend flat">— ${suffix}</span>`;
  if (!prev) return `<span class="trend">${icon('trending')} new ${suffix}</span>`;
  const d = ((cur - prev) / Math.abs(prev)) * 100;
  const cls = Math.abs(d) < 0.5 ? 'flat' : d > 0 ? '' : 'down';
  return `<span class="trend ${cls}">${d >= 0 ? '↗' : '↘'} ${Math.abs(d).toFixed(1)}% ${suffix}</span>`;
}

/** Tiny SVG sparkline. */
function sparkline(values, color = 'var(--accent)', w = 84, h = 28) {
  if (!values.length) return '';
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const pts = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * w},${h - ((v - min) / (max - min || 1)) * (h - 4) - 2}`).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ---------- export / clipboard ---------- */
function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((v) => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
    return '"' + s.replace(/"/g, '""') + '"';
  }).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function copyText(text, label = 'Copied to clipboard') {
  const ok = () => toast(label, 'ok');
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, () => fallback());
  else fallback();
  function fallback() {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); ok(); } catch (e) { toast('Copy failed', 'bad'); }
    t.remove();
  }
}

/** Show field errors from a { key: message } map. Fields use data-err="key". */
function showErrors(errors, root = document) {
  $$('[data-err]', root).forEach((el) => {
    const msg = errors[el.dataset.err] || '';
    el.textContent = msg;
    const f = el.closest('.field');
    if (f) f.classList.toggle('invalid', !!msg);
  });
  const first = Object.keys(errors)[0];
  if (first) {
    const el = $(`[data-err="${first}"]`, root);
    const input = el && el.closest('.field') && el.closest('.field').querySelector('input,select,textarea');
    if (input) input.focus();
  }
}

// Clear a field's error as soon as the user edits it.
document.addEventListener('input', (e) => {
  const f = e.target.closest && e.target.closest('.field.invalid');
  if (!f) return;
  f.classList.remove('invalid');
  f.querySelectorAll('[data-err]').forEach((el) => { el.textContent = ''; });
});

/** Is the user typing in a form control? (for single-key shortcuts) */
const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
