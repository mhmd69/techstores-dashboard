/*
 * Device inventory domain: IMEI-tracked phones, warranties, customers,
 * suppliers, supplier warranty claims (defect exchange) and repairs.
 * Pure functions — no DOM, no storage. Dates the operator types are
 * 'YYYY-MM-DD' strings; money is integer USD cents.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSInv = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- IMEI ---------- */
  const cleanImei = (v) => String(v == null ? '' : v).replace(/[\s-]/g, '');

  function luhnOk(digits) {
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      let d = digits.charCodeAt(digits.length - 1 - i) - 48;
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  }

  /** Returns an error message, or null when the IMEI is valid (15 digits + Luhn check digit). */
  function imeiError(v) {
    const s = cleanImei(v);
    if (!s) return 'IMEI is required';
    if (!/^\d+$/.test(s)) return 'IMEI must contain digits only';
    if (s.length !== 15) return `IMEI must be 15 digits (you entered ${s.length})`;
    if (!luhnOk(s)) return 'IMEI check digit is wrong — please re-check the number';
    return null;
  }

  /** Append a Luhn check digit to 14 digits (used for sample data and tests). */
  function withCheckDigit(fourteen) {
    for (let d = 0; d <= 9; d++) if (luhnOk(fourteen + d)) return fourteen + d;
    throw new Error('unreachable');
  }

  const formatImei = (s) => { const c = cleanImei(s); return c.length === 15 ? `${c.slice(0, 2)} ${c.slice(2, 8)} ${c.slice(8, 14)} ${c.slice(14)}` : c; };

  /* ---------- dates & warranty ---------- */
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s + 'T00:00:00').getTime());
  const todayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  /** Add months to a YYYY-MM-DD date, clamping to the month's last day. */
  function addMonths(dateStr, months) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const last = new Date(y, m - 1 + months + 1, 0).getDate();
    return todayStr(new Date(y, m - 1 + months, Math.min(d, last)));
  }
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);

  /** { state: 'none' | 'active' | 'expiring' | 'expired', daysLeft } — expiring = 30 days or less. */
  function warrantyStatus(until, today = todayStr()) {
    if (!isDate(until)) return { state: 'none', daysLeft: null };
    const left = daysBetween(today, until);
    if (left < 0) return { state: 'expired', daysLeft: left };
    return { state: left <= 30 ? 'expiring' : 'active', daysLeft: left };
  }

  /* ---------- devices ---------- */
  const UNIT_STATUS = {
    in_stock:      { label: 'In stock',          tone: 'ok' },
    sold:          { label: 'Sold',              tone: 'info' },
    with_supplier: { label: 'With supplier',     tone: 'warn' },
    returned:      { label: 'Returned / refunded', tone: 'muted' },
    exchanged:     { label: 'Exchanged',         tone: 'purple' }
  };
  const COLORS = ['Black', 'White', 'Silver', 'Gold', 'Blue', 'Natural Titanium', 'Black Titanium', 'Purple', 'Green', 'Red', 'Pink', 'Graphite'];
  const STORAGE = [64, 128, 256, 512, 1024];

  /** Catalog product name for a device variant: "iPhone 16" + 128 → "iPhone 16 128GB". */
  function variantName(name, gb) {
    const n = String(name || '').trim();
    if (!gb || /\d+\s*(GB|TB)\b/i.test(n)) return n;
    return `${n} ${gb >= 1024 ? gb / 1024 + 'TB' : gb + 'GB'}`;
  }

  /**
   * Validate a device purchase. ctx.units = existing units (for IMEI uniqueness),
   * ctx.ignoreId = unit being edited.
   */
  function validateUnit(u, ctx = {}) {
    const e = {};
    if (!String(u.name || '').trim()) e.name = 'Phone name is required';
    if (!isDate(u.purchaseDate)) e.purchaseDate = 'Enter the purchase date';
    const i1 = cleanImei(u.imei1), i2 = cleanImei(u.imei2);
    const err1 = imeiError(i1);
    if (err1) e.imei1 = err1;
    if (i2) {
      const err2 = imeiError(i2);
      if (err2) e.imei2 = err2;
      else if (i2 === i1) e.imei2 = 'IMEI 2 must differ from IMEI 1';
    }
    const others = (ctx.units || []).filter((x) => x.id !== ctx.ignoreId);
    const taken = (imei) => others.find((x) => x.imei1 === imei || x.imei2 === imei);
    if (!e.imei1 && taken(i1)) e.imei1 = `Already registered on ${taken(i1).id}`;
    if (i2 && !e.imei2 && taken(i2)) e.imei2 = `Already registered on ${taken(i2).id}`;
    if (!Number.isInteger(u.storageGb) || u.storageGb <= 0) e.storageGb = 'Choose the storage size';
    if (!String(u.color || '').trim()) e.color = 'Enter the color';
    if (!u.supplierId && !String(u.supplierName || '').trim()) e.supplier = 'Who did you buy it from?';
    if (!Number.isInteger(u.costMinor) || u.costMinor < 0) e.cost = 'Enter the purchase cost';
    if (u.priceMinor != null && (!Number.isInteger(u.priceMinor) || u.priceMinor < 0)) e.price = 'Price cannot be negative';
    if (u.supplierWarrantyUntil && !isDate(u.supplierWarrantyUntil)) e.supplierWarrantyUntil = 'Use a valid date';
    if (isDate(u.supplierWarrantyUntil) && isDate(u.purchaseDate) && u.supplierWarrantyUntil < u.purchaseDate) e.supplierWarrantyUntil = 'Warranty cannot end before the purchase date';
    if (u.batteryHealth != null && (!Number.isInteger(u.batteryHealth) || u.batteryHealth < 1 || u.batteryHealth > 100)) e.batteryHealth = 'Battery health is a number from 1 to 100';
    if (u.batteryCycles != null && (!Number.isInteger(u.batteryCycles) || u.batteryCycles < 0 || u.batteryCycles > 5000)) e.batteryCycles = 'Cycle count is a whole number (0–5000)';
    return e;
  }

  /** Battery health (maximum capacity %, as shown in the phone's battery settings). 80% is the usual "service" threshold. */
  function batteryState(h) {
    if (h == null || h === '' || Number.isNaN(Number(h))) return null;
    const n = Number(h);
    if (n >= 90) return { state: 'good', label: 'Good' };
    if (n >= 80) return { state: 'fair', label: 'Fair' };
    return { state: 'low', label: 'Replace soon' };
  }
  /** Parse a form value: '' → null, '87' or '87%' → 87, anything else → NaN (rejected by validateUnit). */
  function parseBattery(v) {
    const t = String(v == null ? '' : v).replace('%', '').trim();
    if (!t) return null;
    return /^\d+$/.test(t) ? Number(t) : NaN;
  }

  function validateSale(s, unit) {
    const e = {};
    if (!unit) e.imei = 'Select a phone by IMEI';
    else if (unit.status !== 'in_stock') e.imei = `This phone is ${UNIT_STATUS[unit.status].label.toLowerCase()}`;
    if (!String(s.customerName || '').trim()) e.customerName = 'Customer name is required';
    const phone = normPhone(s.customerPhone);
    if (!phone) e.customerPhone = 'Customer phone is required';
    else if (phone.length < 6) e.customerPhone = 'Phone number looks too short';
    if (!Number.isInteger(s.priceMinor) || s.priceMinor <= 0) e.price = 'Enter the selling price';
    if (!isDate(s.date)) e.date = 'Enter the sale date';
    if (s.warrantyUntil && !isDate(s.warrantyUntil)) e.warrantyUntil = 'Use a valid date';
    if (isDate(s.warrantyUntil) && isDate(s.date) && s.warrantyUntil < s.date) e.warrantyUntil = 'Warranty cannot end before the sale date';
    return e;
  }

  /* ---------- people ---------- */
  /** Digits only, without the Lebanese country code or leading zeros: "+961 3 123 456" and "03 123456" both → "3123456". */
  const normPhone = (v) => String(v == null ? '' : v).replace(/\D/g, '').replace(/^(00)?961/, '').replace(/^0+/, '');
  /** Find an existing person by phone (preferred) or exact name. */
  function findPerson(list, name, phone) {
    const p = normPhone(phone);
    if (p) { const byPhone = list.find((c) => normPhone(c.phone) === p); if (byPhone) return byPhone; }
    const n = String(name || '').trim().toLowerCase();
    return n ? list.find((c) => c.name.trim().toLowerCase() === n && (!p || !normPhone(c.phone))) || null : null;
  }

  /** Everything a customer has done with the store. */
  function customerSummary(customer, units, repairs) {
    const bought = units.filter((u) => u.sale && u.sale.customerId === customer.id);
    const fixes = repairs.filter((r) => r.customerId === customer.id);
    const spent = bought.reduce((a, u) => a + u.sale.priceMinor, 0) + fixes.filter((r) => r.status === 'delivered').reduce((a, r) => a + (r.chargeMinor || 0), 0);
    const dates = [...bought.map((u) => u.sale.date), ...fixes.map((r) => r.receivedDate)].sort();
    return { bought, repairs: fixes, spentMinor: spent, lastActivity: dates[dates.length - 1] || null };
  }

  /**
   * Everything a customer did with the shop, newest first.
   * A record belongs to the customer when it is linked by id, or (for records without a link)
   * when the phone number matches (7+ digits) or the full name matches exactly. "Walk-in" never matches.
   * spend = money the customer paid the shop for goods/services (phones, store items, subscriptions,
   * line recharges, repairs). Bills, transfers and exchange are pass-through money: listed, not counted as spend.
   */
  function customerHistory(c, src = {}) {
    const nm = String(c.name || '').trim().toLowerCase(), ph = normPhone(c.phone);
    const isWalkIn = (n) => !String(n || '').trim() || /^walk-?in/i.test(String(n).trim());
    const mine = (id, name, phone) => {
      if (id) return id === c.id;
      if (ph.length >= 7 && normPhone(phone) === ph) return true;
      return !!nm && !isWalkIn(name) && String(name).trim().toLowerCase() === nm;
    };
    const day = (x) => String(x || '').slice(0, 10);
    const out = [];
    const add = (e) => out.push({ currency: 'USD', spend: false, status: '', ...e });
    (src.units || []).filter((u) => u.sale && u.sale.customerId === c.id).forEach((u) =>
      add({ kind: 'phone', id: u.sale.saleId || u.id, ref: u.id, date: u.sale.date, title: u.name, detail: [u.storageGb ? (u.storageGb >= 1024 ? u.storageGb / 1024 + ' TB' : u.storageGb + ' GB') : '', u.color, 'IMEI ' + u.imei1].filter(Boolean).join(' · '), amountMinor: u.sale.priceMinor, method: u.sale.method, spend: true, status: u.status === 'sold' ? '' : u.status }));
    const phoneSaleIds = new Set((src.units || []).filter((u) => u.sale).map((u) => u.sale.saleId));
    (src.posSales || []).filter((x) => !phoneSaleIds.has(x.id) && mine(null, x.customer, x.customerPhone)).forEach((x) =>
      add({ kind: 'store', id: x.id, date: day(x.at) || legacyDay(x.time), title: x.items || 'Store sale', detail: x.quantity ? x.quantity + ' item' + (x.quantity > 1 ? 's' : '') : '', amountMinor: Math.round(Number(x.amount || 0) * 100), currency: x.currency || 'USD', method: x.method, spend: !/refund/i.test(x.status || ''), status: x.status === 'Completed' ? '' : x.status || '' }));
    (src.subs || []).filter((x) => mine(x.customerId, x.customerName, x.customerPhone)).forEach((x) =>
      add({ kind: 'subscription', id: x.id, date: x.startDate, title: x.service, detail: x.unit === 'months' ? (x.quantity === 12 ? '1 year' : x.quantity + (x.quantity > 1 ? ' months' : ' month')) : x.quantity + ' tokens', until: x.endDate || '', amountMinor: x.priceMinor, method: x.method, spend: x.status !== 'cancelled', status: x.status === 'cancelled' ? 'cancelled' : '' }));
    (src.sims || []).filter((x) => mine(x.customerId, x.customerName, x.customerId ? '' : x.number)).forEach((x) =>
      add({ kind: 'line', id: x.id, date: x.date, title: (x.kind === 'validity' ? 'Line recharge' : x.kind === 'credit' ? '$ credit' : 'New line') + ' · ' + x.network, detail: x.number, until: x.kind === 'validity' ? x.validUntil || '' : '', amountMinor: x.priceMinor, method: x.method, spend: x.status !== 'cancelled', status: x.status === 'cancelled' ? 'cancelled' : '' }));
    (src.repairs || []).filter((r) => r.customerId === c.id).forEach((r) =>
      add({ kind: 'repair', id: r.id, date: r.receivedDate, title: 'Repair · ' + r.productName, detail: r.issue, amountMinor: r.chargeMinor || 0, spend: r.status === 'delivered', status: r.status === 'delivered' ? '' : r.status }));
    (src.bills || []).filter((b) => mine(b.customerId, b.customerName, b.customerPhone)).forEach((b) =>
      add({ kind: 'bill', id: b.id, date: b.date, title: 'Bill · ' + b.company, detail: b.account || '', amountMinor: b.amountMinor + (b.feeMinor || 0), currency: b.currency, status: b.status === 'paid' ? '' : b.status }));
    (src.transfers || []).forEach((t) => {
      const who = t.type === 'send' ? t.sender : t.beneficiary;
      if (!who || !mine(null, who.name, who.phone)) return;
      add({ kind: 'transfer', id: t.id, date: day(t.createdAt), title: (t.type === 'send' ? 'Sent money' : 'Received money') + (t.providerName ? ' · ' + t.providerName : ''), detail: (t.type === 'send' ? 'to ' + (t.beneficiary || {}).name : 'from ' + (t.sender || {}).name) || '', amountMinor: t.amountMinor, currency: t.currency, status: t.status === 'completed' ? '' : t.status });
    });
    (src.fxTrades || []).filter((t) => mine(null, t.customer, null)).forEach((t) =>
      add({ kind: 'exchange', id: t.id, date: day(t.at), title: `Exchange ${t.from} → ${t.to}`, detail: '', amountMinor: t.inMinor, currency: t.from, status: t.status === 'completed' ? '' : t.status }));
    out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id).localeCompare(String(a.id)));
    const spentMinor = out.filter((e) => e.spend && e.currency === 'USD').reduce((a, e) => a + e.amountMinor, 0);
    const count = (k) => out.filter((e) => e.kind === k).length;
    return { items: out, spentMinor, visits: new Set(out.map((e) => e.date).filter(Boolean)).size, lastDate: (out.find((e) => e.date) || {}).date || null, count };
  }
  /** Old POS records store a display time ("Today, 10:42", or a locale date string). */
  function legacyDay(t) {
    const s = String(t || ''), today = todayStr();
    if (/^today/i.test(s)) return today;
    if (/^yesterday/i.test(s)) return addDays(today, -1);
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }

  function supplierSummary(supplier, units, claims) {
    const bought = units.filter((u) => u.supplierId === supplier.id);
    const today = todayStr();
    return {
      bought,
      claims: claims.filter((c) => c.supplierId === supplier.id),
      spentMinor: bought.reduce((a, u) => a + u.costMinor, 0),
      underWarranty: bought.filter((u) => ['active', 'expiring'].includes(warrantyStatus(u.supplierWarrantyUntil, today).state)).length,
      openClaims: claims.filter((c) => c.supplierId === supplier.id && c.status === 'open').length
    };
  }

  /* ---------- supplier warranty claims (defects) ---------- */
  const CLAIM_TYPES = { exchange: 'Exchange for a new unit', refund: 'Refund', repair: 'Repair by supplier' };
  const CLAIM_RESOLUTIONS = {
    exchanged: 'Exchanged — replacement received',
    refunded: 'Refunded by supplier',
    repaired: 'Repaired by supplier',
    rejected: 'Rejected by supplier'
  };

  /** Can this unit be sent back to its supplier? Returns a reason or null. */
  function claimBlocker(unit, today = todayStr()) {
    if (!['in_stock', 'sold'].includes(unit.status)) return `Phone is ${UNIT_STATUS[unit.status].label.toLowerCase()}`;
    if (!unit.supplierId) return 'No supplier recorded for this phone';
    const w = warrantyStatus(unit.supplierWarrantyUntil, today);
    if (w.state === 'none') return 'No supplier warranty recorded';
    if (w.state === 'expired') return `Supplier warranty expired ${-w.daysLeft} days ago`;
    return null;
  }

  /**
   * Resolve an open claim. Returns { claim, unit, replacement? } (new objects).
   * - exchanged: original → 'exchanged'; replacement unit with new IMEI(s) takes its place
   *   (back in stock, or sold to the same customer if the original was sold).
   * - refunded: original → 'returned'.
   * - repaired / rejected: original goes back to its previous status.
   */
  function resolveClaim(claim, unit, resolution, opts = {}) {
    if (claim.status !== 'open') throw new Error('Claim is already closed');
    if (!CLAIM_RESOLUTIONS[resolution]) throw new Error('Unknown resolution');
    const date = opts.date || todayStr();
    const note = String(opts.note || '').trim();
    const closed = { ...claim, status: resolution, resolvedDate: date, resolutionNote: note };
    let replacement = null;
    let next;
    if (resolution === 'exchanged') {
      const r = opts.replacement || {};
      const errs = validateUnit({ ...unit, ...r, imei1: r.imei1, imei2: r.imei2, supplierWarrantyUntil: r.supplierWarrantyUntil || unit.supplierWarrantyUntil, purchaseDate: unit.purchaseDate }, { units: opts.units || [], ignoreId: null });
      const imeiErrs = {};
      ['imei1', 'imei2', 'supplierWarrantyUntil'].forEach((k) => { if (errs[k]) imeiErrs[k] = errs[k]; });
      if (Object.keys(imeiErrs).length) { const err = new Error('Invalid replacement'); err.errors = imeiErrs; throw err; }
      replacement = {
        ...unit,
        id: opts.replacementId,
        imei1: cleanImei(r.imei1), imei2: cleanImei(r.imei2),
        supplierWarrantyUntil: r.supplierWarrantyUntil || unit.supplierWarrantyUntil,
        replacesId: unit.id, sample: false,
        status: claim.unitPrevStatus === 'sold' ? 'sold' : 'in_stock',
        history: [{ date, event: `Replacement for ${unit.id} (claim ${claim.id})` }]
      };
      closed.replacementUnitId = replacement.id;
      next = { ...unit, status: 'exchanged', replacedById: replacement.id };
    } else if (resolution === 'refunded') {
      const amt = opts.refundMinor;
      if (!Number.isInteger(amt) || amt < 0) throw new Error('Enter the refunded amount');
      closed.refundMinor = amt;
      next = { ...unit, status: 'returned' };
    } else {
      if (resolution === 'rejected' && !note) throw new Error('Add the supplier\'s reason for rejecting');
      next = { ...unit, status: claim.unitPrevStatus };
    }
    next.history = (unit.history || []).concat([{ date, event: `Supplier claim ${claim.id}: ${CLAIM_RESOLUTIONS[resolution]}${note ? ' — ' + note : ''}` }]);
    return { claim: closed, unit: next, replacement };
  }

  /* ---------- repairs ---------- */
  const REPAIR_STATUS = {
    received:  { label: 'Received',         tone: 'info' },
    repairing: { label: 'Repairing',        tone: 'pending' },
    ready:     { label: 'Ready for pickup', tone: 'ok' },
    delivered: { label: 'Handed over',      tone: 'muted' },
    cancelled: { label: 'Cancelled',        tone: 'bad' }
  };
  const REPAIR_FLOW = { received: ['repairing', 'cancelled'], repairing: ['ready', 'cancelled'], ready: ['delivered', 'repairing'], delivered: [], cancelled: [] };
  const REPAIR_ACTIONS = { repairing: 'Start repair', ready: 'Mark ready', delivered: 'Hand over to customer', cancelled: 'Cancel repair' };

  function validateRepair(r) {
    const e = {};
    if (!String(r.productName || '').trim()) e.productName = 'What device is being repaired?';
    if (r.imei && imeiError(r.imei)) e.imei = imeiError(r.imei);
    if (!String(r.issue || '').trim()) e.issue = 'Describe the issue';
    if (!String(r.technician || '').trim()) e.technician = 'Who is going to repair it?';
    if (!Number.isInteger(r.costMinor) || r.costMinor < 0) e.cost = 'Enter the repair cost (0 if none)';
    if (r.chargeMinor != null && (!Number.isInteger(r.chargeMinor) || r.chargeMinor < 0)) e.charge = 'Charge cannot be negative';
    if (!isDate(r.receivedDate)) e.receivedDate = 'Enter the date received';
    if (r.handoverDate && !isDate(r.handoverDate)) e.handoverDate = 'Use a valid date';
    if (isDate(r.handoverDate) && isDate(r.receivedDate) && r.handoverDate < r.receivedDate) e.handoverDate = 'Handover cannot be before the date received';
    return e;
  }

  function moveRepair(r, to, opts = {}) {
    if (!(REPAIR_FLOW[r.status] || []).includes(to)) throw new Error(`Cannot move from ${REPAIR_STATUS[r.status].label} to ${REPAIR_STATUS[to].label}`);
    const date = opts.date || todayStr();
    const next = { ...r, status: to, history: (r.history || []).concat([{ date, event: REPAIR_STATUS[to].label + (opts.note ? ' — ' + opts.note : '') }]) };
    if (to === 'delivered') {
      if (!isDate(date) || date < r.receivedDate) throw new Error('Handover date cannot be before the date received');
      next.handoverDate = date;
      next.deliveredDate = date;
    }
    if (to === 'cancelled' && !String(opts.note || '').trim()) throw new Error('Add a reason for cancelling');
    return next;
  }

  /** Overdue = not handed over and the expected handover date has passed. */
  const repairOverdue = (r, today = todayStr()) => ['received', 'repairing', 'ready'].includes(r.status) && isDate(r.handoverDate) && r.handoverDate < today;

  return {
    cleanImei, luhnOk, imeiError, withCheckDigit, formatImei,
    isDate, todayStr, addMonths, daysBetween, warrantyStatus,
    UNIT_STATUS, COLORS, STORAGE, variantName, validateUnit, batteryState, parseBattery, validateSale,
    normPhone, findPerson, customerSummary, customerHistory, legacyDay, supplierSummary,
    CLAIM_TYPES, CLAIM_RESOLUTIONS, claimBlocker, resolveClaim,
    REPAIR_STATUS, REPAIR_FLOW, REPAIR_ACTIONS, validateRepair, moveRepair, repairOverdue
  };
});
