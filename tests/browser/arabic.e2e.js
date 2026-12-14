// Arabic / right-to-left end-to-end check. Needs Playwright (npm i -D playwright) and the app served on APP_URL.
const { chromium } = require('playwright');
const TSSvc = require('../../assets/js/services-domain.js');
const ok = [], bad = [];
const check = (name, cond) => { (cond ? ok : bad).push(name); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(4000);
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if ((m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) || m.text().includes('stopped re-translating')) errs.push(m.text()); });
  const U = process.env.APP_URL || 'http://localhost:8000/'; // start with: npm run serve
  await p.goto(U); await p.evaluate(() => localStorage.clear()); await p.goto(U); await p.waitForTimeout(400);
  const has = (s) => /[؀-ۿ]/.test(s);

  // 1. switch with the top-bar button
  check('starts in English, left-to-right', await p.evaluate(() => document.documentElement.dir !== 'rtl'));
  await Promise.all([p.waitForNavigation(), p.click('#langBtn')]); await p.waitForTimeout(600);
  check('Arabic is right-to-left', await p.evaluate(() => document.documentElement.dir === 'rtl' && document.documentElement.lang === 'ar'));
  check('language button now offers EN', (await p.textContent('#langLabel')).trim() === 'EN');
  check('sidebar is on the right', await p.evaluate(() => document.querySelector('.sidebar').getBoundingClientRect().left > 1000));
  const nav = await p.textContent('#nav');
  check('navigation translated', nav.includes('الزبائن') && nav.includes('تحويل الأموال') && !/Customers|Money transfers/.test(nav));
  check('dates use Arabic month names with Latin digits', await p.evaluate(() => /[؀-ۿ]/.test(fmt.date(new Date().toISOString())) && /\d/.test(fmt.date(new Date().toISOString()))));

  // 2. every page opens quickly, with Arabic heading and no errors
  const routes = ['overview','customers','pos','sales','payments','products','products/devices','repairs','purchases','sim','subscriptions','bills','transfers','transfers/providers','exchange','orders','website','finance','reports','settings'];
  let slow = [], englishH1 = [];
  for (const r of routes) {
    const t0 = Date.now(); await p.goto(U + '#/' + r); await p.waitForTimeout(120);
    const h = await Promise.race([p.textContent('h1'), new Promise((res) => setTimeout(() => res('HANG'), 3000))]);
    if (Date.now() - t0 > 2500 || h === 'HANG') slow.push(r);
    if (!has(h)) englishH1.push(r + ':' + h);
  }
  check('no page hangs in Arabic (' + slow.join(',') + ')', !slow.length);
  check('page titles in Arabic (' + englishH1.join(',') + ')', !englishH1.length);

  // 3. real work in Arabic: exchange + transfer + recharge are saved exactly as in English
  await p.goto(U + '#/exchange/desk'); await p.waitForTimeout(200);
  const usd0 = await p.evaluate(() => Fin.state.cash.USD);
  await p.evaluate(() => FXU.pick('USD-LBP')); await p.waitForTimeout(100);
  await p.fill('#fxAmount', '100'); await p.dispatchEvent('#fxAmount', 'input');
  await p.fill('#fxRate', '90000'); await p.dispatchEvent('#fxRate', 'input'); await p.waitForTimeout(150);
  await p.click('#fxRecord'); await p.waitForTimeout(150); await p.click('#modalFoot .btn.primary'); await p.waitForTimeout(250);
  const t = await p.evaluate(() => Fin.state.fxTrades[0]);
  check('exchange in Arabic: LBP out 9,000,000 and USD +100', t.outMinor === 9000000 && (await p.evaluate(() => Fin.state.cash.USD)) - usd0 === 10000);

  await p.goto(U + '#/sim'); await p.waitForTimeout(200);
  await p.evaluate(() => SVC.simForm('validity')); await p.waitForTimeout(150);
  check('recharge form labels in Arabic', has(await p.textContent('.modal')));
  await p.fill('#smNumber', '03 555 777'); await p.click('#smDur [data-m="12"]');
  await p.fill('#smCost', '90'); await p.fill('#smPrice', '105');
  await p.click('#smSave'); await p.waitForTimeout(250);
  const sim = await p.evaluate(() => Svc.state.sims[0]);
  check('1-year recharge saved in Arabic', sim.number === '03 555 777' && sim.months === 12 && sim.priceMinor === 10500 && sim.validUntil === TSSvc.addMonths(sim.date, 12));

  // phone with battery health, added in Arabic: dropdown values stay English, battery saved
  await p.goto(U + '#/products/devices'); await p.waitForTimeout(200);
  await p.evaluate(() => DEV.addPhone()); await p.waitForTimeout(200);
  await p.fill('#dvName', 'iPhone 13 Pro Max'); await p.evaluate(() => DEV.pickGb(512)); await p.fill('#dvColor', 'Sierra Blue');
  await p.selectOption('#dvCond', { index: 1 }); await p.fill('#dvBatt', '87'); await p.fill('#dvCycles', '320');
  await p.fill('#dvImei1', '351234567890124'); await p.fill('#dvCost', '450'); await p.fill('#dvPrice', '560');
  await p.evaluate(() => DEV.savePhone(false)); await p.waitForTimeout(300);
  const ph = await p.evaluate(() => Inv.state.units[0]);
  check('phone added in Arabic: battery 87% / 320 cycles, condition stored in English', ph.imei1 === '351234567890124' && ph.batteryHealth === 87 && ph.batteryCycles === 320 && ph.condition === 'Used — like new');

  // typed data is never translated
  await p.evaluate(() => PPL.personForm('customer')); await p.waitForTimeout(200);
  const nameSel = await p.evaluate(() => { const i = document.querySelector('.modal input[type=text], .modal input:not([type])'); return i && i.id; });
  if (nameSel) { await p.fill('#' + nameSel, 'Customers Test'); await p.click('#modalFoot .btn.primary'); await p.waitForTimeout(300); }
  await p.goto(U + '#/customers'); await p.waitForTimeout(300);
  check('a customer named "Customers Test" keeps its English name', !nameSel || (await p.textContent('#content')).includes('Customers Test'));

  // 4. logos
  await p.goto(U + '#/transfers/providers'); await p.waitForTimeout(300);
  check('MoneyGram logo is a vector (sharp at any size)', await p.isVisible('.provbadge.vec svg'));
  check('no blurry tiny logo images', await p.evaluate(() => [...document.querySelectorAll('.provbadge.logo img')].every((i) => !i.complete || i.naturalWidth >= 96 || i.src.startsWith('data:'))));

  await p.keyboard.press('Escape'); await p.evaluate(() => { if (typeof closeDrawer === 'function') closeDrawer(); }); await p.waitForTimeout(300);
  // 5. phone
  await p.setViewportSize({ width: 390, height: 844 });
  let over = [];
  for (const r of ['overview','pos','transfers','exchange','finance','products/devices','purchases/claims']) { await p.goto(U + '#/' + r); await p.waitForTimeout(200); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) over.push(r); }
  check('no sideways scrolling on phone (' + over.join(',') + ')', !over.length);
  check('bottom bar visible', await p.isVisible('#bottomnav'));
  await p.click('[data-bn=__new]'); await p.waitForTimeout(200);
  check('New sheet opens on screen', await p.evaluate(() => { const r = document.querySelector('#newMenu').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  await p.evaluate(() => document.body.click()); await p.setViewportSize({ width: 1440, height: 900 });

  // 6. back to English
  await p.goto(U + '#/overview'); await p.waitForTimeout(200);
  await Promise.all([p.waitForNavigation(), p.click('#langBtn')]); await p.waitForTimeout(500);
  check('back to English, left-to-right', await p.evaluate(() => document.documentElement.dir !== 'rtl') && (await p.textContent('#nav')).includes('Customers'));
  check('data survived the language switch', await p.evaluate(() => Svc.state.sims.some((s) => s.number === '03 555 777')));

  check('no JS errors / no translation loops: ' + errs.slice(0, 3).join(' | '), !errs.length);
  console.log('PASS', ok.length); bad.forEach((x) => console.log('FAIL', x));
  await b.close(); process.exit(bad.length ? 1 : 0);
})();
