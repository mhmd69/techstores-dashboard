// Product drawings, used until the API sends product photos.
// Plain SVG built with createElementNS (no innerHTML), so the CSP stays strict.
// They are flat and realistic: no 3D, no motion.

const NS = 'http://www.w3.org/2000/svg';
let uid = 0;

function el(tag, attrs, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  for (const k of kids) if (k) n.append(k);
  return n;
}
function lin(id, stops, x2 = 1, y2 = 1) {
  return el('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, ...stops.map(([o, c, a]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 })));
}
function rad(id, stops, cx = 0.5, cy = 0.5, r = 0.5) {
  return el('radialGradient', { id, cx, cy, r }, ...stops.map(([o, c, a]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': a ?? 1 })));
}

// Wallpaper and finish colours, picked from the product id so a product always looks the same.
export const PALETTES = [
  { a: '#ff7a45', b: '#c2185b', c: '#ffd166', finish: ['#f3dcc8', '#c9a98d', '#8d725c'] }, // desert
  { a: '#4f7cff', b: '#2b1b9a', c: '#7dd3fc', finish: ['#d9dde6', '#9aa3b5', '#5b6476'] }, // blue
  { a: '#22c55e', b: '#0f5b4f', c: '#a7f3d0', finish: ['#dfe8df', '#a6b8a7', '#66786a'] }, // green
  { a: '#a78bfa', b: '#4c1d95', c: '#f0abfc', finish: ['#e4dcf2', '#ada0c7', '#6e6390'] }, // purple
  { a: '#f59e0b', b: '#9a3412', c: '#fde68a', finish: ['#f1e6cf', '#c9b48c', '#8a7550'] }, // gold
  { a: '#38bdf8', b: '#1e3a8a', c: '#e0f2fe', finish: ['#e8e8ea', '#b4b4b9', '#6d6d73'] }, // silver
];

export function kindFor(category) {
  const c = String(category || '').toLowerCase();
  if (/tablet|ipad/.test(c)) return 'tablet';
  if (/watch|wear/.test(c)) return 'watch';
  if (/head|audio|ear|bud|speaker/.test(c)) return 'earbuds';
  if (/cable/.test(c)) return 'cable';
  if (/charg|power|adapter/.test(c)) return 'charger';
  if (/case|cover/.test(c)) return 'case';
  if (/card|sim|recharge|top.?up/.test(c)) return 'card';
  if (/storage|memory|flash|sd|usb/.test(c)) return 'storage';
  if (/phone|mobile|used/.test(c)) return 'phone';
  return 'box';
}

// ---------- the pieces ----------

function wallpaper(p, id, x, y, w, h, r) {
  return [
    el('defs', null,
      lin(id + 'w', [[0, p.a], [1, p.b]], 0.3, 1),
      rad(id + 'g', [[0, p.c, 0.9], [1, p.c, 0]], 0.75, 0.2, 0.6),
      rad(id + 'h', [[0, '#ffffff', 0.35], [1, '#ffffff', 0]], 0.2, 0.85, 0.55),
      el('clipPath', { id: id + 'c' }, el('rect', { x, y, width: w, height: h, rx: r }))),
    el('g', { 'clip-path': `url(#${id}c)` },
      el('rect', { x, y, width: w, height: h, fill: `url(#${id}w)` }),
      el('rect', { x, y, width: w, height: h, fill: `url(#${id}g)` }),
      el('rect', { x, y, width: w, height: h, fill: `url(#${id}h)` }),
      el('path', { d: `M${x} ${y + h * 0.62} C ${x + w * 0.35} ${y + h * 0.5}, ${x + w * 0.6} ${y + h * 0.8}, ${x + w} ${y + h * 0.6} L ${x + w} ${y + h} L ${x} ${y + h} Z`, fill: '#000', opacity: 0.18 })),
  ];
}

// A modern phone seen from the front. Origin top-left, size w x h.
function phoneFront(p, id, x, y, w, h) {
  const r = w * 0.17;
  const bz = w * 0.035;
  const sx = x + bz, sy = y + bz, sw = w - bz * 2, sh = h - bz * 2;
  return el('g', null,
    el('defs', null, lin(id + 'f', [[0, p.finish[0]], [0.5, p.finish[1]], [1, p.finish[2]]], 1, 0.2)),
    // side buttons, drawn behind the frame
    el('rect', { x: x - w * 0.02, y: y + h * 0.2, width: w * 0.03, height: h * 0.06, rx: 1.5, fill: p.finish[2] }),
    el('rect', { x: x - w * 0.02, y: y + h * 0.3, width: w * 0.03, height: h * 0.1, rx: 1.5, fill: p.finish[2] }),
    el('rect', { x: x + w - w * 0.01, y: y + h * 0.27, width: w * 0.03, height: h * 0.14, rx: 1.5, fill: p.finish[2] }),
    el('rect', { x, y, width: w, height: h, rx: r, fill: `url(#${id}f)` }),
    el('rect', { x: x + w * 0.012, y: y + w * 0.012, width: w - w * 0.024, height: h - w * 0.024, rx: r * 0.94, fill: '#08080a' }),
    ...wallpaper(p, id, sx, sy, sw, sh, r * 0.8),
    el('rect', { x: x + w * 0.35, y: sy + w * 0.045, width: w * 0.3, height: w * 0.09, rx: w * 0.045, fill: '#000' }),
    el('rect', { x: x + w * 0.36, y: sy + sh - w * 0.06, width: w * 0.28, height: w * 0.018, rx: w * 0.009, fill: '#fff', opacity: 0.85 }),
    el('path', { d: `M${sx} ${sy + sh * 0.45} L ${sx + sw} ${sy} L ${sx + sw} ${sy + sh * 0.12} L ${sx} ${sy + sh * 0.6} Z`, fill: '#fff', opacity: 0.07 }));
}

// The same phone from the back, with a three-lens camera block.
function phoneBack(p, id, x, y, w, h) {
  const r = w * 0.17;
  const cam = w * 0.46;
  const lens = (cx, cy, s) => el('g', null,
    el('circle', { cx, cy, r: s, fill: p.finish[2] }),
    el('circle', { cx, cy, r: s * 0.86, fill: '#0b0b10' }),
    el('circle', { cx, cy, r: s * 0.6, fill: `url(#${id}l)` }),
    el('circle', { cx: cx - s * 0.22, cy: cy - s * 0.22, r: s * 0.14, fill: '#fff', opacity: 0.55 }));
  const cx = x + w * 0.07, cy = y + w * 0.07;
  return el('g', null,
    el('defs', null,
      lin(id + 'b', [[0, p.finish[0]], [0.55, p.finish[1]], [1, p.finish[2]]], 0.8, 1),
      lin(id + 'k', [[0, p.finish[1]], [1, p.finish[2]]]),
      rad(id + 'l', [[0, '#3b4a7a'], [0.6, '#141a33'], [1, '#05060b']], 0.4, 0.4, 0.6)),
    el('rect', { x: x + w - w * 0.01, y: y + h * 0.2, width: w * 0.03, height: h * 0.06, rx: 1.5, fill: p.finish[2] }),
    el('rect', { x, y, width: w, height: h, rx: r, fill: p.finish[2] }),
    el('rect', { x: x + w * 0.015, y: y + w * 0.015, width: w - w * 0.03, height: h - w * 0.03, rx: r * 0.93, fill: `url(#${id}b)` }),
    el('rect', { x: cx, y: cy, width: cam, height: cam, rx: cam * 0.28, fill: `url(#${id}k)`, opacity: 0.95 }),
    el('rect', { x: cx, y: cy, width: cam, height: cam, rx: cam * 0.28, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.35, 'stroke-width': 0.8 }),
    lens(cx + cam * 0.3, cy + cam * 0.28, cam * 0.19),
    lens(cx + cam * 0.3, cy + cam * 0.72, cam * 0.19),
    lens(cx + cam * 0.72, cy + cam * 0.5, cam * 0.19),
    el('circle', { cx: cx + cam * 0.76, cy: cy + cam * 0.18, r: cam * 0.07, fill: '#fff6d6', opacity: 0.9 }),
    el('path', { d: `M${x} ${y + h * 0.7} L ${x + w} ${y + h * 0.35} L ${x + w} ${y + h * 0.45} L ${x} ${y + h * 0.8} Z`, fill: '#fff', opacity: 0.12 }));
}

const DRAW = {
  phone(p, id) {
    return [phoneBack(p, id + 'b', 92, 34, 68, 140), phoneFront(p, id + 'f', 46, 22, 72, 150)];
  },
  tablet(p, id) {
    return [el('defs', null, lin(id + 'f', [[0, p.finish[0]], [1, p.finish[2]]])),
      el('rect', { x: 18, y: 42, width: 164, height: 118, rx: 14, fill: `url(#${id}f)` }),
      el('rect', { x: 21, y: 45, width: 158, height: 112, rx: 12, fill: '#08080a' }),
      ...wallpaper(p, id, 28, 52, 144, 98, 6),
      el('circle', { cx: 100, cy: 48.5, r: 1.6, fill: '#2a2f45' })];
  },
  watch(p, id) {
    return [el('defs', null, lin(id + 'f', [[0, p.finish[0]], [1, p.finish[2]]]), lin(id + 's', [[0, p.a], [1, p.b]], 0, 1)),
      el('rect', { x: 74, y: 8, width: 52, height: 60, rx: 14, fill: `url(#${id}s)` }),
      el('rect', { x: 74, y: 132, width: 52, height: 60, rx: 14, fill: `url(#${id}s)` }),
      el('rect', { x: 128, y: 86, width: 8, height: 20, rx: 3, fill: p.finish[2] }),
      el('rect', { x: 58, y: 52, width: 84, height: 98, rx: 26, fill: `url(#${id}f)` }),
      el('rect', { x: 63, y: 57, width: 74, height: 88, rx: 22, fill: '#050507' }),
      el('circle', { cx: 100, cy: 101, r: 24, fill: 'none', stroke: '#2b2f3a', 'stroke-width': 6 }),
      el('circle', { cx: 100, cy: 101, r: 24, fill: 'none', stroke: p.a, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-dasharray': '110 200', transform: 'rotate(-90 100 101)' }),
      el('circle', { cx: 100, cy: 101, r: 15, fill: 'none', stroke: p.c, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': '60 200', transform: 'rotate(-90 100 101)' })];
  },
  earbuds(p, id) {
    return [el('defs', null, lin(id + 'w', [[0, '#ffffff'], [1, '#d9dce3']], 0.2, 1)),
      el('rect', { x: 38, y: 70, width: 110, height: 86, rx: 34, fill: `url(#${id}w)`, stroke: '#c4c8d2', 'stroke-width': 1 }),
      el('path', { d: 'M40 100 H146', stroke: '#c4c8d2', 'stroke-width': 1.2 }),
      el('circle', { cx: 93, cy: 124, r: 2.4, fill: '#34d399' }),
      el('g', { transform: 'rotate(18 150 70)' },
        el('ellipse', { cx: 150, cy: 52, rx: 15, ry: 17, fill: `url(#${id}w)`, stroke: '#c4c8d2' }),
        el('rect', { x: 144, y: 58, width: 12, height: 50, rx: 6, fill: `url(#${id}w)`, stroke: '#c4c8d2' }),
        el('ellipse', { cx: 147, cy: 48, rx: 5, ry: 6, fill: '#20232b' }))];
  },
  charger(p, id) {
    return [el('defs', null, lin(id + 'w', [[0, '#ffffff'], [1, '#d6d9e0']], 0.3, 1)),
      el('rect', { x: 88, y: 26, width: 8, height: 30, rx: 2, fill: '#b8bcc6' }),
      el('rect', { x: 106, y: 26, width: 8, height: 30, rx: 2, fill: '#b8bcc6' }),
      el('rect', { x: 56, y: 50, width: 90, height: 100, rx: 18, fill: `url(#${id}w)`, stroke: '#c4c8d2' }),
      el('rect', { x: 86, y: 128, width: 30, height: 9, rx: 4.5, fill: '#2a2d36' }),
      el('path', { d: 'M150 132 C 175 140, 178 175, 140 182', fill: 'none', stroke: '#e4e6ec', 'stroke-width': 7, 'stroke-linecap': 'round' }),
      el('path', { d: 'M62 60 L 120 52', stroke: '#fff', 'stroke-width': 3, opacity: 0.8, 'stroke-linecap': 'round' })];
  },
  cable(p, id) {
    return [el('path', { d: 'M40 150 C 20 90, 120 120, 100 70 C 85 35, 150 30, 160 60', fill: 'none', stroke: '#e6e8ee', 'stroke-width': 9, 'stroke-linecap': 'round' }),
      el('path', { d: 'M40 150 C 20 90, 120 120, 100 70 C 85 35, 150 30, 160 60', fill: 'none', stroke: '#c3c7d1', 'stroke-width': 1, opacity: 0.8 }),
      el('rect', { x: 30, y: 148, width: 20, height: 30, rx: 5, fill: '#f4f5f8', stroke: '#c4c8d2' }),
      el('rect', { x: 35, y: 176, width: 10, height: 12, rx: 3, fill: '#b9bdc7' }),
      el('rect', { x: 150, y: 52, width: 20, height: 30, rx: 5, fill: '#f4f5f8', stroke: '#c4c8d2', transform: 'rotate(-20 160 67)' }),
      el('rect', { x: 156, y: 40, width: 9, height: 13, rx: 2, fill: '#c9a86a', transform: 'rotate(-20 160 67)' })];
  },
  case(p, id) {
    return [el('defs', null, lin(id + 'c', [[0, p.a, 0.55], [1, p.b, 0.75]])),
      el('rect', { x: 62, y: 20, width: 78, height: 160, rx: 18, fill: `url(#${id}c)`, stroke: p.b, 'stroke-width': 2 }),
      el('rect', { x: 72, y: 30, width: 34, height: 34, rx: 10, fill: '#000', opacity: 0.35 }),
      el('path', { d: 'M66 120 L 136 70 L 136 82 L 66 132 Z', fill: '#fff', opacity: 0.2 })];
  },
  card(p, id) {
    return [el('defs', null, lin(id + 'c', [[0, p.a], [1, p.b]]), lin(id + 'g', [[0, '#f8e3a3'], [1, '#c99a3a']])),
      el('g', { transform: 'rotate(-8 100 100)' },
        el('rect', { x: 28, y: 54, width: 144, height: 92, rx: 12, fill: `url(#${id}c)` }),
        el('rect', { x: 44, y: 80, width: 28, height: 22, rx: 4, fill: `url(#${id}g)` }),
        el('path', { d: 'M44 91 H72 M58 80 V102', stroke: '#9a7426', 'stroke-width': 1 }),
        el('rect', { x: 44, y: 116, width: 70, height: 6, rx: 3, fill: '#fff', opacity: 0.7 }),
        el('rect', { x: 44, y: 128, width: 40, height: 5, rx: 2.5, fill: '#fff', opacity: 0.45 }),
        el('circle', { cx: 150, cy: 76, r: 10, fill: '#fff', opacity: 0.35 }))];
  },
  storage(p, id) {
    return [el('defs', null, lin(id + 'c', [[0, p.a], [1, p.b]])),
      el('rect', { x: 70, y: 34, width: 60, height: 112, rx: 10, fill: `url(#${id}c)` }),
      el('rect', { x: 80, y: 146, width: 40, height: 28, rx: 3, fill: '#d3d6de', stroke: '#a9aeba' }),
      el('rect', { x: 88, y: 152, width: 8, height: 6, fill: '#7c8190' }),
      el('rect', { x: 104, y: 152, width: 8, height: 6, fill: '#7c8190' }),
      el('circle', { cx: 100, cy: 52, r: 6, fill: 'none', stroke: '#fff', 'stroke-width': 2, opacity: 0.7 })];
  },
  box(p, id) {
    return [el('defs', null, lin(id + 'c', [[0, '#e9d7bb'], [1, '#b9966a']])),
      el('rect', { x: 40, y: 64, width: 120, height: 96, rx: 8, fill: `url(#${id}c)` }),
      el('rect', { x: 34, y: 50, width: 132, height: 28, rx: 6, fill: '#d8bf98' }),
      el('rect', { x: 92, y: 50, width: 16, height: 110, fill: '#fff', opacity: 0.45 })];
  },
};

// The drawing for a product, as an <svg>.
export function productDrawing(kind, tone, cls) {
  const p = PALETTES[tone % PALETTES.length];
  const id = 'a' + ++uid;
  const shadow = el('ellipse', { cx: 100, cy: 188, rx: 62, ry: 6, fill: '#000', opacity: 0.18 });
  return el('svg', { viewBox: '0 0 200 200', class: cls || 'drawing', 'aria-hidden': 'true', focusable: 'false' },
    shadow, ...(DRAW[kind] || DRAW.box)(p, id));
}

// The big hero pair: one phone from the back, one from the front. Returns the <svg>.
export function heroPhones(tone) {
  const p = PALETTES[tone % PALETTES.length];
  const id = 'h' + ++uid;
  return el('svg', { viewBox: '0 0 490 530', class: 'hero-phones-svg', 'aria-hidden': 'true', focusable: 'false' },
    el('defs', null, rad(id + 's', [[0, '#000', 0.35], [1, '#000', 0]])),
    el('ellipse', { cx: 240, cy: 510, rx: 190, ry: 16, fill: `url(#${id}s)` }),
    el('g', { transform: 'rotate(8 340 236)' }, phoneBack(p, id + 'b', 240, 30, 200, 412)),
    el('g', { transform: 'rotate(-4 130 280)' }, phoneFront(p, id + 'f', 30, 64, 210, 432)));
}
