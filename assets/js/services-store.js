/*
 * SIM recharge, subscriptions, bill payments and POS profit log (prototype state).
 * PROTOTYPE ONLY: localStorage, not authoritative. Money = integer minor units.
 */
const Svc = (() => {
  'use strict';
  const KEY = 'techstore_v3_svc';
  const V = TSSvc;
  const listeners = [];
  let s = null;
  const nowIso = () => new Date().toISOString();
  const dayAgo = (n) => V.addDays(V.todayStr(), -n);

  function seed() {
    const sims = [
      ['validity', 'Alfa', '03 123 456', 'Ahmad Khalil', 1, null, 0, 900, 1100, 1],
      ['credit', 'touch', '71 345 678', 'Rami Haddad', null, null, 1000, 1000, 1150, 2],
      ['validity', 'touch', '76 456 789', 'Lara Mansour', 12, null, 0, 9000, 10500, 5],
      ['validity', 'Alfa', '70 234 567', 'Maya Nader', 1, null, 0, 900, 1100, 27],
      ['sim', 'Alfa', '03 987 654', 'Walk-in', null, null, 0, 500, 1000, 3],
      ['credit', 'Alfa', '81 567 890', 'Omar Saleh', null, null, 500, 500, 600, 0],
      ['validity', 'touch', '03 678 901', 'Nour Fares', 2, null, 0, 1800, 2200, 40]
    ].map(([kind, network, number, customerName, months, days, creditMinor, costMinor, priceMinor, ago], i) => {
      const r = { id: 'SM-' + (701 + i), kind, network, number, customerName, months, days, creditMinor, costMinor, priceMinor, date: dayAgo(ago), method: 'Cash USD', status: 'done', notes: '', at: nowIso(), sample: true };
      r.validUntil = V.simValidUntil(r);
      return r;
    });
    const subs = [
      ['Netflix Premium', 'months', 1, 'Maya Nader', '70 234 567', 1800, 2500, 26, 'Family screen'],
      ['Shahid VIP', 'months', 3, 'Omar Saleh', '81 567 890', 1500, 2400, 10, ''],
      ['Spotify Family', 'months', 12, 'Rami Haddad', '71 345 678', 9000, 12000, 60, ''],
      ['ChatGPT Plus', 'months', 1, 'Lara Mansour', '76 456 789', 2000, 2500, 3, ''],
      ['PUBG UC', 'tokens', 660, 'Walk-in', '', 900, 1200, 1, 'Game ID 5123…'],
      ['PlayStation Plus', 'months', 12, 'Nour Fares', '03 678 901', 6000, 7500, 200, '']
    ].map(([service, unit, quantity, customerName, customerPhone, costMinor, priceMinor, ago, notes], i) => {
      const x = { id: 'SB-' + (801 + i), service, unit, quantity, customerName, customerPhone, costMinor, priceMinor, startDate: dayAgo(ago), endDate: '', method: 'Cash USD', status: 'active', notes, at: nowIso(), sample: true };
      x.endDate = V.subscriptionEnd(x);
      return x;
    });
    const bills = [
      ['internet', 'IDM', '0145-221', 'Maya Nader', 'USD', 4500, 100, 'paid', 2],
      ['electricity', 'EDL', '33-889120', 'Omar Saleh', 'LBP', 2685000, 89500, 'paid', 4],
      ['generator', 'Hamra Generator', 'Bldg 12 / 3rd', 'Ahmad Khalil', 'USD', 6000, 100, 'pending', 0],
      ['mobile', 'touch postpaid', '71 345 678', 'Rami Haddad', 'USD', 2200, 50, 'paid', 12]
    ].map(([type, company, account, customerName, currency, amountMinor, feeMinor, status, ago], i) => ({
      id: 'BL-' + (1401 + i), type, company, account, customerName, customerPhone: '', currency, amountMinor, feeMinor, date: dayAgo(ago), status,
      ref: status === 'paid' ? 'RCPT-' + (55120 + i) : '', closedDate: status === 'paid' ? dayAgo(ago) : '', method: 'Cash', notes: '', at: nowIso(), sample: true
    }));
    return { version: 1, sims, subs, bills, posSales: [], priceList: V.defaultPriceList(), plans: seedPlans(), seq: { sim: 707, sub: 806, bill: 1404 } };
  }

  function seedPlans() {
    return [
      ['Netflix Premium', 'months', 1, 1800, 2500, '#e50914'], ['Shahid VIP', 'months', 1, 500, 800, '#00b386'], ['Spotify Family', 'months', 1, 800, 1100, '#1db954'],
      ['ChatGPT Plus', 'months', 1, 2000, 2500, '#10a37f'], ['PUBG UC 660', 'tokens', 660, 900, 1200, '#f2a900'], ['PlayStation Plus 12 months', 'months', 12, 6000, 7500, '#0070d1']
    ].map(([name, unit, quantity, costMinor, priceMinor, color], i) => ({ id: 'PL-' + (1 + i), name, unit, quantity, costMinor, priceMinor, color, sample: true }));
  }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.version === 1) { s = d; let up = false; if (!s.priceList) { s.priceList = V.defaultPriceList(); up = true; } if (!s.plans) { s.plans = seedPlans(); up = true; } if (up) save(); return; } } catch (e) { console.warn('Could not restore services data', e); }
    s = seed(); save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { console.warn('Local save unavailable', e); }
    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }
  function fail(errors) { const e = new Error('Please fix the highlighted fields'); e.errors = errors; throw e; }
  const keys = new Set();
  function once(key) { if (!key) return; if (keys.has(key)) throw new Error('Already saved'); keys.add(key); }
  /** Cash in for a service sale (USD or LBP cash). */
  function cashIn(method, minor, currency, ref, memo) {
    if (!minor) return;
    if (method === 'Cash USD' && currency === 'USD') { Fin.postCash('USD', minor, ref, memo); Fin.save(); }
    else if (method === 'Cash LBP' && currency === 'LBP') { Fin.postCash('LBP', minor, ref, memo); Fin.save(); }
    else if (method === 'Cash LBP' && currency === 'USD') { const p = Fin.pair('USD-LBP'); const lbp = Math.round((minor / 100) * (p.rate / 1e6)); Fin.postCash('LBP', lbp, ref, memo + ' (paid in LBP)'); Fin.save(); }
    else if (method === 'Cash' ) { Fin.postCash(currency, minor, ref, memo); Fin.save(); }
  }
  const customerLink = (name, phone) => (String(name || '').trim() && String(name).trim() !== 'Walk-in' && typeof Inv !== 'undefined' ? Inv.ensureCustomer(name, phone).id : null);

  /* ---------- card price list ---------- */
  function setPriceList(pl) {
    const errors = V.validatePriceList(pl);
    if (Object.keys(errors).length) fail(errors);
    const changed = [];
    V.NETWORKS.forEach((n) => V.PRICE_ITEMS.forEach(([k]) => { const a = s.priceList[n][k], b = pl[n][k]; if (!a || a.costMinor !== b.costMinor || a.priceMinor !== b.priceMinor) changed.push(n + ' ' + k); }));
    s.priceList = JSON.parse(JSON.stringify(pl));
    s.priceLog = s.priceLog || [];
    if (changed.length) s.priceLog.unshift({ at: nowIso(), changed });
    s.priceLog = s.priceLog.slice(0, 50);
    save();
    return changed;
  }

  /* ---------- subscription plans (quick-sell tiles) ---------- */
  function savePlan(d) {
    const p = { name: String(d.name || '').trim(), unit: d.unit, quantity: d.quantity, costMinor: d.costMinor, priceMinor: d.priceMinor, color: /^#[0-9a-f]{6}$/i.test(d.color || '') ? d.color : '#6366f1' };
    const errors = V.validatePlan(p);
    if (Object.keys(errors).length) fail(errors);
    const dup = s.plans.find((x) => x.name.toLowerCase() === p.name.toLowerCase() && x.id !== d.id);
    if (dup) fail({ name: 'You already have a plan with this name' });
    if (d.id) { const x = s.plans.find((y) => y.id === d.id); if (!x) throw new Error('Plan not found'); Object.assign(x, p); delete x.sample; save(); return x; }
    s.seq.plan = (s.seq.plan || 100) + 1;
    const x = { id: 'PL-' + s.seq.plan, ...p };
    s.plans.push(x); save(); return x;
  }
  function removePlan(id) { s.plans = s.plans.filter((x) => x.id !== id); save(); }
  function movePlan(id, dir) {
    const i = s.plans.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= s.plans.length) return;
    [s.plans[i], s.plans[j]] = [s.plans[j], s.plans[i]]; save();
  }

  /* ---------- SIM ---------- */
  function addSim(d, key) {
    const errors = V.validateSim(d);
    if (Object.keys(errors).length) fail(errors);
    once(key);
    const r = { id: 'SM-' + (++s.seq.sim), kind: d.kind, network: d.network, number: String(d.number).trim(), customerName: String(d.customerName || '').trim() || 'Walk-in', customerId: customerLink(d.customerName, d.number),
      months: d.months || null, days: d.days || null, creditMinor: d.creditMinor || 0, costMinor: d.costMinor, priceMinor: d.priceMinor, date: d.date, method: d.method || 'Cash USD', payRef: String(d.payRef || '').trim(), status: 'done', notes: String(d.notes || '').trim(), at: nowIso() };
    r.validUntil = V.simValidUntil(r);
    s.sims.unshift(r);
    cashIn(r.method, r.priceMinor, 'USD', r.id, `${V.SIM_KINDS[r.kind].short} ${r.network} ${r.number}`);
    if (typeof Inv !== 'undefined') Inv.save();
    save();
    return r;
  }
  function cancelSim(id, note) {
    const r = s.sims.find((x) => x.id === id);
    if (!String(note || '').trim()) throw new Error('Add a reason');
    r.status = 'cancelled'; r.notes = (r.notes ? r.notes + ' · ' : '') + 'Cancelled: ' + note.trim();
    if (r.method === 'Cash USD') { Fin.postCash('USD', -r.priceMinor, id, 'Recharge cancelled — refund'); Fin.save(); }
    save();
  }

  /* ---------- subscriptions ---------- */
  function addSub(d, key) {
    const x0 = { ...d, endDate: d.unit === 'months' ? '' : d.endDate };
    const errors = V.validateSubscription(x0);
    if (Object.keys(errors).length) fail(errors);
    once(key);
    const x = { id: 'SB-' + (++s.seq.sub), service: d.service.trim(), unit: d.unit, quantity: d.quantity, account: String(d.account || '').trim(), customerName: String(d.customerName || '').trim() || 'Walk-in', customerPhone: String(d.customerPhone || '').trim(),
      customerId: customerLink(d.customerName, d.customerPhone), costMinor: d.costMinor, priceMinor: d.priceMinor, startDate: d.startDate, endDate: '', method: d.method || 'Cash USD', payRef: String(d.payRef || '').trim(), planId: d.planId || null, status: 'active', notes: String(d.notes || '').trim(), renewedFrom: d.renewedFrom || null, at: nowIso() };
    x.endDate = V.subscriptionEnd({ ...x, endDate: d.endDate });
    s.subs.unshift(x);
    cashIn(x.method, x.priceMinor, 'USD', x.id, `Subscription ${x.service}`);
    if (typeof Inv !== 'undefined') Inv.save();
    save();
    return x;
  }
  function cancelSub(id, note) {
    const x = s.subs.find((y) => y.id === id);
    if (!String(note || '').trim()) throw new Error('Add a reason');
    x.status = 'cancelled'; x.notes = (x.notes ? x.notes + ' · ' : '') + 'Cancelled: ' + note.trim();
    save();
  }

  /* ---------- bills ---------- */
  function addBill(d, key) {
    const errors = V.validateBill(d);
    if (Object.keys(errors).length) fail(errors);
    once(key);
    const b = { id: 'BL-' + (++s.seq.bill), type: d.type, company: d.company.trim(), account: d.account.trim(), customerName: String(d.customerName || '').trim(), customerPhone: String(d.customerPhone || '').trim(),
      customerId: customerLink(d.customerName, d.customerPhone), currency: d.currency, amountMinor: d.amountMinor, feeMinor: d.feeMinor, date: d.date, status: 'pending', ref: '', closedDate: '', method: d.method || 'Cash', notes: String(d.notes || '').trim(), at: nowIso() };
    s.bills.unshift(b);
    if (d.method === 'Cash') cashIn('Cash', b.amountMinor + b.feeMinor, b.currency, b.id, `Bill ${b.company} ${b.account} collected`);
    if (d.ref) Object.assign(b, V.moveBill(b, 'paid', { ref: d.ref, date: d.date }));
    if (typeof Inv !== 'undefined') Inv.save();
    save();
    return b;
  }
  function moveBill(id, to, opts) {
    const i = s.bills.findIndex((x) => x.id === id);
    const b = s.bills[i];
    const next = V.moveBill(b, to, opts);
    s.bills[i] = next;
    if (to === 'cancelled' && b.method === 'Cash') { Fin.postCash(b.currency, -(b.amountMinor + b.feeMinor), id, 'Bill cancelled — returned to customer'); Fin.save(); }
    save();
    return next;
  }

  /* ---------- POS profit log: wraps the legacy checkout so product profit is known ---------- */
  function logPosSale(id, revenueMinor, costMinor, items) {
    s.posSales.unshift({ id, date: V.todayStr(), at: nowIso(), revenueMinor, costMinor, profitMinor: revenueMinor - costMinor, items });
    save();
  }

  function reset() { s = seed(); keys.clear(); save(); }
  load();
  return { get state() { return s; }, onChange: (fn) => listeners.push(fn), save, setPriceList, savePlan, removePlan, movePlan, addSim, cancelSim, addSub, cancelSub, addBill, moveBill, logPosSale, reset };
})();

/* Hook legacy checkout: record cost/profit of the cart and an ISO date on the sale. */
(function hookCheckout() {
  const legacy = confirmCheckout;
  window.confirmCheckout = function () {
    if (!paymentDraft) return;
    const id = paymentDraft.id;
    const snapshot = cart.map((c) => ({ sku: c.sku, name: c.name, qty: c.qty, priceMinor: Math.round(c.price * 100), costMinor: Math.round((c.cost || 0) * 100) }));
    const revenueMinor = Math.round(paymentDraft.total * 100);
    legacy();
    const sale = sales.find((x) => x.id === id);
    if (!sale) return; // validation failed inside legacy checkout
    sale.at = new Date().toISOString();
    persist();
    Svc.logPosSale(id, revenueMinor, snapshot.reduce((a, c) => a + c.costMinor * c.qty, 0), snapshot);
  };
})();
