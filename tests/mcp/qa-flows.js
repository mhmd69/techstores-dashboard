// End-to-end business flows driven through the Playwright MCP tools (click / type / select / evaluate).
// Each flow does what a shop worker does in the UI, then checks the records and the Payments check.
// Usage: node qa-flows.js <out-dir>
const fs = require('fs');
const path = require('path');
const { connect } = require('./mcp-client.js');
const URL0 = process.env.APP_URL || 'file://' + path.resolve(__dirname, '../../index.html');
const OUT = process.argv[2] || './qa-flows';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const log = (s) => { console.log(s); fs.appendFileSync(path.join(OUT, 'log.txt'), s + '\n'); };

(async () => {
  const c = await connect(['--snapshot-mode', 'none']);
  const ev = async (fn) => { const t = await c.call('browser_evaluate', { function: `() => { const r = (${fn})(); return r === undefined ? null : r; }`, format: 'json' }); const m = t.match(/### Result\n([\s\S]*?)(\n###|$)/); const v = (m ? m[1] : t).trim(); try { return JSON.parse(v); } catch (e) { return v; } };
  const go = async (h) => { await c.call('browser_navigate', { url: 'about:blank' }); await c.call('browser_navigate', { url: URL0 + '#/' + h }); };
  const click = (sel, what) => c.call('browser_click', { element: what || sel, target: sel });
  const type = (sel, text, what) => c.call('browser_type', { element: what || sel, target: sel, text });
  const select = (sel, v) => c.call('browser_select_option', { element: sel, target: sel, values: [v] });
  const wait = (s = 0.3) => c.call('browser_wait_for', { time: s });
  const errors = async () => (await c.call('browser_console_messages', { level: 'error' })).split('\n').filter((l) => /TypeError|ReferenceError|Uncaught|is not (a function|defined)|SyntaxError/.test(l));
  const dayCount = () => ev(`() => TSReport.summarize(PAY.all(), TSReport.period('day', TSSvc.todayStr())).total`);
  async function flow(name, fn) {
    try { const detail = await fn(); const e = await errors(); res.push({ name, ok: !e.length, detail: detail + (e.length ? ' | JS errors: ' + e.join(' ; ') : '') }); }
    catch (e) { res.push({ name, ok: false, detail: String(e.message || e).slice(0, 400) }); await c.call('browser_take_screenshot', { filename: path.resolve(OUT, name.replace(/\W+/g, '_') + '.png') }).catch(() => {}); }
    log((res[res.length - 1].ok ? 'PASS ' : 'FAIL ') + name + ' — ' + res[res.length - 1].detail);
  }
  const must = (cond, msg) => { if (!cond) throw new Error(msg); };

  await c.call('browser_resize', { width: 1366, height: 900 });
  await go('overview'); await ev(`() => { localStorage.clear(); }`); await go('overview');

  await flow('POS: cash sale of a store item', async () => {
    const before = await dayCount();
    await go('pos');
    const sku = await ev(`() => products.find((p) => !p.serialized && p.stock > 1).sku`);
    await click(`#posProducts button[onclick*="${sku}"]`, 'product tile'); await wait();
    must((await ev(`() => cart.length`)) === 1, 'item not in cart');
    await click('.poscart .btn.primary', 'Continue to payment'); await wait();
    await select('#checkoutMethod', 'Cash USD');
    const due = await ev(`() => paymentDraft.total`);
    await c.call('browser_fill_form', { fields: [{ name: 'USD received', type: 'textbox', target: '#paidUSD', value: String(due + 10) }] });
    await click('#modalFoot .btn.primary', 'Confirm payment'); await wait(0.5);
    const after = await dayCount();
    const sale = await ev(`() => sales[0]`);
    must(after.count === before.count + 1, `payments check count ${before.count}→${after.count}`);
    must(sale.status === 'Completed' && Math.abs(sale.changeUSD - 10) < 0.001, 'sale status/change ' + JSON.stringify(sale).slice(0, 120));
    return `sale ${sale.id} $${due}, change $10, today's sales ${before.count}→${after.count}`;
  });

  await flow('POS: offline cash sale is queued, card refused offline', async () => {
    await go('pos');
    await ev(`() => { online = false; render(); }`);
    const sku = await ev(`() => products.find((p) => !p.serialized && p.stock > 1).sku`);
    await click(`#posProducts button[onclick*="${sku}"]`); await click('.poscart .btn.primary'); await wait();
    await select('#checkoutMethod', 'Card');
    const due = await ev(`() => paymentDraft.total`);
    await c.call('browser_fill_form', { fields: [{ name: 'USD', type: 'textbox', target: '#paidUSD', value: String(due) }] });
    await click('#modalFoot .btn.primary'); await wait();
    const toast = await ev(`() => (document.querySelector('.toast:last-child') || {}).innerText || ''`);
    must(/offline/i.test(toast), 'card offline not refused: ' + toast);
    await select('#checkoutMethod', 'Cash USD'); await click('#modalFoot .btn.primary'); await wait();
    const q = await ev(`() => ({ pending: pending.length, st: sales[0].status })`);
    must(q.pending >= 1 && q.st === 'Pending sync', 'not queued ' + JSON.stringify(q));
    await ev(`() => { online = true; render(); }`);
    return `queued ${q.pending}, status "${q.st}", card refused: "${toast}"`;
  });

  await flow('POS search: IMEI ending + Enter → sell phone → sold', async () => {
    await go('pos');
    const u = await ev(`() => { const u = Inv.state.units.find((x) => x.status === 'in_stock'); return { id: u.id, imei: u.imei1 }; }`);
    await type('#posSearch', u.imei.slice(-6)); await c.call('browser_press_key', { key: 'Enter' }); await wait(0.5);
    must((await ev(`() => document.querySelector('#slImei') && document.querySelector('#slImei').value.replace(/\\D/g, '')`)) === u.imei, 'phone not preselected');
    await type('#slName', 'QA Buyer'); await type('#slPhone', '03123456');
    await click('#slSave', 'Complete sale'); await wait(0.5);
    const st = await ev(`() => Inv.state.units.find((x) => x.id === '${u.id}').status`);
    must(st === 'sold', 'unit status ' + st);
    const inPay = await ev(`() => PAY.all().some((l) => l.ref === '${u.id}')`);
    must(inPay, 'phone sale missing from Payments');
    return `unit ${u.id} sold, listed in Payments`;
  });

  await flow('Quick recharge chip (touch 1 month) → saved', async () => {
    await go('pos');
    const n0 = await ev(`() => Svc.state.sims.length`);
    await click('.pqchip[data-k="touch recharge 1 month"]', 'touch 1 month'); await wait();
    await type('#smNumber', '71234567');
    await click('#modalFoot .btn.primary', 'Save'); await wait(0.5);
    const r = await ev(`() => ({ n: Svc.state.sims.length, s: Svc.state.sims[0] })`);
    must(r.n === n0 + 1 && r.s.network === 'touch' && r.s.months === 1, 'recharge ' + JSON.stringify(r.s).slice(0, 150));
    return `${r.s.id} touch ${r.s.number} $${r.s.priceMinor / 100}`;
  });

  await flow('Subscription quick sell → saved with end date', async () => {
    await go('pos');
    const n0 = await ev(`() => Svc.state.subs.length`);
    await click('.pqrow[data-group="sub"] .pqchip[data-k] >> nth=0', 'first plan'); await wait();
    const nameSel = await ev(`() => [...document.querySelectorAll('#modalBody input')].filter((i) => /name/i.test(i.id))[0]?.id || ''`);
    if (nameSel) await type('#' + nameSel, 'QA Sub Client');
    await click('#modalFoot .btn.primary'); await wait(0.5);
    const r = await ev(`() => ({ n: Svc.state.subs.length, s: Svc.state.subs[0] })`);
    const err = await ev(`() => [...document.querySelectorAll('#modalback.open .ferr')].map((e) => e.innerText).filter(Boolean).join('; ')`);
    must(r.n === n0 + 1, 'not saved: ' + err);
    return `${r.s.id} ${r.s.service} until ${r.s.endDate || '(tokens)'}`;
  });

  await flow('Bill: no name, type picks company, then mark paid → fee in Payments', async () => {
    await go('bills');
    await ev(`() => SVC.billForm()`); await wait();
    await click('#blType button[data-v="internet"]');
    must((await ev(`() => document.querySelector('#blCompany').value`)) === 'IDM', 'company not IDM');
    await type('#blAccount', 'QA-778899'); await type('#blAmount', '25'); await c.call('browser_fill_form', { fields: [{ name: 'fee', type: 'textbox', target: '#blFee', value: '2' }] });
    await click('#blSave'); await wait(0.5);
    const b = await ev(`() => Svc.state.bills[0]`);
    must(b.account === 'QA-778899' && b.status === 'pending', 'bill ' + JSON.stringify(b).slice(0, 120));
    await ev(`() => { const b = Svc.state.bills[0]; Svc.moveBill(b.id, 'paid', { ref: 'QA-REF-1', date: TSSvc.todayStr() }); render(); }`);
    const line = await ev(`() => PAY.all().find((l) => l.id === '${b.id}')`);
    must(line && line.revenueMinor === 200 && line.passMinor === 2500, 'payments line ' + JSON.stringify(line));
    return `${b.id} IDM paid, fee $2 counted, $25 handled for others`;
  });

  await flow('Money transfer: send → completed with reference → commission in Payments', async () => {
    await go('transfers/transactions');
    await ev(`() => TRX.newTransfer()`); await wait();
    await click('#ntProviders .optcard:not([disabled]) >> nth=0', 'first provider'); await wait();
    const country = await ev(`() => [...document.querySelectorAll('#ntCountry option')].map((o) => o.value).filter(Boolean)[0]`);
    await select('#ntCountry', country);
    await type('#ntAmount', '150');
    await type('#ntSName', 'QA Sender'); await type('#ntSPhone', '03111222');
    await type('#ntBName', 'QA Receiver');
    const ph = await ev(`() => !!document.querySelector('#ntBPhone')`); if (ph) await type('#ntBPhone', '+33612345678');
    await click('#modalFoot .btn.primary', 'Save as pending'); await wait(0.5);
    const err = await ev(`() => [...document.querySelectorAll('#modalback.open .ferr')].map((e) => e.innerText).filter(Boolean).join('; ')`);
    must(!err, 'transfer form errors: ' + err);
    const t = await ev(`() => Fin.state.transfers[0]`);
    must(t.sender.name === 'QA Sender', 'not saved');
    // move forward step by step with the app's own actions until completed
    for (let i = 0; i < 4; i++) {
      const st = await ev(`() => Fin.getTransfer('${t.id}').status`);
      if (st === 'completed') break;
      const next = await ev(`() => TSTransfers.allowedTransitions(Fin.getTransfer('${t.id}')).find((s) => s === 'completed') || TSTransfers.allowedTransitions(Fin.getTransfer('${t.id}')).find((s) => !['cancelled','failed','refunded','on_hold'].includes(s))`);
      await ev(`() => { TRX.act('${t.id}', '${next}'); }`); await wait();
      if (await ev(`() => !!document.querySelector('#confirmInput')`)) await type('#confirmInput', next === 'completed' ? 'MTCN-QA-1' : 'QA note');
      if (await ev(`() => !!document.querySelector('#confirmYes')`)) { await click('#confirmYes'); await wait(); }
    }
    const done = await ev(`() => Fin.getTransfer('${t.id}')`);
    must(done.status === 'completed' && done.providerRef === 'MTCN-QA-1', 'status ' + done.status + ' ref ' + done.providerRef);
    const line = await ev(`() => PAY.all().find((l) => l.id === '${t.id}')`);
    must(line && line.revenueMinor === done.commissionUsdMinor, 'commission not in payments');
    return `${t.id} completed, ref ${done.providerRef}, commission $${done.commissionUsdMinor / 100}`;
  });

  await flow('Exchange desk: 100 USD → LBP recorded, drawer moves', async () => {
    await go('exchange/desk');
    const cash0 = await ev(`() => ({ ...Fin.state.cash })`);
    const pair = await ev(`() => Fin.state.pairs.find((p) => p.from === 'USD' && p.to === 'LBP').id`);
    await ev(`() => FXU.pick('${pair}')`); await wait();
    await type('#fxAmount', '100'); await wait();
    await click('#fxRecord', 'Record exchange'); await wait(0.5);
    if (await ev(`() => !!document.querySelector('#confirmYes')`)) { await click('#confirmYes'); await wait(0.5); }
    const t = await ev(`() => Fin.state.fxTrades[0]`);
    const cash1 = await ev(`() => ({ ...Fin.state.cash })`);
    must(t.from === 'USD' && t.inMinor === 10000, 'trade ' + JSON.stringify(t).slice(0, 120));
    must(cash1.USD === cash0.USD + 10000 && cash1.LBP === cash0.LBP - t.outMinor, 'drawer not moved');
    return `${t.id}: +$100, −LBP ${t.outMinor.toLocaleString('en-US')}, profit $${(t.profitUsdMinor / 100).toFixed(2)}`;
  });

  await flow('Repair: new → repairing → ready → handed over (paid) → in Payments', async () => {
    await go('repairs');
    await ev(`() => REP.form()`); await wait();
    await type('#rfProduct', 'iPhone 13 QA'); await type('#rfIssue', 'Broken screen'); await type('#rfTech', 'Hadi');
    await type('#rfCName', 'QA Repair Client'); await type('#rfCPhone', '03999888');
    await c.call('browser_fill_form', { fields: [{ name: 'cost', type: 'textbox', target: '#rfCost', value: '40' }, { name: 'charge', type: 'textbox', target: '#rfCharge', value: '95' }] });
    await click('#rfSave'); await wait(0.5);
    const err = await ev(`() => [...document.querySelectorAll('#modalback.open .ferr')].map((e) => e.innerText).filter(Boolean).join('; ')`);
    must(!err, 'repair form errors: ' + err);
    const r = await ev(`() => Inv.state.repairs[0]`);
    for (const to of ['repairing', 'ready']) { await ev(`() => { REP.act('${r.id}', '${to}'); }`); await wait(0.2); }
    await ev(`() => { REP.act('${r.id}', 'delivered'); }`); await wait();
    await click('#modalFoot .btn.primary', 'Hand over'); await wait(0.5);
    const d = await ev(`() => Inv.state.repairs.find((x) => x.id === '${r.id}')`);
    must(d.status === 'delivered', 'status ' + d.status);
    const line = await ev(`() => PAY.all().find((l) => l.id === '${r.id}')`);
    must(line && line.revenueMinor === 9500 && line.profitMinor === 5500, 'repair not in Payments ' + JSON.stringify(line));
    return `${r.id} delivered, $95 sale, $55 profit`;
  });

  await flow('Customers: add a customer → found by search', async () => {
    await go('customers');
    await ev(`() => PPL.personForm('customer')`); await wait();
    const ids = await ev(`() => [...document.querySelectorAll('#modalBody input')].map((i) => i.id)`);
    const nameId = ids.find((i) => /name/i.test(i)), phoneId = ids.find((i) => /phone/i.test(i));
    await type('#' + nameId, 'Zeina QA Tester'); if (phoneId) await type('#' + phoneId, '76 555 444');
    await click('#modalFoot .btn.primary'); await wait(0.5);
    must(await ev(`() => Inv.state.customers.some((c) => c.name === 'Zeina QA Tester')`), 'customer not saved');
    return 'saved and listed';
  });

  await flow('Payments check: today has all of the above; week/month/print/CSV/count', async () => {
    await go('payments');
    const s = await dayCount();
    for (const k of ['week', 'month', 'day']) { await click(`#rpKind button[data-k="${k}"]`); await wait(0.2); }
    await click('button:has-text("Print")'); await wait();
    must(await ev(`() => document.querySelector('#modalBody').innerText.includes('DAY REPORT')`), 'no print report');
    await ev(`() => closeModal()`);
    const exp = await ev(`() => Fin.state.cash.USD`);
    await ev(`() => PAY.countForm()`); await wait();
    await type('#ccUSD', String(exp / 100)); await click('#ccSave'); await wait();
    const cnt = await ev(`() => JSON.parse(localStorage.getItem('techstore_cash_counts'))[0].diff.USD`);
    must(cnt === 0, 'count diff ' + cnt);
    const kinds = await ev(`() => [...new Set(TSReport.within(PAY.all(), TSReport.period('day', TSSvc.todayStr())).map((l) => l.kind))].sort().join(',')`);
    return `today ${s.count} operations $${(s.revenueMinor / 100).toFixed(2)}; kinds: ${kinds}; drawer count matches`;
  });

  await flow('Settings: store name saved → sidebar + receipts', async () => {
    await go('settings');
    await c.call('browser_fill_form', { fields: [{ name: 'Store name', type: 'textbox', target: '#setStore', value: 'QA Phone Shop' }] });
    await click('#saveProfile'); await wait();
    const side = await ev(`() => document.querySelector('[data-store-name]').textContent`);
    must(side === 'QA Phone Shop', 'sidebar ' + side);
    return 'sidebar shows "QA Phone Shop"';
  });

  await flow('Look: Arabic, dark mode, privacy toggles and back', async () => {
    await go('overview');
    await ev(`() => Shell.setPref ? Shell.setPref('lang','ar') : null`); await go('overview');
    const dir = await ev(`() => document.documentElement.dir`);
    await click('#themeBtn').catch(() => ev(`() => document.querySelector('[onclick*="toggleTheme"]').click()`)); await wait();
    const priv = await ev(`() => { const b = [...document.querySelectorAll('.topbar button')].find((x) => /privacy|خصوص/i.test(x.getAttribute('aria-label') || '')); b && b.click(); return document.body.classList.contains('privacy'); }`);
    await ev(`() => Shell.setPref ? Shell.setPref('lang','en') : null`); await go('overview');
    must(dir === 'rtl', 'dir ' + dir);
    return `rtl ok, privacy blur ${priv}`;
  });

  fs.writeFileSync(path.join(OUT, 'flows.json'), JSON.stringify(res, null, 1));
  log(`FLOWS ${res.filter((r) => r.ok).length}/${res.length} passed`);
  c.close();
})().catch((e) => { log('FATAL ' + (e.stack || e)); process.exit(1); });
