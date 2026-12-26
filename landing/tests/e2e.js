#!/usr/bin/env node
// Browser test of the landing page against the mock API (Playwright + Chromium).
//   node tests/e2e.js [screenshot-dir]
// Exits non-zero if any check fails.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { createMockServer } from '../dev/mock-server.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let pass = 0;
let fail = 0;
function check(ok, label, extra) {
  if (ok) { pass++; console.log('  ok   ' + label); }
  else { fail++; console.log('  FAIL ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}

function listen(server, port) {
  return new Promise((r) => server.listen(port, 'localhost', r));
}

const mock = createMockServer({ pageCap: 6 });
const empty = createMockServer({ empty: true });
const PORT = 5190;
await listen(mock.server, PORT);
await listen(empty.server, PORT + 1);
const BASE = `http://localhost:${PORT}`;

const browser = await chromium.launch();
const problems = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  return page;
}
// Sections fade in as they scroll into view; show them all before a full-page screenshot.
const shot = async (page, name) => {
  if (!OUT) return;
  await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('in')));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
};
const orderPosts = () => mock.calls.filter((c) => c.method === 'POST' && c.path === '/api/public/orders');
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

try {
  // ---------------- English, desktop ----------------
  console.log('English, desktop');
  let page = await newPage();
  await page.goto(BASE + '/');
  await page.waitForSelector('.grid .card');
  check((await page.textContent('h1')).includes('Phones, repairs'), 'home shows the published hero title');
  check(await page.locator('.featured .card').count() === 6, 'home shows the first products from the API');
  check(await page.locator('.nav-link', { hasText: 'About us' }).count() === 1, 'content page "about" is in the menu');
  check(await page.locator('.visit .store-list li').count() === 4, 'store address, hours, phone and WhatsApp shown');
  check(await page.locator('.brand-logo').getAttribute('src') === BASE + '/uploads/logo.svg', 'logoUrl path is put after the API base');
  check(await page.locator('[data-section="why"] .block-list li').count() === 4, 'list block rendered');
  await shot(page, '01-home-en');

  // Products, search, category, load more
  await page.click('.nav-link:has-text("Products")');
  await page.waitForSelector('.grid .card');
  check(page.url() === BASE + '/products', 'client-side navigation to /products');
  check(await page.locator('.grid .card').count() === 6, 'first page of products');
  await page.click('button:has-text("Load more")');
  await page.waitForFunction(() => document.querySelectorAll('.grid .card').length === 12);
  check(true, '"Load more" follows nextCursor');
  await page.click('button:has-text("Load more")');
  await page.waitForFunction(() => document.querySelectorAll('.grid .card').length === 16);
  check(await page.locator('button:has-text("Load more")').isHidden(), 'stops when nextCursor is null');
  await shot(page, '02-products-en');
  await page.fill('#q', 'iphone');
  await page.waitForFunction(() => location.search === '?q=iphone' && document.querySelectorAll('.grid .card').length === 3);
  check(true, 'search (debounced) filters and updates the URL');
  const searchCalls = mock.calls.filter((c) => c.path.includes('search=')).length;
  check(searchCalls === 1, 'typing sends one search request, not one per key', searchCalls);
  await page.fill('#q', 'zzzz');
  await page.waitForSelector('.list-status .empty');
  check((await page.textContent('.list-status')).includes('No products match'), 'empty search message');
  await page.fill('#q', '');
  await page.waitForFunction(() => location.search === '');
  await page.getByRole('button', { name: 'Chargers', exact: true }).click();
  await page.waitForFunction(() => location.search === '?category=chargers');
  await page.waitForFunction(() => document.querySelectorAll('.grid .card').length === 2);
  check(true, 'category chip filters');
  const outCard = page.locator('.card.is-out');
  await page.getByRole('button', { name: 'Phones', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.grid .card').length === 3);
  check(await outCard.locator('.stock.out').count() === 1 && await outCard.locator('button').isDisabled(), 'out-of-stock product shows "Out of stock" and cannot be added');
  check(!(await page.textContent('main')).match(/\b\d+ left\b/), 'no stock numbers shown');

  // Product detail + add to cart
  await page.goto(BASE + '/products/1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64');
  await page.waitForSelector('.detail h1');
  check((await page.textContent('.detail .price')) === '$12.50', 'price 1250 USD shows as $12.50');
  await page.fill('#qty', '2');
  await page.click('.detail button:has-text("Add to cart")');
  await page.waitForSelector('.badge');
  check((await page.textContent('.badge')).trim() === '2', 'cart badge shows 2');
  await shot(page, '03-product-en');

  // Mixed currency is blocked
  await page.goto(BASE + '/products/1a2b3c4d-0009-4a8e-9f7a-3c1d2e4b5a69');
  await page.waitForSelector('.detail h1');
  check((await page.textContent('.detail .price')) === '850,000 LBP', 'LBP price shown as is with LBP');
  check(await page.locator('.detail button:has-text("Add to cart")').isDisabled(), 'LBP product cannot join a USD cart');
  check((await page.textContent('.add-note')).includes('separate order'), 'explains why');

  // Unknown product
  await page.goto(BASE + '/products/does-not-exist');
  await page.waitForSelector('h1');
  check((await page.textContent('h1')).includes('not available'), '404 product shows "not available"');

  // Cart
  await page.goto(BASE + '/cart');
  await page.waitForSelector('.summary a:has-text("Continue to order")');
  check((await page.textContent('.summary .price.big')) === '$25.00', 'cart preview total $25.00 (integer maths)');
  check((await page.textContent('.summary')).includes('preview'), 'total labelled as a preview');
  await shot(page, '04-cart-en');

  // Checkout
  await page.click('a:has-text("Continue to order")');
  await page.waitForSelector('form.order-form');
  const hp = page.locator('input[name="website"]');
  const box = await hp.boundingBox();
  check(await hp.getAttribute('autocomplete') === 'off' && await hp.getAttribute('tabindex') === '-1', 'honeypot has autocomplete=off and tabindex=-1');
  check(!box || box.x + box.width < 0, 'honeypot is off screen', box);
  check(await page.locator('.hp').getAttribute('aria-hidden') === 'true', 'honeypot hidden from screen readers');
  await page.click('button[type="submit"]');
  check((await page.textContent('#name-err')).includes('enter your name'), 'empty submit shows field errors');
  check(orderPosts().length === 0, 'nothing sent when the form is invalid');
  await page.fill('#name', 'Sara');
  await page.fill('#phone', '03 123 456');
  await page.fill('#notes', 'Call before delivery');
  check((await page.textContent('#name-err')) === '' && (await page.textContent('#phone-err')) === '', 'field errors clear once fixed');
  await shot(page, '05-checkout-en');
  await page.dblclick('button[type="submit"]');
  await page.waitForURL(BASE + '/order/confirmed');
  await page.waitForSelector('.ref');
  check(orderPosts().length === 1, 'double click sends exactly one order', orderPosts().length);
  const post = orderPosts()[0];
  check(UUID_V4.test(post.headers['idempotency-key']), 'Idempotency-Key is a UUID v4');
  check(post.headers['content-type'] === 'application/json', 'Content-Type is application/json');
  check(!post.headers.cookie, 'no cookies sent');
  const sent = mock.orders[0].request;
  check(JSON.stringify(sent.lines) === JSON.stringify([{ productId: '1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64', qty: 2 }]) && sent.website === '' && sent.currency === 'USD', 'body has productId+qty only, currency, empty honeypot');
  check((await page.textContent('.ref')) === 'W-000001', 'confirmation shows the reference');
  check((await page.textContent('.done-facts .price')) === '$25.00', 'confirmation shows the server total');
  check(await page.locator('.badge').count() === 0, 'cart emptied after the order');
  await shot(page, '06-confirmed-en');
  await page.reload();
  await page.waitForSelector('.ref');
  check((await page.textContent('.ref')) === 'W-000001', 'confirmation survives a reload');

  // Server error then success: retried with the SAME key
  const add = async (id, qty = 1) => {
    await page.goto(BASE + '/products/' + id);
    await page.waitForSelector('.detail h1');
    await page.fill('#qty', String(qty));
    await page.click('.detail button:has-text("Add to cart")');
    await page.waitForSelector('.add-note.ok');
  };
  const checkout = async (phone) => {
    await page.goto(BASE + '/checkout');
    await page.waitForSelector('form.order-form');
    await page.fill('#name', 'Karim');
    await page.fill('#phone', phone);
    await page.click('button[type="submit"]');
  };
  await add('1a2b3c4d-0006-4a8e-9f7a-3c1d2e4b5a66');
  const before = orderPosts().length;
  await checkout('70 000 500');
  await page.waitForURL(BASE + '/order/confirmed', { timeout: 10000 });
  const retry = orderPosts().slice(before);
  check(retry.length === 2 && retry[0].headers['idempotency-key'] === retry[1].headers['idempotency-key'], 'after a 500 the retry reuses the same Idempotency-Key', retry.map((r) => r.headers['idempotency-key']));
  check(mock.orders.length === 2, 'and only one order was created');

  // 429 with Retry-After
  await add('1a2b3c4d-0006-4a8e-9f7a-3c1d2e4b5a66');
  await checkout('70 000 429');
  await page.waitForSelector('.form-msg .notice.warn');
  const waitText = await page.textContent('.form-msg');
  check(/wait [1-5] seconds/.test(waitText), '429 shows a wait message from Retry-After', waitText);
  check(await page.locator('button[type="submit"]').isDisabled(), 'send button disabled while waiting');
  await shot(page, '07-rate-limited-en');
  await page.waitForSelector('.form-msg .notice.ok', { timeout: 9000 });
  check(!(await page.locator('button[type="submit"]').isDisabled()), 'button enabled again after the wait');

  // Out of stock at order time: item removed with a message
  await page.goto(BASE + '/cart');
  await page.waitForSelector('.summary');
  await page.click('.line .link-btn');
  await add('1a2b3c4d-0012-4a8e-9f7a-3c1d2e4b5a72', 3);
  await checkout('03 555 666');
  await page.waitForSelector('.form-msg .notice.error');
  check((await page.textContent('.form-msg')).includes('out of stock and was removed'), '409 out_of_stock removes the item and says so');
  check(await page.locator('.badge').count() === 0, 'cart updated after removal');

  // Invalid phone from the server (passes the light browser check)
  await add('1a2b3c4d-0006-4a8e-9f7a-3c1d2e4b5a66');
  await checkout('12345678901');
  await page.waitForSelector('.form-msg .notice.error');
  check((await page.textContent('#phone-err')).length > 0 && (await page.textContent('.form-msg')).includes('phone'), '422 invalid_phone marks the phone field');
  check(await noOverflow(page), 'no sideways scroll (desktop)');
  await page.context().close();

  // ---------------- Arabic, phone ----------------
  console.log('Arabic, phone');
  page = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/');
  await page.waitForSelector('.grid .card');
  await page.click('.lang-btn');
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  check(await page.evaluate(() => document.documentElement.lang) === 'ar', 'html lang=ar dir=rtl');
  check((await page.textContent('h1')) === 'هواتف وصيانة وكل ما بينهما', 'Arabic hero block shown');
  check((await page.locator('.card-name').first().textContent()).includes('آيفون'), 'nameAr used for products');
  check(await page.locator('.card-name', { hasText: 'Lightning cable' }).count() <= 1, 'product with nameAr null falls back to name');
  check(await noOverflow(page), 'no sideways scroll (Arabic home)');
  const arFont = await page.evaluate(async () => { await document.fonts.ready; return [getComputedStyle(document.body).fontFamily, document.fonts.check('16px "Alexandria"', 'هواتف'), [...document.fonts].some((f) => f.family.includes('Alexandria') && f.status === 'loaded')]; });
  check(arFont[0].replace(/"/g, '').startsWith('Alexandria') && arFont[1] && arFont[2], 'Arabic text uses the Alexandria font, served from this site', arFont);
  await shot(page, '08-home-ar-phone');
  await page.click('.menu-btn');
  await page.click('.nav-link:has-text("من نحن")');
  await page.waitForSelector('article.content-page');
  const fb = page.locator('[data-section="visit"] .block-text');
  check(await fb.getAttribute('lang') === 'en' && (await fb.textContent()).includes('Parking'), 'block with no Arabic version shows English, marked lang=en');
  check(await page.locator('[data-section="intro"] .block-text').getAttribute('dir') === 'rtl', 'Arabic block starting with a Latin word is still right to left');
  await shot(page, '09-about-ar-phone');
  for (const p of ['/products', '/products/0f8fad5b-d9cb-469f-a165-70867728950e', '/cart', '/p/repairs', '/nope']) {
    await page.goto(BASE + p);
    await page.waitForSelector('h1');
    await page.waitForTimeout(150);
    check(await noOverflow(page), 'no sideways scroll ' + p);
  }
  await page.goto(BASE + '/products/1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64');
  await page.waitForSelector('.detail h1');
  await page.click('.detail button.primary');
  await page.goto(BASE + '/checkout');
  await page.waitForSelector('form.order-form');
  check((await page.textContent('h1')) === 'أرسل طلبك', 'checkout in Arabic');
  check(await page.locator('.summary bdi.price').first().getAttribute('dir') === 'ltr', 'prices isolated left-to-right inside Arabic');
  check(await noOverflow(page), 'no sideways scroll (Arabic checkout)');
  await shot(page, '10-checkout-ar-phone');
  await page.fill('#name', 'سارة');
  await page.fill('#phone', '71 123 456');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.ref');
  check((await page.textContent('h1')) === 'شكراً، وصلنا طلبك', 'Arabic confirmation');
  await shot(page, '11-confirmed-ar-phone');
  await page.context().close();

  // ---------------- nothing published yet ----------------
  console.log('Empty store (version 0)');
  page = await newPage();
  await page.goto(`http://localhost:${PORT + 1}/`);
  await page.waitForSelector('.grid-msg p');
  check((await page.textContent('h1')) === 'Wallycell', 'plain page with fallback name when profile is null');
  check((await page.textContent('.grid-msg')).includes('no products'), 'empty catalog message');
  check(await page.locator('.visit').count() === 0, 'no store card when nothing is published');
  await page.goto(`http://localhost:${PORT + 1}/p/about`);
  await page.waitForSelector('h1');
  check((await page.textContent('h1')) === 'Page not found', 'unpublished content page is a 404');
  await shot(page, '12-empty-store');
  await page.context().close();

  // ---------------- Header and hero photo ----------------
  console.log('Header and hero photo');
  page = await newPage();
  await page.route('**/api/public/content*', async (route) => {
    const res = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } });
    const body = await res.json();
    body.blocks.push({ page: 'home', key: 'hero.image', locale: 'en', type: 'image', value: '/uploads/logo.svg' },
      { page: 'home', key: 'hero.image.alt', locale: 'en', type: 'text', value: 'Shop front' });
    await route.fulfill({ response: res, json: body });
  });
  await page.goto(BASE + '/');
  await page.waitForSelector('.featured .card');
  check(await page.locator('.hero-photo').getAttribute('alt') === 'Shop front' && await page.locator('.hero-phones').count() === 0, 'a published hero.image photo replaces the phone drawings');
  const attached = await page.evaluate(() => [document.getElementById('top').classList.contains('floating'), document.querySelector('.topbar').getBoundingClientRect().top, document.getElementById('top').offsetHeight]);
  check(!attached[0] && attached[1] === 0, 'at the top of the page the header is attached, shop-facts bar showing', attached);
  await page.evaluate(() => window.scrollTo(0, 2000));
  await page.waitForTimeout(600);
  const floated = await page.evaluate(() => {
    const top = document.getElementById('top'); const row = top.querySelector('.top-row').getBoundingClientRect();
    return [top.classList.contains('floating'), Math.round(row.top), Math.round(row.left), top.offsetHeight, getComputedStyle(top.querySelector('.top-row')).borderRadius, document.elementFromPoint(row.left + 40, row.top + row.height / 2).closest('.top-row') !== null];
  });
  check(floated[0] && floated[1] > 4 && floated[2] > 4 && floated[4] !== '0px' && floated[5], 'scrolled: the header detaches into a floating rounded bar with a gap around it', floated);
  check(floated[3] === attached[2], 'detaching does not change the header box height, so the page does not jump', [attached[2], floated[3]]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  check(await page.evaluate(() => !document.getElementById('top').classList.contains('floating')), 'back at the top the header attaches again');
  await page.click('.theme-btn');
  const theme = await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('wallycell.theme')]);
  check(theme[0] === theme[1] && (theme[0] === 'dark' || theme[0] === 'light'), 'theme button switches and remembers the theme', theme);
  await page.context().close();

  // ---------------- Generic photos ----------------
  console.log('Generic photos');
  page = await newPage();
  await page.goto(BASE + '/');
  await page.waitForSelector('.cat .cat-art img');
  const shotInfo = await page.evaluate(() => {
    const hero = document.querySelector('.hero-stock');
    const cats = [...document.querySelectorAll('.cat-art')];
    return {
      hero: hero ? [hero.getAttribute('src'), hero.getAttribute('alt')] : null,
      catsWithPhoto: cats.filter((c) => c.querySelector('img.kind-photo')).length,
      cats: cats.length,
      colls: document.querySelectorAll('.coll-art img.kind-photo').length,
      cardGeneric: document.querySelectorAll('.card img.kind-photo, .card img[src*="/img/"]').length,
    };
  });
  check(shotInfo.hero && shotInfo.hero[0] === '/img/hero-phones.webp' && shotInfo.hero[1] === '', 'hero shows the generic phone photo by default, as decoration', shotInfo.hero);
  check(shotInfo.cats > 1 && shotInfo.catsWithPhoto === shotInfo.cats && shotInfo.colls >= 2, 'category tiles and collections show photos', shotInfo);
  check(shotInfo.cardGeneric === 0, 'product cards never use a generic home-page photo', shotInfo);
  const loaded = await page.evaluate(() => fetch('/img/earbuds.webp').then((r) => [r.status, r.headers.get('content-type')]));
  check(loaded[0] === 200 && loaded[1] === 'image/webp', 'photos are served from this site', loaded);
  await page.context().close();

  page = await newPage();
  await page.route('**/img/*.webp', (r) => r.abort('failed'));
  await page.goto(BASE + '/');
  await page.waitForSelector('.cat .cat-art');
  await page.waitForFunction(() => !document.querySelector('img.kind-photo, img.hero-stock'));
  check(await page.locator('.hero-phones').count() === 1 && await page.locator('.cat-art .drawing').count() > 1, 'if photos fail to load, the drawings take their place');
  await page.context().close();

  // ---------------- Product photos from the API ----------------
  console.log('Product photos');
  page = await newPage();
  await page.goto(BASE + '/products');
  await page.waitForSelector('.grid .card .art img.pimg');
  const ph = await page.evaluate(async () => {
    const cards = [...document.querySelectorAll('.grid .card')];
    return cards.map((c) => {
      const img = c.querySelector('.art img.pimg');
      const href = c.querySelector('a[href*="/products/"]').getAttribute('href');
      return { id: decodeURIComponent(href.split('/products/')[1]), src: img ? img.getAttribute('src') : null, alt: img ? img.getAttribute('alt') : null,
        drawing: !!c.querySelector('.art .drawing'), label: c.querySelector('.art').getAttribute('aria-label') };
    });
  });
  const api = await page.evaluate(() => fetch(document.querySelector('.grid .card .art img.pimg').getAttribute('src')).then((r) => r.status).catch(() => 0));
  const byId = {};
  for (const c of ph) byId[c.id] = await (await fetch(BASE + '/api/public/products/' + encodeURIComponent(c.id))).json();
  const shown = ph.filter((c) => byId[c.id].images.length);
  const none = ph.filter((c) => !byId[c.id].images.length);
  check(shown.length > 0 && shown.every((c) => c.src === BASE + byId[c.id].images[0]), 'each product with photos shows its main photo, the API address put in front', shown.map((c) => [c.src, byId[c.id].images[0]]).slice(0, 2));
  check(shown.every((c) => c.alt === byId[c.id].name && !c.drawing && !c.label), 'photos have the product name as alt text', shown.slice(0, 2));
  check(none.length > 0 && none.every((c) => !c.src && c.drawing && c.label === 'No photo yet'), 'products with an empty images list show the placeholder drawing, labelled "No photo yet"', none.length);
  check(api === 200, 'the photo loads from the API host', api);
  await page.context().close();

  page = await newPage();
  await page.route('**/uploads/sample-*', (r) => r.abort('failed'));
  await page.goto(BASE + '/products');
  await page.waitForSelector('.grid .card');
  await page.waitForFunction(() => !document.querySelector('.grid .card img.pimg'));
  check(await page.locator('.grid .card .art .drawing').count() === await page.locator('.grid .card').count(), 'a photo that fails to load falls back to the placeholder');
  await page.context().close();

  page = await newPage();
  await page.goto(BASE + '/products/0f8fad5b-d9cb-469f-a165-70867728950e');
  await page.waitForSelector('.pstage img.pimg');
  const mainSrc = () => page.locator('.pstage .art img.pimg').getAttribute('src');
  const first = await mainSrc();
  check(await page.locator('.thumbs .thumb').count() === 2 && first.endsWith('/uploads/sample-phone.webp'), 'product page shows the main photo and a thumbnail for each photo', first);
  await page.click('.thumbs .thumb:nth-child(2)');
  check((await mainSrc()).endsWith('/uploads/sample-phones.webp') && await page.locator('.thumbs .thumb:nth-child(2)').getAttribute('aria-pressed') === 'true', 'choosing a thumbnail shows that photo');
  await page.click('.buybox .btn.primary');
  await page.goto(BASE + '/cart');
  await page.waitForSelector('.lines .line');
  check((await page.locator('.lines .line .art img.pimg').getAttribute('src')).endsWith('/uploads/sample-phone.webp'), 'the cart line shows the main photo too');
  await page.context().close();
  page = await newPage();
  await page.goto(BASE + '/products/1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64');
  await page.waitForSelector('.pstage img.pimg');
  check(await page.locator('.thumbs').count() === 0, 'one photo: no thumbnails');
  await page.context().close();

  // ---------------- API down ----------------
  console.log('API unreachable');
  page = await newPage();
  await page.route('**/api/public/**', (r) => r.abort('connectionrefused'));
  await page.goto(BASE + '/products');
  await page.waitForSelector('.notice.error');
  check((await page.textContent('.notice.error')).includes('Could not reach'), 'friendly message when the API cannot be reached');
  const expected = problems.filter((p) => !/Failed to load resource|ERR_CONNECTION_REFUSED|status of (404|409|422|429|500)/.test(p));
  problems.length = 0;
  problems.push(...expected);
  await page.context().close();
} catch (e) {
  fail++;
  console.log('  FAIL crashed: ' + (e && e.stack || e));
}

const real = problems.filter((p) => !/Failed to load resource/.test(p));
check(real.length === 0, 'no page errors, console errors or CSP violations', real);

await browser.close();
mock.server.close();
empty.server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
