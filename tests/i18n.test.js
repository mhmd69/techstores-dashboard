const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

// Load the browser-only Arabic translator in a small sandbox.
const js = (f) => fs.readFileSync(path.join(__dirname, '../assets/js', f), 'utf8');
const ctx = { document: { documentElement: { lang: 'en' } }, fmt: {}, Prefs: {}, window: {}, console, Intl,
  TSTransfers: require('../assets/js/transfers-domain.js') };
vm.createContext(ctx);
vm.runInContext(js('i18n-ar.js').replace(/^const /gm, 'var '), ctx);
vm.runInContext(js('i18n.js').replace(/^const I18N/m, 'var I18N'), ctx);
const tr = ctx.I18N.tr;

test('navigation and common words are translated', () => {
  assert.equal(tr('Customers'), 'الزبائن');
  assert.equal(tr('Overview'), 'نظرة عامة');
  assert.ok(/[؀-ۿ]/.test(tr('Money transfers')));
});

test('numbers and amounts are kept inside templates', () => {
  const r = tr('3 changes');
  assert.ok(r.includes('3') && /[؀-ۿ]/.test(r));
  const d = tr('25d left');
  assert.ok(d.includes('25'));
});

test('data typed by the user is left alone', () => {
  assert.equal(tr('Ahmad Khalil'), null);
  assert.equal(tr('TS-1046'), null);
  assert.equal(tr('12,500 LBP'), null);
  assert.equal(tr('مرحبا'), null);
});

test('provider rules keep the provider name', () => {
  const r = tr('Fouad covers syria only');
  assert.ok(r.startsWith('Fouad ') && r.includes('سوريا'));
});

test('translation never loops (translating the result again changes nothing new)', () => {
  const keys = Object.keys(ctx.I18N_AR).filter((k) => !k.includes('{'));
  for (const k of keys) {
    const once = tr(k);
    if (once == null) continue;
    const twice = tr(once);
    assert.ok(twice == null || twice === once, `${k} → ${once} → ${twice}`);
  }
});

test('country names come from the Arabic region data', () => {
  const r = tr('Lebanon');
  assert.ok(r === null || /[؀-ۿ]/.test(r));
});
