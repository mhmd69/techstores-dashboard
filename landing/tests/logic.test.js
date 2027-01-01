import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, formatAmount, multiply, sum, isMoney } from '../public/js/money.js';
import * as Cart from '../public/js/cart.js';
import * as Order from '../public/js/order.js';
import * as Content from '../public/js/content.js';
import { pickDescription, valueDir } from '../public/js/description.js';
import { t, _strings, categoryLabel } from '../public/js/i18n.js';
import { createApi, parseRetryAfter, resolveAssetUrl, ApiError } from '../public/js/api.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const usd = (amount) => ({ amount, currency: 'USD' });
const lbp = (amount) => ({ amount, currency: 'LBP' });
const P = (id, price, inStock = true, extra = {}) => ({ id, name: 'P' + id, nameAr: null, category: 'phones', price, inStock, ...extra });

test('money: USD shows cents from integer minor units, LBP as is', () => {
  assert.equal(formatMoney(usd(1250)), '$12.50');
  assert.equal(formatMoney(usd(5)), '$0.05');
  assert.equal(formatMoney(usd(0)), '$0.00');
  assert.equal(formatMoney(usd(123456789)), '$1,234,567.89');
  assert.equal(formatMoney(lbp(150000)), '150,000 LBP');
  assert.equal(formatMoney(lbp(150000), 'ar'), '150,000 ل.ل.');
  assert.equal(formatAmount(usd(1999)), '19.99');
});

test('money: refuses floats, negatives and unknown currencies', () => {
  assert.equal(isMoney(usd(12.5)), false);
  assert.equal(isMoney(usd(-1)), false);
  assert.equal(isMoney({ amount: 1, currency: 'EUR' }), false);
  assert.equal(formatMoney(usd(0.1)), '');
  assert.deepEqual(multiply(usd(1250), 3), usd(3750));
  assert.equal(multiply(usd(Number.MAX_SAFE_INTEGER), 2), null);
  assert.deepEqual(sum([usd(1), usd(2)], 'USD'), usd(3));
  assert.equal(sum([usd(1), lbp(2)], 'USD'), null);
});

test('cart: locks to the currency of the first item', () => {
  let c = Cart.emptyCart();
  ({ cart: c } = Cart.add(c, P('a', usd(1000))));
  assert.equal(c.currency, 'USD');
  const r = Cart.add(c, P('b', lbp(850000)));
  assert.equal(r.error, 'currency_mismatch');
  assert.equal(r.cart.lines.length, 1);
  c = Cart.remove(c, 'a');
  assert.equal(c.currency, null, 'empty cart frees the currency');
  assert.equal(Cart.add(c, P('b', lbp(850000))).error, null);
});

test('cart: qty 1..10, max 20 lines, no out of stock, totals in integers', () => {
  let c = Cart.emptyCart();
  ({ cart: c } = Cart.add(c, P('a', usd(1250)), 9));
  assert.equal(Cart.add(c, P('a', usd(1250)), 2).error, 'max_qty');
  ({ cart: c } = Cart.add(c, P('a', usd(1250)), 1));
  assert.equal(c.lines[0].qty, 10);
  assert.equal(Cart.add(c, P('z', usd(1), false)).error, 'out_of_stock');
  for (let i = 0; i < 19; i++) ({ cart: c } = Cart.add(c, P('x' + i, usd(5))));
  assert.equal(c.lines.length, 20);
  assert.equal(Cart.add(c, P('y', usd(5))).error, 'max_lines');
  assert.deepEqual(Cart.previewTotal(c), usd(12500 + 19 * 5));
  c = Cart.setQty(c, 'a', 99);
  assert.equal(c.lines[0].qty, 10);
  c = Cart.setQty(c, 'a', 0);
  assert.equal(c.lines[0].qty, 1);
});

test('cart: refresh marks gone items and price changes; save/load round trip', () => {
  let c = Cart.emptyCart();
  ({ cart: c } = Cart.add(c, P('a', usd(1000))));
  ({ cart: c } = Cart.add(c, P('b', usd(2000))));
  c = Cart.refresh(c, 'a', P('a', usd(1100)));
  c = Cart.refresh(c, 'b', null);
  assert.equal(c.lines[0].priceChanged, true);
  assert.equal(Cart.lineProblem(c, c.lines[0]), null);
  assert.equal(Cart.lineProblem(c, c.lines[1]), 'gone');
  const s = mem();
  Cart.save(s, c);
  const back = Cart.load(s);
  assert.equal(back.currency, 'USD');
  assert.equal(back.lines.length, 2);
  s.setItem('wallycell.cart.v1', '{broken');
  assert.deepEqual(Cart.load(s), Cart.emptyCart());
});

test('order body: only productId and qty, no prices; honeypot passed through; optional fields dropped', () => {
  let c = Cart.emptyCart();
  ({ cart: c } = Cart.add(c, P('a', usd(1250)), 2));
  const body = Order.buildBody(c, { name: '  Sara\n', phone: '03 123 456', address: '', notes: 'Call first\r\nthanks\t!', website: '' });
  assert.deepEqual(body, { customer: { name: 'Sara', phone: '03 123 456' }, lines: [{ productId: 'a', qty: 2 }], currency: 'USD', notes: 'Call first\nthanks !', website: '' });
  assert.equal(JSON.stringify(body).includes('1250'), false);
});

test('order validation and phone check', () => {
  assert.deepEqual(Order.validate({ name: 'A', phone: '03 123 456' }), {});
  assert.deepEqual(Order.validate({ name: 'A', phone: '+961 3 123 456' }), {});
  assert.deepEqual(Order.validate({ name: 'A', phone: '71-123-456' }), {});
  assert.equal(Order.validate({ name: '', phone: '03 123 456' }).name, 'checkout.nameRequired');
  assert.equal(Order.validate({ name: 'A', phone: 'call me' }).phone, 'checkout.phoneInvalid');
  assert.equal(Order.validate({ name: 'A', phone: '' }).phone, 'checkout.phoneRequired');
  assert.equal(Order.validate({ name: 'A', phone: '03 123 456', notes: 'x'.repeat(1001) }).notes, 'checkout.tooLong');
});

test('idempotency: same body keeps the key, a change makes a new one, success forgets it', () => {
  const s = mem();
  const body = { customer: { name: 'A', phone: '03 123 456' }, lines: [{ productId: 'a', qty: 1 }], currency: 'USD', website: '' };
  const k1 = Order.keyFor(s, body);
  assert.match(k1, Order.UUID_V4);
  assert.equal(Order.keyFor(s, JSON.parse(JSON.stringify(body))), k1, 'retry reuses the key');
  const reordered = { website: '', currency: 'USD', lines: [{ qty: 1, productId: 'a' }], customer: { phone: '03 123 456', name: 'A' } };
  assert.equal(Order.keyFor(s, reordered), k1, 'key order does not matter');
  const k2 = Order.keyFor(s, { ...body, lines: [{ productId: 'a', qty: 2 }] });
  assert.notEqual(k2, k1, 'changed cart gets a new key');
  Order.forgetKey(s);
  assert.notEqual(Order.keyFor(s, body), k1);
});

test('uuidv4 fallback without randomUUID is a valid v4', () => {
  const fake = { getRandomValues: (b) => { for (let i = 0; i < b.length; i++) b[i] = (i * 37 + 11) & 255; return b; } };
  assert.match(Order.uuidv4(fake), Order.UUID_V4);
});

test('submit: retries 5xx and network errors with the SAME key, stops on 4xx', async () => {
  const s = mem();
  const seen = [];
  let n = 0;
  const api = { async placeOrder(body, key) {
    seen.push(key);
    n++;
    if (n === 1) throw new ApiError({ status: 0, code: 'network' });
    if (n === 2) throw new ApiError({ status: 503, code: 'internal' });
    return { order: { reference: 'W-000001' }, replay: n > 2 };
  } };
  const body = { customer: { name: 'A', phone: '03 123 456' }, lines: [{ productId: 'a', qty: 1 }], currency: 'USD', website: '' };
  const r = await Order.submit(api, s, body, { wait: async () => {} });
  assert.equal(r.order.reference, 'W-000001');
  assert.equal(new Set(seen).size, 1);
  assert.equal(seen.length, 3);
  assert.equal(s.getItem('wallycell.order.attempt.v1'), null, 'key thrown away after success');

  const api4 = { async placeOrder() { throw new ApiError({ status: 409, code: 'out_of_stock', details: { productId: 'a' } }); } };
  await assert.rejects(Order.submit(api4, s, body, { wait: async () => {} }), (e) => e.code === 'out_of_stock');
  assert.notEqual(s.getItem('wallycell.order.attempt.v1'), null, 'key kept after a 4xx so the same body reuses it');
});

test('api: ETag revalidation keeps the cached copy on 304, errors parsed by code', async () => {
  let time = 0;
  const calls = [];
  const responses = [
    new Response(JSON.stringify({ version: 1, profile: null }), { status: 200, headers: { ETag: 'W/"a"', 'Cache-Control': 'public, max-age=60' } }),
    new Response(null, { status: 304, headers: { ETag: 'W/"a"' } }),
    new Response(JSON.stringify({ error: { code: 'rate_limited', message: 'x' } }), { status: 429, headers: { 'Retry-After': '42' } }),
  ];
  const api = createApi({ base: 'https://api.test/', now: () => time, fetchImpl: async (url, init) => { calls.push({ url, init }); return responses.shift(); } });
  const a = await api.store();
  assert.equal(calls[0].url, 'https://api.test/api/public/store');
  assert.equal(calls[0].init.credentials, 'omit');
  time = 30_000;
  assert.deepEqual(await api.store(), a, 'fresh within max-age: no request');
  assert.equal(calls.length, 1);
  time = 61_000;
  assert.deepEqual(await api.store(), a, '304 keeps the cached data');
  assert.equal(calls[1].init.headers['If-None-Match'], 'W/"a"');
  time = 200_000;
  await assert.rejects(api.store(), (e) => e instanceof ApiError && e.status === 429 && e.code === 'rate_limited' && e.retryAfter === 42);
});

test('api: order POST sends the key header and JSON, reports replays', async () => {
  let seen;
  const api = createApi({ base: 'https://api.test', fetchImpl: async (url, init) => { seen = { url, init }; return new Response('{"reference":"W-1"}', { status: 201, headers: { 'Idempotent-Replay': 'true' } }); } });
  const key = Order.uuidv4();
  const r = await api.placeOrder({ a: 1 }, key);
  assert.equal(seen.url, 'https://api.test/api/public/orders');
  assert.equal(seen.init.headers['Idempotency-Key'], key);
  assert.equal(seen.init.headers['Content-Type'], 'application/json');
  assert.equal(r.replay, true);
  const failing = createApi({ base: 'x', fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  await assert.rejects(failing.placeOrder({}, key), (e) => e.code === 'network' && e.retryable);
});

test('api helpers: Retry-After and asset URLs', () => {
  assert.equal(parseRetryAfter('7'), 7);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(resolveAssetUrl('https://api.test', '/uploads/a.png'), 'https://api.test/uploads/a.png');
  assert.equal(resolveAssetUrl('https://api.test', 'https://cdn.test/a.png'), 'https://cdn.test/a.png');
  assert.equal(resolveAssetUrl('https://api.test', '//evil.test/a.png'), null);
  assert.equal(resolveAssetUrl('https://api.test', 'javascript:alert(1)'), null);
});

test('content: picks the chosen language, falls back to English, else hides', () => {
  const idx = Content.indexContent({ version: 2, blocks: [
    { page: 'home', key: 'hero.title', locale: 'en', type: 'text', value: 'Hi' },
    { page: 'home', key: 'hero.title', locale: 'ar', type: 'text', value: 'أهلاً' },
    { page: 'about', key: 'only.en', locale: 'en', type: 'text', value: 'English only' },
    { page: 'about', key: 'only.ar', locale: 'ar', type: 'text', value: 'عربي فقط' },
    { page: 'about', key: 'bad', locale: 'fr', type: 'text', value: 'x' },
    { page: 'footer', key: 'note', locale: 'en', type: 'list', value: ['a'] },
  ] });
  assert.equal(Content.pick(idx, 'home', 'hero.title', 'ar').value, 'أهلاً');
  const fb = Content.pick(idx, 'about', 'only.en', 'ar');
  assert.equal(fb.value, 'English only');
  assert.equal(fb.fallback, true);
  assert.equal(Content.pick(idx, 'about', 'only.ar', 'en'), null);
  assert.deepEqual(Content.contentPages(idx), ['about']);
  assert.deepEqual(Content.sections(idx, 'about').map((s) => s.name), ['only']);
  assert.deepEqual(Content.indexContent({ version: 0, blocks: [] }).order.size, 0);
  assert.equal(Content.indexContent(null).version, 0);
});

test('content links: only relative, http(s), mailto and tel', () => {
  assert.equal(Content.safeHref('/p/repairs'), '/p/repairs');
  assert.equal(Content.safeHref('https://wa.me/961'), 'https://wa.me/961');
  assert.equal(Content.safeHref('mailto:a@b.c'), 'mailto:a@b.c');
  assert.equal(Content.safeHref('tel:+961 3 123 456'), 'tel:+9613123456');
  assert.equal(Content.safeHref('javascript:alert(1)'), null);
  assert.equal(Content.safeHref('//evil.test'), null);
  assert.equal(Content.safeHref('data:text/html,x'), null);
});

test('i18n: every English string has an Arabic one with the same placeholders', () => {
  const en = _strings.en;
  const ar = _strings.ar;
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const k of Object.keys(en)) {
    assert.ok(k in ar, 'missing Arabic: ' + k);
    assert.equal(ph(ar[k]), ph(en[k]), 'placeholders differ: ' + k);
  }
  assert.equal(t('ar', 'checkout.wait', { n: 5 }).includes('5'), true);
  assert.equal(categoryLabel('ar', 'phones'), 'هواتف');
  assert.equal(categoryLabel('ar', 'drones'), 'drones');
});

test('cart: keeps only the main photo path; bad image lists become []', () => {
  const base = { id: 'p1', name: 'Phone', category: 'phones', price: { amount: 1250, currency: 'USD' }, inStock: true };
  let c = Cart.add(Cart.emptyCart(), { ...base, images: ['/uploads/a.jpg', '/uploads/b.jpg'] }, 1).cart;
  assert.deepEqual(c.lines[0].item.images, ['/uploads/a.jpg']);
  c = Cart.add(Cart.emptyCart(), { ...base, images: [] }, 1).cart;
  assert.deepEqual(c.lines[0].item.images, []);
  c = Cart.add(Cart.emptyCart(), { ...base, images: [42, '/uploads/x.jpg'] }, 1).cart;
  assert.deepEqual(c.lines[0].item.images, []);
  c = Cart.add(Cart.emptyCart(), { ...base }, 1).cart;
  assert.deepEqual(c.lines[0].item.images, []);
});

test('photo paths: relative paths get the API base, anything else is refused', () => {
  const API = 'https://pos-wallycell.evolve-tech.org';
  assert.equal(resolveAssetUrl(API, '/uploads/abc.jpg'), API + '/uploads/abc.jpg');
  assert.equal(resolveAssetUrl(API, 'https://cdn.example/x.jpg'), 'https://cdn.example/x.jpg');
  assert.equal(resolveAssetUrl(API, '//evil.example/x.jpg'), null);
  assert.equal(resolveAssetUrl(API, 'javascript:alert(1)'), null);
  assert.equal(resolveAssetUrl(API, ''), null);
});

test('description: page language first, then the other one, with the lang and dir of the text', () => {
  const T = (summary, extra = {}) => ({ summary, points: [], specs: [], inBox: [], ...extra });
  const both = { en: T('Hello'), ar: T('مرحبا') };
  assert.deepEqual([pickDescription(both, 'en').summary, pickDescription(both, 'ar').summary], ['Hello', 'مرحبا']);
  const en = pickDescription({ en: T('Hello'), ar: null }, 'ar');
  assert.deepEqual([en.summary, en.lang, en.dir], ['Hello', 'en', 'ltr']);
  const ar = pickDescription({ en: null, ar: T('مرحبا') }, 'en');
  assert.deepEqual([ar.summary, ar.lang, ar.dir], ['مرحبا', 'ar', 'rtl']);
});

test('description: nothing to show is null; empty parts stay empty', () => {
  const none = { summary: ' ', points: [''], specs: [{ label: 'x', value: '' }], inBox: [] };
  for (const d of [null, undefined, 'x', {}, { en: null, ar: null }, { en: none, ar: none }]) assert.equal(pickDescription(d, 'en'), null);
  const d = pickDescription({ en: { points: ['a', 3, ' b '] }, ar: null }, 'en');
  assert.deepEqual([d.summary, d.points, d.specs, d.inBox], ['', ['a', 'b'], [], []]);
});

test('description: Latin values read left to right inside Arabic', () => {
  assert.equal(valueDir('6.78" LCD 720 x 1576', 'rtl'), 'ltr');
  assert.equal(valueDir('6000 مللي أمبير', 'rtl'), 'rtl');
  assert.equal(valueDir('IP52', 'ltr'), 'ltr');
});
