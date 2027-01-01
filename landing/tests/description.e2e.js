#!/usr/bin/env node
// Browser test of product descriptions on cards and the product page, against the mock API.
//   node tests/description.e2e.js [screenshot-dir]
// Exits non-zero if any check fails.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { createMockServer } from '../dev/mock-server.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

let fail = 0;
let pass = 0;
function check(ok, label, extra) {
  if (ok) { pass++; console.log('  ok   ' + label); } else { fail++; console.log('  FAIL ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}

const ID = {
  both: '0f8fad5b-d9cb-469f-a165-70867728950e',
  enOnly: '1a2b3c4d-0001-4a8e-9f7a-3c1d2e4b5a61',
  arOnly: '1a2b3c4d-0002-4a8e-9f7a-3c1d2e4b5a62',
  noSummary: '1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64',
  none: '1a2b3c4d-0005-4a8e-9f7a-3c1d2e4b5a65',
  summaryOnly: '1a2b3c4d-0006-4a8e-9f7a-3c1d2e4b5a66',
  allEmpty: '1a2b3c4d-0007-4a8e-9f7a-3c1d2e4b5a67',
};
const mock = createMockServer({ pageCap: 6 });
await new Promise((r) => mock.server.listen(5194, 'localhost', r));
const BASE = 'http://localhost:5194';
const browser = await chromium.launch();
const problems = [];

// What the description block shows, part by part, in page order.
const read = (page) => page.evaluate(() => {
  const d = document.querySelector('.detail .desc');
  const all = (q) => [...d.querySelectorAll(q)].map((x) => x.textContent);
  return d && {
    lang: d.lang, dir: d.dir, headings: all('h2'), order: [...d.children].map((x) => x.className || x.tagName), summary: all('.desc-sum')[0] || null,
    points: all('.desc-points li'), specs: all('.desc-specs dt').map((x, i) => [x, all('.desc-specs dd')[i]]), inBox: all('.desc-box li'), html: d.querySelectorAll('b').length,
  };
});
const FULL = ['desc-sum', 'block-list desc-points', 'H2', 'desc-specs', 'H2', 'desc-box'];

try {
  await Promise.all([['en', 'desktop'], ['en', 'phone'], ['ar', 'desktop'], ['ar', 'phone']].map(async ([lang, size]) => {
    const name = `${lang} ${size}: `;
    const ctx = await browser.newContext(size === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(name + e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(name + m.text()); });
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const open = async (id) => { await page.goto(`${BASE}/products/${id}`); await page.waitForSelector('.detail h1'); return read(page); };
    await page.goto(BASE + '/');
    await page.waitForSelector('.lang-btn');
    if (lang === 'ar') { await page.click('.lang-btn'); await page.waitForFunction(() => document.documentElement.dir === 'rtl'); }
    const dir = lang === 'ar' ? 'rtl' : 'ltr';

    let d = await open(ID.both);
    check(d.lang === lang && d.dir === dir && d.order.join() === FULL.join(), name + 'all parts in order, in the page language', d);
    check(d.headings[1] === (lang === 'ar' ? 'محتويات العلبة' : 'In the box') && d.points.length === 3 && d.specs.length === 3 && d.inBox.length === 2, name + 'points, specs and box contents', d);
    check(await page.locator('.desc-specs dd bdi').first().getAttribute('dir') === 'ltr', name + 'Latin spec value reads left to right');
    check(await wide(), name + 'no sideways scroll');
    const spot = await page.evaluate(() => { const y = (q) => document.querySelector(q).getBoundingClientRect(); return [y('.detail h1').bottom <= y('.desc').top, y('.desc').bottom <= y('.buybox').top, document.querySelectorAll('.trust').length]; });
    check(spot[0] && spot[1] && spot[2] === 0, name + 'description sits between the name and the price, no trust list', spot);
    if (size === 'phone') {
      const buyable = () => page.evaluate(() => { const r = document.querySelector('.add-row').getBoundingClientRect(); return [document.querySelector('.buybar').classList.contains('show'), r.top < innerHeight && r.bottom > 0]; });
      await page.waitForTimeout(300);
      const b = await buyable();
      check(b[0] !== b[1], name + 'buy bar shows while the main button is off screen', b);
    }
    if (OUT) await page.screenshot({ path: path.join(OUT, `product-${lang}-${size}.png`), fullPage: true });

    d = await open(ID.enOnly);
    check(d.lang === 'en' && d.dir === 'ltr' && d.summary === 'A solid everyday phone.' && d.headings[1] === 'In the box', name + 'only English filled: English text, lang=en dir=ltr', d);
    d = await open(ID.arOnly);
    check(d.lang === 'ar' && d.dir === 'rtl' && d.summary === 'هاتف عملي بسعر مناسب.' && d.headings[1] === 'محتويات العلبة', name + 'only Arabic filled: Arabic text, lang=ar dir=rtl', d);
    d = await open(ID.noSummary);
    check(d.summary === null && d.order.join() === FULL.slice(1).join(), name + 'empty summary leaves no paragraph', d);
    d = await open(ID.summaryOnly);
    check(d.order.join() === 'desc-sum' && d.headings.length === 0, name + 'empty lists leave no lists or headings', d);
    check(d.html === 0 && d.summary.includes('<b>Plain text</b>'), name + 'values are shown as text, not HTML', d);
    for (const k of ['none', 'allEmpty']) {
      d = await open(ID[k]);
      check(d === null && !/undefined|null/.test(await page.textContent('main')), name + k + ' description shows nothing', d);
    }

    await page.goto(BASE + '/products?q=iphone');
    await page.waitForFunction(() => document.querySelectorAll('.chips .chip').length === 12).catch(() => {});
    const chips = await page.evaluate(() => { const c = [...document.querySelectorAll('.chips .chip')]; return [c.length, c.every((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), document.querySelectorAll('.grid .card').length]; });
    check(chips[0] === 12 && chips[2] === 3, name + 'a search shows every category without "Load more"', chips);
    if (size === 'desktop') check(chips[1], name + 'all category chips are in view', chips);
    await page.goto(BASE + '/products');
    await page.waitForSelector('.grid .card');
    for (const n of [12, 16]) { await page.click('.more-row button'); await page.waitForFunction((k) => document.querySelectorAll('.grid .card:not(.skel)').length === k, n); }
    const cards = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.grid .card')].map((c) => {
      const s = c.querySelector('.card-sum');
      return [c.querySelector('.card-link').getAttribute('href').split('/').pop(), s && { text: s.textContent, lang: s.lang, dir: s.dir, lines: Math.round(s.clientHeight / parseFloat(getComputedStyle(s).lineHeight)) }];
    })));
    check(cards[ID.both].lang === lang && cards[ID.both].dir === dir, name + 'card shows the summary in the page language', cards[ID.both]);
    check(Object.values(cards).filter(Boolean).every((c) => c.lines >= 1 && c.lines <= 2), name + 'card summaries take at most 2 lines', cards);
    check(cards[ID.enOnly].dir === 'ltr' && cards[ID.arOnly].dir === 'rtl', name + 'card fallback has the direction of its text');
    check([ID.none, ID.noSummary, ID.allEmpty].every((id) => cards[id] === null), name + 'cards without a summary leave no space');
    check(await wide(), name + 'no sideways scroll (products)');
    if (OUT) await page.screenshot({ path: path.join(OUT, `cards-${lang}-${size}.png`) });
    await ctx.close();
  }));
} catch (e) {
  fail++;
  console.log('  FAIL crashed: ' + (e && e.stack || e));
}
check(problems.length === 0, 'no page or console errors', problems);
await browser.close();
mock.server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
