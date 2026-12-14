const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../assets/js/services-domain.js');

test('SIM recharge validation and validity end date', () => {
  const ok = { kind: 'validity', network: 'Alfa', number: '03 123 456', months: 2, costMinor: 1000, priceMinor: 1200, date: '2026-01-31' };
  assert.deepEqual(S.validateSim(ok), {});
  assert.equal(S.simValidUntil(ok), '2026-03-31');
  assert.equal(S.simValidUntil({ ...ok, months: 1 }), '2026-02-28'); // month-end clamp
  assert.equal(S.simValidUntil({ ...ok, months: null, days: 10 }), '2026-02-10');
  assert.equal(S.simValidUntil({ ...ok, kind: 'credit' }), null);
  const e = S.validateSim({ kind: 'credit', network: 'X', number: '12', costMinor: -1, priceMinor: 0, date: '' });
  assert.ok(e.network && e.number && e.credit && e.cost && e.price && e.date);
  assert.deepEqual(S.validateSim({ kind: 'credit', network: 'touch', number: '71123456', creditMinor: 500, costMinor: 500, priceMinor: 600, date: '2026-01-01' }), {});
});

test('subscriptions: months vs tokens', () => {
  const m = { service: 'Netflix', unit: 'months', quantity: 3, costMinor: 2400, priceMinor: 3600, startDate: '2026-11-30' };
  assert.deepEqual(S.validateSubscription(m), {});
  assert.equal(S.subscriptionEnd(m), '2027-02-28');
  const t = { service: 'ChatGPT credits', unit: 'tokens', quantity: 500, costMinor: 1000, priceMinor: 1500, startDate: '2026-12-01', endDate: '' };
  assert.deepEqual(S.validateSubscription(t), {});
  assert.equal(S.subscriptionEnd(t), '');
  assert.ok(S.validateSubscription({ ...m, quantity: 0 }).quantity);
  assert.ok(S.validateSubscription({ ...t, endDate: '2026-11-01' }).endDate);
  assert.equal(S.expiryStatus('2026-12-05', '2026-12-01').state, 'expiring');
  assert.equal(S.expiryStatus('2026-11-05', '2026-12-01').state, 'expired');
  assert.equal(S.expiryStatus('2027-12-05', '2026-12-01').state, 'active');
});

test('bill payments: validation and status rules', () => {
  const b = { type: 'internet', company: 'IDM', account: '123', customerName: 'Maya', currency: 'USD', amountMinor: 4500, feeMinor: 100, date: '2026-12-01', status: 'pending' };
  assert.deepEqual(S.validateBill(b), {});
  assert.throws(() => S.moveBill(b, 'paid', {}), /reference/);
  assert.throws(() => S.moveBill(b, 'cancelled', {}), /reason/);
  const paid = S.moveBill(b, 'paid', { ref: 'R-1', date: '2026-12-02' });
  assert.equal(paid.status, 'paid'); assert.equal(paid.ref, 'R-1');
  assert.throws(() => S.moveBill(paid, 'cancelled', { note: 'x' }), /pending/);
  assert.ok(S.validateBill({ ...b, amountMinor: 0, account: '' }).amount);
});

test('bill payments: no customer name needed; usual company per type', () => {
  const b = { type: 'electricity', company: 'EDL', account: '11-2233', customerName: '', currency: 'LBP', amountMinor: 1500000, feeMinor: 0, date: '2026-12-01', status: 'pending' };
  assert.deepEqual(S.validateBill(b), {});
  const { customerName, ...noName } = b;
  assert.deepEqual(S.validateBill(noName), {});
  // the account and company still identify the bill
  assert.ok(S.validateBill({ ...b, account: ' ' }).account);
  assert.ok(S.validateBill({ ...b, company: '' }).company);
  assert.equal(S.BILL_COMPANY.electricity, 'EDL');
  assert.equal(S.BILL_COMPANY.internet, 'IDM');
  // every usual company belongs to a real bill type; generator / other have none (typed by hand)
  for (const k of Object.keys(S.BILL_COMPANY)) assert.ok(S.BILL_TYPES[k], 'type ' + k);
  assert.equal(S.BILL_COMPANY.generator, undefined);
});

test('earnings by feature for a month', () => {
  const e = S.earnings({
    units: [{ status: 'sold', costMinor: 70000, sale: { date: '2026-12-02', priceMinor: 90000 } }, { status: 'sold', costMinor: 1, sale: { date: '2026-11-30', priceMinor: 2 } }],
    posSales: [{ date: '2026-12-03', revenueMinor: 5000, profitMinor: 2000 }],
    repairs: [{ status: 'delivered', deliveredDate: '2026-12-04', chargeMinor: 4000, costMinor: 1500 }, { status: 'ready', chargeMinor: 9999, costMinor: 0 }],
    transferProfit: { profit: 1234, count: 3 }, fxProfit: { profit: 500, count: 2 },
    sims: [{ date: '2026-12-01', priceMinor: 1200, costMinor: 1000, status: 'done' }],
    subs: [{ startDate: '2026-12-01', priceMinor: 3600, costMinor: 2400, status: 'active' }, { startDate: '2026-12-01', priceMinor: 1, costMinor: 0, status: 'cancelled' }],
    bills: [{ status: 'paid', closedDate: '2026-12-05', currency: 'LBP', feeMinor: 89500 }, { status: 'pending', date: '2026-12-05', currency: 'USD', feeMinor: 100 }],
    usd: (m, c) => (c === 'LBP' ? Math.round((m / 89500) * 100) : m)
  }, '2026-12');
  assert.equal(e.by.phones.profit, 20000);
  assert.equal(e.by.products.profit, 2000);
  assert.equal(e.by.repairs.profit, 2500);
  assert.equal(e.by.transfers.profit, 1234);
  assert.equal(e.by.exchange.profit, 500);
  assert.equal(e.by.sim.profit, 200);
  assert.equal(e.by.subscriptions.profit, 1200);
  assert.equal(e.by.bills.profit, 100);
  assert.equal(e.total.profit, 20000 + 2000 + 2500 + 1234 + 500 + 200 + 1200 + 100);
});

test('card price list: defaults valid, per network, credit fee on top', () => {
  const V = require('../assets/js/services-domain.js');
  const pl = V.defaultPriceList();
  assert.deepEqual(Object.keys(pl), ['Alfa', 'touch']);
  assert.deepEqual(V.validatePriceList(pl), {});
  pl.touch.m1 = { costMinor: 950, priceMinor: 1200 };
  assert.deepEqual(V.priceFor(pl, 'touch', 'validity', 1), { costMinor: 950, priceMinor: 1200 });
  assert.deepEqual(V.priceFor(pl, 'Alfa', 'validity', 1), { costMinor: 900, priceMinor: 1100 });
  assert.equal(V.priceFor(pl, 'Alfa', 'validity', 0), null); // custom days: you type the price
  assert.deepEqual(V.priceFor(pl, 'Alfa', 'credit', null, 1000), { costMinor: 1000, priceMinor: 1100 });
  assert.equal(V.priceFor(pl, 'Alfa', 'credit', null, -1), null);
  assert.deepEqual(V.priceFor(pl, 'touch', 'sim'), { costMinor: 400, priceMinor: 600 });
  pl.Alfa.m3 = { costMinor: -1, priceMinor: 1.5 };
  const e = V.validatePriceList(pl);
  assert.ok(e['Alfa.m3.cost'] && e['Alfa.m3.price']);
});

test('payment methods include Whish Money and OMT; wallets are not cash', () => {
  const V = require('../assets/js/services-domain.js');
  assert.deepEqual(V.PAYMENT_METHODS, ['Cash USD', 'Cash LBP', 'Card', 'Whish Money', 'OMT']);
  assert.equal(V.isCashMethod('Whish Money'), false);
  assert.equal(V.isCashMethod('OMT'), false);
  assert.equal(V.isCashMethod('Cash LBP'), true);
});

test('quick-sell plan validation', () => {
  const V = require('../assets/js/services-domain.js');
  assert.deepEqual(V.validatePlan({ name: 'Netflix Premium', unit: 'months', quantity: 1, costMinor: 1800, priceMinor: 2500 }), {});
  const e = V.validatePlan({ name: ' ', unit: 'x', quantity: 0, costMinor: -1, priceMinor: 0 });
  assert.deepEqual(Object.keys(e).sort(), ['cost', 'name', 'price', 'quantity', 'unit']);
});
