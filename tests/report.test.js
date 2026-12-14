const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/js/sales-report.js');
const S = require('../assets/js/services-domain.js');

test('periods: day, week Monday–Sunday, month', () => {
  assert.deepEqual(R.period('day', '2026-12-08').days, ['2026-12-08']);
  const w = R.period('week', '2026-12-08'); // Tuesday
  assert.equal(w.from, '2026-12-07'); assert.equal(w.to, '2026-12-13'); assert.equal(w.days.length, 7);
  assert.equal(R.period('week', '2026-12-13').from, '2026-12-07'); // Sunday stays in the same week
  assert.equal(R.period('week', '2026-12-14').from, '2026-12-14'); // Monday starts a new one
  const m = R.period('month', '2026-02-15');
  assert.equal(m.from, '2026-02-01'); assert.equal(m.to, '2026-02-28'); assert.equal(m.days.length, 28);
  assert.equal(R.period('month', '2028-02-10').to, '2028-02-29'); // leap year
  assert.throws(() => R.period('day', '2026-13-01'), /Invalid/);
  assert.throws(() => R.period('year', '2026-01-01'), /Unknown/);
});

test('shift: previous / next period crosses month and year ends', () => {
  assert.equal(R.shift(R.period('day', '2026-12-01'), -1).from, '2026-11-30');
  assert.equal(R.shift(R.period('week', '2026-12-30'), 1).from, '2027-01-04');
  assert.equal(R.shift(R.period('month', '2026-01-31'), -1).from, '2025-12-01');
  assert.equal(R.shift(R.period('month', '2026-01-31'), 1).to, '2026-02-28');
});

const usd = (m, c) => (c === 'LBP' ? Math.round(m / 895) : m); // LBP 89,500 = $1 (whole pounds → cents)
const src = {
  usd,
  units: [
    { id: 'U1', name: 'iPhone 15', imei1: '351', costMinor: 70000, sale: { date: '2026-12-08', priceMinor: 90000, method: 'Cash USD', saleId: 'TS-1', customerName: 'Ali' } },
    { id: 'U2', name: 'Galaxy', costMinor: 30000, status: 'returned', sale: { date: '2026-12-08', priceMinor: 40000, method: 'Card' } },
    { id: 'U3', name: 'Pixel', costMinor: 40000, sale: { date: '2026-12-02', priceMinor: 50000, method: 'Card' } }
  ],
  posSales: [
    { id: 'TS-5', date: '2026-12-08', at: '2026-12-08T09:30:00', revenueMinor: 2900, profitMinor: 1900, items: [{ name: 'Charger', qty: 1 }] },
    { id: 'TS-6', date: '2026-12-08', revenueMinor: 1000, profitMinor: 500, items: [{ name: 'Cable', qty: 2 }] }
  ],
  legacySales: [{ id: 'TS-5', method: 'Whish Money', status: 'Pending verification', customer: 'Walk-in customer' }, { id: 'TS-6', method: 'Cash', status: 'Refunded' }],
  repairs: [{ id: 'R1', status: 'delivered', deliveredDate: '2026-12-08', chargeMinor: 5000, costMinor: 2000, productName: 'iPhone' }, { id: 'R2', status: 'ready', chargeMinor: 9000, costMinor: 0 }],
  sims: [{ id: 'S1', kind: 'validity', network: 'Alfa', date: '2026-12-08', priceMinor: 1500, costMinor: 1200, method: 'Cash USD' }, { id: 'S2', kind: 'credit', date: '2026-12-08', priceMinor: 999, costMinor: 0, status: 'cancelled' }],
  subs: [{ id: 'B1', service: 'Netflix', unit: 'months', quantity: 1, startDate: '2026-12-07', priceMinor: 800, costMinor: 500, method: 'OMT' }],
  bills: [
    { id: 'BL1', status: 'paid', date: '2026-12-08', closedDate: '2026-12-08', company: 'EDL', currency: 'LBP', amountMinor: 895000, feeMinor: 89500, method: 'Cash' },
    { id: 'BL2', status: 'pending', date: '2026-12-08', currency: 'USD', amountMinor: 3000, feeMinor: 100, method: 'Cash' }
  ],
  transfers: [{ id: 'T1', type: 'send', status: 'completed', completedAt: '2026-12-08T11:00:00', commissionUsdMinor: 300, volumeUsdMinor: 20000, amountMinor: 20000, currency: 'USD', sender: { name: 'Rami' } },
    { id: 'T2', type: 'send', status: 'submitted', completedAt: null, commissionUsdMinor: 300 }],
  fxTrades: [{ id: 'FX1', from: 'USD', to: 'LBP', at: '2026-12-08T12:00:00', status: 'completed', profitUsdMinor: 150, volumeUsdMinor: 10000, inMinor: 10000 },
    { id: 'FX2', from: 'USD', to: 'LBP', at: '2026-12-08T12:30:00', status: 'reversed', profitUsdMinor: 99 }]
};

test('lines: only real sales; returned, refunded, cancelled, unpaid and open are left out', () => {
  const ls = R.lines(src);
  const ids = ls.map((l) => l.id).sort();
  assert.deepEqual(ids, ['B1', 'BL1', 'FX1', 'R1', 'S1', 'T1', 'TS-1', 'TS-5', 'U3'].sort());
  const pos = ls.find((l) => l.id === 'TS-5');
  assert.equal(pos.method, 'Whish Money'); assert.equal(pos.verify, true); assert.equal(pos.customer, ''); // walk-in hidden
  const bill = ls.find((l) => l.id === 'BL1');
  assert.equal(bill.method, 'Cash LBP'); assert.equal(bill.revenueMinor, 100); assert.equal(bill.passMinor, 1000); // fee only is a sale
  assert.equal(ls.find((l) => l.id === 'T1').revenueMinor, 300);
  assert.equal(R.method('Cash'), 'Cash USD'); assert.equal(R.method(''), 'Not recorded');
});

test('summary for a day: totals, methods and kinds add up', () => {
  const s = R.summarize(R.lines(src), R.period('day', '2026-12-08'));
  // 90000 phone + 2900 store + 5000 repair + 1500 recharge + 100 bill fee + 300 commission + 150 spread
  assert.equal(s.total.revenueMinor, 99950);
  assert.equal(s.total.profitMinor, 20000 + 1900 + 3000 + 300 + 100 + 300 + 150);
  assert.equal(s.total.count, 7);
  const sumM = s.methods.reduce((a, m) => a + m.revenueMinor, 0), sumK = Object.values(s.byKind).reduce((a, k) => a + k.revenueMinor, 0);
  assert.equal(sumM, s.total.revenueMinor); assert.equal(sumK, s.total.revenueMinor);
  assert.equal(s.methods[0].method, 'Cash USD'); // fixed order
  assert.equal(s.verify.revenueMinor, 2900); // Whish to confirm
  assert.equal(s.passMinor, 1000 + 20000 + 10000);
  assert.equal(s.bestDay, '2026-12-08'); assert.equal(s.avgMinor, Math.round(99950 / 7));
});

test('summary for a week and a month; per-day bars match the total', () => {
  const all = R.lines(src);
  const w = R.summarize(all, R.period('week', '2026-12-08'));
  assert.equal(w.total.count, 8); // + Netflix on Monday 7th
  assert.equal(Object.values(w.byDay).reduce((a, d) => a + d.revenueMinor, 0), w.total.revenueMinor);
  const m = R.summarize(all, R.period('month', '2026-12-08'));
  assert.equal(m.total.count, 9); // + Pixel on the 2nd
  assert.equal(R.within(all, m.period, { kind: 'phones' }).length, 2);
  assert.equal(R.within(all, m.period, { method: 'Card' }).length, 1);
  assert.equal(R.summarize(all, R.period('month', '2026-11-01')).total.count, 0);
});

test('agrees with the Overview earnings for the same day and month', () => {
  const all = R.lines(src);
  for (const key of ['2026-12-08', '2026-12']) {
    const e = S.earnings({ units: src.units, posSales: src.posSales.filter((p) => p.id !== 'TS-6'), repairs: src.repairs, sims: src.sims, subs: src.subs, bills: src.bills, usd,
      transferProfit: { profit: 300, count: 1 }, fxProfit: { profit: 150, count: 1 } }, key);
    const p = key.length === 7 ? R.period('month', key + '-01') : R.period('day', key);
    const s = R.summarize(all, p);
    assert.equal(s.total.revenueMinor, e.total.revenue, key + ' revenue');
    assert.equal(s.total.profitMinor, e.total.profit, key + ' profit');
  }
});

test('CSV: header, dollars with 2 decimals, quotes and formula guard', () => {
  const ls = R.lines({ sims: [{ id: 'S9', kind: 'validity', network: 'touch', number: '=HYPERLINK("x")', date: '2026-12-08', priceMinor: 1505, costMinor: 1000, customerName: 'Said "Abu" K', method: 'Cash USD' }] });
  const csv = R.toCsv(ls, { sim: 'SIM & recharge' }).split('\n');
  assert.match(csv[0], /^"Date","Time","Type"/);
  assert.match(csv[1], /"SIM & recharge"/); assert.match(csv[1], /"15\.05","5\.05"$/);
  assert.match(csv[1], /"'=HYPERLINK\(""x""\)"/); assert.match(csv[1], /"Said ""Abu"" K"/);
});

test('cash drawer check: over, short, matches; empty currency skipped; bad input refused', () => {
  const r = R.drawerCheck({ USD: 120000, LBP: 9000000 }, { USD: 119500, LBP: 9000000 });
  assert.deepEqual(r.USD, { expected: 120000, counted: 119500, diff: -500 });
  assert.equal(r.LBP.diff, 0);
  const o = R.drawerCheck({ USD: 100, LBP: 0 }, { USD: null, LBP: 50000 });
  assert.equal(o.USD, undefined); assert.equal(o.LBP.diff, 50000);
  assert.throws(() => R.drawerCheck({ USD: 0 }, { USD: 1.5 }), /Invalid/);
  assert.throws(() => R.drawerCheck({ USD: 0 }, { USD: -1 }), /Invalid/);
});
