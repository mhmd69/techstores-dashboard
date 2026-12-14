const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../assets/js/transfers-domain.js');

const ctx = { countries: T.defaultCountries(), config: JSON.parse(JSON.stringify(T.DEFAULT_PROVIDER_CONFIG)) };
const base = {
  type: 'send', providerId: 'moneygram', country: 'FR', currency: 'USD', amountMinor: 50000, feeMinor: 999, commissionMinor: 250,
  sender: { name: 'Sample Sender', phone: '03 000 000' }, beneficiary: { name: 'Sample Beneficiary' }
};
const make = (over = {}) => T.createTransfer({ ...base, ...over }, ctx, { id: 'TR-1', now: '2026-12-01T10:00:00Z' });

test('provider coverage matches the business rules', () => {
  assert.equal(T.isAvailable('alansari', 'send', 'FR', ctx), true);
  assert.equal(T.isAvailable('alansari', 'send', 'LB', ctx), false);
  assert.equal(T.isAvailable('alansari', 'receive', 'FR', ctx), false);
  assert.equal(T.isAvailable('fouad', 'send', 'SY', ctx), true);
  assert.equal(T.isAvailable('fouad', 'send', 'TR', ctx), false);
  assert.equal(T.isAvailable('fouad', 'receive', 'SY', ctx), false);
  assert.equal(T.isAvailable('moneygram', 'send', 'AU', ctx), true);
  assert.equal(T.isAvailable('moneygram', 'receive', 'US', ctx), true);
  assert.equal(T.isAvailable('bob', 'send', 'LB', ctx), true);
  assert.equal(T.isAvailable('bob', 'receive', 'LB', ctx), true);
  assert.equal(T.isAvailable('bob', 'send', 'SY', ctx), false);
});

test('country toggles and per-country provider overrides are respected', () => {
  const c2 = { ...ctx, countries: ctx.countries.map((c) => c.code === 'FR' ? { ...c, disabledProviders: ['moneygram'] } : c.code === 'DE' ? { ...c, active: false } : c) };
  assert.match(T.unavailableReason('moneygram', 'send', 'FR', c2), /turned off/);
  assert.match(T.unavailableReason('moneygram', 'send', 'DE', c2), /inactive/);
  const c3 = { ...ctx, config: { ...ctx.config, bob: { ...ctx.config.bob, enabled: false } } };
  assert.match(T.unavailableReason('bob', 'send', 'LB', c3), /disabled/);
});

test('quoteFee: fixed + percent, store share; receive commission', () => {
  const q = T.quoteFee(ctx.config.moneygram, 'send', 50000, 'USD');
  assert.equal(q.feeMinor, 499 + 500);
  assert.equal(q.commissionMinor, 250); // 25% of 999 = 249.75 → 250
  assert.deepEqual(T.quoteFee(ctx.config.moneygram, 'receive', 50000, 'USD'), { feeMinor: 0, commissionMinor: 200 });
  assert.throws(() => T.quoteFee(ctx.config.moneygram, 'send', 100, 'EUR'));
});

test('validation catches missing and invalid fields', () => {
  const e = T.validateNewTransfer({ ...base, providerId: 'fouad', country: 'FR', amountMinor: 0, commissionMinor: 5000, sender: {} }, ctx);
  assert.ok(e.country && e.amount && e.commission && e.senderName && e.senderPhone);
  const r = T.validateNewTransfer({ ...base, type: 'receive', providerId: 'alansari', beneficiary: {} }, ctx);
  assert.ok(r.providerId || r.country);
  assert.ok(r.providerRef && r.beneficiaryPhone && r.beneficiaryId);
  assert.throws(() => make({ amountMinor: -1 }), /Invalid transfer/);
});

test('send lifecycle: cash collected, completion requires provider reference', () => {
  const tx = make();
  assert.equal(tx.status, 'pending');
  assert.deepEqual(T.cashEffects(tx, null, 'pending'), [{ currency: 'USD', delta: 50999, memo: 'Transfer cash collected' }]);
  const s = T.transition(tx, 'submitted', { now: '2026-12-01T10:05:00Z' }).tx;
  assert.throws(() => T.transition(s, 'completed'), /confirmation reference/);
  const done = T.transition(s, 'completed', { providerRef: 'MG-123', now: '2026-12-01T11:00:00Z' });
  assert.equal(done.tx.status, 'completed');
  assert.equal(done.tx.completedAt, '2026-12-01T11:00:00Z');
  assert.deepEqual(done.cash, []);
  assert.equal(done.tx.history.length, 3);
  assert.equal(tx.status, 'pending', 'input is not mutated');
});

test('invalid transitions and notes', () => {
  const tx = make();
  assert.throws(() => T.transition(tx, 'completed', { providerRef: 'X' }), /Cannot move/);
  assert.throws(() => T.transition(tx, 'cancelled'), /reason/);
  const c = T.transition(tx, 'cancelled', { note: 'Customer changed mind' });
  assert.deepEqual(c.cash, [{ currency: 'USD', delta: -50999, memo: 'Transfer cancelled — cash returned' }]);
  assert.deepEqual(T.allowedTransitions(c.tx), []);
});

test('receive: payout moves cash out on completion only; no refund state', () => {
  const tx = make({ type: 'receive', providerId: 'bob', country: 'LB', beneficiary: { name: 'B', phone: '70 000 000', idNumber: 'ID-1' }, providerRef: 'BOB-77', feeMinor: 0, commissionMinor: 100 });
  assert.equal(tx.feeMinor, 0);
  assert.deepEqual(T.cashEffects(tx, null, 'pending'), []);
  const v = T.transition(tx, 'submitted').tx;
  const paid = T.transition(v, 'completed');
  assert.deepEqual(paid.cash, [{ currency: 'USD', delta: -50000, memo: 'Transfer paid out to beneficiary' }]);
  assert.deepEqual(T.allowedTransitions(paid.tx), []);
  assert.equal(T.statusLabel('completed', 'receive'), 'Paid out');
});

test('failed transfers can be retried; refunds reverse profit', () => {
  const s = T.transition(make(), 'submitted').tx;
  const f = T.transition(s, 'failed', { note: 'Provider rejected' }).tx;
  assert.deepEqual(T.allowedTransitions(f), ['pending', 'cancelled']);
  const done = T.transition(T.transition(T.transition(f, 'pending').tx, 'submitted').tx, 'completed', { providerRef: 'R' }).tx;
  assert.equal(T.earnsProfit(done), true);
  const ref = T.transition(done, 'refunded', { note: 'Provider reversal confirmed' });
  assert.equal(T.earnsProfit(ref.tx), false);
  assert.equal(ref.cash[0].delta, -50999);
});

test('monthlyProfit groups completed transfers and FX by month', () => {
  const done = { ...make(), status: 'completed', completedAt: '2026-11-15T10:00:00', commissionUsdMinor: 250, volumeUsdMinor: 50000 };
  const pending = { ...make(), status: 'pending', commissionUsdMinor: 999 };
  const old = { ...done, completedAt: '2026-10-02T10:00:00' };
  const fx = [
    { at: '2026-11-03T12:00:00', pairId: 'USD-LBP', from: 'USD', inMinor: 10000, profitUsdMinor: 56, volumeUsdMinor: 10000, status: 'completed' },
    { at: '2026-11-04T12:00:00', pairId: 'USD-LBP', from: 'USD', inMinor: 10000, profitUsdMinor: 56, status: 'reversed' }
  ];
  const r = T.monthlyProfit([done, pending, old], fx, '2026-11');
  assert.equal(r.transferProfit, 250);
  assert.equal(r.transferCount, 1);
  assert.equal(r.byProvider.moneygram.commissionUsdMinor, 250);
  assert.equal(r.fxProfit, 56);
  assert.equal(r.fxCount, 1);
  assert.equal(r.total, 306);
  assert.equal(T.shiftMonth('2026-01', -1), '2025-12');
});

test('flags', () => {
  assert.equal(T.flagOf('LB'), '🇱🇧');
  assert.equal(T.flagOf('x'), '🏳️');
});
