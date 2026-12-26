#!/usr/bin/env node
// Opens the single-file preview from disk (file://) and walks the main flow.
//   node tests/preview.e2e.js [screenshot-dir]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../preview/wallycell-preview.html');
const URL0 = pathToFileURL(FILE).href;
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

let pass = 0, fail = 0;
const check = (ok, label, extra) => { if (ok) { pass++; console.log('  ok   ' + label); } else { fail++; console.log('  FAIL ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const browser = await chromium.launch();
const problems = [];
const external = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url()); });
  await page.goto(URL0);
  await page.waitForSelector('.grid .card');
  check((await page.textContent('h1')).includes('Phones, repairs'), 'opens from disk and shows sample content');
  check(await page.locator('.brand-logo').count() === 1, 'logo shown');
  await page.waitForSelector('.cat-art img.kind-photo');
  const inlined = await page.evaluate(() => [...document.querySelectorAll('img.hero-stock, img.kind-photo')].every((i) => i.src.startsWith('data:image/webp') && i.complete && i.naturalWidth > 0));
  check(inlined, 'photos are built in and load with no network');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'p1-home.png'), fullPage: true });
  await page.click('.nav-link:has-text("Products")');
  await page.waitForFunction(() => location.hash === '#/products');
  await page.waitForSelector('.grid .card');
  check(await page.locator('.grid .card').count() === 16, 'products page via #/products');
  await page.fill('#q', 'iphone');
  await page.waitForFunction(() => location.hash === '#/products?q=iphone' && document.querySelectorAll('.grid .card').length === 3);
  check(true, 'search works and is kept in the address');
  await page.click('.card-link:has-text("iPhone 15 128GB")');
  await page.waitForSelector('.detail h1');
  await page.click('.detail button.primary');
  await page.goBack();
  await page.waitForFunction(() => location.hash.startsWith('#/products'));
  check(true, 'browser Back works');
  await page.click('a.cart-btn');
  await page.waitForSelector('.summary a:has-text("Continue to order")');
  check((await page.textContent('.summary .price.big')) === '$799.00', 'cart total');
  await page.click('a:has-text("Continue to order")');
  await page.waitForSelector('form.order-form');
  await page.fill('#name', 'Sara');
  await page.fill('#phone', '03 123 456');
  await page.click('button[type="submit"]');
  await page.waitForSelector('.ref');
  check((await page.textContent('.ref')) === 'W-000001', 'order placed against the built-in mock');
  if (OUT) await page.screenshot({ path: path.join(OUT, 'p2-confirmed.png'), fullPage: true });
  await page.reload();
  await page.waitForSelector('.ref');
  check(true, 'reload keeps the route');
  await page.click('.skip', { force: true }).catch(() => {});
  await page.click('.lang-btn');
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  check((await page.textContent('h1')) === 'شكراً، وصلنا طلبك', 'Arabic works in the preview');
  await page.goto(URL0 + '#/p/repairs');
  await page.waitForSelector('article.content-page');
  check((await page.textContent('h1')) === 'الصيانة', 'content page by hash link');
  await page.goto(URL0 + '#/nope');
  await page.waitForSelector('h1');
  check((await page.textContent('h1')) === 'الصفحة غير موجودة', 'unknown route shows not found');
  await ctx.close();
} catch (e) {
  fail++;
  console.log('  FAIL crashed: ' + (e && e.stack || e));
}
check(problems.length === 0, 'no page or console errors', problems);
check(external.length === 0, 'no network requests at all (works offline)', external);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
