const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../assets/js/money.js');

test('parseMinor respects currency minor units', () => {
  assert.equal(M.parseMinor('12.5', 'USD'), 1250);
  assert.equal(M.parseMinor('1,250.05', 'USD'), 125005);
  assert.equal(M.parseMinor('900000', 'LBP'), 900000);
  assert.equal(M.parseMinor('.75', 'EUR'), 75);
  assert.throws(() => M.parseMinor('1.234', 'USD'), /at most 2/);
  assert.throws(() => M.parseMinor('10.5', 'LBP'), /Whole numbers/);
  assert.throws(() => M.parseMinor('-5', 'USD'));
  assert.throws(() => M.parseMinor('abc', 'USD'));
  assert.throws(() => M.parseMinor('', 'USD'));
  assert.throws(() => M.parseMinor('1', 'XYZ'), /Unsupported/);
});

test('formatMinor renders symbols, grouping and signs', () => {
  assert.equal(M.formatMinor(123456, 'USD'), '$1,234.56');
  assert.equal(M.formatMinor(8950000, 'LBP'), '8,950,000 LBP');
  assert.equal(M.formatMinor(-500, 'EUR'), '−€5.00');
  assert.equal(M.formatMinor(500, 'SAR', { signed: true }), '+5.00 SAR');
  assert.equal(M.formatCompact(125000000, 'LBP'), '125M LBP');
});

test('rates are parsed to micros and avoid float error', () => {
  assert.equal(M.parseRate('89500'), 89500000000);
  assert.equal(M.parseRate('0.635'), 635000);
  assert.equal(M.formatRate(635000), '0.635');
  assert.throws(() => M.parseRate('0'), /greater than zero/);
  assert.throws(() => M.parseRate('1.1234567'));
  // 0.1 + 0.2 style errors cannot occur: 3 × $0.10 at rate 1
  assert.equal(M.convert(30, 'USD', 'USD', M.parseRate('1')), 30);
});

test('convert multiply/divide with explicit rounding', () => {
  // $100 → LBP at 89,000
  assert.equal(M.convert(10000, 'USD', 'LBP', M.parseRate('89000')), 8900000);
  // 1,000,000 LBP → USD at 90,000 = 11.111… → floors to $11.11
  assert.equal(M.convert(1000000, 'LBP', 'USD', M.parseRate('90000'), 'divide'), 1111);
  assert.equal(M.convert(1000000, 'LBP', 'USD', M.parseRate('90000'), 'divide', 'up'), 1112);
  assert.equal(M.convert(1000000, 'LBP', 'USD', M.parseRate('90000'), 'divide', 'half-up'), 1111);
  // Large LBP amounts stay exact (beyond float-safe intermediate products)
  assert.equal(M.convert(900000000000, 'LBP', 'USD', M.parseRate('89500'), 'divide'), 1005586592);
});

test('requiredInput is the minimum input reaching a target', () => {
  const rate = M.parseRate('0.635');
  const need = M.requiredInput(10000, 'AUD', 'USD', rate, 'multiply');
  assert.ok(M.convert(need, 'AUD', 'USD', rate) >= 10000);
  assert.ok(M.convert(need - 1, 'AUD', 'USD', rate) < 10000);
  const r2 = M.parseRate('90000');
  const need2 = M.requiredInput(5000, 'LBP', 'USD', r2, 'divide');
  assert.equal(need2, 4500000);
});

test('bpOf and percentages', () => {
  assert.equal(M.bpOf(10000, 100), 100);
  assert.equal(M.bpOf(333, 3000), 100); // 99.9 → 100 half-up
  assert.equal(M.parsePercentBp('1.25'), 125);
  assert.equal(M.bpToPercent(125), '1.25');
  assert.throws(() => M.parsePercentBp('101'));
});
