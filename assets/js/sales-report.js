/*
 * Sales check: everything sold in a day, a week (Monday–Sunday) or a month, from every module.
 *
 * One list of "sale lines" is built from the modules' own records, then summed for a period:
 * total, profit, count, per payment method, per feature and per day.
 * The numbers follow the same rules as the Overview (TSSvc.earnings), so both pages agree:
 *   - phones, store items, repairs, SIM/recharge, subscriptions: what the customer paid;
 *   - money transfers: your commission;  exchange: your spread;  bills: your fee.
 * Money that only passes through the shop (bill amounts, transferred amounts, exchanged amounts)
 * is not a sale. It is summed separately as "handled for others" so the drawer can be checked.
 * All amounts are integer USD cents (other currencies are converted with the given usd() function).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSReport = api;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const KINDS = ['phones', 'products', 'repairs', 'transfers', 'exchange', 'sim', 'subscriptions', 'bills'];
  /** Payment methods shown in the check, in this order. Anything else is grouped as "Other". */
  const METHODS = ['Cash USD', 'Cash LBP', 'Card', 'Whish Money', 'OMT', 'Bank transfer', 'Mixed'];
  /** Methods the shop must still confirm (money not in the drawer). */
  const TO_VERIFY = ['Card', 'Whish Money', 'OMT', 'Bank transfer'];

  const pad = (n) => String(n).padStart(2, '0');
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(new Date(s + 'T00:00:00').getTime());
  const toKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return toKey(d); };
  /** Local calendar day of an ISO time ('' if missing or invalid). */
  const dayOf = (iso) => { if (!iso) return ''; if (isDate(iso)) return iso; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : toKey(d); };

  /** Normalises a payment method name ('Cash' on old records means cash in US dollars). */
  function method(m, currency) {
    const s = String(m || '').trim();
    if (!s) return 'Not recorded';
    if (s === 'Cash') return currency === 'LBP' ? 'Cash LBP' : 'Cash USD';
    return s;
  }

  /**
   * The period that contains `anchor` (YYYY-MM-DD).
   * kind: 'day' | 'week' (Monday to Sunday) | 'month'. Returns { kind, from, to, days[] } (inclusive).
   */
  function period(kind, anchor) {
    if (!isDate(anchor)) throw new Error('Invalid date');
    let from, to;
    if (kind === 'day') { from = to = anchor; }
    else if (kind === 'week') { const wd = (parse(anchor).getDay() + 6) % 7; from = addDays(anchor, -wd); to = addDays(from, 6); }
    else if (kind === 'month') { const d = parse(anchor); from = toKey(new Date(d.getFullYear(), d.getMonth(), 1)); to = toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
    else throw new Error('Unknown period');
    const days = [];
    for (let k = from; k <= to; k = addDays(k, 1)) days.push(k);
    return { kind, from, to, days };
  }

  /** The period n steps before (n < 0) or after (n > 0) the given one. */
  function shift(p, n) {
    if (p.kind === 'day') return period('day', addDays(p.from, n));
    if (p.kind === 'week') return period('week', addDays(p.from, 7 * n));
    const d = parse(p.from);
    return period('month', toKey(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  }

  /**
   * Every sale line from the modules' records.
   * src = { units, posSales, legacySales, repairs, sims, subs, bills, transfers, fxTrades, usd(minor, currency) }
   * Line: { kind, id, ref, date, at, title, detail, customer, method, status, verify,
   *         revenueMinor, profitMinor (USD cents), passMinor (USD cents handled for others) }
   */
  function lines(src) {
    const usd = src.usd || ((m) => m);
    const out = [];
    const add = (l) => out.push({ ref: l.id, at: '', detail: '', customer: '', status: '', passMinor: 0, ...l, verify: TO_VERIFY.includes(l.method) });
    const legacy = new Map((src.legacySales || []).map((x) => [x.id, x]));

    (src.units || []).forEach((u) => {
      if (!u.sale || u.status === 'returned' || u.replacesId || !isDate(u.sale.date)) return;
      add({ kind: 'phones', id: u.sale.saleId || u.id, ref: u.id, date: u.sale.date, at: u.sale.at || '', title: u.name || u.productName || 'Phone',
        detail: u.imei1 ? 'IMEI ' + u.imei1 : '', customer: u.sale.customerName || '', method: method(u.sale.method),
        revenueMinor: u.sale.priceMinor, profitMinor: u.sale.priceMinor - (u.costMinor || 0) });
    });
    (src.posSales || []).forEach((s) => {
      const date = s.date || dayOf(s.at); if (!isDate(date)) return;
      const lg = legacy.get(s.id) || {};
      const st = String(lg.status || '');
      if (/refund/i.test(st)) return;
      add({ kind: 'products', id: s.id, date, at: s.at || '', title: (s.items || []).map((i) => (i.qty > 1 ? i.qty + '× ' : '') + i.name).join(', ') || lg.items || 'Store sale',
        detail: (s.items || []).reduce((a, i) => a + i.qty, 0) + ' item(s)', customer: lg.customer && !/^walk-?in/i.test(lg.customer) ? lg.customer : '',
        method: method(lg.method), status: st === 'Completed' ? '' : st, revenueMinor: s.revenueMinor, profitMinor: s.profitMinor });
    });
    (src.repairs || []).forEach((r) => {
      const date = r.deliveredDate || (r.status === 'delivered' ? r.handoverDate : '');
      if (r.status !== 'delivered' || !isDate(date)) return;
      add({ kind: 'repairs', id: r.id, date, title: 'Repair · ' + (r.productName || ''), detail: r.issue || '', customer: r.customerName || '',
        method: method(r.method), revenueMinor: r.chargeMinor || 0, profitMinor: (r.chargeMinor || 0) - (r.costMinor || 0) });
    });
    (src.sims || []).forEach((r) => {
      if (r.status === 'cancelled' || !isDate(r.date)) return;
      const what = r.kind === 'validity' ? 'Line recharge' : r.kind === 'credit' ? '$ credit' : 'New SIM / line';
      add({ kind: 'sim', id: r.id, date: r.date, at: dayOf(r.at) === r.date ? r.at : '', title: what + ' · ' + (r.network || ''), detail: r.number || '',
        customer: r.customerName || '', method: method(r.method), revenueMinor: r.priceMinor, profitMinor: r.priceMinor - (r.costMinor || 0) });
    });
    (src.subs || []).forEach((x) => {
      if (x.status === 'cancelled' || !isDate(x.startDate)) return;
      add({ kind: 'subscriptions', id: x.id, date: x.startDate, at: dayOf(x.at) === x.startDate ? x.at : '', title: x.service || 'Subscription',
        detail: x.unit === 'months' ? x.quantity + ' month(s)' : x.quantity + ' token(s)', customer: x.customerName || '', method: method(x.method),
        revenueMinor: x.priceMinor, profitMinor: x.priceMinor - (x.costMinor || 0) });
    });
    (src.bills || []).forEach((b) => {
      const date = b.closedDate || b.date;
      if (b.status !== 'paid' || !isDate(date)) return;
      const fee = usd(b.feeMinor || 0, b.currency);
      add({ kind: 'bills', id: b.id, date, title: 'Bill · ' + (b.company || ''), detail: b.account || '', customer: b.customerName || '',
        method: method(b.method, b.currency), revenueMinor: fee, profitMinor: fee, passMinor: usd(b.amountMinor || 0, b.currency) });
    });
    (src.transfers || []).forEach((t) => {
      if (t.status !== 'completed' || !t.completedAt) return;
      const date = dayOf(t.completedAt); if (!date) return;
      const who = t.type === 'send' ? t.sender : t.beneficiary;
      add({ kind: 'transfers', id: t.id, date, at: t.completedAt, title: (t.type === 'send' ? 'Money sent' : 'Money paid out') + (t.providerName ? ' · ' + t.providerName : ''),
        detail: fmtPlain(t.amountMinor, t.currency), customer: (who && who.name) || '', method: 'Cash USD',
        revenueMinor: t.commissionUsdMinor || 0, profitMinor: t.commissionUsdMinor || 0, passMinor: t.volumeUsdMinor || 0 });
    });
    (src.fxTrades || []).forEach((t) => {
      if (t.status !== 'completed') return;
      const date = dayOf(t.at); if (!date) return;
      add({ kind: 'exchange', id: t.id, date, at: t.at, title: 'Exchange ' + t.from + ' → ' + t.to, detail: fmtPlain(t.inMinor, t.from),
        customer: t.customer && !/^walk-?in/i.test(t.customer) ? t.customer : '', method: 'Cash ' + (t.from === 'LBP' ? 'LBP' : 'USD'),
        revenueMinor: t.profitUsdMinor || 0, profitMinor: t.profitUsdMinor || 0, passMinor: t.volumeUsdMinor || 0 });
    });
    return out.sort((a, b) => (b.date + (b.at || '')).localeCompare(a.date + (a.at || '')));
  }

  /** Plain amount for detail text ("$45.00", "LBP 900,000"). */
  function fmtPlain(minor, cur) {
    const n = Number(minor) || 0;
    if (cur === 'LBP') return 'LBP ' + n.toLocaleString('en-US');
    return (cur === 'USD' ? '$' : (cur || '') + ' ') + (n / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /** Lines inside the period, optionally filtered by kind and method. */
  function within(all, p, f = {}) {
    return all.filter((l) => l.date >= p.from && l.date <= p.to && (!f.kind || l.kind === f.kind) && (!f.method || l.method === f.method));
  }

  /** Totals for a period: total, per kind, per method, per day. Sum of the parts always equals the total. */
  function summarize(all, p) {
    const ls = within(all, p);
    const z = () => ({ revenueMinor: 0, profitMinor: 0, count: 0 });
    const addTo = (o, l) => { o.revenueMinor += l.revenueMinor; o.profitMinor += l.profitMinor; o.count += 1; };
    const total = z(), byKind = Object.fromEntries(KINDS.map((k) => [k, z()])), byMethod = {}, byDay = Object.fromEntries(p.days.map((d) => [d, z()]));
    let passMinor = 0;
    const verify = z();
    ls.forEach((l) => {
      addTo(total, l); addTo(byKind[l.kind] || (byKind[l.kind] = z()), l);
      addTo(byMethod[l.method] || (byMethod[l.method] = z()), l);
      if (byDay[l.date]) addTo(byDay[l.date], l);
      if (l.verify) addTo(verify, l);
      passMinor += l.passMinor;
    });
    const methods = [...METHODS.filter((m) => byMethod[m]), ...Object.keys(byMethod).filter((m) => !METHODS.includes(m)).sort()]
      .map((m) => ({ method: m, ...byMethod[m], verify: TO_VERIFY.includes(m) }));
    const best = p.days.reduce((b, d) => (byDay[d].revenueMinor > (b ? byDay[b].revenueMinor : 0) ? d : b), '');
    return { period: p, lines: ls, total, byKind, methods, byDay, verify, passMinor, bestDay: best,
      avgMinor: total.count ? Math.round(total.revenueMinor / total.count) : 0 };
  }

  /** CSV of the lines (amounts in dollars with 2 decimals). Cells are quoted; formula-like text is neutralised. */
  function toCsv(ls, labels = {}) {
    const q = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && !/^-?\d/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const d = (m) => (m / 100).toFixed(2);
    const head = ['Date', 'Time', 'Type', 'Reference', 'What', 'Details', 'Customer', 'Payment', 'Status', 'Sale (USD)', 'Profit (USD)'];
    const rows = ls.map((l) => [l.date, l.at && dayOf(l.at) === l.date ? new Date(l.at).toTimeString().slice(0, 5) : '', labels[l.kind] || l.kind, l.id, l.title, l.detail, l.customer, l.method, l.status || (l.verify ? 'To verify' : ''), d(l.revenueMinor), d(l.profitMinor)]);
    return [head, ...rows].map((r) => r.map(q).join(',')).join('\n');
  }

  /**
   * Drawer check: counted cash against what the records say should be in the drawer.
   * expected / counted = { USD, LBP } in minor units; a currency left empty (null) is not checked.
   * diff > 0: more cash than expected (over), diff < 0: missing (short).
   */
  function drawerCheck(expected, counted) {
    const out = {};
    ['USD', 'LBP'].forEach((k) => {
      const c = counted[k];
      if (c == null || c === '') return;
      if (!Number.isInteger(c) || c < 0) throw new Error('Invalid counted amount');
      out[k] = { expected: expected[k] || 0, counted: c, diff: c - (expected[k] || 0) };
    });
    return out;
  }

  return { drawerCheck, KINDS, METHODS, TO_VERIFY, period, shift, lines, within, summarize, toCsv, method, dayOf };
}));
