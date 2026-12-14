const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../assets/js/inventory-domain.js');

const IMEI_A = I.withCheckDigit('35693803564380');
const IMEI_B = I.withCheckDigit('35693803564381');
const IMEI_C = I.withCheckDigit('35693803564382');

test('IMEI validation: 15 digits with Luhn check digit', () => {
  assert.equal(I.imeiError('490154203237518'), null); // well-known valid example
  assert.equal(I.imeiError('49 015420 323751 8'), null); // spaces allowed
  assert.match(I.imeiError('490154203237519'), /check digit/);
  assert.match(I.imeiError('12345'), /15 digits/);
  assert.match(I.imeiError('49015420323751X'), /digits only/);
  assert.match(I.imeiError(''), /required/);
  assert.equal(I.formatImei('490154203237518'), '49 015420 323751 8');
});

test('warranty status and month arithmetic', () => {
  assert.deepEqual(I.warrantyStatus('', '2026-12-07'), { state: 'none', daysLeft: null });
  assert.equal(I.warrantyStatus('2027-06-07', '2026-12-07').state, 'active');
  assert.equal(I.warrantyStatus('2026-12-20', '2026-12-07').state, 'expiring');
  assert.equal(I.warrantyStatus('2026-12-01', '2026-12-07').state, 'expired');
  assert.equal(I.warrantyStatus('2026-12-01', '2026-12-07').daysLeft, -6);
  assert.equal(I.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(I.addMonths('2026-12-07', 12), '2027-12-07');
});

const base = { name: 'iPhone 16', storageGb: 128, color: 'Black', imei1: IMEI_A, imei2: IMEI_B, purchaseDate: '2026-12-01', supplierId: 'SUP-1', costMinor: 70000, priceMinor: 82900, supplierWarrantyUntil: '2027-12-01' };

test('device purchase validation', () => {
  assert.deepEqual(I.validateUnit(base, { units: [] }), {});
  const e = I.validateUnit({ ...base, imei2: IMEI_A, color: '', storageGb: 0, supplierId: '', costMinor: -1, supplierWarrantyUntil: '2026-01-01' }, { units: [] });
  assert.ok(e.imei2 && e.color && e.storageGb && e.supplier && e.cost && e.supplierWarrantyUntil);
  const dup = I.validateUnit({ ...base, imei1: IMEI_C, imei2: IMEI_A }, { units: [{ id: 'DV-1', imei1: IMEI_A, imei2: '' }] });
  assert.match(dup.imei2, /DV-1/);
  assert.deepEqual(I.validateUnit(base, { units: [{ id: 'DV-1', imei1: IMEI_A }], ignoreId: 'DV-1' }), {});
  assert.deepEqual(I.validateUnit({ ...base, imei2: '' }, { units: [] }), {}, 'IMEI 2 optional');
  assert.equal(I.variantName('iPhone 16', 128), 'iPhone 16 128GB');
  assert.equal(I.variantName('iPhone 15 Pro 256GB', 256), 'iPhone 15 Pro 256GB');
  assert.equal(I.variantName('Galaxy S24 Ultra', 1024), 'Galaxy S24 Ultra 1TB');
});

test('sale validation', () => {
  const unit = { id: 'DV-1', status: 'in_stock' };
  const ok = { customerName: 'Maya', customerPhone: '70 123 456', priceMinor: 90000, date: '2026-12-07', warrantyUntil: '2027-12-07' };
  assert.deepEqual(I.validateSale(ok, unit), {});
  const e = I.validateSale({ customerName: '', customerPhone: '12', priceMinor: 0, date: '', warrantyUntil: '2026-01-01' }, { status: 'sold' });
  assert.ok(e.imei && e.customerName && e.customerPhone && e.price && e.date);
});

test('phone matching finds the same customer in different formats', () => {
  assert.equal(I.normPhone('+961 3 123 456'), I.normPhone('03 123456'));
  assert.equal(I.normPhone('00961-70-123456'), I.normPhone('70123456'));
  const list = [{ id: 'C1', name: 'Maya Nader', phone: '70 123 456' }, { id: 'C2', name: 'Rami', phone: '' }];
  assert.equal(I.findPerson(list, 'Someone', '+96170123456').id, 'C1');
  assert.equal(I.findPerson(list, 'rami', '').id, 'C2');
  assert.equal(I.findPerson(list, 'New', '71 000 000'), null);
});

test('customer and supplier summaries', () => {
  const units = [
    { id: 'DV-1', supplierId: 'S1', costMinor: 50000, supplierWarrantyUntil: I.addMonths(I.todayStr(), 6), sale: { customerId: 'C1', priceMinor: 60000, date: '2026-11-01' } },
    { id: 'DV-2', supplierId: 'S1', costMinor: 40000, supplierWarrantyUntil: '2020-01-01' }
  ];
  const repairs = [{ customerId: 'C1', status: 'delivered', chargeMinor: 2500, receivedDate: '2026-12-02' }];
  const c = I.customerSummary({ id: 'C1' }, units, repairs);
  assert.equal(c.bought.length, 1);
  assert.equal(c.spentMinor, 62500);
  assert.equal(c.lastActivity, '2026-12-02');
  const s = I.supplierSummary({ id: 'S1' }, units, [{ supplierId: 'S1', status: 'open' }]);
  assert.equal(s.spentMinor, 90000);
  assert.equal(s.underWarranty, 1);
  assert.equal(s.openClaims, 1);
});

test('supplier claims: blockers and exchange for a defective phone', () => {
  const today = '2026-12-07';
  const unit = { ...base, id: 'DV-1', status: 'sold', history: [] };
  assert.equal(I.claimBlocker(unit, today), null);
  assert.match(I.claimBlocker({ ...unit, supplierWarrantyUntil: '2026-01-01' }, today), /expired/);
  assert.match(I.claimBlocker({ ...unit, supplierWarrantyUntil: '' }, today), /No supplier warranty/);
  assert.match(I.claimBlocker({ ...unit, status: 'with_supplier' }, today), /with supplier/);

  const claim = { id: 'CL-1', status: 'open', unitPrevStatus: 'sold' };
  assert.throws(() => I.resolveClaim(claim, unit, 'exchanged', { replacement: { imei1: IMEI_A }, units: [unit], replacementId: 'DV-2' }), /Invalid replacement/);
  const r = I.resolveClaim(claim, unit, 'exchanged', { replacement: { imei1: IMEI_C }, units: [unit], replacementId: 'DV-2', date: today });
  assert.equal(r.unit.status, 'exchanged');
  assert.equal(r.replacement.status, 'sold', 'customer keeps the replacement');
  assert.equal(r.replacement.imei1, IMEI_C);
  assert.equal(r.replacement.imei2, '');
  assert.equal(r.claim.replacementUnitId, 'DV-2');
  assert.throws(() => I.resolveClaim(r.claim, unit, 'refunded', { refundMinor: 1 }), /already closed/);
});

test('supplier claims: refund, repair, reject', () => {
  const unit = { ...base, id: 'DV-1', status: 'with_supplier', history: [] };
  const claim = { id: 'CL-1', status: 'open', unitPrevStatus: 'in_stock' };
  assert.equal(I.resolveClaim(claim, unit, 'refunded', { refundMinor: 70000 }).unit.status, 'returned');
  assert.throws(() => I.resolveClaim(claim, unit, 'refunded', {}), /refunded amount/);
  assert.equal(I.resolveClaim(claim, unit, 'repaired').unit.status, 'in_stock');
  assert.throws(() => I.resolveClaim(claim, unit, 'rejected'), /reason/);
  assert.equal(I.resolveClaim(claim, unit, 'rejected', { note: 'Water damage' }).unit.status, 'in_stock');
});

test('repairs: validation, workflow and overdue', () => {
  const r = { productName: 'iPhone 13', issue: 'Broken screen', technician: 'Karim', costMinor: 4500, chargeMinor: 8000, receivedDate: '2026-12-05', handoverDate: '2026-12-08', status: 'received', history: [] };
  assert.deepEqual(I.validateRepair(r), {});
  const e = I.validateRepair({ productName: '', issue: '', technician: '', costMinor: -1, receivedDate: '', imei: '123' });
  assert.ok(e.productName && e.issue && e.technician && e.cost && e.receivedDate && e.imei);
  assert.match(I.validateRepair({ ...r, handoverDate: '2026-12-01' }).handoverDate, /before/);
  assert.throws(() => I.moveRepair(r, 'delivered'), /Cannot move/);
  const ready = I.moveRepair(I.moveRepair(r, 'repairing', { date: '2026-12-05' }), 'ready', { date: '2026-12-06' });
  const done = I.moveRepair(ready, 'delivered', { date: '2026-12-07' });
  assert.equal(done.handoverDate, '2026-12-07');
  assert.equal(done.history.length, 3);
  assert.throws(() => I.moveRepair(r, 'cancelled'), /reason/);
  assert.equal(I.repairOverdue(r, '2026-12-09'), true);
  assert.equal(I.repairOverdue(done, '2026-12-09'), false);
});

test('battery health: optional, 1–100, whole numbers; cycles 0–5000', () => {
  const I = require('../assets/js/inventory-domain.js');
  assert.equal(I.parseBattery(''), null);
  assert.equal(I.parseBattery('87%'), 87);
  assert.ok(Number.isNaN(I.parseBattery('8.5')));
  const base = { name: 'iPhone 13', purchaseDate: '2026-12-01', imei1: '356643362045285', storageGb: 128, color: 'Blue', supplierId: 'SUP-1', costMinor: 30000 };
  assert.equal(I.validateUnit({ ...base }).batteryHealth, undefined);
  assert.equal(I.validateUnit({ ...base, batteryHealth: 87, batteryCycles: 320 }).batteryHealth, undefined);
  assert.ok(I.validateUnit({ ...base, batteryHealth: 0 }).batteryHealth);
  assert.ok(I.validateUnit({ ...base, batteryHealth: 101 }).batteryHealth);
  assert.ok(I.validateUnit({ ...base, batteryHealth: NaN }).batteryHealth);
  assert.ok(I.validateUnit({ ...base, batteryCycles: -1 }).batteryCycles);
  assert.equal(I.batteryState(95).state, 'good');
  assert.equal(I.batteryState(84).state, 'fair');
  assert.equal(I.batteryState(79).state, 'low');
  assert.equal(I.batteryState(null), null);
});

test('customer history collects everything the customer bought, and only theirs', () => {
  const I = require('../assets/js/inventory-domain.js');
  const c = { id: 'CUS-1', name: 'Maya Nader', phone: '70 234 567' };
  const h = I.customerHistory(c, {
    units: [{ id: 'DV-1', name: 'iPhone 13', storageGb: 128, color: 'Blue', imei1: '1', status: 'sold', sale: { customerId: 'CUS-1', saleId: 'TS-9', date: '2026-11-01', priceMinor: 50000, method: 'Cash USD' } }],
    posSales: [
      { id: 'TS-9', customer: 'Maya Nader', items: 'iPhone 13', amount: 500, status: 'Completed', time: 'Today' }, // same as the phone sale: not twice
      { id: 'TS-10', customer: 'maya nader', items: 'AirPods Pro 2', amount: 229, status: 'Completed', at: '2026-12-01T10:00:00Z' },
      { id: 'TS-11', customer: 'Walk-in customer', items: 'Charger', amount: 29, status: 'Completed', at: '2026-12-01T10:00:00Z' }
    ],
    subs: [{ id: 'SB-1', service: 'Netflix', unit: 'months', quantity: 1, customerName: 'Someone', customerPhone: '70234567', priceMinor: 2500, startDate: '2026-12-02', status: 'active' }],
    sims: [{ id: 'SM-1', kind: 'validity', network: 'Alfa', number: '70 234 567', customerName: 'Walk-in', priceMinor: 1100, date: '2026-12-03', status: 'done' },
      { id: 'SM-2', kind: 'validity', network: 'Alfa', number: '03 000 000', customerName: 'Other', priceMinor: 1100, date: '2026-12-03', status: 'done' }],
    repairs: [{ id: 'RP-1', customerId: 'CUS-1', productName: 'iPhone 11', issue: 'Screen', chargeMinor: 4000, status: 'delivered', receivedDate: '2026-10-01' }],
    bills: [{ id: 'BL-1', company: 'EDL', customerName: 'Maya Nader', amountMinor: 1000, feeMinor: 100, currency: 'USD', date: '2026-12-04', status: 'paid' }],
    transfers: [{ id: 'TR-1', type: 'send', sender: { name: 'Maya Nader', phone: '' }, beneficiary: { name: 'X' }, amountMinor: 10000, currency: 'USD', createdAt: '2026-12-05T00:00:00Z', status: 'completed' }],
    fxTrades: [{ id: 'FX-1', customer: 'Walk-in customer', from: 'USD', to: 'LBP', inMinor: 100, at: '2026-12-05T00:00:00Z', status: 'completed' }]
  });
  assert.deepEqual(h.items.map((e) => e.id).sort(), ['BL-1', 'RP-1', 'SB-1', 'SM-1', 'TR-1', 'TS-10', 'TS-9'].sort());
  assert.equal(h.items[0].id, 'TR-1'); // newest first
  // spend = phone 500 + AirPods 229 + Netflix 25 + recharge 11 + repair 40 ; bills/transfers excluded
  assert.equal(h.spentMinor, 50000 + 22900 + 2500 + 1100 + 4000);
  assert.equal(h.count('store'), 1);
  assert.equal(I.legacyDay('Today, 10:42'), I.todayStr());
});
