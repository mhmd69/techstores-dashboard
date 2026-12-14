/*
 * Payments & sales check (v6.8).
 * Everything sold today, this week or this month, from every module, and how it was paid.
 * Pure logic lives in sales-report.js (TSReport); this file only reads the stores and draws the page.
 * The older receipt ledger (store checkout receipts, refunds) stays at the bottom of the page.
 */
const PAY = (() => {
  'use strict';
  const R = TSReport, V = TSSvc, T = TSTransfers;
  const COLORS = { phones: '#6366f1', products: '#0ea5e9', repairs: '#f59e0b', transfers: '#10b981', exchange: '#8b5cf6', sim: '#ec4899', subscriptions: '#14b8a6', bills: '#64748b' };
  const KIND = Object.fromEntries(V.FEATURES.map(([id, label, ic]) => [id, { label, ic }]));
  const M_ICON = { 'Cash USD': 'dollar', 'Cash LBP': 'coins', Card: 'wallet', 'Whish Money': 'send', OMT: 'send', 'Bank transfer': 'transfer', Mixed: 'swap', 'Not recorded': 'info' };
  const COUNT_KEY = 'techstore_cash_counts';
  const ui = { kind: 'day', anchor: V.todayStr(), type: '', method: '', q: '', limit: 40 };
  const PAGE = 40;

  /** Every sale line from the stores (recomputed on each draw, so it is always current). */
  function all() {
    return R.lines({
      units: Inv.state.units, posSales: Svc.state.posSales, legacySales: typeof sales !== 'undefined' ? sales : [],
      repairs: Inv.state.repairs, sims: Svc.state.sims, subs: Svc.state.subs, bills: Svc.state.bills,
      transfers: Fin.state.transfers.map((t) => ({ ...t, providerName: T.provider(t.providerId).name })),
      fxTrades: Fin.state.fxTrades, usd: (m, c) => Fin.usd(m, c)
    });
  }

  const today = () => V.todayStr();
  const isCurrent = (p) => p.from <= today() && today() <= p.to;
  const dShort = (k, o) => new Date(k + 'T00:00:00').toLocaleDateString(LOC(), o);
  function label(p) {
    if (p.kind === 'day') return dShort(p.from, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (p.kind === 'week') return `${dShort(p.from, { day: 'numeric', month: 'short' })} – ${dShort(p.to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    return fmt.month(p.from.slice(0, 7));
  }
  function nowName(p) {
    if (p.kind === 'day') { if (p.from === today()) return 'Today'; if (p.from === V.addDays(today(), -1)) return 'Yesterday'; return ''; }
    if (isCurrent(p)) return p.kind === 'week' ? 'This week' : 'This month';
    const prev = R.shift(R.period(p.kind, today()), -1);
    if (prev.from === p.from) return p.kind === 'week' ? 'Last week' : 'Last month';
    return '';
  }
  const vsText = (k) => ({ day: 'vs the day before', week: 'vs the week before', month: 'vs the month before' }[k]);
  const lineDate = (l, p) => (p.kind === 'day' ? (l.at && R.dayOf(l.at) === l.date ? fmt.time(l.at) : '—') : dShort(l.date, { weekday: 'short', day: 'numeric', month: 'short' }));
  const openFn = (l) => ({
    phones: `DEV.open('${l.ref}')`, products: "go('sales')", repairs: `REP.open('${l.ref}')`, sim: "go('sim')", subscriptions: "go('subscriptions')",
    bills: "go('bills')", transfers: `TRX.open('${l.ref}')`, exchange: "go('exchange','history')"
  }[l.kind] || '');

  /* ---------- page ---------- */
  function page() {
    const lines = all();
    const p = R.period(ui.kind, ui.anchor), s = R.summarize(lines, p), prev = R.summarize(lines, R.shift(p, -1));
    const cur = isCurrent(p), nn = nowName(p);
    const margin = s.total.revenueMinor ? Math.round((s.total.profitMinor / s.total.revenueMinor) * 100) : 0;
    const maxM = Math.max(1, ...s.methods.map((m) => m.revenueMinor));
    const kinds = R.KINDS.map((k) => ({ k, ...s.byKind[k] })).filter((x) => x.count).sort((a, b) => b.revenueMinor - a.revenueMinor);
    const maxK = Math.max(1, ...kinds.map((x) => x.revenueMinor));
    const lastCount = counts()[0];

    return `<div class="pagehead"><div><div class="eyebrow">${esc(Brand.name().toUpperCase())} / MONEY</div><h1>Payments &amp; sales check</h1><div class="sub">Everything you sold — by day, week or month — and how the customers paid.</div></div>
      <div class="actions"><button class="btn" onclick="PAY.print()">${icon('printer')}Print</button><button class="btn" onclick="PAY.exportCsv()">${icon('download')}Export CSV</button></div></div>

      <div class="card rpbar">
        <div class="seg" id="rpKind">${[['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([k, l]) => `<button type="button" data-k="${k}" class="${ui.kind === k ? 'active' : ''}" onclick="PAY.setKind('${k}')">${l}</button>`).join('')}</div>
        <div class="rpnav">
          <button class="iconbtn" onclick="PAY.move(-1)" aria-label="Previous">${icon('chevleft')}</button>
          <div class="rplabel"><b id="rpLabel">${esc(label(p))}</b>${nn ? `<small>${nn}</small>` : ''}</div>
          <button class="iconbtn" onclick="PAY.move(1)" ${cur ? 'disabled' : ''} aria-label="Next">${icon('chevright')}</button>
        </div>
        <div class="rpjump">${cur ? '' : `<button class="btn sm" onclick="PAY.goToday()">${icon('calendar')}Back to ${ui.kind === 'day' ? 'today' : ui.kind === 'week' ? 'this week' : 'this month'}</button>`}
          <input type="date" id="rpDate" value="${ui.anchor}" max="${today()}" onchange="PAY.jump(this.value)" aria-label="Pick a date"></div>
      </div>

      <div class="grid kpis">
        <div class="card kpi"><div class="kpihead">Sales<span class="kicon">${icon('dollar')}</span></div><div class="value sensitive" id="rpTotal">${fmt.usd(s.total.revenueMinor)}</div>${trendChip(s.total.revenueMinor, prev.total.revenueMinor, vsText(p.kind))}</div>
        <div class="card kpi"><div class="kpihead">Profit<span class="kicon ok">${icon('trending')}</span></div><div class="value sensitive" id="rpProfit">${fmt.usd(s.total.profitMinor)}</div><div class="sub">${s.total.revenueMinor ? `Margin ${margin}%` : 'No sales yet'}</div></div>
        <div class="card kpi"><div class="kpihead">Operations<span class="kicon purple">${icon('receipt')}</span></div><div class="value" id="rpCount">${s.total.count}</div><div class="sub">${s.total.count ? `Average <b class="sensitive">${fmt.usd(s.avgMinor)}</b>` : '—'}</div></div>
        ${s.verify.count
          ? `<div class="card kpi clickable" onclick="PAY.filterVerify()" tabindex="0" role="button"><div class="kpihead">To confirm<span class="kicon warn">${icon('alert')}</span></div><div class="value sensitive">${fmt.usd(s.verify.revenueMinor)}</div><div class="sub">${s.verify.count} paid by card or wallet · check with the provider</div></div>`
          : p.kind === 'day'
            ? `<div class="card kpi clickable" onclick="PAY.countForm()" tabindex="0" role="button"><div class="kpihead">Cash count<span class="kicon">${icon('wallet')}</span></div><div class="value" style="font-size:19px">${lastCount && lastCount.date === p.from ? diffText(lastCount) : 'Not counted'}</div><div class="sub">${lastCount && lastCount.date === p.from ? 'Counted ' + fmt.time(lastCount.at) : 'Count the drawer at closing'}</div></div>`
            : `<div class="card kpi"><div class="kpihead">Best day<span class="kicon ok">${icon('calendar')}</span></div><div class="value" style="font-size:19px">${s.bestDay ? dShort(s.bestDay, { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</div><div class="sub sensitive">${s.bestDay ? fmt.usd(s.byDay[s.bestDay].revenueMinor) : 'No sales yet'}</div></div>`}
      </div>

      ${p.kind !== 'day' ? chart(p, s) : ''}

      <div class="grid two rpgrid">
        <div class="card panel" id="rpMethods"><div class="paneltitle"><h3>${icon('wallet')}How customers paid</h3><small>${s.methods.length} method${s.methods.length === 1 ? '' : 's'}</small></div>
          ${s.methods.length ? s.methods.map((m) => `<button class="rprow ${ui.method === m.method ? 'on' : ''}" onclick="PAY.setMethod('${esc(m.method)}')" data-method="${esc(m.method)}">
            <span class="kicon ${m.verify ? 'warn' : ''}">${icon(M_ICON[m.method] || 'wallet')}</span>
            <div class="rpn"><b>${esc(m.method)}</b><small>${m.count} sale${m.count === 1 ? '' : 's'}${m.verify ? ' · to confirm' : ''}</small></div>
            <div class="rpb"><span style="width:${Math.max(3, (m.revenueMinor / maxM) * 100)}%"></span></div>
            <b class="rpv sensitive">${fmt.usd(m.revenueMinor)}</b></button>`).join('') : `<div class="empty">${icon('wallet')}<b>No payments</b>Nothing was sold in this period.</div>`}
          <div class="rpnote">${icon('info')}<span>Money handled for others (bill amounts, money transfers, exchange) is <b class="sensitive">${fmt.usd(s.passMinor)}</b>. It goes through the drawer but is not your sale — only your fee, commission or spread is counted above.</span></div>
          ${p.kind === 'day' && p.from === today() ? `<button class="btn" style="margin-top:10px;width:100%" onclick="PAY.countForm()">${icon('wallet')}Count the cash drawer</button>` : ''}
        </div>
        <div class="card panel" id="rpKinds"><div class="paneltitle"><h3>${icon('chart')}What you sold</h3><small>Sales · profit</small></div>
          ${kinds.length ? kinds.map((x) => `<button class="rprow ${ui.type === x.k ? 'on' : ''}" onclick="PAY.setType('${x.k}')" data-kind="${x.k}" style="--rc:${COLORS[x.k]}">
            <span class="ei" style="background:${COLORS[x.k]}1f;color:${COLORS[x.k]}">${icon(KIND[x.k].ic)}</span>
            <div class="rpn"><b>${KIND[x.k].label}</b><small>${x.count} · profit <span class="sensitive">${fmt.usd(x.profitMinor)}</span></small></div>
            <div class="rpb"><span style="width:${Math.max(3, (x.revenueMinor / maxK) * 100)}%;background:${COLORS[x.k]}"></span></div>
            <b class="rpv sensitive">${fmt.usd(x.revenueMinor)}</b></button>`).join('') : `<div class="empty">${icon('box')}<b>Nothing sold</b>Sales from every part of the shop show here.</div>`}
        </div>
      </div>

      <div class="card panel" id="rpList"><div class="paneltitle"><h3>${icon('receipt')}Everything sold</h3><small id="rpShown"></small></div>
        <div class="filterbar rpfilters">
          <input id="rpSearch" placeholder="Search item, customer, number or reference…" value="${esc(ui.q)}" oninput="PAY.search(this.value)">
          <select id="rpType" onchange="PAY.setType(this.value, true)"><option value="">All types</option>${R.KINDS.map((k) => `<option value="${k}" ${ui.type === k ? 'selected' : ''}>${KIND[k].label}</option>`).join('')}</select>
          <select id="rpMethod" onchange="PAY.setMethod(this.value, true)"><option value="">All payments</option>${[...new Set([...R.METHODS, ...s.methods.map((m) => m.method)])].map((m) => `<option ${ui.method === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}<option value="__verify" ${ui.method === '__verify' ? 'selected' : ''}>To confirm (card / wallet)</option></select>
          ${ui.type || ui.method || ui.q ? `<button class="btn sm ghost" onclick="PAY.clear()">${icon('x')}Clear</button>` : ''}
        </div>
        <div id="rpRows">${rows(s.lines, p)}</div>
      </div>

      ${receipts()}`;
  }

  function chart(p, s) {
    const max = Math.max(1, ...p.days.map((d) => s.byDay[d].revenueMinor));
    const short = p.kind === 'week' ? { weekday: 'short' } : { day: 'numeric' };
    return `<div class="card panel rpchart"><div class="paneltitle"><h3>${icon('chart')}Day by day</h3><small>Tap a day to see what was sold</small></div>
      <div class="chart ${p.kind === 'month' ? 'dense' : ''}" style="height:150px">${p.days.map((d) => {
        const x = s.byDay[d], fut = d > today();
        const dn = Number(d.slice(8));
        return `<button class="barcol ${d === today() ? 'today' : ''} ${dn === 1 || dn % 5 === 0 ? 'lbl' : ''}" ${fut ? 'disabled' : ''} onclick="PAY.openDay('${d}')" title="${dShort(d, { weekday: 'short', day: 'numeric', month: 'short' })} · ${fmt.usd(x.revenueMinor)} · ${x.count}"><div class="bars"><div class="bar alt" style="height:${(Math.max(0, x.profitMinor) / max) * 100}%"></div><div class="bar" style="height:${(x.revenueMinor / max) * 100}%"></div></div><div class="barlabel">${dShort(d, short)}</div></button>`;
      }).join('')}</div>
      <div class="legend"><span><i class="dot"></i>Sales</span><span><i class="dot alt"></i>Profit</span></div></div>`;
  }

  function filtered(ls) {
    const q = ui.q.trim().toLowerCase();
    return ls.filter((l) => (!ui.type || l.kind === ui.type)
      && (!ui.method || (ui.method === '__verify' ? l.verify : l.method === ui.method))
      && (!q || [l.id, l.title, l.detail, l.customer, l.method].join(' ').toLowerCase().includes(q)));
  }
  function rows(ls, p) {
    const list = filtered(ls);
    setTimeout(() => { const el = $('#rpShown'); if (el) el.textContent = list.length === ls.length ? `${ls.length} operation${ls.length === 1 ? '' : 's'}` : `${list.length} of ${ls.length}`; });
    if (!list.length) return `<div class="empty">${icon('search')}<b>${ls.length ? 'No match' : 'Nothing sold in this period'}</b>${ls.length ? 'Try another search or clear the filters.' : 'Sales, recharges, repairs, transfers and more show here as soon as they are recorded.'}</div>`;
    const sum = list.reduce((a, l) => ({ r: a.r + l.revenueMinor, p: a.p + l.profitMinor }), { r: 0, p: 0 });
    const shown = list.slice(0, ui.limit), more = list.length - shown.length;
    return `<div class="tablewrap"><table class="table rptable"><thead><tr><th>${p.kind === 'day' ? 'Time' : 'Date'}</th><th>What</th><th class="hidecol-sm">Customer</th><th>Payment</th><th class="r">Sale</th><th class="r hidecol-sm">Profit</th></tr></thead><tbody>
      ${shown.map((l) => `<tr class="clickrow" onclick="${openFn(l)}" data-id="${esc(l.id)}">
        <td class="nowrap muted">${lineDate(l, p)}</td>
        <td><div class="cellmain"><span class="rpdot" style="background:${COLORS[l.kind]}"></span>${esc(l.title)}</div><div class="cellsub">${esc([KIND[l.kind].label, l.detail, l.id].filter(Boolean).join(' · '))}</div><div class="cellsub showcol-sm">${esc(l.customer)}</div></td>
        <td class="hidecol-sm">${esc(l.customer) || '<span class="muted">—</span>'}</td>
        <td><span class="badge ${l.verify ? 'warn' : ''}">${esc(l.method)}</span>${l.status ? `<div class="cellsub">${esc(l.status)}</div>` : ''}</td>
        <td class="r nowrap"><b class="sensitive">${fmt.usd(l.revenueMinor)}</b><div class="cellsub showcol-sm sensitive">+${fmt.usd(l.profitMinor)}</div></td>
        <td class="r nowrap hidecol-sm sensitive ${l.profitMinor < 0 ? 'neg' : ''}">${fmt.usd(l.profitMinor)}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2"><b>Total</b> · ${list.length}</td><td class="hidecol-sm"></td><td></td><td class="r"><b class="sensitive">${fmt.usd(sum.r)}</b></td><td class="r hidecol-sm"><b class="sensitive">${fmt.usd(sum.p)}</b></td></tr></tfoot></table></div>
      ${more > 0 ? `<button class="btn rpmore" id="rpMore" onclick="PAY.more()">${icon('chevdown')}Show ${Math.min(PAGE, more)} more · ${more} left</button>` : ''}`;
  }

  /** The older receipt ledger (store checkout receipts with USD/LBP paid, refunds). */
  function receipts() {
    return `<div class="card panel" id="rpReceipts" style="margin-top:16px"><div class="paneltitle"><h3>${icon('receipt')}Store checkout receipts</h3><button class="btn sm" onclick="exportPayments()">${icon('download')}Export</button></div>
      <div class="helper" style="margin-bottom:10px">Receipts from the Point of Sale checkout and phone sales: USD and LBP received, rate, refunds. Card and wallet payments stay "Pending verification" until you confirm them with the provider.</div>
      <div class="filterbar"><input id="paymentSearch" placeholder="Search receipt, customer or sale…" oninput="filterPayments()"><select id="paymentFilter" onchange="filterPayments()"><option value="all">All methods</option><option>Cash USD</option><option>Cash LBP</option><option>Card</option><option>Whish Money</option><option>OMT</option><option>Bank transfer</option><option>Mixed</option></select><select id="paymentStatus" onchange="filterPayments()"><option value="all">All statuses</option><option>Completed</option><option>Pending sync</option><option>Pending verification</option><option>Refunded</option></select></div>
      <div id="paymentTable">${paymentTable()}</div></div>`;
  }

  /* ---------- actions ---------- */
  const redraw = () => { ui.limit = PAGE; render.keepScroll = true; render(); };
  function more() { ui.limit += PAGE; const p = R.period(ui.kind, ui.anchor); $('#rpRows').innerHTML = rows(R.within(all(), p), p); }
  function setKind(k) { ui.kind = k; if (ui.anchor > today()) ui.anchor = today(); redraw(); }
  function move(n) { const p = R.shift(R.period(ui.kind, ui.anchor), n); if (p.from > today()) return; ui.anchor = isCurrent(p) ? today() : p.from; redraw(); }
  function goToday() { ui.anchor = today(); redraw(); }
  function jump(v) { if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > today()) return; ui.anchor = v; redraw(); }
  function openDay(d) { if (d > today()) return; ui.kind = 'day'; ui.anchor = d; redraw(); }
  function setType(k, fromSelect) { ui.type = fromSelect ? k : (ui.type === k ? '' : k); redraw(); }
  function setMethod(m, fromSelect) { ui.method = fromSelect ? m : (ui.method === m ? '' : m); redraw(); }
  function filterVerify() { ui.method = '__verify'; ui.type = ''; redraw(); $('#rpList').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function clear() { ui.type = ''; ui.method = ''; ui.q = ''; redraw(); }
  function search(v) {
    ui.q = v; ui.limit = PAGE;
    const p = R.period(ui.kind, ui.anchor);
    $('#rpRows').innerHTML = rows(R.within(all(), p), p);
  }

  function exportCsv() {
    const p = R.period(ui.kind, ui.anchor);
    const ls = filtered(R.within(all(), p));
    const labels = Object.fromEntries(R.KINDS.map((k) => [k, KIND[k].label]));
    const csv = R.toCsv(ls, labels);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${Brand.name().replace(/[^\w-]+/g, '-').toLowerCase()}-sales-${p.from}${p.to !== p.from ? '_' + p.to : ''}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`Exported ${ls.length} operation${ls.length === 1 ? '' : 's'}`, 'ok');
  }

  /** Printable summary (a "Z report") for the shown period. */
  function print() {
    const p = R.period(ui.kind, ui.anchor), s = R.summarize(all(), p);
    const rl = (a, b, cls = '') => `<div class="rl ${cls}"><span>${a}</span><span>${b}</span></div>`;
    openModal('Sales check', `<div class="receipt printarea rpz">${Brand.receiptHead()}
      <div class="c"><b>${p.kind === 'day' ? 'DAY' : p.kind === 'week' ? 'WEEK' : 'MONTH'} REPORT</b><br>${esc(label(p))}</div><hr>
      ${rl('Sales', fmt.usd(s.total.revenueMinor), 'big')}${rl('Profit', fmt.usd(s.total.profitMinor))}${rl('Operations', s.total.count)}<hr>
      <div class="c muted">PAID BY</div>${s.methods.map((m) => rl(esc(m.method) + ' (' + m.count + ')', fmt.usd(m.revenueMinor))).join('') || rl('—', fmt.usd(0))}
      ${s.verify.count ? rl('To confirm (card / wallet)', fmt.usd(s.verify.revenueMinor)) : ''}<hr>
      <div class="c muted">SOLD</div>${R.KINDS.filter((k) => s.byKind[k].count).map((k) => rl(KIND[k].label + ' (' + s.byKind[k].count + ')', fmt.usd(s.byKind[k].revenueMinor))).join('') || rl('—', fmt.usd(0))}<hr>
      ${rl('Handled for others', fmt.usd(s.passMinor))}
      <div class="c muted" style="margin-top:8px">Printed ${fmt.dateTime(new Date().toISOString())}</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  /* ---------- cash count (end of day) ---------- */
  function counts() { try { const v = JSON.parse(localStorage.getItem(COUNT_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function diffText(c) {
    const parts = ['USD', 'LBP'].filter((k) => c.diff[k]).map((k) => (c.diff[k] > 0 ? '+' : '−') + fmt.money(Math.abs(c.diff[k]), k));
    return parts.length ? parts.join(' · ') : 'Matches ✓';
  }
  function countForm() {
    const cash = Fin.state.cash;
    const done = counts().filter((c) => c.date === today());
    openModal('Count the cash drawer', `<div class="helper" style="margin-bottom:12px">Count the cash in the drawer and type it here. The app compares it with what your records say should be there.</div>
      <div class="formgrid">
        <div class="field"><label for="ccUSD">US dollars counted</label><input id="ccUSD" inputmode="decimal" placeholder="${TSMoney.toInput(cash.USD, 'USD')}" oninput="PAY.countPreview()"><div class="helper">Expected ${fmt.money(cash.USD, 'USD')}</div><div class="ferr" data-err="USD"></div></div>
        <div class="field"><label for="ccLBP">Lebanese pounds counted</label><input id="ccLBP" inputmode="numeric" placeholder="${TSMoney.toInput(cash.LBP, 'LBP')}" oninput="PAY.countPreview()"><div class="helper">Expected ${fmt.money(cash.LBP, 'LBP')}</div><div class="ferr" data-err="LBP"></div></div>
        <div class="field full"><label for="ccNote">Note <span class="opt">optional</span></label><input id="ccNote" maxlength="120" placeholder="e.g. paid the delivery guy $5 from the drawer"></div>
      </div>
      <div id="ccResult" class="rpcount"></div>
      ${done.length ? `<div class="helper" style="margin-top:10px">Already counted today: ${done.map((c) => fmt.time(c.at) + ' — ' + diffText(c)).join(' · ')}</div>` : ''}
      <div class="notice" style="margin-top:12px">Saved on this device only, as a note for you. It does not change the cash balance.</div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="ccSave" onclick="PAY.saveCount()">${icon('check')}Save count</button>`, { focus: '#ccUSD' });
  }
  function readCount() {
    const cash = Fin.state.cash, out = { counted: {}, errors: {} };
    ['USD', 'LBP'].forEach((k) => {
      const v = ($('#cc' + k) || {}).value || '';
      if (!v.trim()) { out.counted[k] = null; return; }
      try { const m = TSMoney.parseMinor(v, k); if (m < 0) throw new Error(); out.counted[k] = m; } catch (e) { out.errors[k] = 'Enter an amount like ' + TSMoney.toInput(cash[k], k); }
    });
    if (!Object.keys(out.errors).length && out.counted.USD == null && out.counted.LBP == null) out.errors.USD = 'Type at least one amount';
    out.check = R.drawerCheck({ USD: cash.USD, LBP: cash.LBP }, out.counted);
    return out;
  }
  function countPreview() {
    const r = readCount(), el = $('#ccResult'); if (!el) return;
    el.innerHTML = ['USD', 'LBP'].filter((k) => r.check[k]).map((k) => {
      const c = r.check[k], tone = c.diff === 0 ? 'ok' : c.diff < 0 ? 'bad' : 'warn';
      return `<div class="rpcrow ${tone}"><span>${k}</span><b>${c.diff === 0 ? 'Matches' : (c.diff < 0 ? 'Short ' : 'Over ') + fmt.money(Math.abs(c.diff), k)}</b></div>`;
    }).join('');
  }
  function saveCount() {
    const r = readCount();
    if (Object.keys(r.errors).length) { showErrors(r.errors, $('.modal')); return; }
    const diff = {}, counted = {}, expected = {};
    ['USD', 'LBP'].forEach((k) => { if (r.check[k]) { diff[k] = r.check[k].diff; counted[k] = r.check[k].counted; expected[k] = r.check[k].expected; } });
    const rec = { id: 'CC-' + Date.now().toString(36), date: today(), at: new Date().toISOString(), expected, counted, diff, note: ($('#ccNote').value || '').trim().slice(0, 120) };
    const list = [rec, ...counts()].slice(0, 200);
    try { localStorage.setItem(COUNT_KEY, JSON.stringify(list)); } catch (e) { toast('Could not save on this device', 'bad'); return; }
    closeModal(); toast('Cash count saved · ' + diffText(rec), Object.values(diff).some((d) => d) ? 'warn' : 'ok'); redraw();
  }

  pages.payments = page;
  return { page, more, setKind, move, goToday, jump, openDay, setType, setMethod, filterVerify, clear, search, exportCsv, print, countForm, countPreview, saveCount, all, ui };
})();
