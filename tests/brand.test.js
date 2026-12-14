const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../assets/js/brand.js');

test('store name is cleaned and limited', () => {
  assert.equal(B.cleanName('  Beirut   Mobile\tCenter  '), 'Beirut Mobile Center');
  assert.equal(B.cleanName('<b>Shop</b>'), 'bShop/b');
  assert.equal(B.cleanName(''), '');
  assert.equal(B.cleanName('x'.repeat(80)).length, B.NAME_MAX);
});

test('initials for the round mark (Latin and Arabic)', () => {
  assert.equal(B.initials('Beirut Mobile Center'), 'BM');
  assert.equal(B.initials('techstore'), 'T');
  assert.equal(B.initials('متجر الحمرا'), 'ما');
  assert.equal(B.initials(''), 'T');
});

test('logo file checks: type and size', () => {
  assert.equal(B.checkLogoFile({ type: 'image/png', size: 2000 }), '');
  assert.equal(B.checkLogoFile({ type: 'image/svg+xml', size: 900 }), '');
  assert.match(B.checkLogoFile({ type: 'application/pdf', size: 2000 }), /PNG/);
  assert.match(B.checkLogoFile({ type: 'image/jpeg', size: 6 * 1024 * 1024 }), /too big/);
  assert.match(B.checkLogoFile({ type: 'image/jpeg', size: 0 }), /empty/);
  assert.match(B.checkLogoFile(null), /Choose/);
});

test('logo is resized to fit 256 px and keeps its shape, never enlarged', () => {
  assert.deepEqual(B.fitSize(1024, 512), { w: 256, h: 128 });
  assert.deepEqual(B.fitSize(300, 1200), { w: 64, h: 256 });
  assert.deepEqual(B.fitSize(100, 80), { w: 100, h: 80 });
});

test('only small data:image logos are accepted from storage', () => {
  assert.equal(B.isLogo('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(B.isLogo('data:image/svg+xml;base64,PHN2Zz4='), false); // SVG is converted to PNG first
  assert.equal(B.isLogo('javascript:alert(1)'), false);
  assert.equal(B.isLogo('data:image/png;base64,' + 'A'.repeat(700000)), false);
});
