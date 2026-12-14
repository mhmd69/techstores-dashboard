/*
 * Products & inventory: catalog + IMEI-tracked phones (buy from supplier, sell to customer, warranty).
 * Overrides legacy pages.products, openProductModal and addCart. Prototype only.
 */
const DEV = (() => {
  'use strict';
  const I = TSInv, M = TSMoney;
  const S = () => Inv.state;
  const ui = { q: '', status: 'in_stock', wq: '', wf: 'customer' };

  /* ---------- small helpers (shared with people/repairs UIs) ---------- */
  const pm = (v) => { const t = String(v == null ? '' : v).trim(); if (!t) return null; try { return M.parseMinor(t, 'USD'); } catch (e) { return NaN; } };
  const usd = (m) => fmt.money(m || 0, 'USD');
  const d = (s) => (I.isDate(s) ? new Date(s + 'T00:00:00').toLocaleDateString(LOC(), { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const imeiCell = (u) => `<div class="mono" style="font-size:12px">${esc(I.formatImei(u.imei1))}</div>${u.imei2 ? `<div class="mono cellsub">${esc(I.formatImei(u.imei2))}</div>` : ''}`;
  const unitStatus = (st) => { const x = I.UNIT_STATUS[st]; return `<span class="badge dot ${x.tone}">${x.label}</span>`; };
  const spec = (u) => `${u.storageGb >= 1024 ? u.storageGb / 1024 + 'TB' : u.storageGb + 'GB'} · ${esc(u.color)}${u.condition && u.condition !== 'New' ? ' · ' + esc(u.condition) : ''}${u.batteryHealth != null ? ' · ' + batt(u) : ''}`;
  /* battery chip: 87% coloured by health */
  const batt = (u, long) => { const b = I.batteryState(u.batteryHealth); if (!b) return ''; return `<span class="batt ${b.state}" title="Battery health${u.batteryCycles != null ? ' · ' + u.batteryCycles + ' cycles' : ''}">${icon('battery')}<bdi dir="ltr">${u.batteryHealth}%</bdi>${long ? ` <span class="battlbl">${b.label}</span>` : ''}</span>`; };
  function warrantyBadge(until, opts = {}) {
    const w = I.warrantyStatus(until);
    if (w.state === 'none') return `<span class="badge muted">${opts.noneText || 'No warranty'}</span>`;
    if (w.state === 'expired') return `<span class="badge bad" title="Ended ${d(until)}">${icon('shield')}Expired</span>`;
    const left = w.daysLeft > 60 ? Math.round(w.daysLeft / 30) + ' mo' : w.daysLeft + ' d';
    return `<span class="badge ${w.state === 'expiring' ? 'warn' : 'ok'}" title="Until ${d(until)}">${icon('shield')}${left} left</span>`;
  }
  /** Warranty that matters to the shop now: customer warranty once sold, supplier warranty before. */
  const relevantWarranty = (u) => (u.sale ? u.sale.warrantyUntil : u.supplierWarrantyUntil);
  const quickDates = (target, base) => `<div class="quick" style="margin-top:6px">${[['+3 months', 3], ['+6 months', 6], ['+1 year', 12], ['+2 years', 24]].map(([l, m]) => `<button type="button" class="chip" onclick="DEV.setDate('${target}',${m},'${base}')">${l}</button>`).join('')}<button type="button" class="chip" onclick="DEV.setDate('${target}',0)">None</button></div>`;
  function setDate(target, months, baseId) {
    const el = $('#' + target);
    if (!months) { el.value = ''; return; }
    const b = baseId && $('#' + baseId) && I.isDate($('#' + baseId).value) ? $('#' + baseId).value : I.todayStr();
    el.value = I.addMonths(b, months);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const kpi = (l, v, sub, ic, tone = '', click = '') => `<div class="card kpi ${click ? 'clickable' : ''}" ${click ? `onclick="${click}" tabindex="0" role="button"` : ''}><div class="kpihead">${l}<span class="kicon ${tone}">${icon(ic)}</span></div><div class="value">${v}</div><div class="sub">${sub}</div></div>`;
  const pageHead = (eyebrow, title, sub, actions) => `<div class="pagehead"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><div class="sub">${sub}</div></div><div class="actions">${actions}</div></div>`;
  const tabbar = (pageId, tabs, cur) => `<div class="tabbar" role="tablist">${tabs.map(([id, ic, label, n, alert]) => `<button class="tabbtn ${cur === id ? 'active' : ''}" role="tab" aria-selected="${cur === id}" onclick="go('${pageId}','${id}')">${icon(ic)}${label}${n != null ? `<span class="count ${alert ? 'alert' : ''}">${n}</span>` : ''}</button>`).join('')}</div>`;

  /* ---------- page ---------- */
  function page() {
    const tab = Route.tab || 'catalog';
    const units = S().units;
    const inStock = units.filter((u) => u.status === 'in_stock');
    const mk = I.todayStr().slice(0, 7);
    const soldMonth = units.filter((u) => u.sale && u.sale.date.slice(0, 7) === mk && ['sold', 'with_supplier'].includes(u.status));
    const soldProfit = soldMonth.reduce((a, u) => a + u.sale.priceMinor - u.costMinor, 0);
    const expiring = units.filter((u) => u.sale && I.warrantyStatus(u.sale.warrantyUntil).state === 'expiring').length;
    const body = { catalog, devices, warranty }[tab] || catalog;
    return pageHead('Store management', 'Products &amp; inventory', 'Catalog, stock and every phone by IMEI — who you bought it from, who you sold it to and its warranty.',
      `<button class="btn" onclick="DEV.exportCsv()">${icon('download')}Export phones</button>
       <button class="btn" onclick="DEV.sell()">${icon('tag')}Sell phone</button>
       <button class="btn" onclick="DEV.generalProduct()">${icon('box')}Add product</button>
       <button class="btn primary" onclick="DEV.addPhone()">${icon('phone')}Add phone (IMEI)</button>`) +
      `<div class="grid kpis">
        ${kpi('Catalog products', products.length, `${products.filter((p) => p.serialized).length} tracked by IMEI · ${products.filter((p) => p.stock > 0 && p.stock < 5).length} low stock`, 'box', '', "go('products','catalog')")}
        ${kpi('Phones in stock', inStock.length, `<span class="sensitive">${usd(inStock.reduce((a, u) => a + u.costMinor, 0))}</span> at cost`, 'phone', 'ok', "DEV.filter('status','in_stock');go('products','devices')")}
        ${kpi('Phones sold · month', soldMonth.length, `<span class="sensitive">${usd(soldProfit)}</span> gross profit`, 'tag', 'purple', "DEV.filter('status','sold');go('products','devices')")}
        ${kpi('Warranties ending ≤30 days', expiring, 'Customer warranties', 'shield', expiring ? 'warn' : 'ok', "go('products','warranty')")}
      </div>` +
      tabbar('products', [['catalog', 'box', 'Catalog', products.length], ['devices', 'phone', 'Phones by IMEI', units.length], ['warranty', 'shield', 'Warranty', expiring || null, true]], tab) +
      body();
  }

  /* ---------- catalog ---------- */
  const CATS = ['Accessories', 'Audio', 'Chargers & cables', 'Cases & protection', 'Smartphones', 'Tablets', 'Smart watches', 'Laptops', 'Gaming', 'Other'];
  const CAT_ICON = { Accessories: '🎧', Audio: '🎧', 'Chargers & cables': '🔌', 'Cases & protection': '🛡️', Smartphones: '📱', Tablets: '📲', 'Smart watches': '⌚', Laptops: '💻', Gaming: '🎮', Other: '📦' };
  function catalog() {
    const cats = [...new Set(products.map((p) => p.category))];
    return `<div class="card panel"><div class="paneltitle"><h3>Product catalog</h3><small>Buying stock from a supplier adds it here automatically</small></div>
      <div class="filterbar"><div class="searchfield" style="flex:1;max-width:380px">${icon('search')}<input id="productSearch" placeholder="Search name, brand, color, SKU, supplier…" value="${esc(ui.cq || '')}" oninput="filterProducts()"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${['All', ...cats].map((c) => `<button class="chip ${(ui.cat || 'All') === c ? 'active' : ''}" onclick="DEV.setCat('${esc(c)}')">${esc(c)}<span class="count">${c === 'All' ? products.length : products.filter((p) => p.category === c).length}</span></button>`).join('')}</div></div>
      <div id="productTable">${catalogTable(ui.cq || '')}</div></div>`;
  }
  function setCat(c) { ui.cat = c; render.keepScroll = true; render(); }
  function catalogTable(q) {
    q = String(q || '').toLowerCase();
    const list = products.filter((p) => (ui.cat || 'All') === 'All' || p.category === ui.cat)
      .filter((p) => [p.name, p.sku, p.category, p.brand, p.model, p.color, p.supplierId ? Inv.supplierName(p.supplierId) : ''].join(' ').toLowerCase().includes(q));
    if (!list.length) return `<div class="empty">${icon('search')}<b>No products found</b><div style="margin-top:12px"><button class="btn primary sm" onclick="DEV.generalProduct()">${icon('plus')}Add product</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Product</th><th>Brand · color</th><th>Supplier</th><th class="r">Stock</th><th class="r">Cost / price</th><th>Warranty</th><th>Status</th><th></th></tr></thead><tbody>${list.map((p) => {
      const st = p.stock === 0 ? status('Out of stock') : p.stock < 5 ? status('Low stock') : status('In stock');
      const w = p.serialized ? '<span class="badge outline">Per phone</span>' : p.warrantyUntil ? warrantyBadge(p.warrantyUntil) : p.warrantyMonths ? `<span class="badge ok">${icon('shield')}${p.warrantyMonths} mo</span>` : '<span class="muted">None</span>';
      const sup = p.serialized ? (S().units.find((u) => u.sku === p.sku) || {}).supplierId : p.supplierId;
      return `<tr class="clickrow" onclick="${p.serialized ? `DEV.showSku('${esc(p.sku)}')` : `DEV.product('${esc(p.sku)}')`}">
        <td><div class="product"><span class="prodimg">${p.icon}</span><div><b>${esc(p.name)}</b><div class="cellsub"><span class="mono">${esc(p.sku)}</span> · ${esc(p.category)}${p.serialized ? ` · ${icon('barcode')}IMEI` : ''}</div></div></div></td>
        <td>${p.brand || p.color ? `<div class="cellmain">${esc(p.brand || '—')}</div><div class="cellsub">${esc(p.color || '')}${p.model ? ' · ' + esc(p.model) : ''}</div>` : '<span class="muted">—</span>'}</td>
        <td>${sup ? `<a href="#" onclick="event.stopPropagation();PPL.supplier('${sup}');return false">${esc(Inv.supplierName(sup))}</a>` : '<span class="muted">—</span>'}</td>
        <td class="r"><b>${p.stock}</b></td><td class="r"><div class="sensitive cellsub">${money(p.cost || 0)}</div><b>${money(p.price)}</b></td><td>${w}</td><td>${st}</td>
        <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap">${p.serialized
          ? `<button class="tinybtn" onclick="DEV.addPhone({name:'${esc(baseName(p))}'})">${icon('plus')}Phone</button><button class="tinybtn" ${p.stock ? '' : 'disabled'} onclick="DEV.sell({sku:'${esc(p.sku)}'})">Sell</button>`
          : `<button class="tinybtn" title="Buy more from a supplier" onclick="DEV.restock('${esc(p.sku)}')">${icon('truck')}Buy more</button><button class="tinybtn" aria-label="Edit" title="Edit" onclick="DEV.editProduct('${esc(p.sku)}')">${icon('edit')}</button>`}</div></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  const baseName = (p) => { const u = S().units.find((x) => x.sku === p.sku); return u ? u.name : p.name.replace(/\s*\d+\s*(GB|TB)\b/i, ''); };
  function showSku(sku) { ui.q = sku; ui.status = 'all'; go('products', 'devices'); }

  /* ---------- devices ---------- */
  function filteredUnits() {
    const q = ui.q.trim().toLowerCase(), qd = I.cleanImei(q);
    return S().units.filter((u) => {
      if (ui.status !== 'all' && u.status !== ui.status) return false;
      if (!q) return true;
      const hay = [u.id, u.name, u.productName, u.sku, u.color, u.storageGb + 'gb', u.imei1, u.imei2, Inv.supplierName(u.supplierId), u.sale ? u.sale.customerName + ' ' + u.sale.customerPhone + ' ' + u.sale.saleId : ''].join(' ').toLowerCase();
      return hay.includes(q) || (/^\d{3,}$/.test(qd) && (u.imei1.includes(qd) || (u.imei2 || '').includes(qd)));
    });
  }
  function devices() {
    return `<div class="card panel"><div class="filterbar">
        <div class="searchfield" style="flex:1;max-width:420px">${icon('search')}<input id="dvSearch" placeholder="Search IMEI, model, color, customer, supplier…" value="${esc(ui.q)}" oninput="DEV.filter('q',this.value)"></div>
        <div id="dvChips" style="display:flex;gap:6px;flex-wrap:wrap">${chips()}</div></div>
      <div id="dvTable">${unitTable(filteredUnits())}</div></div>`;
  }
  function chips() {
    const all = S().units;
    return [['all', 'All', all.length], ...Object.keys(I.UNIT_STATUS).map((k) => [k, I.UNIT_STATUS[k].label, all.filter((u) => u.status === k).length])]
      .filter(([k, , n]) => k === 'all' || n || k === ui.status)
      .map(([k, l, n]) => `<button class="chip ${ui.status === k ? 'active' : ''}" onclick="DEV.filter('status','${k}')">${l}<span class="count">${n}</span></button>`).join('');
  }
  let qTimer;
  function filter(k, v) {
    ui[k] = v;
    const paint = () => { const t = $('#dvTable'); if (t) t.innerHTML = unitTable(filteredUnits()); const c = $('#dvChips'); if (c) c.innerHTML = chips(); };
    if (k === 'q') { clearTimeout(qTimer); qTimer = setTimeout(paint, 120); } else paint();
  }
  function unitTable(list, opts = {}) {
    if (!list.length) return `<div class="empty">${icon('phone')}<b>No phones found</b>${opts.emptyText || 'Try another search or add a phone you bought.'}${opts.noButton ? '' : `<div style="margin-top:12px"><button class="btn primary sm" onclick="DEV.addPhone()">${icon('plus')}Add phone</button></div>`}</div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Phone</th><th>IMEI 1 / IMEI 2</th>${opts.hideSupplier ? '' : '<th>Bought from</th>'}<th>${opts.hideSupplier ? 'Bought' : 'Customer'}</th><th class="r">Cost / price</th><th>Warranty</th><th>Status</th><th></th></tr></thead><tbody>${list.slice(0, opts.limit || 300).map((u) => `
      <tr class="clickrow" onclick="DEV.open('${u.id}')">
        <td><div class="cellmain">${esc(u.name)}</div><div class="cellsub">${spec(u)} · <span class="mono">${u.id}</span></div></td>
        <td>${imeiCell(u)}</td>
        ${opts.hideSupplier ? '' : `<td><a href="#" onclick="event.stopPropagation();PPL.supplier('${u.supplierId}');return false" class="cellmain">${esc(Inv.supplierName(u.supplierId))}</a><div class="cellsub">${d(u.purchaseDate)}</div></td>`}
        <td>${opts.hideSupplier ? `<div class="cellmain">${d(u.purchaseDate)}</div><div class="cellsub">${u.sale ? 'Sold to ' + esc(u.sale.customerName) : ''}</div>` : u.sale ? `<a href="#" onclick="event.stopPropagation();PPL.customer('${u.sale.customerId}');return false" class="cellmain">${esc(u.sale.customerName)}</a><div class="cellsub">${esc(u.sale.customerPhone)} · ${d(u.sale.date)}</div>` : '<span class="muted">—</span>'}</td>
        <td class="r"><div class="sensitive">${usd(u.costMinor)}</div><div class="cellsub">${u.sale ? 'sold ' + usd(u.sale.priceMinor) : usd(u.priceMinor)}</div></td>
        <td>${warrantyBadge(relevantWarranty(u))}<div class="cellsub">${u.sale ? 'Customer' : 'Supplier'}</div></td>
        <td>${unitStatus(u.status)}</td>
        <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap">${u.status === 'in_stock' ? `<button class="tinybtn" onclick="DEV.sell({unitId:'${u.id}'})">${icon('tag')}Sell</button>` : ''}<button class="tinybtn" aria-label="Box sticker" title="Print box sticker (IMEI barcode)" onclick="DEV.sticker('${u.id}')">${icon('tag')}</button><button class="tinybtn" aria-label="Print description" title="Print description (no customer data)" onclick="DEV.describe('${u.id}')">${icon('printer')}</button></div></td>
      </tr>`).join('')}</tbody></table></div>${list.length > (opts.limit || 300) ? `<div class="helper" style="margin-top:8px">Showing the first ${opts.limit || 300} of ${list.length}. Refine the search.</div>` : ''}`;
  }

  /* ---------- warranty tab ---------- */
  function warranty() {
    const today = I.todayStr();
    const cust = S().units.filter((u) => u.sale && ['sold', 'with_supplier'].includes(u.status) && u.sale.warrantyUntil).map((u) => ({ u, until: u.sale.warrantyUntil, w: I.warrantyStatus(u.sale.warrantyUntil, today) }));
    const sup = S().units.filter((u) => ['in_stock', 'sold'].includes(u.status) && u.supplierWarrantyUntil).map((u) => ({ u, until: u.supplierWarrantyUntil, w: I.warrantyStatus(u.supplierWarrantyUntil, today) }));
    const want = (st) => (ui.wq ? st === ui.wq : st === 'active' || st === 'expiring');
    const list = (ui.wf === 'customer' ? cust : sup).filter((x) => want(x.w.state)).sort((a, b) => a.until.localeCompare(b.until));
    const cnt = (arr, st) => arr.filter((x) => x.w.state === st).length;
    const src = ui.wf === 'customer' ? cust : sup;
    return `<div class="grid two" style="margin-bottom:16px">
        <div class="card panel"><div class="paneltitle"><h3>${icon('users')}Customer warranties</h3><small>What you promised buyers</small></div>
          <div class="statline"><span>Active</span><b>${cnt(cust, 'active') + cnt(cust, 'expiring')}</b></div><div class="statline"><span>Ending within 30 days</span><b>${cnt(cust, 'expiring')}</b></div><div class="statline"><span>Expired</span><b>${cnt(cust, 'expired')}</b></div></div>
        <div class="card panel"><div class="paneltitle"><h3>${icon('truck')}Supplier warranties</h3><small>What suppliers promised you</small></div>
          <div class="statline"><span>Phones you can still claim</span><b>${cnt(sup, 'active') + cnt(sup, 'expiring')}</b></div><div class="statline"><span>Ending within 30 days</span><b>${cnt(sup, 'expiring')}</b></div><div class="statline"><span>Open defect claims</span><b>${S().claims.filter((c) => c.status === 'open').length}</b></div></div>
      </div>
      <div class="card panel"><div class="filterbar">
        <div class="seg"><button class="${ui.wf === 'customer' ? 'active' : ''}" onclick="DEV.wset('wf','customer')">${icon('users')}Customer</button><button class="${ui.wf === 'supplier' ? 'active' : ''}" onclick="DEV.wset('wf','supplier')">${icon('truck')}Supplier</button></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${[['', 'Active', cnt(src, 'active') + cnt(src, 'expiring')], ['expiring', 'Ending ≤30 days', cnt(src, 'expiring')], ['expired', 'Expired', cnt(src, 'expired')]].map(([k, l, n]) => `<button class="chip ${ui.wq === k ? 'active' : ''}" onclick="DEV.wset('wq','${k}')">${l}<span class="count">${n}</span></button>`).join('')}</div></div>
        ${list.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>Phone</th><th>IMEI</th><th>${ui.wf === 'customer' ? 'Customer' : 'Supplier'}</th><th>Warranty until</th><th>Left</th><th></th></tr></thead><tbody>${list.map(({ u, until }) => `
          <tr class="clickrow" onclick="DEV.open('${u.id}')"><td><div class="cellmain">${esc(u.name)}</div><div class="cellsub">${spec(u)}</div></td><td class="mono">${esc(I.formatImei(u.imei1))}</td>
          <td>${ui.wf === 'customer' ? `<div class="cellmain">${esc(u.sale.customerName)}</div><div class="cellsub">${esc(u.sale.customerPhone)}</div>` : `<div class="cellmain">${esc(Inv.supplierName(u.supplierId))}</div><div class="cellsub">${unitStatus(u.status)}</div>`}</td>
          <td><b>${d(until)}</b></td><td>${warrantyBadge(until)}</td>
          <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap"><button class="tinybtn" onclick="DEV.editWarranty('${u.id}','${ui.wf}')">${icon('calendar')}Change date</button>${ui.wf === 'customer' ? `<button class="tinybtn" onclick="REP.form({imei:'${u.imei1}'})">${icon('wrench')}Repair</button>` : I.claimBlocker(u) ? '' : `<button class="tinybtn" onclick="DEV.claim('${u.id}')">${icon('alert')}Defect</button>`}</div></td></tr>`).join('')}</tbody></table></div>`
          : `<div class="empty">${icon('shield')}<b>Nothing here</b>No ${ui.wf} warranties in this group.</div>`}
      </div>`;
  }
  function wset(k, v) { ui[k] = v; render.keepScroll = true; render(); }

  /* ---------- device drawer ---------- */
  function open(id) { Drawer.show(() => drawer(id)); }
  function drawer(id) {
    const u = Inv.getUnit(id);
    if (!u) return null;
    const sup = Inv.supplier(u.supplierId) || { name: '—' };
    const repairs = S().repairs.filter((r) => r.unitId === u.id || (r.imei && (r.imei === u.imei1 || r.imei === u.imei2)));
    const claims = S().claims.filter((c) => c.unitId === u.id);
    const profit = u.sale ? u.sale.priceMinor - u.costMinor : null;
    const blocker = I.claimBlocker(u);
    const link = (fn, id2, text) => `<a href="#" onclick="${fn}('${id2}');return false">${esc(text)}</a>`;
    return {
      head: `<div><h2>${esc(u.name)} ${unitStatus(u.status)}${u.sample ? '<span class="badge muted">Sample</span>' : ''}</h2><div class="sub" style="margin-top:5px">${spec(u)} · <span class="mono">${u.id}</span> · ${esc(u.productName)}</div></div>`,
      body: `
        ${u.batteryHealth != null || u.batteryCycles != null ? `<div class="dsection"><h4>Battery</h4><div class="kv">
          <div><small>Battery health</small><b>${u.batteryHealth != null ? batt(u, true) : '—'}</b></div>
          <div><small>Charge cycles</small><b>${u.batteryCycles != null ? u.batteryCycles : '—'}</b></div>
        </div></div>` : ''}
        <div class="dsection"><h4>IMEI</h4><div class="kv">
          <div><small>IMEI 1</small><b class="mono">${esc(I.formatImei(u.imei1))}</b> <button class="tinybtn" onclick="copyText('${u.imei1}','IMEI copied')">${icon('copy')}</button></div>
          <div><small>IMEI 2</small><b class="mono">${u.imei2 ? esc(I.formatImei(u.imei2)) : '—'}</b> ${u.imei2 ? `<button class="tinybtn" onclick="copyText('${u.imei2}','IMEI copied')">${icon('copy')}</button>` : ''}</div>
          ${u.replacesId ? `<div class="full"><small>Replacement for</small><b>${link('DEV.open', u.replacesId, u.replacesId)}</b></div>` : ''}
          ${u.replacedById ? `<div class="full"><small>Exchanged — replaced by</small><b>${link('DEV.open', u.replacedById, u.replacedById)}</b></div>` : ''}
        </div></div>
        <div class="dsection"><h4>Bought from supplier</h4><div class="kv">
          <div><small>Supplier</small><b>${u.supplierId ? link('PPL.supplier', u.supplierId, sup.name) : '—'}</b><div class="cellsub">${esc(sup.phone || '')}</div></div>
          <div><small>Purchase date</small><b>${d(u.purchaseDate)}</b></div>
          <div><small>Cost</small><b class="sensitive">${usd(u.costMinor)}</b></div>
          <div><small>Selling price</small><b>${usd(u.priceMinor)}</b></div>
          <div class="full"><small>Supplier warranty</small><b>${u.supplierWarrantyUntil ? d(u.supplierWarrantyUntil) : 'None recorded'}</b> ${warrantyBadge(u.supplierWarrantyUntil)} <button class="tinybtn" onclick="DEV.editWarranty('${u.id}','supplier')">${icon('calendar')}Change</button></div>
        </div></div>
        ${u.sale ? `<div class="dsection"><h4>Sold to customer</h4><div class="kv">
          <div><small>Customer</small><b>${link('PPL.customer', u.sale.customerId, u.sale.customerName)}</b><div class="cellsub"><a href="tel:${esc(u.sale.customerPhone)}">${esc(u.sale.customerPhone)}</a></div></div>
          <div><small>Sale date</small><b>${d(u.sale.date)}</b><div class="cellsub">${esc(u.sale.saleId)} · ${esc(u.sale.method)}</div></div>
          <div><small>Sold for</small><b>${usd(u.sale.priceMinor)}</b></div>
          <div><small>Gross profit</small><b class="sensitive" style="color:${profit >= 0 ? 'var(--ok-text)' : 'var(--bad-text)'}">${usd(profit)}</b></div>
          <div class="full"><small>Customer warranty</small><b>${u.sale.warrantyUntil ? d(u.sale.warrantyUntil) : 'No warranty'}</b> ${warrantyBadge(u.sale.warrantyUntil)} <button class="tinybtn" onclick="DEV.editWarranty('${u.id}','customer')">${icon('calendar')}Change</button></div>
          ${u.sale.notes ? `<div class="full"><small>Sale note</small><b style="font-weight:500">${esc(u.sale.notes)}</b></div>` : ''}
        </div></div>` : ''}
        ${claims.length ? `<div class="dsection"><h4>Supplier claims</h4>${claims.map((c) => PPL.claimLine(c)).join('')}</div>` : ''}
        ${repairs.length ? `<div class="dsection"><h4>Repairs</h4>${repairs.map((r) => REP.line(r)).join('')}</div>` : ''}
        ${u.notes ? `<div class="dsection"><h4>Notes</h4><p style="margin:0">${esc(u.notes)}</p></div>` : ''}
        <div class="dsection"><h4>History</h4><div class="timeline">${u.history.slice().reverse().map((h) => `<div class="tl"><b>${esc(h.event)}</b> <small>· ${d(h.date)}</small></div>`).join('')}</div></div>`,
      foot: `${u.status === 'in_stock' ? `<button class="btn primary" onclick="DEV.sell({unitId:'${u.id}'})">${icon('tag')}Sell this phone</button>` : ''}
        ${u.sale && u.status === 'sold' ? `<button class="btn" onclick="DEV.receipt('${u.id}')">${icon('printer')}Sale receipt</button>` : ''}
        <button class="btn" ${blocker ? `disabled title="${esc(blocker)}"` : ''} onclick="DEV.claim('${u.id}')">${icon('alert')}Report defect</button>
        <button class="btn" onclick="REP.form({imei:'${u.imei1}'})">${icon('wrench')}New repair</button>
        <span style="flex:1"></span>
        ${['in_stock', 'sold'].includes(u.status) ? `<button class="btn ghost" onclick="DEV.edit('${u.id}')">${icon('edit')}Edit</button>` : ''}
        <button class="btn ghost" onclick="DEV.sticker('${u.id}')">${icon('tag')}Box sticker</button>
        <button class="btn ghost" onclick="DEV.describe('${u.id}')">${icon('printer')}Print description</button>`
    };
  }

  /* ---------- add / edit phone ---------- */
  let addKey = null;
  function phoneForm(u, prefill) {
    const v = u || prefill || {};
    const names = [...new Set(S().units.map((x) => x.name))].sort();
    const supSel = v.supplierId || (S().suppliers[0] || {}).id || '__new';
    return `<datalist id="dvNames">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <datalist id="dvColors">${[...new Set([...I.COLORS, ...S().units.map((x) => x.color)])].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="formsection"><div class="flabel">1 · Phone</div><div class="formgrid">
        <div class="field full"><label for="dvName">Phone name / model</label><input id="dvName" list="dvNames" autocomplete="off" placeholder="e.g. iPhone 16 Pro Max" value="${esc(v.name || '')}"><div class="ferr" data-err="name"></div></div>
        <div class="field full"><label>Storage</label><div class="seg" id="dvGb">${I.STORAGE.map((g) => `<button type="button" data-v="${g}" class="${Number(v.storageGb || 0) === g ? 'active' : ''}" onclick="DEV.pickGb(${g})"><bdi dir="ltr">${g >= 1024 ? g / 1024 + ' TB' : g + ' GB'}</bdi></button>`).join('')}</div><input type="hidden" id="dvGbVal" value="${v.storageGb || ''}"><div class="ferr" data-err="storageGb"></div></div>
        <div class="field"><label for="dvColor">Color</label><input id="dvColor" list="dvColors" autocomplete="off" placeholder="e.g. Natural Titanium" value="${esc(v.color || '')}"><div class="ferr" data-err="color"></div></div>
        <div class="field"><label for="dvCond">Condition</label><select id="dvCond">${['New', 'Used — like new', 'Used', 'Refurbished'].map((c) => `<option ${v.condition === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label for="dvBatt">Battery health <span class="opt">optional · Settings → Battery</span></label><div class="inputgroup"><input id="dvBatt" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="e.g. 87" value="${v.batteryHealth != null ? v.batteryHealth : ''}" oninput="DEV.battHint()"><span class="addon">%</span></div>
          <div class="battchips" id="dvBattChips">${[100, 95, 90, 85, 80].map((n) => `<button type="button" class="tinybtn" data-n="${n}" onclick="$('#dvBatt').value='${n}';DEV.battHint()"><bdi dir="ltr">${n}%</bdi></button>`).join('')}</div><div class="helper" id="dvBattHint"></div><div class="ferr" data-err="batteryHealth"></div></div>
        <div class="field"><label for="dvCycles">Charge cycles <span class="opt">optional</span></label><input id="dvCycles" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="e.g. 320" value="${v.batteryCycles != null ? v.batteryCycles : ''}"><div class="helper">iPhone: Settings → Battery → Battery Health</div><div class="ferr" data-err="batteryCycles"></div></div>
        <div class="field"><label for="dvImei1">IMEI 1</label><input id="dvImei1" class="mono" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="15 digits — dial *#06#" value="${esc(u ? u.imei1 : '')}" oninput="DEV.imeiHint(this,'dvImei1Hint')"><div class="helper" id="dvImei1Hint"></div><div class="ferr" data-err="imei1"></div></div>
        <div class="field"><label for="dvImei2">IMEI 2 <span class="opt">dual-SIM / eSIM</span></label><input id="dvImei2" class="mono" inputmode="numeric" maxlength="20" autocomplete="off" placeholder="Optional" value="${esc(u ? u.imei2 : '')}" oninput="DEV.imeiHint(this,'dvImei2Hint')"><div class="helper" id="dvImei2Hint"></div><div class="ferr" data-err="imei2"></div></div>
      </div></div>
      <div class="formsection"><div class="flabel">2 · Bought from</div><div class="formgrid">
        <div class="field"><label for="dvSup">Supplier / person</label><select id="dvSup" ${u ? 'disabled' : ''} onchange="DEV.supChanged()">${S().suppliers.map((s) => `<option value="${s.id}" ${s.id === supSel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="__new" ${supSel === '__new' ? 'selected' : ''}>＋ Someone new…</option></select><div class="ferr" data-err="supplier"></div></div>
        <div class="field"><label for="dvDate">Purchase date</label><input id="dvDate" type="date" max="${I.todayStr()}" value="${esc(v.purchaseDate || I.todayStr())}"><div class="ferr" data-err="purchaseDate"></div></div>
        <div class="field ${supSel === '__new' ? '' : 'hide'}" data-newsup><label for="dvSupName">Name</label><input id="dvSupName" placeholder="Shop or person name"></div>
        <div class="field ${supSel === '__new' ? '' : 'hide'}" data-newsup><label for="dvSupPhone">Phone <span class="opt">optional</span></label><input id="dvSupPhone" inputmode="tel" placeholder="03 123 456"></div>
        <div class="field"><label for="dvCost">Purchase cost</label><div class="inputgroup"><span class="addon left">$</span><input id="dvCost" inputmode="decimal" placeholder="0.00" value="${v.costMinor != null ? M.toInput(v.costMinor, 'USD') : ''}" oninput="DEV.marginHint()"></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="dvPrice">Selling price</label><div class="inputgroup"><span class="addon left">$</span><input id="dvPrice" inputmode="decimal" placeholder="0.00" value="${v.priceMinor != null ? M.toInput(v.priceMinor, 'USD') : ''}" oninput="DEV.marginHint()"></div><div class="helper" id="dvMargin"></div><div class="ferr" data-err="price"></div></div>
        <div class="field full"><label for="dvSw">Supplier warranty until <span class="opt">type any date</span></label><input id="dvSw" type="date" value="${esc(v.supplierWarrantyUntil || '')}">${quickDates('dvSw', 'dvDate')}<div class="ferr" data-err="supplierWarrantyUntil"></div></div>
        ${u ? '' : `<div class="field full"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="dvPaid"> Paid in cash from the drawer now (records a USD cash-out)</label></div>`}
        <div class="field full"><label for="dvNotes">Notes <span class="opt">optional</span></label><input id="dvNotes" placeholder="e.g. box sealed, battery 100%" value="${esc(v.notes || '')}"></div>
      </div></div>`;
  }
  function addPhone(prefill = {}) {
    addKey = uid();
    if (prefill.supplierId == null && prefill.supplier) prefill.supplierId = prefill.supplier;
    openModal('Add phone to inventory', phoneForm(null, prefill),
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn" onclick="DEV.savePhone(true)">Save &amp; add another</button><button class="btn" onclick="DEV.savePhone(false)">${icon('check')}Save phone</button><button class="btn primary" id="dvSavePrint" onclick="DEV.savePhone(false, true)">${icon('printer')}Save &amp; print sticker</button>`, { size: 'wide' });
    marginHint();
  }
  function edit(id) {
    const u = Inv.getUnit(id);
    openModal('Edit phone · ' + u.id, phoneForm(u), `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="DEV.saveEdit('${u.id}')">${icon('check')}Save changes</button>`, { size: 'wide' });
    marginHint();
  }
  function battHint() {
    const h = $('#dvBattHint'); if (!h) return;
    const n = I.parseBattery($('#dvBatt').value);
    $$('#dvBattChips button').forEach((c) => c.classList.toggle('active', +c.dataset.n === n));
    if (n == null) { h.innerHTML = ''; return; }
    if (Number.isNaN(n) || n < 1 || n > 100) { h.innerHTML = '<span style="color:var(--warn-text)">Enter a number from 1 to 100</span>'; return; }
    h.innerHTML = batt({ batteryHealth: n }, true);
  }
  function pickGb(g) { $('#dvGbVal').value = g; $$('#dvGb button').forEach((b) => b.classList.toggle('active', +b.dataset.v === g)); const f = $('#dvGb').closest('.field'); f.classList.remove('invalid'); f.querySelector('[data-err]').textContent = ''; }
  function supChanged() { const n = $('#dvSup').value === '__new'; $$('[data-newsup]').forEach((x) => x.classList.toggle('hide', !n)); if (n) $('#dvSupName').focus(); }
  function imeiHint(el, hintId) {
    const c = I.cleanImei(el.value), h = $('#' + hintId);
    if (!c) { h.textContent = ''; return; }
    const err = I.imeiError(c);
    const dup = !err && Inv.findByImei(c);
    h.innerHTML = err ? `<span style="color:var(--warn-text)">${c.length}/15 · ${esc(err)}</span>` : dup ? `<span style="color:var(--bad-text)">Already registered on ${dup.id}</span>` : `<span style="color:var(--ok-text)">${icon('check')}Valid IMEI</span>`;
  }
  function marginHint() {
    battHint();
    const c = pm($('#dvCost') && $('#dvCost').value), p = pm($('#dvPrice') && $('#dvPrice').value), h = $('#dvMargin');
    if (!h) return;
    h.innerHTML = Number.isInteger(c) && Number.isInteger(p) && p > 0 ? `Margin <b class="sensitive">${usd(p - c)}</b> (${fmt.pct(p - c, p)})` : '';
  }
  function readPhone() {
    const sup = $('#dvSup').value;
    return {
      name: $('#dvName').value.trim(), storageGb: Number($('#dvGbVal').value) || null, color: $('#dvColor').value.trim(), condition: $('#dvCond').value,
      imei1: $('#dvImei1').value, imei2: $('#dvImei2').value, purchaseDate: $('#dvDate').value,
      supplierId: sup === '__new' ? null : sup, supplierName: sup === '__new' ? $('#dvSupName').value.trim() : '', supplierPhone: sup === '__new' ? $('#dvSupPhone').value.trim() : '',
      costMinor: pm($('#dvCost').value), priceMinor: pm($('#dvPrice').value), supplierWarrantyUntil: $('#dvSw').value, notes: $('#dvNotes').value,
      batteryHealth: I.parseBattery($('#dvBatt').value), batteryCycles: I.parseBattery($('#dvCycles').value),
      paidCash: $('#dvPaid') ? $('#dvPaid').checked : false
    };
  }
  function savePhone(another, printSticker) {
    const data = readPhone();
    if (Number.isNaN(data.costMinor)) data.costMinor = -1;
    if (Number.isNaN(data.priceMinor)) data.priceMinor = -1;
    try {
      const u = Inv.addUnit(data);
      toast(`${u.productName} added · IMEI ${u.imei1}`, 'ok', { action: { label: 'Print sticker', fn: () => DEV.sticker(u.id) }, duration: 6000 });
      if (another) {
        // keep model, storage, color, supplier, date, prices and warranty; clear IMEIs
        const keep = { ...data, supplierId: u.supplierId };
        openModal('Add phone to inventory', phoneForm(null, keep), $('#modalFoot').innerHTML, { size: 'wide', focus: '#dvImei1' });
        marginHint();
      } else closeModal();
      render.keepScroll = true; render();
      if (printSticker) sticker(u.id, { autoPrint: true });
    } catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  function saveEdit(id) {
    const data = readPhone();
    delete data.supplierId; delete data.paidCash;
    if (Number.isNaN(data.costMinor) || data.costMinor == null) data.costMinor = -1;
    if (Number.isNaN(data.priceMinor)) data.priceMinor = -1;
    try { Inv.updateUnit(id, data); closeModal(); toast('Phone updated', 'ok'); render.keepScroll = true; render(); Drawer.refresh(); }
    catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }

  /* ---------- general products: add (= first purchase), buy more, edit, detail ---------- */
  let gpKey = null;
  const supOptions = (sel) => S().suppliers.map((s) => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('') + `<option value="__new" ${sel === '__new' ? 'selected' : ''}>＋ New supplier…</option>`;
  const supFields = (prefix, sel) => `
    <div class="field"><label for="${prefix}Sup">Supplier — who you bought from</label><select id="${prefix}Sup" onchange="DEV.toggleNewSup('${prefix}')">${supOptions(sel)}</select><div class="ferr" data-err="supplier"></div></div>
    <div class="field"><label for="${prefix}Date">Purchase date</label><input id="${prefix}Date" type="date" max="${I.todayStr()}" value="${I.todayStr()}"><div class="ferr" data-err="date"></div></div>
    <div class="field ${sel === '__new' ? '' : 'hide'}" data-newsup="${prefix}"><label for="${prefix}SupName">Supplier name</label><input id="${prefix}SupName" placeholder="Shop / company"></div>
    <div class="field ${sel === '__new' ? '' : 'hide'}" data-newsup="${prefix}"><label for="${prefix}SupPhone">Supplier phone <span class="opt">optional</span></label><input id="${prefix}SupPhone" inputmode="tel"></div>`;
  function toggleNewSup(prefix) { const n = $('#' + prefix + 'Sup').value === '__new'; $$(`[data-newsup="${prefix}"]`).forEach((x) => x.classList.toggle('hide', !n)); if (n) $('#' + prefix + 'SupName').focus(); }
  const readSup = (prefix) => { const v = $('#' + prefix + 'Sup').value; return v === '__new' ? { supplierId: null, supplierName: $('#' + prefix + 'SupName').value.trim(), supplierPhone: $('#' + prefix + 'SupPhone').value.trim() } : { supplierId: v }; };
  function gpTotals() {
    const q = Number($('#gpQty').value), c = pm($('#gpCost').value), pr = pm($('#gpPrice') ? $('#gpPrice').value : '');
    const box = $('#gpTotals');
    if (!box) return;
    const ok = Number.isInteger(q) && q > 0 && Number.isInteger(c);
    box.innerHTML = ok ? `<div class="kv" style="grid-template-columns:repeat(3,1fr)"><div><small>Total cost</small><b class="sensitive">${usd(q * c)}</b></div><div><small>Value at selling price</small><b>${Number.isInteger(pr) && pr > 0 ? usd(q * pr) : '—'}</b></div><div><small>Profit per piece</small><b class="sensitive" style="color:${pr >= c ? 'var(--ok-text)' : 'var(--bad-text)'}">${Number.isInteger(pr) && pr > 0 ? usd(pr - c) + ' · ' + fmt.pct(pr - c, pr) : '—'}</b></div></div>` : '';
  }
  /** Add a new (non-IMEI) product = record its first purchase from a supplier. */
  function generalProduct(prefill = {}) {
    if (typeof prefill === 'string') { editProduct(prefill); return; }
    gpKey = uid();
    const brands = [...new Set(products.map((p) => p.brand).filter(Boolean))];
    openModal('Add product', `
      <datalist id="gpBrands">${brands.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
      <div class="notice info" style="margin-bottom:14px">${icon('info')}<span>For phones with an IMEI use <a href="#" onclick="closeModal();DEV.addPhone();return false"><b>Add phone (IMEI)</b></a>. Everything else — earphones, chargers, cases, watches, laptops — goes here.</span></div>
      <div class="formsection"><div class="flabel">1 · Product details</div><div class="formgrid">
        <div class="field full"><label for="gpName">Product name</label><input id="gpName" placeholder="e.g. Wireless earphones Pro" value="${esc(prefill.name || '')}"><div class="ferr" data-err="name"></div></div>
        <div class="field"><label for="gpBrand">Company / brand</label><input id="gpBrand" list="gpBrands" placeholder="e.g. Apple, Anker, JBL, Samsung"></div>
        <div class="field"><label for="gpModel">Model <span class="opt">optional</span></label><input id="gpModel" placeholder="e.g. A2084"></div>
        <div class="field"><label for="gpColor">Color</label><input id="gpColor" list="dvColors2" placeholder="e.g. White"><datalist id="dvColors2">${I.COLORS.map((c) => `<option value="${c}">`).join('')}</datalist></div>
        <div class="field"><label for="gpCat">Category</label><select id="gpCat">${CATS.map((c) => `<option>${c}</option>`).join('')}</select></div>
        <div class="field full"><label for="gpDesc">Description <span class="opt">optional — shown on printed labels</span></label><input id="gpDesc" placeholder="e.g. Bluetooth 5.3, noise cancelling, 30h battery"></div>
        <div class="field"><label for="gpSku">SKU / barcode <span class="opt">auto if empty</span></label><input id="gpSku" placeholder="Scan or type"><div class="ferr" data-err="sku"></div></div>
      </div></div>
      <div class="formsection"><div class="flabel">2 · Purchase from supplier</div><div class="formgrid">
        ${supFields('gp', prefill.supplierId || (S().suppliers[0] ? S().suppliers[0].id : '__new'))}
        <div class="field"><label for="gpQty">Quantity bought</label><input id="gpQty" type="number" min="1" step="1" placeholder="e.g. 100" oninput="DEV.gpTotals()"><div class="ferr" data-err="qty"></div></div>
        <div class="field"><label for="gpCost">Cost per piece</label><div class="inputgroup"><span class="addon left">$</span><input id="gpCost" inputmode="decimal" placeholder="0.00" oninput="DEV.gpTotals()"></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="gpPrice">Selling price per piece</label><div class="inputgroup"><span class="addon left">$</span><input id="gpPrice" inputmode="decimal" placeholder="0.00" oninput="DEV.gpTotals()"></div><div class="ferr" data-err="price"></div></div>
        <div class="field" style="align-self:end"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="gpPaid"> Paid in cash from the drawer</label></div>
        <div class="field full" id="gpTotals"></div>
      </div></div>
      <div class="formsection"><div class="flabel">3 · Warranty</div><div class="formgrid">
        <div class="field"><label for="gpWm">Does it have a warranty?</label><select id="gpWm">${[[0, 'No warranty'], [1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year'], [24, '2 years']].map(([m, l]) => `<option value="${m}">${l}</option>`).join('')}</select><div class="helper">Given to buyers from the sale date.</div></div>
        <div class="field"><label for="gpWu">Or a fixed end date <span class="opt">type any date</span></label><input id="gpWu" type="date">${quickDates('gpWu', 'gpDate')}<div class="ferr" data-err="warrantyUntil"></div></div>
      </div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="gpSave" onclick="DEV.saveGeneral()">${icon('check')}Add to inventory</button>`, { size: 'wide' });
  }
  function saveGeneral() {
    const btn = $('#gpSave'); if (btn.disabled) return;
    const cost = pm($('#gpCost').value), price = pm($('#gpPrice').value);
    const data = {
      name: $('#gpName').value, brand: $('#gpBrand').value, model: $('#gpModel').value, color: $('#gpColor').value, category: $('#gpCat').value, description: $('#gpDesc').value,
      newSku: $('#gpSku').value.trim(), icon: CAT_ICON[$('#gpCat').value], ...readSup('gp'), date: $('#gpDate').value, qty: Number($('#gpQty').value),
      unitCostMinor: cost == null || Number.isNaN(cost) ? -1 : cost, priceMinor: price == null || Number.isNaN(price) ? -1 : price,
      warrantyMonths: Number($('#gpWm').value) || 0, warrantyUntil: $('#gpWu').value, paidCash: $('#gpPaid').checked
    };
    btn.disabled = true;
    try {
      const r = Inv.addStockPurchase(data);
      closeModal(); render.keepScroll = true; render();
      toast(`${r.purchase.qty} × ${r.product.name} added to stock`, 'ok', { action: { label: 'View', fn: () => DEV.product(r.product.sku) } });
    } catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  /** Buy more of an existing product → stock and supplier link update automatically. */
  function restock(sku) {
    const p = products.find((x) => x.sku === sku);
    gpKey = uid();
    openModal('Buy more · ' + p.name, `<div class="notice info" style="margin-bottom:14px">${icon('box')}<span><b>${esc(p.name)}</b>${p.brand ? ' · ' + esc(p.brand) : ''}${p.color ? ' · ' + esc(p.color) : ''} — now <b>${p.stock}</b> in stock, average cost <span class="sensitive">${money(p.cost || 0)}</span></span></div>
      <div class="formgrid">${supFields('rs', p.supplierId || (S().suppliers[0] || {}).id || '__new')}
        <div class="field"><label for="gpQty">Quantity bought</label><input id="gpQty" type="number" min="1" step="1" placeholder="e.g. 50" oninput="DEV.gpTotals()"><div class="ferr" data-err="qty"></div></div>
        <div class="field"><label for="gpCost">Cost per piece</label><div class="inputgroup"><span class="addon left">$</span><input id="gpCost" inputmode="decimal" value="${M.toInput(Math.round((p.cost || 0) * 100), 'USD')}" oninput="DEV.gpTotals()"></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="gpPrice">Selling price per piece</label><div class="inputgroup"><span class="addon left">$</span><input id="gpPrice" inputmode="decimal" value="${M.toInput(Math.round(p.price * 100), 'USD')}" oninput="DEV.gpTotals()"></div><div class="ferr" data-err="price"></div></div>
        <div class="field" style="align-self:end"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="gpPaid"> Paid in cash from the drawer</label></div>
        <div class="field full" id="gpTotals"></div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="gpSave" onclick="DEV.saveRestock('${esc(sku)}')">${icon('check')}Add to stock</button>`, { focus: '#gpQty' });
    gpTotals();
  }
  function saveRestock(sku) {
    const btn = $('#gpSave'); if (btn.disabled) return;
    const cost = pm($('#gpCost').value), price = pm($('#gpPrice').value);
    btn.disabled = true;
    try {
      const r = Inv.addStockPurchase({ sku, ...readSup('rs'), date: $('#rsDate').value, qty: Number($('#gpQty').value), unitCostMinor: cost == null || Number.isNaN(cost) ? -1 : cost, priceMinor: price == null || Number.isNaN(price) ? -1 : price, paidCash: $('#gpPaid').checked });
      closeModal(); render.keepScroll = true; render(); Drawer.refresh();
      toast(`+${r.purchase.qty} ${r.product.name} · now ${r.product.stock} in stock`, 'ok');
    } catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  function editProduct(sku) {
    const p = products.find((x) => x.sku === sku);
    openModal('Edit product · ' + p.sku, `<div class="formgrid">
      <div class="field full"><label for="epName">Product name</label><input id="epName" value="${esc(p.name)}"><div class="ferr" data-err="name"></div></div>
      <div class="field"><label for="epBrand">Company / brand</label><input id="epBrand" value="${esc(p.brand || '')}"></div>
      <div class="field"><label for="epModel">Model</label><input id="epModel" value="${esc(p.model || '')}"></div>
      <div class="field"><label for="epColor">Color</label><input id="epColor" value="${esc(p.color || '')}"></div>
      <div class="field"><label for="epCat">Category</label><select id="epCat">${[...new Set([...CATS, p.category])].map((c) => `<option ${p.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="field full"><label for="epDesc">Description</label><input id="epDesc" value="${esc(p.description || '')}"></div>
      <div class="field"><label for="epPrice">Selling price</label><div class="inputgroup"><span class="addon left">$</span><input id="epPrice" inputmode="decimal" value="${M.toInput(Math.round(p.price * 100), 'USD')}"></div><div class="ferr" data-err="price"></div></div>
      <div class="field"><label for="epStock">Stock count <span class="opt">correct after a count</span></label><input id="epStock" type="number" min="0" step="1" value="${p.stock}"><div class="ferr" data-err="stock"></div></div>
      <div class="field"><label for="epWm">Warranty to buyers</label><select id="epWm">${[[0, 'No warranty'], [1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year'], [24, '2 years']].map(([m, l]) => `<option value="${m}" ${(p.warrantyMonths || 0) === m ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label for="epWu">Or fixed end date</label><input id="epWu" type="date" value="${esc(p.warrantyUntil || '')}"></div>
    </div>`, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="DEV.saveProduct('${esc(sku)}')">${icon('check')}Save</button>`);
  }
  function saveProduct(sku) {
    const p = products.find((x) => x.sku === sku);
    const price = pm($('#epPrice').value), stock = Number($('#epStock').value), e = {};
    if (!$('#epName').value.trim()) e.name = 'Name is required';
    if (!(Number.isInteger(price) && price > 0)) e.price = 'Enter the selling price';
    if (!Number.isInteger(stock) || stock < 0) e.stock = 'Whole number, 0 or more';
    if (Object.keys(e).length) { showErrors(e, $('#modalBody')); return; }
    Object.assign(p, { name: $('#epName').value.trim(), brand: $('#epBrand').value.trim(), model: $('#epModel').value.trim(), color: $('#epColor').value.trim(), category: $('#epCat').value, description: $('#epDesc').value.trim(), price: price / 100, stock, warrantyMonths: Number($('#epWm').value) || 0, warrantyUntil: $('#epWu').value });
    persist(); closeModal(); render.keepScroll = true; render(); Drawer.refresh(); toast('Product saved', 'ok');
  }
  function product(sku) { Drawer.show(() => productDrawer(sku)); }
  function productDrawer(sku) {
    const p = products.find((x) => x.sku === sku);
    if (!p) return null;
    const buys = (S().stockPurchases || []).filter((x) => x.sku === sku);
    const sold = (Svc.state.posSales || []).reduce((a, s) => a + s.items.filter((i) => i.sku === sku).reduce((b, i) => b + i.qty, 0), 0);
    return {
      head: `<div style="display:flex;gap:12px;align-items:center"><span class="prodimg" style="width:46px;height:46px;font-size:24px">${p.icon}</span><div><h2>${esc(p.name)}</h2><div class="sub" style="margin-top:4px"><span class="mono">${esc(p.sku)}</span> · ${esc(p.category)}${p.brand ? ' · ' + esc(p.brand) : ''}</div></div></div>`,
      body: `<div class="dsection"><div class="kv">
          <div><small>In stock</small><b>${p.stock}</b></div><div><small>Selling price</small><b>${money(p.price)}</b></div>
          <div><small>Average cost</small><b class="sensitive">${money(p.cost || 0)}</b></div><div><small>Margin</small><b class="sensitive">${fmt.pct(Math.round((p.price - (p.cost || 0)) * 100), Math.round(p.price * 100))}</b></div>
          <div><small>Company / brand</small><b>${esc(p.brand || '—')}</b></div><div><small>Color · model</small><b>${esc([p.color, p.model].filter(Boolean).join(' · ') || '—')}</b></div>
          <div><small>Warranty</small><b>${p.warrantyUntil ? d(p.warrantyUntil) + ' ' + warrantyBadge(p.warrantyUntil) : p.warrantyMonths ? p.warrantyMonths + ' months from sale' : 'No warranty'}</b></div>
          <div><small>Supplier</small><b>${p.supplierId ? `<a href="#" onclick="PPL.supplier('${p.supplierId}');return false">${esc(Inv.supplierName(p.supplierId))}</a>` : '—'}</b></div>
          ${p.description ? `<div class="full"><small>Description</small><b style="font-weight:500">${esc(p.description)}</b></div>` : ''}
          <div class="full"><small>Sold through POS (tracked)</small><b>${sold}</b></div>
        </div></div>
        <div class="dsection"><h4>Purchases from suppliers</h4>${buys.length ? buys.map((b) => `<div class="statline"><div><div class="cellmain">${b.qty} × ${usd(b.unitCostMinor)} <span class="cellsub mono">${b.id}</span></div><div class="cellsub">${esc(Inv.supplierName(b.supplierId))} · ${d(b.date)}</div></div><b class="sensitive">${usd(b.totalMinor)}</b></div>`).join('') : `<div class="empty" style="padding:14px">${icon('truck')}No purchases recorded</div>`}</div>`,
      foot: `<button class="btn primary" onclick="DEV.restock('${esc(sku)}')">${icon('truck')}Buy more</button><button class="btn" onclick="addCart('${esc(sku)}');go('pos')" ${p.stock ? '' : 'disabled'}>${icon('cart')}Sell in POS</button><span style="flex:1"></span>
        <button class="btn ghost" onclick="DEV.describeProduct('${esc(sku)}')">${icon('printer')}Label</button><button class="btn ghost" onclick="DEV.editProduct('${esc(sku)}')">${icon('edit')}Edit</button>`
    };
  }

  /* ---------- sell phone ---------- */
  let sellKey = null;
  function sell(prefill = {}) {
    sellKey = uid();
    let unit = prefill.unitId ? Inv.getUnit(prefill.unitId) : null;
    if (!unit && prefill.sku) unit = S().units.find((u) => u.sku === prefill.sku && u.status === 'in_stock') || null;
    const c = prefill.customerId ? Inv.customer(prefill.customerId) : null;
    const stock = S().units.filter((u) => u.status === 'in_stock');
    openModal('Sell phone', `
      <datalist id="slImeis">${stock.map((u) => `<option value="${u.imei1}">${esc(u.name)} · ${u.storageGb}GB · ${esc(u.color)}</option>`).join('')}</datalist>
      <datalist id="slCustomers">${S().customers.map((x) => `<option value="${esc(x.name)}">${esc(x.phone)}</option>`).join('')}</datalist>
      <div class="formsection"><div class="flabel">1 · Phone</div>
        <div class="field"><label for="slImei">IMEI <span class="opt">scan, type or pick — last digits work too</span></label><input id="slImei" class="mono" list="slImeis" autocomplete="off" inputmode="numeric" placeholder="Scan or type the IMEI" value="${unit ? unit.imei1 : ''}" oninput="DEV.slFind()"><div class="ferr" data-err="imei"></div></div>
        <div id="slUnit" style="margin-top:8px"></div>
      </div>
      <div class="formsection"><div class="flabel">2 · Customer</div><div class="formgrid">
        <div class="field"><label for="slName">Customer name</label><input id="slName" list="slCustomers" autocomplete="off" placeholder="Full name" value="${esc(c ? c.name : '')}" oninput="DEV.slFillCustomer()"><div class="ferr" data-err="customerName"></div></div>
        <div class="field"><label for="slPhone">Phone number</label><input id="slPhone" inputmode="tel" placeholder="03 123 456" value="${esc(c ? c.phone : '')}" oninput="DEV.slPhoneHint()"><div class="helper" id="slCustHint"></div><div class="ferr" data-err="customerPhone"></div></div>
      </div></div>
      <div class="formsection"><div class="flabel">3 · Sale &amp; warranty</div><div class="formgrid">
        <div class="field"><label for="slPrice">Selling price</label><div class="inputgroup xl"><span class="addon left">$</span><input id="slPrice" inputmode="decimal" placeholder="0.00" value="${unit ? M.toInput(unit.priceMinor, 'USD') : ''}" oninput="DEV.slProfit()"></div><div class="helper" id="slProfit"></div><div class="ferr" data-err="price"></div></div>
        <div class="field"><label for="slDate">Sale date</label><input id="slDate" type="date" value="${I.todayStr()}"><div class="ferr" data-err="date"></div></div>
        <div class="field full"><label for="slWarr">Customer warranty until <span class="opt">type any date</span></label><input id="slWarr" type="date" value="${I.addMonths(I.todayStr(), 12)}">${quickDates('slWarr', 'slDate')}<div class="ferr" data-err="warrantyUntil"></div></div>
        <div class="field full"><label>Payment</label><div class="seg" id="slMethod">${['Cash USD', 'Card', 'Whish Money', 'OMT', 'Bank transfer'].map((m, i) => `<button type="button" data-v="${m}" class="${i ? '' : 'active'}" onclick="DEV.slMethod('${m}')">${m}</button>`).join('')}</div><div class="helper">Cash USD is added to the cash drawer. Card, Whish Money, OMT and bank transfer are recorded as pending until you confirm the money arrived.</div></div>
        <div class="field full"><label for="slNotes">Notes <span class="opt">optional</span></label><input id="slNotes" placeholder="e.g. includes case and screen protector"></div>
      </div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="slSave" onclick="DEV.saveSale()">${icon('check')}Complete sale</button>`, { size: 'wide', focus: unit ? '#slName' : '#slImei' });
    slFind();
    if (c) slPhoneHint();
  }
  let slUnitId = null;
  function slFind() {
    const q = I.cleanImei($('#slImei').value);
    const stock = S().units.filter((u) => u.status === 'in_stock');
    let u = q ? Inv.findByImei(q) : null;
    if (!u && q.length >= 4) { const m = stock.filter((x) => x.imei1.endsWith(q) || (x.imei2 || '').endsWith(q)); if (m.length === 1) u = m[0]; }
    slUnitId = u ? u.id : null;
    const box = $('#slUnit');
    if (!q) { box.innerHTML = `<div class="helper">${stock.length} phones in stock.</div>`; return; }
    if (!u) { box.innerHTML = `<div class="notice">${icon('search')}<span>No phone with this IMEI. <a href="#" onclick="closeModal();DEV.addPhone();return false">Add it to inventory first</a>.</span></div>`; return; }
    const ok = u.status === 'in_stock';
    box.innerHTML = `<div class="notice ${ok ? 'info' : 'bad'}" style="align-items:center">${icon(ok ? 'phone' : 'alert')}<span><b>${esc(u.name)}</b> · ${spec(u)} · <span class="mono">${u.id}</span><br><span class="cellsub">IMEI ${esc(I.formatImei(u.imei1))}${u.imei2 ? ' / ' + esc(I.formatImei(u.imei2)) : ''} · bought from ${esc(Inv.supplierName(u.supplierId))} on ${d(u.purchaseDate)} · cost <span class="sensitive">${usd(u.costMinor)}</span></span>${ok ? '' : `<br><b>This phone is ${I.UNIT_STATUS[u.status].label.toLowerCase()}${u.sale ? ' — sold to ' + esc(u.sale.customerName) + ' on ' + d(u.sale.date) : ''}.</b>`}</span></div>`;
    if (ok && !$('#slPrice').value) $('#slPrice').value = M.toInput(u.priceMinor, 'USD');
    slProfit();
  }
  function slFillCustomer() {
    const n = $('#slName').value.trim().toLowerCase();
    const c = S().customers.find((x) => x.name.toLowerCase() === n);
    if (c && !$('#slPhone').value) $('#slPhone').value = c.phone;
    slPhoneHint();
  }
  function slPhoneHint() {
    const c = I.findPerson(S().customers, $('#slName').value, $('#slPhone').value);
    const n = c ? I.customerSummary(c, S().units, S().repairs).bought.length : 0;
    $('#slCustHint').innerHTML = c ? `${icon('users')}Existing customer <b>${esc(c.name)}</b>${n ? ` · ${n} phone${n > 1 ? 's' : ''} bought before` : ''}` : $('#slName').value.trim() ? 'A new customer profile will be created.' : '';
  }
  function slProfit() {
    const u = slUnitId && Inv.getUnit(slUnitId), p = pm($('#slPrice').value), h = $('#slProfit');
    h.innerHTML = u && Number.isInteger(p) && p > 0 ? `Profit <b class="sensitive" style="color:${p >= u.costMinor ? 'var(--ok-text)' : 'var(--bad-text)'}">${usd(p - u.costMinor)}</b>${p < u.costMinor ? ' — below cost!' : ''}` : '';
  }
  function slMethod(m) { $$('#slMethod button').forEach((b) => b.classList.toggle('active', b.dataset.v === m)); }
  function saveSale() {
    const btn = $('#slSave');
    if (btn.disabled) return;
    const priceMinor = pm($('#slPrice').value);
    const sale = {
      customerName: $('#slName').value, customerPhone: $('#slPhone').value, priceMinor: Number.isNaN(priceMinor) ? -1 : priceMinor,
      date: $('#slDate').value, warrantyUntil: $('#slWarr').value, method: ($('#slMethod .active') || {}).dataset.v || 'Cash USD', notes: $('#slNotes').value
    };
    const u = slUnitId && Inv.getUnit(slUnitId);
    const errs = I.validateSale(sale, u);
    if (Object.keys(errs).length) { showErrors(errs, $('#modalBody')); toast('Please fix the highlighted fields', 'warn'); return; }
    btn.disabled = true; // single submit per dialog (idempotent UI)
    try {
      const r = Inv.sellUnit(u.id, sale);
      closeModal();
      toast(`Sold ${u.name} to ${r.customer.name} · ${r.saleId}`, 'ok', { action: { label: 'Receipt', fn: () => DEV.receipt(u.id) } });
      render.keepScroll = true; render(); Drawer.refresh();
    } catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'bad'); }
  }

  function receipt(id) {
    const u = Inv.getUnit(id), s = u.sale;
    openModal('Sale receipt', `<div class="receipt">
      ${Brand.receiptHead()}<div class="c">Device sale receipt</div><hr>
      <div class="rl"><span>Receipt</span><b>${esc(s.saleId)}</b></div><div class="rl"><span>Date</span><span>${d(s.date)}</span></div><hr>
      <div class="rl"><span>Customer</span><span>${esc(s.customerName)}</span></div><div class="rl"><span>Phone</span><span>${esc(s.customerPhone)}</span></div><hr>
      <div class="rl"><span>Device</span><span>${esc(u.name)}</span></div><div class="rl"><span>Storage / color</span><span>${u.storageGb}GB · ${esc(u.color)}</span></div>
      <div class="rl"><span>IMEI 1</span><span>${esc(u.imei1)}</span></div>${u.imei2 ? `<div class="rl"><span>IMEI 2</span><span>${esc(u.imei2)}</span></div>` : ''}
      <hr><div class="rl tot"><span>Total</span><span>${usd(s.priceMinor)}</span></div><div class="rl"><span>Payment</span><span>${esc(s.method)}</span></div>
      <hr><div class="rl"><span>Warranty until</span><b>${s.warrantyUntil ? d(s.warrantyUntil) : 'No warranty'}</b></div>
      <div class="c" style="margin-top:10px">Keep this receipt for warranty service. Warranty covers manufacturing defects, not physical or water damage.</div>
      <div class="c">Prototype receipt — not a tax invoice.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }
  /* ---------- printable description card (no customer name, phone or date) ---------- */
  const descPrefs = () => Prefs.get('descCard', { price: true, imei: false, warranty: 12, store: true, extra: '' });
  function label(id) { describe(id); }
  function describe(id) {
    const o = descPrefs();
    openModal('Print phone description', `<div class="modalsplit" style="grid-template-columns:1fr 1fr;align-items:start">
      <div><p class="muted" style="margin:0 0 12px">A card to place with the phone. It never shows customer names, phone numbers or dates.</p>
        <div class="statline"><span>Show price</span><label class="switch"><input type="checkbox" id="dcPrice" ${o.price ? 'checked' : ''} onchange="DEV.descPaint('${id}')"><span></span></label></div>
        <div class="statline"><span>Show IMEI</span><label class="switch"><input type="checkbox" id="dcImei" ${o.imei ? 'checked' : ''} onchange="DEV.descPaint('${id}')"><span></span></label></div>
        <div class="statline"><span>Show store name</span><label class="switch"><input type="checkbox" id="dcStore" ${o.store ? 'checked' : ''} onchange="DEV.descPaint('${id}')"><span></span></label></div>
        <div class="field" style="margin-top:10px"><label for="dcWarr">Warranty offered</label><select id="dcWarr" onchange="DEV.descPaint('${id}')">${[[0, "Don't show"], [1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year'], [24, '2 years']].map(([m, l]) => `<option value="${m}" ${o.warranty === m ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" style="margin-top:10px"><label for="dcExtra">Features / extra lines <span class="opt">one per line</span></label><textarea id="dcExtra" rows="4" placeholder="Battery 100%&#10;Original box & charger&#10;Face ID working" oninput="DEV.descPaint('${id}')">${esc(o.extra)}</textarea></div>
      </div>
      <div id="dcPreview"></div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="DEV.descPrint()">${icon('printer')}Print</button>`, { size: 'wide', printable: true });
    descPaint(id);
  }
  function descPaint(id) {
    const u = Inv.getUnit(id);
    const o = { price: $('#dcPrice').checked, imei: $('#dcImei').checked, store: $('#dcStore').checked, warranty: Number($('#dcWarr').value), extra: $('#dcExtra').value };
    Prefs.set('descCard', o);
    const lines = [['Model', esc(u.name)], ['Storage', u.storageGb >= 1024 ? u.storageGb / 1024 + ' TB' : u.storageGb + ' GB'], ['Color', esc(u.color)], ['Condition', esc(u.condition || 'New')]];
    if (u.batteryHealth != null) lines.push(['Battery health', `<bdi dir="ltr">${u.batteryHealth}%</bdi>`]);
    if (u.batteryCycles != null) lines.push(['Charge cycles', String(u.batteryCycles)]);
    if (o.imei) lines.push(['IMEI', `<span class="mono">${esc(u.imei1)}</span>`]);
    $('#dcPreview').innerHTML = descCard(esc(u.name), lines, o.price ? usd(u.priceMinor) : '', o.warranty, o.extra, o.store);
  }
  function descCard(title, lines, price, warrMonths, extra, store) {
    const extras = String(extra || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const brand = Brand.name();
    return `<div class="desccard printarea">${store ? `<div class="dcstore">${Brand.logo() ? `<img class="dclogo" src="${Brand.logo()}" alt="">` : ''}${esc(brand)}</div>` : ''}<div class="dctitle">${title}</div>
      <div class="dclines">${lines.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      ${extras.length ? `<ul class="dcextra">${extras.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${warrMonths ? `<div class="dcwarr">${icon('shield')}${warrMonths >= 12 ? (warrMonths / 12) + '-year' : warrMonths + '-month'} warranty</div>` : ''}
      ${price ? `<div class="dcprice">${price}</div>` : ''}</div>`;
  }
  function descPrint() { window.print(); }

  /* ---------- box sticker (label printer or A4 label sheet) ---------- */
  const STICKER_SIZES = { '50x30': [50, 30, 1], '58x40': [58, 40, 1.22], '40x30': [40, 30, 0.86], '60x40': [60, 40, 1.26] };
  const stickerPrefs = () => ({ size: '50x30', price: true, barcode: true, cond: true, battery: true, store: true, copies: 1, ...Prefs.get('sticker', {}) });
  /** One sticker as HTML (sizes in mm, so the preview is real size on screen). */
  function stickerHtml(u, o) {
    const [w, h, k] = STICKER_SIZES[o.size] || STICKER_SIZES['50x30'];
    const L = (t) => (typeof I18N !== 'undefined' && I18N.isAr() ? I18N.tr(t) ?? t : t);
    const gb = u.storageGb ? (u.storageGb >= 1024 ? u.storageGb / 1024 + ' TB' : u.storageGb + ' GB') : '';
    const extra = [o.cond && u.condition ? L(u.condition) : '', o.battery && u.batteryHealth != null ? `${L('Battery')} ${u.batteryHealth}%` : ''].filter(Boolean).join(' · ');
    return `<div class="stk" style="width:${w}mm;height:${h}mm;--k:${k}">
      <div class="stk-top">${o.store ? `<span class="stk-store">${Brand.logo() ? `<img class="stk-logo" src="${Brand.logo()}" alt="">` : ''}${esc(Brand.name())}</span>` : '<span></span>'}<span class="stk-ref">${esc(u.id)}</span></div>
      <div class="stk-main"><div class="stk-info"><div class="stk-model">${esc(u.name)}</div></div>
        ${o.price && u.priceMinor ? `<div class="stk-price"><bdi>${usd(u.priceMinor)}</bdi></div>` : ''}</div>
      <div class="stk-spec"><bdi>${esc([gb, u.color].filter(Boolean).join(' · '))}</bdi>${extra ? ` · ${esc(extra)}` : ''}</div>
      ${o.barcode ? `<div class="stk-bar">${TSBarcode.svg(u.imei1, { height: 40 })}</div>` : ''}
      <div class="stk-imei">IMEI <b>${esc(u.imei1)}</b>${u.imei2 ? ` · <b>${esc(u.imei2)}</b>` : ''}</div>
    </div>`;
  }
  const STICKER_CSS = `.stk{box-sizing:border-box;padding:1.6mm 2mm 1.2mm;background:#fff;color:#000;font-family:Inter,'IBM Plex Sans Arabic',Arial,sans-serif;display:flex;flex-direction:column;overflow:hidden;line-height:1.15}
    .stk-top{display:flex;justify-content:space-between;align-items:baseline;font-size:calc(5.6pt*var(--k));gap:2mm}.stk-logo{height:calc(3.2mm*var(--k));width:auto;max-width:12mm;object-fit:contain;vertical-align:middle;margin-inline-end:.8mm;filter:grayscale(1) contrast(1.2)}.stk-store{font-weight:800;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stk-ref{font-family:ui-monospace,Menlo,monospace;white-space:nowrap}
    .stk-main{display:flex;justify-content:space-between;align-items:flex-start;gap:1.5mm;margin-top:.6mm}.stk-info{min-width:0}
    .stk-model{font-weight:800;font-size:calc(8.2pt*var(--k));display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .stk-spec{font-size:calc(6pt*var(--k));line-height:1.2;margin-top:.4mm;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .stk-price{font-weight:900;font-size:calc(11pt*var(--k));white-space:nowrap;border:.3mm solid #000;border-radius:1mm;padding:.2mm 1mm}
    .stk-bar{flex:1;min-height:5mm;margin-top:.8mm;direction:ltr}.stk-bar svg{width:100%;height:100%;display:block}
    .stk-imei{font-size:calc(5.8pt*var(--k));text-align:center;font-family:ui-monospace,Menlo,monospace;direction:ltr;white-space:nowrap;margin-top:.3mm}`;
  let stkId = null;
  function sticker(id, opts = {}) {
    const u = Inv.getUnit(id); if (!u) return;
    stkId = id;
    const o = stickerPrefs();
    const chk = (k, l) => `<label class="checkrow" style="cursor:pointer"><input type="checkbox" id="stk_${k}" ${o[k] ? 'checked' : ''} onchange="DEV.stickerPaint()"> ${l}</label>`;
    openModal('Box sticker · ' + u.name, `<style>${STICKER_CSS} .stkwrap{display:flex;flex-wrap:wrap;gap:6mm;justify-content:center;padding:18px;background:repeating-conic-gradient(var(--surface-2) 0 25%,transparent 0 50%) 0 0/16px 16px;border-radius:12px;border:1px solid var(--line)} .stkwrap .stk{box-shadow:0 2px 10px rgba(0,0,0,.18);border-radius:1.5mm}</style>
      <div class="formgrid">
        <div class="field full"><label>Sticker size</label><div class="seg" id="stkSize">${Object.keys(STICKER_SIZES).map((s) => `<button type="button" data-v="${s}" class="${s === o.size ? 'active' : ''}" onclick="$$('#stkSize button').forEach(b=>b.classList.toggle('active',b===this));DEV.stickerPaint()"><bdi dir="ltr">${s.replace('x', ' × ')} mm</bdi></button>`).join('')}</div><div class="helper">Pick your label roll size. 50 × 30 mm fits most phone boxes.</div></div>
        <div class="field full"><label>Show on the sticker</label><div style="display:flex;gap:16px;flex-wrap:wrap">${chk('price', 'Price')}${chk('barcode', 'IMEI barcode')}${chk('cond', 'Condition')}${chk('battery', 'Battery health')}${chk('store', 'Store name')}</div></div>
        <div class="field"><label for="stkCopies">Copies</label><input id="stkCopies" type="number" min="1" max="20" step="1" value="${o.copies}" oninput="DEV.stickerPaint()"></div>
        <div class="field"><label>&nbsp;</label><div class="helper" style="margin-top:10px">${icon('info')}The barcode is the IMEI — scan it in the Sell form to find this phone.</div></div>
        <div class="field full"><label>Preview (real size)</label><div class="stkwrap" id="stkPreview"></div></div>
      </div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" id="stkPrint" onclick="DEV.stickerPrint()">${icon('printer')}Print sticker</button>`, { size: 'wide' });
    stickerPaint();
    if (opts.autoPrint) setTimeout(stickerPrint, 250);
  }
  function stickerRead() {
    const o = { size: ($('#stkSize .active') || {}).dataset?.v || '50x30', copies: Math.min(20, Math.max(1, Math.floor(Number($('#stkCopies').value) || 1))) };
    ['price', 'barcode', 'cond', 'battery', 'store'].forEach((k) => { o[k] = $('#stk_' + k).checked; });
    return o;
  }
  function stickerPaint() {
    const u = Inv.getUnit(stkId), o = stickerRead();
    Prefs.set('sticker', o);
    $('#stkPreview').innerHTML = stickerHtml(u, o);
  }
  /** Prints only the stickers, at the label size, from a hidden frame (the app page is not printed). */
  function stickerPrint() {
    const u = Inv.getUnit(stkId), o = stickerRead();
    const [w, h] = STICKER_SIZES[o.size];
    const ar = typeof I18N !== 'undefined' && I18N.isAr();
    const doc = `<!DOCTYPE html><html lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${esc(u.id)}</title><style>
      @page{size:${w}mm ${h}mm;margin:0} html,body{margin:0;padding:0;background:#fff} ${STICKER_CSS}
      .stk{page-break-after:always;break-after:page} .stk:last-child{page-break-after:auto;break-after:auto}
      *{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${Array.from({ length: o.copies }, () => stickerHtml(u, o)).join('')}</body></html>`;
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(doc); f.contentDocument.close();
    window.__lastStickerDoc = doc; // for tests
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('Printing is blocked in this browser', 'bad'); } setTimeout(() => f.remove(), 1500); }, 120);
    Inv.noteSticker && Inv.noteSticker(u.id);
    toast(`Sticker sent to printer · ${o.copies} cop${o.copies > 1 ? 'ies' : 'y'}`, 'ok');
  }
  function describeProduct(sku) {
    const p = products.find((x) => x.sku === sku);
    const lines = [['Brand', esc(p.brand || '—')], ...(p.model ? [['Model', esc(p.model)]] : []), ...(p.color ? [['Color', esc(p.color)]] : [])];
    openModal('Print product label', descCard(esc(p.name), lines, money(p.price), p.warrantyMonths || 0, p.description || '', true),
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  /* ---------- warranty date editor ---------- */
  function editWarranty(id, which) {
    const u = Inv.getUnit(id);
    const cur = which === 'supplier' ? u.supplierWarrantyUntil : u.sale && u.sale.warrantyUntil;
    const base = which === 'supplier' ? u.purchaseDate : u.sale && u.sale.date;
    openModal(which === 'supplier' ? 'Supplier warranty' : 'Customer warranty', `<p class="muted" style="margin:0 0 12px">${esc(u.name)} · IMEI <span class="mono">${esc(u.imei1)}</span></p>
      <input type="hidden" id="wBase" value="${esc(base || '')}">
      <div class="field"><label for="wDate">Warranty until</label><input id="wDate" type="date" value="${esc(cur || '')}">${quickDates('wDate', 'wBase')}<div class="helper">Quick buttons count from the ${which === 'supplier' ? 'purchase' : 'sale'} date (${d(base)}).</div><div class="ferr" data-err="date"></div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="DEV.saveWarranty('${id}','${which}')">${icon('check')}Save</button>`, { size: 'narrow' });
  }
  function saveWarranty(id, which) {
    try { Inv.setWarranty(id, which, $('#wDate').value); closeModal(); toast('Warranty updated', 'ok'); render.keepScroll = true; render(); Drawer.refresh(); }
    catch (e) { showErrors({ date: e.message }, $('#modalBody')); }
  }

  /* ---------- defect → supplier claim ---------- */
  function claim(id) {
    const u = Inv.getUnit(id);
    const why = I.claimBlocker(u);
    if (why) { toast(why, 'warn'); return; }
    const sup = Inv.supplier(u.supplierId);
    openModal('Report defect to supplier', `
      <div class="notice info" style="margin-bottom:14px">${icon('truck')}<span><b>${esc(u.name)}</b> · ${spec(u)} · IMEI <span class="mono">${esc(u.imei1)}</span><br>Bought from <b>${esc(sup.name)}</b> on ${d(u.purchaseDate)} · supplier warranty until <b>${d(u.supplierWarrantyUntil)}</b> ${warrantyBadge(u.supplierWarrantyUntil)}</span></div>
      ${u.status === 'sold' ? `<div class="notice" style="margin-bottom:14px">${icon('users')}<span>Sold to <b>${esc(u.sale.customerName)}</b>. If the supplier exchanges it, the replacement is recorded as sold to the same customer with the same warranty.</span></div>` : ''}
      <div class="field"><label for="clIssue">What is the defect?</label><textarea id="clIssue" placeholder="e.g. Screen flickers, Face ID not working, does not charge"></textarea><div class="ferr" data-err="issue"></div></div>
      <div class="field" style="margin-top:12px"><label>What do you ask the supplier for?</label><div class="seg block" id="clType">${Object.entries(I.CLAIM_TYPES).map(([k, l], i) => `<button type="button" data-v="${k}" class="${i ? '' : 'active'}" onclick="$$('#clType button').forEach(b=>b.classList.toggle('active',b===this))">${l}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:12px"><label for="clDate">Sent to supplier on</label><input id="clDate" type="date" value="${I.todayStr()}"></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="DEV.saveClaim('${id}')">${icon('send')}Send to supplier</button>`);
  }
  function saveClaim(id) {
    try {
      const c = Inv.openClaim(id, { issue: $('#clIssue').value, type: ($('#clType .active') || {}).dataset.v, date: $('#clDate').value });
      closeModal(); toast(`Claim ${c.id} opened with ${Inv.supplierName(c.supplierId)}`, 'ok', { action: { label: 'View', fn: () => PPL.supplier(c.supplierId) } });
      render.keepScroll = true; render(); Drawer.refresh();
    } catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); else toast(e.message, 'bad'); }
  }

  function exportCsv() {
    downloadCsv(`techstore-phones-${I.todayStr()}.csv`, [
      ['Ref', 'Phone', 'Catalog product', 'Storage GB', 'Color', 'Condition', 'Battery %', 'Cycles', 'IMEI 1', 'IMEI 2', 'Status', 'Supplier', 'Purchase date', 'Cost USD', 'Price USD', 'Supplier warranty until', 'Customer', 'Customer phone', 'Sale date', 'Sold for USD', 'Customer warranty until', 'Sale ref'],
      ...S().units.map((u) => [u.id, u.name, u.productName, u.storageGb, u.color, u.condition, u.batteryHealth ?? '', u.batteryCycles ?? '', u.imei1, u.imei2, I.UNIT_STATUS[u.status].label, Inv.supplierName(u.supplierId), u.purchaseDate, M.toInput(u.costMinor, 'USD'), M.toInput(u.priceMinor, 'USD'), u.supplierWarrantyUntil,
        u.sale ? u.sale.customerName : '', u.sale ? u.sale.customerPhone : '', u.sale ? u.sale.date : '', u.sale ? M.toInput(u.sale.priceMinor, 'USD') : '', u.sale ? u.sale.warrantyUntil : '', u.sale ? u.sale.saleId : ''])
    ]);
    toast('Phones exported', 'ok');
  }

  /* ---------- legacy overrides ---------- */
  pages.products = page;
  window.openProductModal = () => generalProduct();
  window.filterProducts = () => { const el = $('#productTable'); ui.cq = ($('#productSearch') || {}).value || ''; if (el) el.innerHTML = catalogTable(ui.cq); };
  const legacyAddCart = addCart;
  window.addCart = (sku) => {
    const p = products.find((x) => x.sku === sku);
    if (p && p.serialized) { sell({ sku }); return; } // each phone is sold by IMEI
    legacyAddCart(sku);
  };
  Inv.onChange(() => { if (typeof updateBadges === 'function') updateBadges(); });

  return {
    page, open, filter, showSku, wset, addPhone, edit, pickGb, battHint, sticker, stickerPaint, stickerPrint, stickerHtml, supChanged, imeiHint, marginHint, savePhone, saveEdit,
    generalProduct, saveGeneral, setCat, toggleNewSup, gpTotals, restock, saveRestock, editProduct, saveProduct, product, describe, descPaint, descPrint, describeProduct, sell, slFind, slFillCustomer, slPhoneHint, slProfit, slMethod, saveSale,
    receipt, label, editWarranty, saveWarranty, claim, saveClaim, exportCsv, setDate,
    // shared helpers
    pm, usd, d, spec, unitStatus, warrantyBadge, relevantWarranty, unitTable, imeiCell, quickDates, kpi, pageHead, tabbar
  };
})();
