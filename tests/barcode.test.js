const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../assets/js/barcode.js');

test('Code 128 table: 107 unique patterns, 11 modules each (stop 13)', () => {
  assert.equal(B.PATTERNS.length, 107);
  assert.equal(new Set(B.PATTERNS).size, 107);
  B.PATTERNS.forEach((p, i) => assert.equal([...p].reduce((a, c) => a + +c, 0), i === 106 ? 13 : 11, 'pattern ' + i));
});

test('IMEI is packed in digit pairs (code C) with a correct checksum', () => {
  const v = B.encode('351234567890124');
  assert.equal(v[0], 105); // start C
  assert.deepEqual(v.slice(1, 8), [35, 12, 34, 56, 78, 90, 12]);
  assert.equal(v[8], 100); // switch to B for the last digit
  assert.equal(v[9], '4'.charCodeAt(0) - 32);
  const sum = v.slice(0, -2).reduce((a, x, k) => a + x * (k === 0 ? 1 : k), 0) % 103;
  assert.equal(v[v.length - 2], sum);
  assert.equal(v[v.length - 1], 106);
});

test('text refs use code B; SVG is produced; bad input rejected', () => {
  assert.equal(B.encode('DV-1042')[0], 104);
  assert.match(B.svg('DV-1042'), /^<svg[^>]+viewBox="0 0 \d+ 40"/);
  assert.throws(() => B.encode(''));
  assert.throws(() => B.encode('é'));
});
