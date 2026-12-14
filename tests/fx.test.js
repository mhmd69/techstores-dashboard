const test = require('node:test');
const assert = require('node:assert/strict');
const FX = require('../assets/js/fx-domain.js');

const pairs = FX.defaultPairs('2026-12-01T00:00:00Z');
const get = (id) => pairs.find((p) => p.id === id);

test('all six requested directions exist', () => {
  assert.deepEqual(pairs.map((p) => p.id).sort(), ['AUD-USD', 'EUR-USD', 'LBP-USD', 'SAR-USD', 'USD-LBP', 'USDT-USD'].sort());
});

test('USD → LBP quote and spread profit', () => {
  const q = FX.quote(get('USD-LBP'), 10000); // $100
  assert.equal(q.outMinor, 8900000);
  assert.equal(q.midOutMinor, 8950000);
  assert.equal(q.profitMinor, 50000); // 50,000 LBP
});

test('LBP → USD sells dollars above mid', () => {
  const q = FX.quote(get('LBP-USD'), 9000000);
  assert.equal(q.outMinor, 10000); // $100.00
  assert.ok(q.profitMinor > 0);
});

test('SAR, EUR, AUD, USDT quotes', () => {
  assert.equal(FX.quote(get('SAR-USD'), 38000).outMinor, 10000);
  assert.equal(FX.quote(get('EUR-USD'), 10000).outMinor, 10600);
  assert.equal(FX.quote(get('AUD-USD'), 10000).outMinor, 6350);
  assert.equal(FX.quote(get('USDT-USD'), 10000).outMinor, 9900);
});

test('quoteForTarget reaches at least the target', () => {
  const q = FX.quoteForTarget(get('AUD-USD'), 10000);
  assert.ok(q.outMinor >= 10000);
});

test('spread in basis points is positive for sample rates', () => {
  pairs.forEach((p) => assert.ok(FX.spreadBp(p) > 0, p.id));
  assert.equal(FX.spreadBp(get('USDT-USD')), 100);
});

test('usdValue uses direct and inverse reference pairs', () => {
  assert.equal(FX.usdValue(8950000, 'LBP', pairs), 10000);
  assert.equal(FX.usdValue(10000, 'EUR', pairs), 10800);
  assert.equal(FX.usdValue(37500, 'SAR', pairs), 10000);
  assert.equal(FX.usdValue(500, 'USD', pairs), 500);
});

test('reversePair', () => {
  assert.equal(FX.reversePair(get('USD-LBP'), pairs).id, 'LBP-USD');
  assert.equal(FX.reversePair(get('AUD-USD'), pairs), null);
});

test('rejects non-positive and non-integer amounts', () => {
  assert.throws(() => FX.quote(get('USD-LBP'), 0));
  assert.throws(() => FX.quote(get('USD-LBP'), 1.5));
});
