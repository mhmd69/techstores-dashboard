/*
 * SIM recharge & credit transfer, subscriptions, bill payments, and earnings-by-feature.
 * Pure functions (UMD): browser global TSSvc, CommonJS for node --test.
 * Money = integer minor units. Dates = 'YYYY-MM-DD'.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSSvc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s + 'T00:00:00').getTime());
  const todayStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5);
  function addMonths(dateStr, months) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const t = new Date(y, m - 1 + months, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return todayStr(new Date(t.getFullYear(), t.getMonth(), Math.min(d, last)));
  }
  function addDays(dateStr, days) { const t = new Date(dateStr + 'T00:00:00'); t.setDate(t.getDate() + days); return todayStr(t); }
  const digits = (v) => String(v == null ? '' : v).replace(/\D/g, '');
  const isMoney = (v) => Number.isInteger(v) && v >= 0;

  /** active / expiring (≤ soonDays) / expired / none for an end date. */
  function expiryStatus(end, today = todayStr(), soonDays = 7) {
    if (!isDate(end)) return { state: 'none', daysLeft: null };
    const left = daysBetween(today, end);
    if (left < 0) return { state: 'expired', daysLeft: left };
    return { state: left <= soonDays ? 'expiring' : 'active', daysLeft: left };
  }

  /* ---------- SIM recharge / credit transfer / SIM sale ---------- */
  const NETWORKS = ['Alfa', 'touch'];
  const SIM_KINDS = {
    validity: { label: 'Line recharge (validity)', short: 'Recharge' },
    credit: { label: 'Send $ credit to a number', short: '$ credit' },
    sim: { label: 'New SIM / line sale', short: 'SIM sale' }
  };
  /** Duration presets: months, or { days } for short packs. */
  const DURATIONS = [[1, '1 month'], [2, '2 months'], [3, '3 months'], [6, '6 months'], [12, '1 year']];

  function validateSim(r) {
    const e = {};
    if (!SIM_KINDS[r.kind]) e.kind = 'Choose the operation';
    if (!NETWORKS.includes(r.network)) e.network = 'Choose the network';
    const n = digits(r.number);
    if (n.length < 7 || n.length > 12) e.number = 'Enter the phone number (7–8 digits)';
    if (r.kind === 'validity' && !(Number.isInteger(r.months) && r.months > 0) && !(Number.isInteger(r.days) && r.days > 0)) e.months = 'Choose how long';
    if (r.kind === 'credit' && !(Number.isInteger(r.creditMinor) && r.creditMinor > 0)) e.credit = 'Enter the $ credit sent';
    if (!isMoney(r.costMinor)) e.cost = 'Enter your cost';
    if (!(Number.isInteger(r.priceMinor) && r.priceMinor > 0)) e.price = 'Enter the selling price';
    if (!isDate(r.date)) e.date = 'Enter the date';
    return e;
  }
  /* ---------- Card price list (your cost + selling price per network) ----------
     Keys: m1, m2, m3, m6, m12 (line recharge by months), sim (new SIM / line), credit (fee added on top of $ credit sent). */
  const PRICE_ITEMS = [...DURATIONS.map(([m, l]) => ['m' + m, l]), ['sim', 'New SIM / line'], ['credit', '$ credit fee (per transfer)']];
  /** Starting values only — every shop edits these to its own prices. */
  function defaultPriceList() {
    const base = { m1: [900, 1100], m2: [1800, 2200], m3: [2700, 3200], m6: [5400, 6300], m12: [9000, 10500], sim: [400, 600], credit: [0, 100] };
    const out = {};
    NETWORKS.forEach((n) => { out[n] = {}; Object.entries(base).forEach(([k, [c, p]]) => { out[n][k] = { costMinor: c, priceMinor: p }; }); });
    return out;
  }
  /** Errors keyed "Alfa.m1.price"; empty object when valid. Selling below cost is allowed (shown as a warning in the UI). */
  function validatePriceList(pl) {
    const e = {};
    NETWORKS.forEach((n) => PRICE_ITEMS.forEach(([k]) => {
      const it = (pl && pl[n] && pl[n][k]) || {};
      if (!isMoney(it.costMinor)) e[`${n}.${k}.cost`] = 'Enter a cost (0 or more)';
      if (!isMoney(it.priceMinor)) e[`${n}.${k}.price`] = 'Enter a price (0 or more)';
    }));
    return e;
  }
  /** Cost and price to pre-fill for an operation, or null if the list has none. */
  function priceFor(pl, network, kind, months, creditMinor) {
    const net = pl && pl[network];
    if (!net) return null;
    if (kind === 'validity') { const it = net['m' + months]; return it ? { costMinor: it.costMinor, priceMinor: it.priceMinor } : null; }
    if (kind === 'sim') return net.sim ? { costMinor: net.sim.costMinor, priceMinor: net.sim.priceMinor } : null;
    if (kind === 'credit') {
      if (!net.credit || !(Number.isInteger(creditMinor) && creditMinor > 0)) return null;
      return { costMinor: creditMinor + net.credit.costMinor, priceMinor: creditMinor + net.credit.priceMinor };
    }
    return null;
  }

  /** Validity end date for a line recharge (or null). */
  function simValidUntil(r) {
    if (r.kind !== 'validity' || !isDate(r.date)) return null;
    if (Number.isInteger(r.days) && r.days > 0) return addDays(r.date, r.days);
    return addMonths(r.date, r.months);
  }

  /* ---------- subscriptions ---------- */
  const SUB_UNITS = { months: 'Months', tokens: 'Tokens / credits' };
  /* Payment methods for services. Whish Money / OMT are wallet transfers: never cash in the drawer. */
  const PAYMENT_METHODS = ['Cash USD', 'Cash LBP', 'Card', 'Whish Money', 'OMT'];
  const WALLETS = ['Whish Money', 'OMT'];
  const isCashMethod = (m) => m === 'Cash USD' || m === 'Cash LBP' || m === 'Cash';
  /* Saved subscription plans (quick-sell tiles). */
  function validatePlan(p) {
    const e = {};
    if (!String(p.name || '').trim()) e.name = 'Give the plan a name';
    if (!SUB_UNITS[p.unit]) e.unit = 'Months or tokens?';
    if (!(Number.isInteger(p.quantity) && p.quantity > 0)) e.quantity = p.unit === 'tokens' ? 'How many tokens?' : 'How many months?';
    if (!isMoney(p.costMinor)) e.cost = 'What do you buy it for?';
    if (!(Number.isInteger(p.priceMinor) && p.priceMinor > 0)) e.price = 'What do you sell it for?';
    return e;
  }
  function validateSubscription(x) {
    const e = {};
    if (!String(x.service || '').trim()) e.service = 'Subscription name is required';
    if (!SUB_UNITS[x.unit]) e.unit = 'Months or tokens?';
    if (!(Number.isInteger(x.quantity) && x.quantity > 0)) e.quantity = x.unit === 'tokens' ? 'How many tokens?' : 'How many months?';
    if (!isMoney(x.costMinor)) e.cost = 'What did you buy it for?';
    if (!(Number.isInteger(x.priceMinor) && x.priceMinor > 0)) e.price = 'What are you selling it for?';
    if (!isDate(x.startDate)) e.startDate = 'Enter the start date';
    if (x.endDate && !isDate(x.endDate)) e.endDate = 'Use a valid date';
    if (isDate(x.endDate) && isDate(x.startDate) && x.endDate < x.startDate) e.endDate = 'End cannot be before the start';
    return e;
  }
  /** Months: start + N months. Tokens: optional end date as given. */
  const subscriptionEnd = (x) => (x.unit === 'months' && isDate(x.startDate) ? addMonths(x.startDate, x.quantity) : (x.endDate || ''));

  /* ---------- bill payments ---------- */
  /** Usual company for each bill type (pre-filled, can be changed). */
  const BILL_COMPANY = { electricity: 'EDL', internet: 'IDM', water: 'Water establishment', phone: 'Ogero', mobile: 'Alfa postpaid' };
  const BILL_TYPES = { electricity: 'Electricity (EDL)', generator: 'Generator', internet: 'Internet', water: 'Water', phone: 'Landline / phone', mobile: 'Mobile postpaid', other: 'Other' };
  const BILL_STATUS = { pending: { label: 'Pending', tone: 'pending' }, paid: { label: 'Paid', tone: 'ok' }, cancelled: { label: 'Cancelled', tone: 'bad' } };
  function validateBill(b) {
    const e = {};
    if (!BILL_TYPES[b.type]) e.type = 'Choose the bill type';
    if (!String(b.company || '').trim()) e.company = 'Company / provider is required';
    if (!String(b.account || '').trim()) e.account = 'Subscriber / account number is required';
    if (!['USD', 'LBP'].includes(b.currency)) e.currency = 'Choose the currency';
    if (!(Number.isInteger(b.amountMinor) && b.amountMinor > 0)) e.amount = 'Enter the bill amount';
    if (!isMoney(b.feeMinor)) e.fee = 'Enter your fee (0 if none)';
    if (!isDate(b.date)) e.date = 'Enter the date';
    return e;
  }
  /** pending → paid (needs provider receipt ref) | cancelled (needs reason). */
  function moveBill(b, to, opts = {}) {
    if (b.status !== 'pending') throw new Error('Only pending bills can change');
    if (to === 'paid' && !String(opts.ref || '').trim()) throw new Error('Enter the provider receipt / reference');
    if (to === 'cancelled' && !String(opts.note || '').trim()) throw new Error('Add a reason');
    if (!['paid', 'cancelled'].includes(to)) throw new Error('Unknown status');
    return { ...b, status: to, ref: to === 'paid' ? opts.ref.trim() : b.ref, note: opts.note || b.note || '', closedDate: opts.date || todayStr() };
  }

  /* ---------- earnings by feature ---------- */
  const FEATURES = [
    ['phones', 'Phone sales', 'phone', 'products'],
    ['products', 'Products (POS)', 'box', 'sales'],
    ['repairs', 'Repairs', 'wrench', 'repairs'],
    ['transfers', 'Money transfers', 'transfer', 'transfers'],
    ['exchange', 'Currency exchange', 'coins', 'exchange'],
    ['sim', 'SIM & recharge', 'phone', 'sim'],
    ['subscriptions', 'Subscriptions', 'repeat', 'subscriptions'],
    ['bills', 'Bill payments', 'file', 'bills']
  ];
  /**
   * Earnings (USD cents) per feature for a month 'YYYY-MM' or a day 'YYYY-MM-DD'.
   * d = { units, posSales, repairs, transferProfit, fxProfit, sims, subs, bills, usd(minor, cur) }
   * Each returns { revenue, profit, count }.
   */
  function earnings(d, key) {
    const inM = (date) => String(date || '').startsWith(key); // key = 'YYYY-MM' or 'YYYY-MM-DD'
    const z = () => ({ revenue: 0, profit: 0, count: 0 });
    const out = Object.fromEntries(FEATURES.map(([id]) => [id, z()]));
    (d.units || []).forEach((u) => { if (u.sale && inM(u.sale.date) && !['returned'].includes(u.status) && !u.replacesId) { out.phones.revenue += u.sale.priceMinor; out.phones.profit += u.sale.priceMinor - u.costMinor; out.phones.count++; } });
    (d.posSales || []).forEach((s) => { if (inM(s.date)) { out.products.revenue += s.revenueMinor; out.products.profit += s.profitMinor; out.products.count++; } });
    (d.repairs || []).forEach((r) => { if (r.status === 'delivered' && inM(r.deliveredDate || r.handoverDate)) { out.repairs.revenue += r.chargeMinor || 0; out.repairs.profit += (r.chargeMinor || 0) - r.costMinor; out.repairs.count++; } });
    if (d.transferProfit) { out.transfers.profit = d.transferProfit.profit; out.transfers.revenue = d.transferProfit.profit; out.transfers.count = d.transferProfit.count; }
    if (d.fxProfit) { out.exchange.profit = d.fxProfit.profit; out.exchange.revenue = d.fxProfit.profit; out.exchange.count = d.fxProfit.count; }
    (d.sims || []).forEach((r) => { if (r.status !== 'cancelled' && inM(r.date)) { out.sim.revenue += r.priceMinor; out.sim.profit += r.priceMinor - r.costMinor; out.sim.count++; } });
    (d.subs || []).forEach((x) => { if (x.status !== 'cancelled' && inM(x.startDate)) { out.subscriptions.revenue += x.priceMinor; out.subscriptions.profit += x.priceMinor - x.costMinor; out.subscriptions.count++; } });
    (d.bills || []).forEach((b) => {
      if (b.status !== 'paid' || !inM(b.closedDate || b.date)) return;
      const fee = d.usd ? d.usd(b.feeMinor, b.currency) : b.feeMinor;
      out.bills.revenue += fee; out.bills.profit += fee; out.bills.count++;
    });
    const total = Object.values(out).reduce((a, x) => ({ revenue: a.revenue + x.revenue, profit: a.profit + x.profit, count: a.count + x.count }), z());
    return { key, by: out, total };
  }

  return {
    isDate, todayStr, addMonths, addDays, daysBetween, expiryStatus,
    NETWORKS, SIM_KINDS, DURATIONS, validateSim, simValidUntil, PRICE_ITEMS, defaultPriceList, validatePriceList, priceFor,
    SUB_UNITS, validateSubscription, subscriptionEnd, PAYMENT_METHODS, WALLETS, isCashMethod, validatePlan,
    BILL_TYPES, BILL_COMPANY, BILL_STATUS, validateBill, moveBill,
    FEATURES, earnings
  };
});
