/*
 * Overview dashboard: every number comes from the modules' own data (no static figures).
 * Earnings by feature, attention list across modules, activity feed, module shortcuts.
 */
const DASH = (() => {
  'use strict';
  const V = TSSvc, T = TSTransfers;
  const ui = { month: V.todayStr().slice(0, 7) };
  const COLORS = { phones: '#6366f1', products: '#0ea5e9', repairs: '#f59e0b', transfers: '#10b981', exchange: '#8b5cf6', sim: '#ec4899', subscriptions: '#14b8a6', bills: '#64748b' };
  const shift = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

  /** Earnings for a month or day key, from all modules. */
  function earnings(key) {
    const F = Fin.state;
    let tp, fp;
    if (key.length === 7) { const m = T.monthlyProfit(F.transfers, F.fxTrades, key); tp = { profit: m.transferProfit, count: m.transferCount }; fp = { profit: m.fxProfit, count: m.fxCount }; }
    else {
      const trs = F.transfers.filter((t) => T.earnsProfit(t) && localDate(t.completedAt) === key);
      const fx = F.fxTrades.filter((t) => t.status === 'completed' && localDate(t.at) === key);
      tp = { profit: trs.reduce((a, t) => a + (t.commissionUsdMinor || 0), 0), count: trs.length };
      fp = { profit: fx.reduce((a, t) => a + (t.profitUsdMinor || 0), 0), count: fx.length };
    }
    return V.earnings({
      units: Inv.state.units, posSales: Svc.state.posSales.filter((p) => !/refund/i.test(((typeof sales !== 'undefined' ? sales : []).find((x) => x.id === p.id) || {}).status || '')), repairs: Inv.state.repairs,
      transferProfit: tp, fxProfit: fp,
      sims: Svc.state.sims, subs: Svc.state.subs, bills: Svc.state.bills, usd: (m, c) => Fin.usd(m, c)
    }, key);
  }

  /** Everything that needs the owner's attention, across modules. */
  function attention() {
    const out = [];
    const add = (n, tone, ic, title, sub, click) => { if (n) out.push({ n, tone, ic, title, sub, click }); };
    const openTr = Fin.state.transfers.filter((t) => T.OPEN_STATUSES.includes(t.status));
    add(openTr.length, 'warn', 'transfer', `${openTr.length} money transfer${openTr.length > 1 ? 's' : ''} open`, 'Submit or confirm with the provider', "go('transfers','transactions');TRX.quickStatus('open')");
    const ready = Inv.state.repairs.filter((r) => r.status === 'ready'), overdue = Inv.state.repairs.filter((r) => TSInv.repairOverdue(r));
    add(overdue.length, 'bad', 'clock', `${overdue.length} repair${overdue.length > 1 ? 's' : ''} overdue`, esc(overdue.slice(0, 2).map((r) => r.productName).join(', ')), "REP.setF('f','overdue')");
    add(ready.length, 'ok', 'wrench', `${ready.length} repair${ready.length > 1 ? 's' : ''} ready for pickup`, 'Call the customers', "REP.setF('f','ready')");
    const bills = Svc.state.bills.filter((b) => b.status === 'pending');
    add(bills.length, 'warn', 'file', `${bills.length} bill${bills.length > 1 ? 's' : ''} not paid yet`, 'Pay on the provider system', "SVC.billSet('billF','pending')");
    const subs = Svc.state.subs.filter((x) => x.status === 'active' && x.unit === 'months' && V.expiryStatus(x.endDate).state === 'expiring' && !SVC.renewedSub(x));
    add(subs.length, 'info', 'repeat', `${subs.length} subscription${subs.length > 1 ? 's' : ''} ending this week`, esc(subs.slice(0, 2).map((x) => x.customerName + ' · ' + x.service).join(', ')), "SVC.subSet('subF','soon')");
    const claims = Inv.state.claims.filter((c) => c.status === 'open');
    add(claims.length, 'warn', 'truck', `${claims.length} defect claim${claims.length > 1 ? 's' : ''} with suppliers`, 'Record the result when they answer', "go('purchases','claims')");
    const low = products.filter((p) => p.stock < 5);
    add(low.length, 'warn', 'box', `${low.length} product${low.length > 1 ? 's' : ''} low or out of stock`, esc(low.slice(0, 3).map((p) => p.name).join(', ')), "go('products','catalog')");
    const warr = Inv.state.units.filter((u) => u.sale && u.status === 'sold' && TSInv.warrantyStatus(u.sale.warrantyUntil).state === 'expiring');
    add(warr.length, 'info', 'shield', `${warr.length} customer warrant${warr.length > 1 ? 'ies' : 'y'} ending ≤30 days`, 'Phones you sold', "go('products','warranty')");
    if (typeof pending !== 'undefined' && pending.length) add(pending.length, 'info', 'clock', `${pending.length} offline sale${pending.length > 1 ? 's' : ''} queued`, 'Waiting for sync', "go('pos')");
    return out;
  }

  /** Latest operations from all modules. */
  function activity() {
    const ev = [];
    const push = (at, ic, tone, title, sub, amount, click) => ev.push({ at, ic, tone, title, sub, amount, click });
    Fin.state.transfers.slice(0, 15).forEach((t) => push(t.createdAt, t.type === 'send' ? 'send' : 'receive', 'ok', `${t.type === 'send' ? 'Sent' : 'Received'} via ${T.provider(t.providerId).name}`, `${esc(TRX.party(t))} · ${T.statusLabel(t.status, t.type)}`, fmt.money(t.amountMinor, t.currency), `TRX.open('${t.id}')`));
    Fin.state.fxTrades.slice(0, 15).forEach((t) => push(t.at, 'coins', 'purple', `Exchange ${t.from} → ${t.to}`, esc(t.customer), fmt.money(t.inMinor, t.from), `go('exchange','history')`));
    Inv.state.units.filter((u) => u.sale).forEach((u) => push(u.sale.date + 'T12:00:00', 'tag', 'ok', `Sold ${esc(u.name)}`, esc(u.sale.customerName), DEV.usd(u.sale.priceMinor), `DEV.open('${u.id}')`));
    Inv.state.repairs.slice(0, 15).forEach((r) => push((r.status === 'delivered' ? r.deliveredDate : r.receivedDate) + 'T11:00:00', 'wrench', 'warn', `Repair ${TSInv.REPAIR_STATUS[r.status].label.toLowerCase()} · ${esc(r.productName)}`, esc(r.customerName || 'Walk-in'), r.chargeMinor ? DEV.usd(r.chargeMinor) : '', `REP.open('${r.id}')`));
    (Inv.state.stockPurchases || []).slice(0, 10).forEach((p) => push(p.at || p.date + 'T09:00:00', 'truck', 'info', `Bought ${p.qty} × ${esc(p.productName)}`, esc(Inv.supplierName(p.supplierId)), DEV.usd(p.totalMinor), `DEV.product('${p.sku}')`));
    Svc.state.sims.slice(0, 10).forEach((r) => push(r.at && r.date === localDate(r.at) ? r.at : r.date + 'T10:00:00', 'phone', 'purple', `${V.SIM_KINDS[r.kind].short} · ${esc(r.network)} ${esc(r.number)}`, esc(r.customerName), DEV.usd(r.priceMinor), "go('sim')"));
    Svc.state.subs.slice(0, 10).forEach((x) => push(x.at && x.startDate === localDate(x.at) ? x.at : x.startDate + 'T10:00:00', 'repeat', 'info', `Subscription · ${esc(x.service)}`, esc(x.customerName), DEV.usd(x.priceMinor), "go('subscriptions')"));
    Svc.state.bills.slice(0, 10).forEach((b) => push(b.at && b.date === localDate(b.at) ? b.at : b.date + 'T10:00:00', 'file', 'info', `Bill · ${esc(b.company)}`, `${esc(b.account)} · ${V.BILL_STATUS[b.status].label}`, fmt.money(b.amountMinor, b.currency), "go('bills')"));
    Svc.state.posSales.slice(0, 10).forEach((s) => push(s.at, 'cart', 'ok', `POS sale ${s.id}`, esc(s.items.map((i) => i.qty + '× ' + i.name).join(', ')), DEV.usd(s.revenueMinor), "go('sales')"));
    return ev.filter((e) => e.at && !isNaN(new Date(e.at))).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 9);
  }

  function page() {
    const today = V.todayStr();
    const eToday = earnings(today), eMonth = earnings(ui.month), ePrev = earnings(shift(ui.month, -1));
    const owner = Prefs.get('ownerName', 'Mhamad'), store = Brand.name();
    const h = new Date().getHours();
    const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const att = attention();
    const cash = Fin.state.cash;
    const days = [...Array(7)].map((_, i) => V.addDays(today, i - 6));
    const daily = days.map((dd) => earnings(dd).total);
    const maxDay = Math.max(1, ...daily.map((x) => x.revenue));
    const feats = V.FEATURES.map(([id, label, ic, pageId]) => ({ id, label, ic, pageId, ...eMonth.by[id], prev: ePrev.by[id].profit }));
    const maxProfit = Math.max(1, ...feats.map((f) => Math.abs(f.profit)));
    const isCur = ui.month === today.slice(0, 7);
    const total = eMonth.total.profit;
    // donut
    let acc = 0;
    const pos = feats.filter((f) => f.profit > 0), posSum = pos.reduce((a, f) => a + f.profit, 0) || 1;
    const donut = pos.map((f) => { const from = (acc / posSum) * 100; acc += f.profit; return `${COLORS[f.id]} ${from}% ${(acc / posSum) * 100}%`; }).join(',');

    return `<div class="pagehead hero-head"><div><div class="eyebrow">${esc(store)} · ${new Date().toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>${greet}, ${esc(owner)}</h1><div class="sub">Here is how every part of the shop is doing — all numbers are live from your records.</div></div>
      <div class="actions"><button class="btn" onclick="Palette.open()">${icon('search')}Search</button><button class="btn primary" onclick="go('pos')">${icon('cart')}New sale</button></div></div>
      <div class="actgroups">${[
        ['cart', 'Sell', [['cart', 'New sale', "go('pos')", COLORS.products], ['tag', 'Sell phone', 'DEV.sell()', COLORS.phones], ['wrench', 'New repair', 'REP.form()', COLORS.repairs], ['users', 'Add customer', "PPL.personForm('customer')", '#0891b2']]],
        ['zap', 'Services', [['send', 'Send money', 'TRX.newTransfer()', COLORS.transfers], ['coins', 'Exchange', "go('exchange','desk')", COLORS.exchange], ['refresh', 'Recharge line', "SVC.simForm('validity')", COLORS.sim], ['file', 'Pay a bill', 'SVC.billForm()', COLORS.bills]]],
        ['box', 'Stock & more', [['phone', 'Add phone', 'DEV.addPhone()', COLORS.phones], ['truck', 'Buy stock', 'DEV.generalProduct()', '#9333ea'], ['repeat', 'Subscription', 'SVC.subForm()', COLORS.subscriptions], ['dollar', 'Send $ credit', "SVC.simForm('credit')", COLORS.sim]]]
      ].map(([gi, gl, acts]) => `<div class="card actgroup"><h4>${icon(gi)}${gl}</h4><div class="acts">${acts.map(([ic, l, fn, c]) => `<button class="actbtn" style="--c:${c}" onclick="${fn}"><span class="ai">${icon(ic)}</span>${l}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="grid kpis">
        <div class="card kpi"><div class="kpihead">Income today<span class="kicon">${icon('dollar')}</span></div><div class="value sensitive">${fmt.usd(eToday.total.revenue)}</div><div class="sub">${eToday.total.count} operation${eToday.total.count === 1 ? "" : "s"} · profit <b class="sensitive">${fmt.usd(eToday.total.profit)}</b></div>${sparkline(daily.map((x) => x.revenue / 100))}</div>
        <div class="card kpi clickable" onclick="document.getElementById('earnCard').scrollIntoView({behavior:'smooth'})" tabindex="0" role="button"><div class="kpihead">Profit · ${isCur ? 'this month' : fmt.month(ui.month)}<span class="kicon ok">${icon('trending')}</span></div><div class="value sensitive">${fmt.usd(total)}</div>${trendChip(total, ePrev.total.profit)}</div>
        <div class="card kpi clickable" onclick="go('exchange','cash')" tabindex="0" role="button"><div class="kpihead">Cash drawer<span class="kicon purple">${icon('wallet')}</span></div><div class="value" style="font-size:21px">${fmt.money(cash.USD, 'USD')}</div><div class="sub">${fmt.compact(cash.LBP, 'LBP')} · ${fmt.money(cash.EUR, 'EUR')} · ${fmt.money(cash.USDT, 'USDT')}</div></div>
        <div class="card kpi clickable" onclick="document.getElementById('attCard').scrollIntoView({behavior:'smooth'})" tabindex="0" role="button"><div class="kpihead">Needs attention<span class="kicon ${att.length ? 'warn' : 'ok'}">${icon(att.length ? 'bell' : 'check')}</span></div><div class="value">${att.reduce((a, x) => a + x.n, 0)}</div><div class="sub">${att.length ? att.length + ' areas to check' : 'All caught up'}</div></div>
      </div>
      <div class="grid dashgrid">
        <div class="card panel" id="earnCard"><div class="paneltitle"><h3>${icon('chart')}What I earn from each feature</h3>
          <div class="seg"><button onclick="DASH.month(-1)" aria-label="Previous month">${icon('chevleft')}</button><button class="active" style="min-width:120px">${fmt.month(ui.month)}</button><button onclick="DASH.month(1)" ${isCur ? 'disabled' : ''} aria-label="Next month">${icon('chevright')}</button></div></div>
          <div class="earnwrap"><div class="donut" style="background:${pos.length ? `conic-gradient(${donut})` : 'var(--surface-3)'}"><div><small>Profit</small><b class="sensitive">${fmt.compact(total, 'USD')}</b><small>${eMonth.total.count} ops</small></div></div>
          <div class="earnlist">${feats.map((f) => `<button class="earnrow" onclick="go('${f.pageId}')"><span class="ei" style="background:${COLORS[f.id]}1f;color:${COLORS[f.id]}">${icon(f.ic)}</span>
            <div class="en"><b>${f.label}</b><small>${f.count} · sales ${fmt.compact(f.revenue, 'USD')}</small></div>
            <div class="eb"><span style="width:${Math.max(2, (Math.abs(f.profit) / maxProfit) * 100)}%;background:${f.profit < 0 ? 'var(--bad)' : COLORS[f.id]}"></span></div>
            <div class="ev"><b class="sensitive">${fmt.usd(f.profit)}</b><small>${total > 0 && f.profit > 0 ? Math.round((f.profit / total) * 100) + '%' : ''} ${f.prev || f.profit ? (f.profit >= f.prev ? '▲' : '▼') : ''}</small></div></button>`).join('')}</div></div>
          <div class="helper" style="margin-top:10px">Profit = selling price − your cost. Transfers = your commission. Exchange = spread vs reference rate. Bills = your fee. POS products are counted from sales made in this version.</div>
        </div>
        <div class="grid" style="align-content:start">
          <div class="card panel"><div class="paneltitle"><h3>Last 7 days</h3><small>Income · all features</small></div>
            <div class="chart" style="height:150px">${days.map((dd, i) => `<div class="barcol" title="${fmt.usd(daily[i].revenue)} income · ${fmt.usd(daily[i].profit)} profit"><div class="bars"><div class="bar alt" style="height:${(Math.max(0, daily[i].profit) / maxDay) * 100}%"></div><div class="bar" style="height:${(daily[i].revenue / maxDay) * 100}%"></div></div><div class="barlabel">${new Date(dd + 'T00:00:00').toLocaleDateString(LOC(), { weekday: 'short' })}</div></div>`).join('')}</div>
            <div class="legend"><span><i class="dot"></i>Income</span><span><i class="dot alt"></i>Profit</span></div></div>
          <div class="card panel" id="attCard"><div class="paneltitle"><h3>${icon('bell')}Needs attention</h3></div>
            ${att.length ? att.map((a) => `<button class="attrow" onclick="${a.click}"><span class="kicon ${a.tone}">${icon(a.ic)}</span><div><b>${a.title}</b><small>${a.sub}</small></div>${icon('chevright')}</button>`).join('') : `<div class="empty">${icon('check')}<b>All caught up</b>Nothing is waiting on you.</div>`}</div>
        </div>
      </div>
      <div class="grid two" style="margin-top:16px">
        <div class="card panel"><div class="paneltitle"><h3>${icon('history')}Recent activity</h3><small>All features</small></div>
          ${activity().map((e) => `<button class="attrow" onclick="${e.click}"><span class="kicon ${e.tone}">${icon(e.ic)}</span><div><b>${e.title}</b><small>${e.sub} · ${fmt.rel(e.at)}</small></div><span class="amt">${e.amount}</span></button>`).join('') || '<div class="empty">No activity yet</div>'}</div>
        <div class="card panel"><div class="paneltitle"><h3>${icon('grid')}Your modules</h3><small>Today</small></div>
          <div class="modgrid">${modules().map((m) => `<button class="modcard" onclick="go('${m[0]}')"><span class="ei" style="background:${m[4]}1f;color:${m[4]}">${icon(m[1])}</span><b>${m[2]}</b><small>${m[3]}</small></button>`).join('')}</div></div>
      </div>`;
  }
  function modules() {
    const t = V.todayStr();
    const cnt = (arr, f) => arr.filter(f).length;
    return [
      ['pos', 'cart', 'Point of Sale', `${cnt(Svc.state.posSales, (s) => s.date === t)} sales today`, COLORS.products],
      ['products', 'phone', 'Phones & products', `${cnt(Inv.state.units, (u) => u.status === 'in_stock')} phones · ${products.filter((p) => !p.serialized).reduce((a, p) => a + Math.max(0, p.stock), 0)} items`, COLORS.phones],
      ['repairs', 'wrench', 'Repairs', `${cnt(Inv.state.repairs, (r) => ['received', 'repairing', 'ready'].includes(r.status))} in the shop`, COLORS.repairs],
      ['transfers', 'transfer', 'Money transfers', `${cnt(Fin.state.transfers, (x) => isToday(x.createdAt))} today`, COLORS.transfers],
      ['exchange', 'coins', 'Currency exchange', `${cnt(Fin.state.fxTrades, (x) => isToday(x.at))} today`, COLORS.exchange],
      ['sim', 'phone', 'SIM & recharge', `${cnt(Svc.state.sims, (x) => x.date === t)} today`, COLORS.sim],
      ['subscriptions', 'repeat', 'Subscriptions', `${cnt(Svc.state.subs, (x) => x.status === 'active' && (x.unit === 'tokens' || V.expiryStatus(x.endDate).state !== 'expired'))} active`, COLORS.subscriptions],
      ['bills', 'file', 'Bill payments', `${cnt(Svc.state.bills, (x) => x.status === 'pending')} pending`, COLORS.bills],
      ['customers', 'users', 'Customers', `${Inv.state.customers.length} profiles`, '#0891b2'],
      ['purchases', 'truck', 'Suppliers', `${Inv.state.suppliers.length} suppliers`, '#7c3aed']
    ];
  }
  function month(n) { const k = shift(ui.month, n); if (k > V.todayStr().slice(0, 7)) return; ui.month = k; render.keepScroll = true; render(); }

  pages.overview = page;
  return { page, month, earnings, attention };
})();
