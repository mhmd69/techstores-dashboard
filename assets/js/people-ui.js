/*
 * Customer profiles (what each person bought, warranties, repairs) and supplier profiles
 * (what you bought, what is under warranty, defect claims / exchanges). Prototype only.
 * Overrides legacy pages.customers and pages.purchases.
 */
const PPL = (() => {
  'use strict';
  const I = TSInv;
  const S = () => Inv.state;
  const ui = { cq: '', sq: '', claimF: 'open', pq: '' };
  const { usd, d, spec, unitStatus, warrantyBadge, kpi, pageHead, tabbar } = DEV;
  const initials = (n) => String(n).trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
  const avatar = (n, tone = '') => `<span class="avatar ${tone}" style="flex:none">${esc(initials(n))}</span>`;
  const wa = (phone) => { const n = I.normPhone(phone); return n ? `https://wa.me/961${n}` : ''; };
  const contactBtns = (phone) => phone ? `<a class="btn sm" href="tel:${esc(phone)}">${icon('phone')}Call</a><a class="btn sm" href="${wa(phone)}" target="_blank" rel="noopener">${icon('share')}WhatsApp</a>` : '';
  const claimTone = { open: 'pending', exchanged: 'purple', refunded: 'info', repaired: 'ok', rejected: 'bad' };
  const claimLabel = (st) => (st === 'open' ? 'Open — with supplier' : I.CLAIM_RESOLUTIONS[st]);

  /* =========================== CUSTOMERS =========================== */
  /* Full history across the whole shop (phones, store, subscriptions, lines, repairs, bills, transfers, exchange). */
  const hist = (c) => I.customerHistory(c, {
    units: S().units, repairs: S().repairs, posSales: typeof sales !== 'undefined' ? sales : [],
    subs: typeof Svc !== 'undefined' ? Svc.state.subs : [], sims: typeof Svc !== 'undefined' ? Svc.state.sims : [], bills: typeof Svc !== 'undefined' ? Svc.state.bills : [],
    transfers: typeof Fin !== 'undefined' ? Fin.state.transfers.map((t) => ({ ...t, providerName: (TSTransfers.provider(t.providerId) || {}).name })) : [], fxTrades: typeof Fin !== 'undefined' ? Fin.state.fxTrades : []
  });
  const KINDS = {
    phone: ['phone', 'Phones', '#7c3aed'], store: ['cart', 'Store', '#0ea5e9'], subscription: ['repeat', 'Subscriptions', '#14b8a6'], line: ['refresh', 'Lines & recharge', '#ec4899'],
    repair: ['wrench', 'Repairs', '#f59e0b'], bill: ['file', 'Bills', '#475569'], transfer: ['send', 'Transfers', '#10b981'], exchange: ['coins', 'Exchange', '#8b5cf6']
  };
  const openEntry = (e) => ({ phone: `DEV.open('${e.ref}')`, repair: `REP.open('${e.id}')`, transfer: `TRX.open('${e.id}')`, subscription: `go('subscriptions');SVC.subSet('subQ','${e.id}')`, line: `go('sim');SVC.simSet('simQ','${e.id}')`, bill: `go('bills');SVC.billSet('billQ','${e.id}')`, exchange: `go('exchange','history')`, store: `go('sales')` }[e.kind] || '');
  const fmtAmt = (e) => (e.currency === 'USD' ? usd(e.amountMinor) : TSMoney.formatMinor(e.amountMinor, e.currency));
  let histF = 'all';
  function histList(h) {
    const list = h.items.filter((e) => histF === 'all' || e.kind === histF);
    if (!list.length) return `<div class="empty" style="padding:14px">${icon('cart')}Nothing here yet</div>`;
    return list.slice(0, 80).map((e) => { const [ic, , col] = KINDS[e.kind]; const fn = openEntry(e); return `
      <div class="statline histrow" ${fn ? `style="cursor:pointer" onclick="${fn}"` : ''}>
        <span class="histico" style="--hc:${col}">${icon(ic)}</span>
        <div style="min-width:0;flex:1"><div class="cellmain">${esc(e.title)}${e.status ? ` <span class="badge ${/cancel|fail|refund/.test(e.status) ? 'bad' : 'pending'}">${esc(e.status)}</span>` : ''}</div>
          <div class="cellsub">${e.date ? d(e.date) : ''}${e.detail ? ' · ' + esc(e.detail) : ''}${e.until ? ' · ' + (e.kind === 'line' ? 'valid until ' : 'ends ') + d(e.until) : ''}${e.method ? ' · ' + esc(e.method) : ''} · <span class="mono">${esc(e.id)}</span></div></div>
        <div style="flex:none;text-align:right"><b class="${e.spend ? 'sensitive' : ''}">${fmtAmt(e)}</b>${e.spend ? '' : `<div class="cellsub">${e.kind === 'repair' ? 'not paid yet' : 'service'}</div>`}</div>
      </div>`; }).join('') + (list.length > 80 ? `<div class="cellsub" style="padding:8px 0">Showing the latest 80 of ${list.length}</div>` : '');
  }
  function histChips(h) {
    return [['all', 'All', h.items.length], ...Object.entries(KINDS).map(([k, [, l]]) => [k, l, h.count(k)]).filter(([, , n]) => n)]
      .map(([k, l, n]) => `<button class="chip ${histF === k ? 'active' : ''}" onclick="PPL.histFilter('${k}')">${l}<span class="count">${n}</span></button>`).join('');
  }
  function histFilter(k) { histF = k; const box = $('#custHist'), ch = $('#custChips'); if (box && ch) { const c = Inv.customer(box.dataset.id); const h = hist(c); box.innerHTML = histList(h); ch.innerHTML = histChips(h); } }
  function customersPage() {
    const list = S().customers.map((c) => ({ c, s: I.customerSummary(c, S().units, S().repairs), h: hist(c) }));
    const mk = I.todayStr().slice(0, 7);
    const active = list.filter((x) => (x.s.lastActivity || '').slice(0, 7) === mk).length;
    const devicesSold = S().units.filter((u) => u.sale).length;
    const openRep = S().repairs.filter((r) => r.customerId && ['received', 'repairing', 'ready'].includes(r.status)).length;
    return pageHead('Management', 'Customers', 'Every customer with everything they bought from you — phones, store items, subscriptions, recharges — plus warranties and repairs.',
      `<button class="btn" onclick="PPL.exportCustomers()">${icon('download')}Export</button>
       <button class="btn" onclick="DEV.sell()">${icon('tag')}Sell phone</button>
       <button class="btn primary" onclick="PPL.personForm('customer')">${icon('plus')}Add customer</button>`) +
      `<div class="grid kpis">
        ${kpi('Customers', list.length, `${active} active this month`, 'users')}
        ${kpi('Phones sold', devicesSold, 'Linked to a customer profile', 'phone', 'purple', "go('products','devices');DEV.filter('status','sold')")}
        ${kpi('Repairs in progress', openRep, 'For customers', 'wrench', openRep ? 'warn' : 'ok', "go('repairs')")}
        ${kpi('Lifetime sales', `<span class="sensitive">${usd(list.reduce((a, x) => a + x.h.spentMinor, 0))}</span>`, 'Everything customers bought', 'dollar', 'ok')}
      </div>
      <div class="card panel"><div class="filterbar"><div class="searchfield" style="flex:1;max-width:420px">${icon('search')}<input id="cuSearch" placeholder="Search name, phone or IMEI…" value="${esc(ui.cq)}" oninput="PPL.cfilter(this.value)"></div></div>
        <div id="cuTable">${customerTable()}</div></div>`;
  }
  function customerTable() {
    const q = ui.cq.trim().toLowerCase(), qp = I.normPhone(q), qi = I.cleanImei(q);
    const rows = S().customers.map((c) => ({ c, s: I.customerSummary(c, S().units, S().repairs), h: hist(c) })).filter(({ c, s }) => {
      if (!q) return true;
      if ((c.name + ' ' + c.id).toLowerCase().includes(q)) return true;
      if (qp.length >= 3 && I.normPhone(c.phone).includes(qp)) return true;
      return /^\d{4,}$/.test(qi) && s.bought.some((u) => u.imei1.includes(qi) || (u.imei2 || '').includes(qi));
    }).sort((a, b) => (b.h.lastDate || '').localeCompare(a.h.lastDate || '') || a.c.name.localeCompare(b.c.name));
    if (!rows.length) return `<div class="empty">${icon('users')}<b>No customers found</b><div style="margin-top:12px"><button class="btn primary sm" onclick="PPL.personForm('customer')">${icon('plus')}Add customer</button></div></div>`;
    const boughtCell = (h) => { const parts = Object.entries(KINDS).filter(([k]) => k !== 'repair' && h.count(k)).map(([k, [ic, l, col]]) => `<span class="histpill" style="--hc:${col}" title="${l}">${icon(ic)}${h.count(k)}</span>`); return parts.length ? `<div class="histpills">${parts.join('')}</div>` : '<span class="muted">—</span>'; };
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Customer</th><th class="hidecol-sm">Phone</th><th>Bought</th><th class="r">Repairs</th><th class="r">Total spent</th><th>Last visit</th><th></th></tr></thead><tbody>${rows.map(({ c, s, h }) => `
      <tr class="clickrow" onclick="PPL.customer('${c.id}')">
        <td><div style="display:flex;gap:10px;align-items:center">${avatar(c.name)}<div><div class="cellmain">${esc(c.name)}</div><div class="cellsub mono">${c.id}${c.phone ? `<span class="showcol-sm"> · ${esc(c.phone)}</span>` : ''}</div></div></div></td>
        <td class="hidecol-sm">${c.phone ? `<a href="tel:${esc(c.phone)}" onclick="event.stopPropagation()">${esc(c.phone)}</a>` : '<span class="muted">—</span>'}</td>
        <td>${boughtCell(h)}</td>
        <td class="r">${s.repairs.length || '—'}</td>
        <td class="r sensitive"><b>${usd(h.spentMinor)}</b></td>
        <td>${h.lastDate ? d(h.lastDate) : '<span class="muted">—</span>'}</td>
        <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap"><button class="tinybtn" onclick="DEV.sell({customerId:'${c.id}'})">${icon('tag')}Sell</button><button class="tinybtn" onclick="REP.form({customerId:'${c.id}'})">${icon('wrench')}Repair</button></div></td>
      </tr>`).join('')}</tbody></table></div>`;
  }
  let cTimer;
  function cfilter(v) { ui.cq = v; clearTimeout(cTimer); cTimer = setTimeout(() => { const t = $('#cuTable'); if (t) t.innerHTML = customerTable(); }, 120); }

  function customer(id) { histF = 'all'; Drawer.show(() => customerDrawer(id)); }
  function customerDrawer(id) {
    const c = Inv.customer(id);
    if (!c) return null;
    const s = I.customerSummary(c, S().units, S().repairs);
    const underW = s.bought.filter((u) => ['active', 'expiring'].includes(I.warrantyStatus(u.sale.warrantyUntil).state)).length;
    const h = hist(c);
    return {
      head: `<div style="display:flex;gap:12px;align-items:center">${avatar(c.name, 'lg')}<div><h2>${esc(c.name)}${c.sample ? ' <span class="badge muted">Sample</span>' : ''}</h2><div class="sub" style="margin-top:4px">${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : 'No phone'}${c.email ? ' · ' + esc(c.email) : ''} · <span class="mono">${c.id}</span></div></div></div>`,
      body: `
        <div class="dsection"><div style="display:flex;gap:8px;flex-wrap:wrap">${contactBtns(c.phone)}</div></div>
        <div class="dsection"><div class="kv">
          <div><small>Total spent</small><b class="sensitive">${usd(h.spentMinor)}</b></div><div><small>Purchases</small><b>${h.items.filter((e) => e.spend).length}</b></div>
          <div><small>Visits</small><b>${h.visits}</b></div><div><small>Last visit</small><b>${h.lastDate ? d(h.lastDate) : '—'}</b></div>
          <div><small>Phones bought</small><b>${s.bought.length}</b></div><div><small>Under warranty</small><b>${underW}</b></div>
          ${c.notes ? `<div class="full"><small>Notes</small><b style="font-weight:500">${esc(c.notes)}</b></div>` : ''}
        </div></div>
        <div class="dsection"><h4>Everything bought</h4><div class="chips" id="custChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${histChips(h)}</div><div id="custHist" data-id="${c.id}">${histList(h)}</div></div>
        <div class="dsection"><h4>Phones bought from you</h4>${s.bought.length ? s.bought.slice().sort((a, b) => b.sale.date.localeCompare(a.sale.date)).map((u) => `
          <div class="statline" style="cursor:pointer;align-items:flex-start" onclick="DEV.open('${u.id}')"><div style="min-width:0"><div class="cellmain">${esc(u.name)} <span class="cellsub">${spec(u)}</span></div>
            <div class="cellsub mono">IMEI ${esc(I.formatImei(u.imei1))}${u.imei2 ? ' · ' + esc(I.formatImei(u.imei2)) : ''}</div>
            <div class="cellsub">${d(u.sale.date)} · ${esc(u.sale.saleId)} · ${usd(u.sale.priceMinor)}${u.status !== 'sold' ? ' · ' + unitStatus(u.status) : ''}</div></div>
            <div style="flex:none;text-align:right">${warrantyBadge(u.sale.warrantyUntil)}<div class="cellsub">${u.sale.warrantyUntil ? 'until ' + d(u.sale.warrantyUntil) : ''}</div></div></div>`).join('') : `<div class="empty" style="padding:14px">${icon('phone')}No phones bought yet</div>`}</div>
        <div class="dsection"><h4>Repairs</h4>${s.repairs.length ? s.repairs.map((r) => REP.line(r)).join('') : `<div class="empty" style="padding:14px">${icon('wrench')}No repairs</div>`}</div>
`,
      foot: `<button class="btn primary" onclick="DEV.sell({customerId:'${c.id}'})">${icon('tag')}Sell a phone</button><button class="btn" onclick="REP.form({customerId:'${c.id}'})">${icon('wrench')}New repair</button>
        <span style="flex:1"></span><button class="btn ghost" onclick="PPL.personForm('customer','${c.id}')">${icon('edit')}Edit</button>
        ${h.items.length ? '' : `<button class="btn ghost danger" onclick="PPL.removePerson('customer','${c.id}')">${icon('trash')}</button>`}`
    };
  }

  /* ---------- add / edit person (customer or supplier) ---------- */
  function personForm(kind, id) {
    const p = id ? (kind === 'customer' ? Inv.customer(id) : Inv.supplier(id)) : {};
    const sup = kind === 'supplier';
    openModal(`${id ? 'Edit' : 'Add'} ${kind}`, `<div class="formgrid">
      <div class="field full"><label for="pfName">${sup ? 'Supplier / shop name' : 'Full name'}</label><input id="pfName" value="${esc(p.name || '')}" placeholder="${sup ? 'e.g. Mobile Hub' : 'e.g. Ahmad Khalil'}"><div class="ferr" data-err="name"></div></div>
      <div class="field"><label for="pfPhone">Phone</label><input id="pfPhone" inputmode="tel" value="${esc(p.phone || '')}" placeholder="03 123 456"><div class="ferr" data-err="phone"></div></div>
      ${sup ? `<div class="field"><label for="pfContact">Contact person <span class="opt">optional</span></label><input id="pfContact" value="${esc(p.contact || '')}"></div>
        <div class="field full"><label for="pfAddress">Address <span class="opt">optional</span></label><input id="pfAddress" value="${esc(p.address || '')}"></div>`
        : `<div class="field"><label for="pfEmail">Email <span class="opt">optional</span></label><input id="pfEmail" type="email" value="${esc(p.email || '')}"></div>`}
      <div class="field full"><label for="pfNotes">Notes <span class="opt">optional</span></label><textarea id="pfNotes" placeholder="${sup ? 'e.g. 12-month warranty on new iPhones, pays exchanges within a week' : 'Preferences, ID checked, etc.'}">${esc(p.notes || '')}</textarea></div>
    </div>`, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="PPL.savePerson('${kind}','${id || ''}')">${icon('check')}Save</button>`);
  }
  function savePerson(kind, id) {
    const data = { name: $('#pfName').value, phone: $('#pfPhone').value, notes: $('#pfNotes').value };
    if (kind === 'supplier') { data.contact = $('#pfContact').value; data.address = $('#pfAddress').value; } else data.email = $('#pfEmail').value;
    try {
      const p = Inv.upsertPerson(kind, data, id || null);
      closeModal(); toast(`${p.name} saved`, 'ok'); render.keepScroll = true; render();
      if (Drawer.isOpen()) Drawer.refresh(); else (kind === 'customer' ? customer : supplier)(p.id);
    } catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); else toast(e.message, 'bad'); }
  }
  async function removePerson(kind, id) {
    const p = kind === 'customer' ? Inv.customer(id) : Inv.supplier(id);
    const r = await confirmDialog({ title: `Delete ${p.name}?`, message: `This ${kind} has no history and will be removed.`, confirm: 'Delete', tone: 'danger' });
    if (!r.ok) return;
    try { Inv.removePerson(kind, id); Drawer.hide(); toast('Deleted', 'ok'); render(); } catch (e) { toast(e.message, 'bad'); }
  }
  function exportCustomers() {
    downloadCsv(`techstore-customers-${I.todayStr()}.csv`, [['Ref', 'Name', 'Phone', 'Email', 'Phones bought', 'IMEIs', 'Repairs', 'Total spent USD', 'Last activity'],
      ...S().customers.map((c) => { const s = I.customerSummary(c, S().units, S().repairs); return [c.id, c.name, c.phone, c.email || '', s.bought.length, s.bought.map((u) => u.imei1).join(' '), s.repairs.length, TSMoney.toInput(s.spentMinor, 'USD'), s.lastActivity || '']; })]);
    toast('Customers exported', 'ok');
  }

  /* =========================== SUPPLIERS =========================== */
  /** Non-IMEI stock bought from a supplier (earphones, chargers, …). */
  const stockOf = (supplierId) => (S().stockPurchases || []).filter((p) => !supplierId || p.supplierId === supplierId);
  const stockSum = (list) => list.reduce((a, p) => a + p.totalMinor, 0);
  const stockRow = (p) => `<div class="statline" style="align-items:flex-start;cursor:pointer" onclick="DEV.product('${p.sku}')"><div style="min-width:0"><div class="cellmain">${esc(p.productName)}${p.brand ? ` <span class="cellsub">${esc(p.brand)}${p.color ? ' · ' + esc(p.color) : ''}</span>` : ''}</div>
      <div class="cellsub">${d(p.date)} · ${p.qty} × <span class="sensitive">${usd(p.unitCostMinor)}</span>${p.warrantyUntil ? ' · warranty until ' + d(p.warrantyUntil) : ''}</div></div>
      <div style="flex:none;text-align:right"><b class="sensitive">${usd(p.totalMinor)}</b><div class="cellsub mono">${esc(p.id)}</div></div></div>`;
  function suppliersPage() {
    const tab = Route.tab || 'suppliers';
    const openClaims = S().claims.filter((c) => c.status === 'open').length;
    const units = S().units;
    const mk = I.todayStr().slice(0, 7);
    const boughtMonth = units.filter((u) => u.purchaseDate.slice(0, 7) === mk);
    const stockMonth = stockOf().filter((p) => p.date.slice(0, 7) === mk);
    const underW = units.filter((u) => ['in_stock', 'sold'].includes(u.status) && ['active', 'expiring'].includes(I.warrantyStatus(u.supplierWarrantyUntil).state)).length;
    const body = { suppliers: supplierList, purchases, claims: claimsTab }[tab] || supplierList;
    return pageHead('Store management', 'Suppliers &amp; purchases', 'Who you buy from, what you bought, what is still under supplier warranty, and defect exchanges.',
      `<button class="btn" onclick="PPL.personForm('supplier')">${icon('plus')}Add supplier</button>
       <button class="btn" onclick="DEV.addPhone()">${icon('phone')}Buy phones (IMEI)</button>
       <button class="btn primary" onclick="DEV.generalProduct()">${icon('box')}Buy products / stock</button>`) +
      `<div class="grid kpis">
        ${kpi('Suppliers', S().suppliers.length, 'Shops and people you buy from', 'truck')}
        ${kpi('Spent this month', `<span class="sensitive">${usd(boughtMonth.reduce((a, u) => a + u.costMinor, 0) + stockSum(stockMonth))}</span>`, `${boughtMonth.length} phones · ${stockMonth.reduce((a, p) => a + p.qty, 0)} items`, 'box', 'purple', "go('purchases','purchases')")}
        ${kpi('Under supplier warranty', underW, 'Phones you can still claim', 'shield', 'ok', "go('products','warranty');DEV.wset('wf','supplier')")}
        ${kpi('Open defect claims', openClaims, 'Waiting on suppliers', 'alert', openClaims ? 'warn' : 'ok', "go('purchases','claims')")}
      </div>` +
      tabbar('purchases', [['suppliers', 'truck', 'Suppliers', S().suppliers.length], ['purchases', 'box', 'Purchases', units.length + stockOf().length], ['claims', 'alert', 'Defects & exchanges', openClaims || null, true]], tab) +
      body();
  }
  function supplierList() {
    const q = ui.sq.trim().toLowerCase();
    const rows = S().suppliers.map((s) => ({ s, x: I.supplierSummary(s, S().units, S().claims) }))
      .filter(({ s }) => !q || (s.name + ' ' + s.contact + ' ' + s.phone + ' ' + s.id).toLowerCase().includes(q))
      .sort((a, b) => (b.x.spentMinor + stockSum(stockOf(b.s.id))) - (a.x.spentMinor + stockSum(stockOf(a.s.id))));
    return `<div class="card panel"><div class="filterbar"><div class="searchfield" style="flex:1;max-width:420px">${icon('search')}<input placeholder="Search suppliers…" value="${esc(ui.sq)}" oninput="PPL.sfilter(this.value)"></div></div>
      ${rows.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>Supplier</th><th>Phone</th><th class="r">Phones</th><th class="r">Items</th><th class="r">Total spent</th><th>Under warranty</th><th>Open claims</th><th>Last purchase</th><th></th></tr></thead><tbody>${rows.map(({ s, x }) => {
        const st = stockOf(s.id);
        const last = [...x.bought.map((u) => u.purchaseDate), ...st.map((p) => p.date)].sort().pop();
        return `<tr class="clickrow" onclick="PPL.supplier('${s.id}')">
          <td><div style="display:flex;gap:10px;align-items:center">${avatar(s.name, 'purple')}<div><div class="cellmain">${esc(s.name)}</div><div class="cellsub">${esc(s.contact || s.address || s.id)}</div></div></div></td>
          <td>${s.phone ? `<a href="tel:${esc(s.phone)}" onclick="event.stopPropagation()">${esc(s.phone)}</a>` : '<span class="muted">—</span>'}</td>
          <td class="r"><b>${x.bought.length}</b></td><td class="r"><b>${st.reduce((a, p) => a + p.qty, 0)}</b></td><td class="r sensitive">${usd(x.spentMinor + stockSum(st))}</td>
          <td>${x.underWarranty ? `<span class="badge ok">${icon('shield')}${x.underWarranty} phones</span>` : '<span class="muted">—</span>'}</td>
          <td>${x.openClaims ? `<span class="badge pending dot">${x.openClaims} open</span>` : '<span class="muted">—</span>'}</td>
          <td>${last ? d(last) : '—'}</td>
          <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap"><button class="tinybtn" onclick="DEV.addPhone({supplierId:'${s.id}'})">${icon('plus')}Phone</button><button class="tinybtn" onclick="DEV.generalProduct({supplierId:'${s.id}'})">${icon('plus')}Stock</button></div></td></tr>`;
      }).join('')}</tbody></table></div>` : `<div class="empty">${icon('truck')}<b>No suppliers</b></div>`}</div>`;
  }
  let sTimer;
  function sfilter(v) { ui.sq = v; clearTimeout(sTimer); sTimer = setTimeout(() => { render.keepScroll = true; render(); const i = $('.filterbar input'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); }

  function purchases() {
    const list = S().units.slice().sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.id.localeCompare(a.id));
    const byMonth = {};
    list.forEach((u) => { const k = u.purchaseDate.slice(0, 7); byMonth[k] = byMonth[k] || { n: 0, c: 0 }; byMonth[k].n++; byMonth[k].c += u.costMinor; });
    const stock = stockOf().slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    stock.forEach((p) => { const k = p.date.slice(0, 7); byMonth[k] = byMonth[k] || { n: 0, c: 0 }; byMonth[k].n += p.qty; byMonth[k].c += p.totalMinor; });
    const months = Object.keys(byMonth).sort().slice(-6);
    const max = Math.max(1, ...months.map((k) => byMonth[k].c));
    return `<div class="grid two" style="margin-bottom:16px;grid-template-columns:2fr 1fr">
        <div class="card panel"><div class="paneltitle"><h3>Purchases by month</h3><small>Phones + products bought</small></div>
          <div class="vchart">${months.map((k) => `<div class="vcol"><div class="vval sensitive">${fmt.compact(byMonth[k].c, 'USD')}</div><div class="vbar" style="height:${Math.max(4, (byMonth[k].c / max) * 120)}px;background:var(--accent);border-radius:6px 6px 2px 2px;width:60%;margin:0 auto"></div><div class="vlabel">${fmt.monthShort(k)} · ${byMonth[k].n}</div></div>`).join('')}</div></div>
        <div class="card panel"><div class="paneltitle"><h3>By supplier</h3></div>${S().suppliers.map((s) => { const x = I.supplierSummary(s, S().units, S().claims); const st = stockOf(s.id); return `<div class="statline" style="cursor:pointer" onclick="PPL.supplier('${s.id}')"><span>${esc(s.name)}</span><span><b>${x.bought.length + st.reduce((a, p) => a + p.qty, 0)}</b> <span class="cellsub sensitive">${usd(x.spentMinor + stockSum(st))}</span></span></div>`; }).join('')}</div>
      </div>
      <div class="card panel" style="margin-bottom:16px"><div class="paneltitle"><h3>Product &amp; accessory purchases</h3><button class="btn sm primary" onclick="DEV.generalProduct()">${icon('plus')}Buy stock</button></div>
        ${stock.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>Ref</th><th>Product</th><th>Supplier</th><th class="r">Qty</th><th class="r">Cost / piece</th><th class="r">Total</th><th>Warranty</th></tr></thead><tbody>${stock.slice(0, 200).map((p) => `<tr class="clickrow" onclick="DEV.product('${p.sku}')">
          <td><div class="cellmain mono">${esc(p.id)}</div><div class="cellsub">${d(p.date)}</div></td>
          <td><div class="cellmain">${esc(p.productName)}</div><div class="cellsub">${esc([p.brand, p.color].filter(Boolean).join(' · ') || p.sku)}</div></td>
          <td><a href="#" onclick="event.stopPropagation();PPL.supplier('${p.supplierId}');return false">${esc(Inv.supplierName(p.supplierId))}</a></td>
          <td class="r"><b>${p.qty}</b></td><td class="r sensitive">${usd(p.unitCostMinor)}</td><td class="r sensitive"><b>${usd(p.totalMinor)}</b></td>
          <td>${p.warrantyUntil ? warrantyBadge(p.warrantyUntil) : '<span class="muted">None</span>'}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('box')}<b>No product purchases yet</b>Use “Buy stock” when you buy earphones, chargers, cases…</div>`}</div>
      <div class="card panel"><div class="paneltitle"><h3>All phone purchases</h3><button class="btn sm" onclick="DEV.exportCsv()">${icon('download')}Export</button></div>${DEV.unitTable(list, { limit: 200 })}</div>`;
  }

  function claimsTab() {
    const all = S().claims;
    const list = all.filter((c) => ui.claimF === 'all' || (ui.claimF === 'open' ? c.status === 'open' : c.status !== 'open'));
    return `<div class="notice info" style="margin-bottom:16px">${icon('info')}<span>When a phone has a defect and is still under the <b>supplier warranty</b>, open it from the phone, the supplier profile or the <a href="#" onclick="go('products','warranty');DEV.wset('wf','supplier');return false">warranty list</a> and choose <b>Report defect</b>. When the supplier answers, record the result here: exchange (enter the new IMEI), refund, repaired or rejected.</span></div>
      <div class="card panel"><div class="filterbar"><div style="display:flex;gap:6px">${[['open', 'Open', all.filter((c) => c.status === 'open').length], ['closed', 'Closed', all.filter((c) => c.status !== 'open').length], ['all', 'All', all.length]].map(([k, l, n]) => `<button class="chip ${ui.claimF === k ? 'active' : ''}" onclick="PPL.claimFilter('${k}')">${l}<span class="count">${n}</span></button>`).join('')}</div></div>
      ${list.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>Claim</th><th>Phone</th><th>Supplier</th><th>Defect</th><th>Asked for</th><th>Status</th><th></th></tr></thead><tbody>${list.map((c) => {
        const u = Inv.getUnit(c.unitId);
        return `<tr><td><div class="cellmain mono">${c.id}</div><div class="cellsub">${d(c.openedDate)}${c.resolvedDate ? ' → ' + d(c.resolvedDate) : ''}</div></td>
          <td><a href="#" onclick="DEV.open('${u.id}');return false" class="cellmain">${esc(u.name)}</a><div class="cellsub mono">${esc(I.formatImei(u.imei1))}</div></td>
          <td><a href="#" onclick="PPL.supplier('${c.supplierId}');return false">${esc(Inv.supplierName(c.supplierId))}</a></td>
          <td style="min-width:200px;max-width:280px;white-space:normal">${esc(c.issue)}${c.resolutionNote ? `<div class="cellsub">${esc(c.resolutionNote)}</div>` : ''}</td>
          <td>${esc(I.CLAIM_TYPES[c.type])}</td>
          <td><span class="badge dot ${claimTone[c.status]}">${esc(claimLabel(c.status))}</span>${c.replacementUnitId ? `<div class="cellsub">New: <a href="#" onclick="DEV.open('${c.replacementUnitId}');return false">${c.replacementUnitId}</a></div>` : ''}${c.refundMinor != null ? `<div class="cellsub">${usd(c.refundMinor)} refunded</div>` : ''}</td>
          <td>${c.status === 'open' ? `<button class="tinybtn" onclick="PPL.resolve('${c.id}')">${icon('check')}Record result</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>` : `<div class="empty">${icon('check')}<b>No claims here</b></div>`}</div>`;
  }
  function claimFilter(k) { ui.claimF = k; render.keepScroll = true; render(); }

  function claimLine(c) {
    const u = Inv.getUnit(c.unitId);
    return `<div class="statline" style="align-items:flex-start"><div style="min-width:0"><div class="cellmain"><span class="mono">${c.id}</span> · ${esc(I.CLAIM_TYPES[c.type])}</div><div class="cellsub">${esc(u ? u.name + ' · IMEI ' + u.imei1 : '')}</div><div class="cellsub">${esc(c.issue)} · ${d(c.openedDate)}</div></div>
      <div style="flex:none;text-align:right"><span class="badge dot ${claimTone[c.status]}">${esc(c.status === 'open' ? 'Open' : I.CLAIM_RESOLUTIONS[c.status].split(' — ')[0])}</span>${c.status === 'open' ? `<div style="margin-top:6px"><button class="tinybtn" onclick="PPL.resolve('${c.id}')">Record result</button></div>` : ''}</div></div>`;
  }

  function supplier(id) { Drawer.show(() => supplierDrawer(id)); }
  function supplierDrawer(id) {
    const s = Inv.supplier(id);
    if (!s) return null;
    const x = I.supplierSummary(s, S().units, S().claims);
    const st = stockOf(s.id);
    const today = I.todayStr();
    const claimable = x.bought.filter((u) => !I.claimBlocker(u, today)).sort((a, b) => a.supplierWarrantyUntil.localeCompare(b.supplierWarrantyUntil));
    const rest = x.bought.filter((u) => !claimable.includes(u)).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
    const row = (u, canClaim) => `<div class="statline" style="align-items:flex-start;cursor:pointer" onclick="DEV.open('${u.id}')"><div style="min-width:0"><div class="cellmain">${esc(u.name)} <span class="cellsub">${spec(u)}</span></div>
        <div class="cellsub mono">IMEI ${esc(I.formatImei(u.imei1))}</div><div class="cellsub">Bought ${d(u.purchaseDate)} · <span class="sensitive">${usd(u.costMinor)}</span> · ${unitStatus(u.status)}${u.sale ? ' → ' + esc(u.sale.customerName) : ''}</div></div>
      <div style="flex:none;text-align:right">${warrantyBadge(u.supplierWarrantyUntil)}${u.supplierWarrantyUntil ? `<div class="cellsub">until ${d(u.supplierWarrantyUntil)}</div>` : ''}${canClaim ? `<div style="margin-top:6px"><button class="tinybtn" onclick="event.stopPropagation();DEV.claim('${u.id}')">${icon('alert')}Defect / exchange</button></div>` : ''}</div></div>`;
    return {
      head: `<div style="display:flex;gap:12px;align-items:center">${avatar(s.name, 'lg purple')}<div><h2>${esc(s.name)}${s.sample ? ' <span class="badge muted">Sample</span>' : ''}</h2><div class="sub" style="margin-top:4px">${s.contact ? esc(s.contact) + ' · ' : ''}${s.phone ? `<a href="tel:${esc(s.phone)}">${esc(s.phone)}</a>` : 'No phone'}${s.address ? ' · ' + esc(s.address) : ''}</div></div></div>`,
      body: `
        <div class="dsection"><div style="display:flex;gap:8px;flex-wrap:wrap">${contactBtns(s.phone)}</div></div>
        <div class="dsection"><div class="kv">
          <div><small>Phones bought</small><b>${x.bought.length}</b></div><div><small>Products bought</small><b>${st.reduce((a, p) => a + p.qty, 0)} pcs</b></div>
          <div><small>Total spent</small><b class="sensitive">${usd(x.spentMinor + stockSum(st))}</b></div>
          <div><small>Under warranty</small><b>${x.underWarranty}</b></div><div><small>Open claims</small><b>${x.openClaims}</b></div>
          ${s.notes ? `<div class="full"><small>Notes</small><b style="font-weight:500">${esc(s.notes)}</b></div>` : ''}
        </div></div>
        ${x.claims.length ? `<div class="dsection"><h4>Defects &amp; exchanges</h4>${x.claims.map(claimLine).join('')}</div>` : ''}
        <div class="dsection"><h4>Under supplier warranty <span class="muted" style="font-weight:500">· ${claimable.length}</span></h4>${claimable.length ? claimable.map((u) => row(u, true)).join('') : `<div class="empty" style="padding:14px">${icon('shield')}No phones under warranty from this supplier</div>`}</div>
        <div class="dsection"><h4>Other phones bought <span class="muted" style="font-weight:500">· ${rest.length}</span></h4>${rest.length ? rest.slice(0, 40).map((u) => row(u, false)).join('') : '<div class="muted">—</div>'}</div>
        <div class="dsection"><h4>Products &amp; accessories bought <span class="muted" style="font-weight:500">· ${st.length}</span></h4>${st.length ? st.slice(0, 40).map(stockRow).join('') : '<div class="muted">—</div>'}</div>`,
      foot: `<button class="btn primary" onclick="DEV.addPhone({supplierId:'${s.id}'})">${icon('plus')}Buy phone</button><button class="btn" onclick="DEV.generalProduct({supplierId:'${s.id}'})">${icon('box')}Buy stock</button>
        <span style="flex:1"></span><button class="btn ghost" onclick="PPL.personForm('supplier','${s.id}')">${icon('edit')}Edit</button>
        ${x.bought.length || st.length ? '' : `<button class="btn ghost danger" onclick="PPL.removePerson('supplier','${s.id}')">${icon('trash')}</button>`}`
    };
  }

  /* ---------- resolve claim ---------- */
  let rsKind = 'exchanged';
  function resolve(claimId) {
    const c = S().claims.find((x) => x.id === claimId);
    const u = Inv.getUnit(c.unitId);
    rsKind = { exchange: 'exchanged', refund: 'refunded', repair: 'repaired' }[c.type];
    openModal('Supplier result · ' + c.id, `
      <div class="notice info" style="margin-bottom:14px">${icon('truck')}<span><b>${esc(u.name)}</b> · ${spec(u)} · IMEI <span class="mono">${esc(u.imei1)}</span><br>${esc(Inv.supplierName(c.supplierId))} · sent ${d(c.openedDate)} · “${esc(c.issue)}”</span></div>
      <div class="field"><label>What did the supplier do?</label><div class="optgrid" id="rsKinds" style="grid-template-columns:1fr 1fr">${Object.entries(I.CLAIM_RESOLUTIONS).map(([k, l]) => `<button type="button" class="optcard stack ${k === rsKind ? 'active' : ''}" data-v="${k}" onclick="PPL.rsPick('${k}')"><b>${esc(l.split(' — ')[0])}</b><small>${{ exchanged: 'New phone received — enter its IMEI', refunded: 'Supplier paid you back', repaired: 'Same phone fixed and returned', rejected: 'Supplier refused the claim' }[k]}</small></button>`).join('')}</div></div>
      <div data-rs="exchanged" class="formgrid" style="margin-top:12px">
        <div class="field"><label for="rsImei1">New IMEI 1</label><input id="rsImei1" class="mono" inputmode="numeric" maxlength="20" oninput="DEV.imeiHint(this,'rsH1')"><div class="helper" id="rsH1"></div><div class="ferr" data-err="imei1"></div></div>
        <div class="field"><label for="rsImei2">New IMEI 2 <span class="opt">optional</span></label><input id="rsImei2" class="mono" inputmode="numeric" maxlength="20" oninput="DEV.imeiHint(this,'rsH2')"><div class="helper" id="rsH2"></div><div class="ferr" data-err="imei2"></div></div>
        <div class="field full"><label for="rsSw">Supplier warranty on the replacement</label><input id="rsSw" type="date" value="${esc(u.supplierWarrantyUntil || '')}"><input type="hidden" id="rsBase" value="${I.todayStr()}">${DEV.quickDates('rsSw', 'rsBase')}<div class="ferr" data-err="supplierWarrantyUntil"></div>
          <div class="helper">${c.unitPrevStatus === 'sold' ? `The replacement is recorded as sold to <b>${esc(u.sale.customerName)}</b> with the same customer warranty.` : 'The replacement goes back into stock.'}</div></div>
      </div>
      <div data-rs="refunded" class="formgrid" style="margin-top:12px">
        <div class="field"><label for="rsAmt">Amount refunded</label><div class="inputgroup"><span class="addon left">$</span><input id="rsAmt" inputmode="decimal" value="${TSMoney.toInput(u.costMinor, 'USD')}"></div><div class="ferr" data-err="refund"></div></div>
        <div class="field" style="align-self:end"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="rsCash" checked> Received in cash (adds to drawer)</label></div>
        ${c.unitPrevStatus === 'sold' ? `<div class="field full"><div class="notice">${icon('alert')}<span>This phone was sold to <b>${esc(u.sale.customerName)}</b>. Settle with the customer separately (refund or another phone).</span></div></div>` : ''}
      </div>
      <div class="field" style="margin-top:12px"><label for="rsNote">Note <span class="opt" id="rsNoteOpt">optional</span></label><textarea id="rsNote" placeholder="e.g. Supplier reference, reason given"></textarea><div class="ferr" data-err="note"></div></div>
      <div class="field" style="margin-top:12px"><label for="rsDate">Date</label><input id="rsDate" type="date" value="${I.todayStr()}"></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="PPL.saveResolve('${c.id}')">${icon('check')}Save result</button>`, { size: 'wide' });
    rsPick(rsKind);
  }
  function rsPick(k) {
    rsKind = k;
    $$('#rsKinds .optcard').forEach((b) => b.classList.toggle('active', b.dataset.v === k));
    $$('[data-rs]').forEach((el) => el.classList.toggle('hide', el.dataset.rs !== k));
    $('#rsNoteOpt').textContent = k === 'rejected' ? 'required — supplier\'s reason' : 'optional';
  }
  function saveResolve(id) {
    const opts = { date: $('#rsDate').value, note: $('#rsNote').value };
    if (rsKind === 'exchanged') opts.replacement = { imei1: $('#rsImei1').value, imei2: $('#rsImei2').value, supplierWarrantyUntil: $('#rsSw').value };
    if (rsKind === 'refunded') {
      const a = DEV.pm($('#rsAmt').value);
      if (!Number.isInteger(a) || a < 0) { showErrors({ refund: 'Enter the refunded amount' }, $('#modalBody')); return; }
      opts.refundMinor = a; opts.cashRefund = $('#rsCash').checked;
    }
    if (rsKind === 'rejected' && !opts.note.trim()) { showErrors({ note: 'Add the supplier\'s reason' }, $('#modalBody')); return; }
    try {
      const r = Inv.resolveClaim(id, rsKind, opts);
      closeModal();
      toast(r.replacement ? `Exchanged — new phone ${r.replacement.id} recorded` : `Claim ${id}: ${I.CLAIM_RESOLUTIONS[rsKind]}`, 'ok', r.replacement ? { action: { label: 'View', fn: () => DEV.open(r.replacement.id) } } : {});
      render.keepScroll = true; render(); Drawer.refresh();
    } catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); else toast(e.message, 'bad'); }
  }

  pages.customers = customersPage;
  pages.purchases = suppliersPage;

  return { histFilter, customer, cfilter, personForm, savePerson, removePerson, exportCustomers, supplier, sfilter, claimFilter, claimLine, resolve, rsPick, saveResolve };
})();
