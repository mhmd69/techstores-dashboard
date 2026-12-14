/*
 * Repairs: device, issue, who repairs it, cost, date received, date handed over. Prototype only.
 */
const REP = (() => {
  'use strict';
  const I = TSInv, M = TSMoney;
  const S = () => Inv.state;
  const ui = { f: 'open', q: '', tech: '' };
  const { usd, d, kpi, pageHead, warrantyBadge, pm } = DEV;
  const OPEN = ['received', 'repairing', 'ready'];
  const pill = (st) => { const x = I.REPAIR_STATUS[st]; return `<span class="badge dot ${x.tone}">${x.label}</span>`; };
  const nextStep = (r) => ({ received: 'repairing', repairing: 'ready', ready: 'delivered' }[r.status] || null);
  const SHORT = { repairing: 'Start', ready: 'Ready', delivered: 'Hand over' };
  const linkedUnit = (r) => (r.unitId ? Inv.getUnit(r.unitId) : r.imei ? Inv.findByImei(r.imei) : null);
  const underWarranty = (r) => { const u = linkedUnit(r); return u && u.sale && ['active', 'expiring'].includes(I.warrantyStatus(u.sale.warrantyUntil, r.receivedDate).state) ? u : null; };
  const dueText = (r) => {
    if (r.status === 'delivered') return `<div class="cellmain">${d(r.deliveredDate || r.handoverDate)}</div><div class="cellsub">Handed over</div>`;
    if (r.status === 'cancelled') return '<span class="muted">—</span>';
    if (!r.handoverDate) return '<span class="muted">Not set</span>';
    const left = I.daysBetween(I.todayStr(), r.handoverDate);
    const tone = left < 0 ? 'bad' : left === 0 ? 'warn' : 'muted';
    return `<div class="cellmain">${d(r.handoverDate)}</div><div class="cellsub"><span class="badge ${tone}" style="padding:1px 6px">${left < 0 ? -left + 'd overdue' : left === 0 ? 'Today' : 'in ' + left + 'd'}</span></div>`;
  };

  /* ---------- page ---------- */
  function page() {
    const all = S().repairs;
    const open = all.filter((r) => OPEN.includes(r.status));
    const ready = all.filter((r) => r.status === 'ready');
    const overdue = all.filter((r) => I.repairOverdue(r));
    const mk = I.todayStr().slice(0, 7);
    const doneMonth = all.filter((r) => r.status === 'delivered' && (r.deliveredDate || r.handoverDate).slice(0, 7) === mk);
    const profit = doneMonth.reduce((a, r) => a + (r.chargeMinor || 0) - r.costMinor, 0);
    const techs = [...new Set(all.map((r) => r.technician))];
    return pageHead('Store management', 'Repairs', 'Track every device you repair: the issue, who repairs it, the cost, when you received it and when you handed it over.',
      `<button class="btn" onclick="REP.exportCsv()">${icon('download')}Export</button>
       <button class="btn primary" onclick="REP.form()">${icon('plus')}New repair <span class="kbd">R</span></button>`) +
      `<div class="grid kpis">
        ${kpi('In the shop', open.length, `${all.filter((r) => r.status === 'received').length} waiting · ${all.filter((r) => r.status === 'repairing').length} being repaired`, 'wrench', '', "REP.setF('f','open')")}
        ${kpi('Ready for pickup', ready.length, ready.length ? 'Call the customers' : 'Nothing waiting', 'check', ready.length ? 'ok' : '', "REP.setF('f','ready')")}
        ${kpi('Overdue', overdue.length, 'Past the promised handover date', 'clock', overdue.length ? 'bad' : 'ok', "REP.setF('f','overdue')")}
        ${kpi('Repair profit · month', `<span class="sensitive">${usd(profit)}</span>`, `${doneMonth.length} handed over · charged ${usd(doneMonth.reduce((a, r) => a + (r.chargeMinor || 0), 0))}`, 'dollar', 'purple', "REP.setF('f','delivered')")}
      </div>
      <div class="card panel"><div class="filterbar">
        <div class="searchfield" style="flex:1;max-width:360px">${icon('search')}<input id="rpSearch" placeholder="Search device, IMEI, customer, issue…" value="${esc(ui.q)}" oninput="REP.setF('q',this.value)"></div>
        <select class="input" style="max-width:190px" onchange="REP.setF('tech',this.value)"><option value="">All technicians</option>${techs.map((t) => `<option ${ui.tech === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <div id="rpChips" style="display:flex;gap:6px;flex-wrap:wrap">${chips()}</div></div>
        <div id="rpTable">${table(filtered())}</div></div>`;
  }
  function chips() {
    const all = S().repairs;
    return [['open', 'Open', all.filter((r) => OPEN.includes(r.status)).length], ['overdue', 'Overdue', all.filter((r) => I.repairOverdue(r)).length],
      ...Object.keys(I.REPAIR_STATUS).map((k) => [k, I.REPAIR_STATUS[k].label, all.filter((r) => r.status === k).length]), ['all', 'All', all.length]]
      .map(([k, l, n]) => `<button class="chip ${ui.f === k ? 'active' : ''}" onclick="REP.setF('f','${k}')">${l}<span class="count">${n}</span></button>`).join('');
  }
  function filtered() {
    const q = ui.q.trim().toLowerCase();
    return S().repairs.filter((r) => {
      if (ui.f === 'open' && !OPEN.includes(r.status)) return false;
      if (ui.f === 'overdue' && !I.repairOverdue(r)) return false;
      if (I.REPAIR_STATUS[ui.f] && r.status !== ui.f) return false;
      if (ui.tech && r.technician !== ui.tech) return false;
      return !q || [r.id, r.productName, r.imei, r.customerName, r.customerPhone, r.issue, r.technician].join(' ').toLowerCase().includes(q);
    }).sort((a, b) => (OPEN.includes(b.status) - OPEN.includes(a.status)) || b.receivedDate.localeCompare(a.receivedDate) || b.id.localeCompare(a.id));
  }
  let qTimer;
  function setF(k, v) {
    ui[k] = v;
    if (Route.page !== 'repairs') { go('repairs'); return; }
    const paint = () => { const t = $('#rpTable'); if (t) t.innerHTML = table(filtered()); const c = $('#rpChips'); if (c) c.innerHTML = chips(); };
    if (k === 'q') { clearTimeout(qTimer); qTimer = setTimeout(paint, 120); } else paint();
  }
  function table(list) {
    if (!list.length) return `<div class="empty">${icon('wrench')}<b>No repairs here</b>Record a device a customer brought in.<div style="margin-top:12px"><button class="btn primary sm" onclick="REP.form()">${icon('plus')}New repair</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Repair</th><th>Device</th><th>Customer</th><th>Issue · repaired by</th><th class="r">Cost / charge</th><th>Handover</th><th>Status</th><th></th></tr></thead><tbody>${list.map((r) => {
      const nx = nextStep(r), w = underWarranty(r);
      return `<tr class="clickrow" onclick="REP.open('${r.id}')">
        <td><div class="cellmain mono">${r.id}</div><div class="cellsub">Received ${d(r.receivedDate)}</div></td>
        <td><div class="cellmain">${esc(r.productName)}</div><div class="cellsub mono">${r.imei ? esc(I.formatImei(r.imei)) : ''}</div>${w ? `<span class="badge ok" style="margin-top:3px">${icon('shield')}Under warranty</span>` : ''}</td>
        <td>${r.customerId ? `<a href="#" class="cellmain" onclick="event.stopPropagation();PPL.customer('${r.customerId}');return false">${esc(r.customerName)}</a><div class="cellsub">${esc(r.customerPhone)}</div>` : '<span class="muted">Walk-in</span>'}</td>
        <td style="min-width:200px;max-width:280px;white-space:normal"><div class="cellmain" style="font-weight:500;white-space:normal">${esc(r.issue)}</div><div class="cellsub">${icon('wrench')}${esc(r.technician)}</div></td>
        <td class="r"><div class="sensitive">${usd(r.costMinor)}</div><div class="cellsub">${r.chargeMinor ? 'charge ' + usd(r.chargeMinor) : 'free'}</div></td>
        <td>${dueText(r)}</td>
        <td>${pill(r.status)}</td>
        <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap">${nx ? `<button class="tinybtn" title="${esc(I.REPAIR_ACTIONS[nx])}" onclick="REP.act('${r.id}','${nx}')">${SHORT[nx]}</button>` : ''}<button class="tinybtn" aria-label="Repair ticket" title="Repair ticket" onclick="REP.ticket('${r.id}')">${icon('printer')}</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  /** One-line summary used in customer / device panels. */
  function line(r) {
    return `<div class="statline" style="cursor:pointer;align-items:flex-start" onclick="REP.open('${r.id}')"><div style="min-width:0"><div class="cellmain">${esc(r.productName)} <span class="mono cellsub">${r.id}</span></div><div class="cellsub">${esc(r.issue)} · ${esc(r.technician)}</div><div class="cellsub">Received ${d(r.receivedDate)}${r.status === 'delivered' ? ' · handed over ' + d(r.deliveredDate || r.handoverDate) : r.handoverDate ? ' · due ' + d(r.handoverDate) : ''}</div></div>
      <div style="flex:none;text-align:right">${pill(r.status)}<div class="cellsub">${r.chargeMinor ? usd(r.chargeMinor) : 'free'}</div></div></div>`;
  }

  /* ---------- drawer ---------- */
  function open(id) { Drawer.show(() => drawer(id)); }
  function drawer(id) {
    const r = S().repairs.find((x) => x.id === id);
    if (!r) return null;
    const u = linkedUnit(r), w = underWarranty(r);
    const nx = nextStep(r);
    const flow = ['received', 'repairing', 'ready', 'delivered'];
    const at = flow.indexOf(r.status);
    const stepper = `<div class="stepper">${flow.map((st, i) => `${i ? `<div class="stepline ${i <= at ? 'done' : ''}"></div>` : ''}<div class="step ${r.status === 'cancelled' ? (i === 0 ? 'done' : '') : i < at || (i === at && st === 'delivered') ? 'done' : i === at ? 'current' : ''}"><i>${i < at || (i === at && st === 'delivered') || (r.status === 'cancelled' && i === 0) ? icon('check') : i + 1}</i>${I.REPAIR_STATUS[st].label}</div>`).join('')}${r.status === 'cancelled' ? `<div class="stepline"></div><div class="step bad"><i>${icon('x')}</i>Cancelled</div>` : ''}</div>`;
    const profit = (r.chargeMinor || 0) - r.costMinor;
    return {
      head: `<div><h2><span class="mono">${r.id}</span>${pill(r.status)}${I.repairOverdue(r) ? '<span class="badge bad">Overdue</span>' : ''}${r.sample ? '<span class="badge muted">Sample</span>' : ''}</h2><div class="sub" style="margin-top:5px">${esc(r.productName)}${r.imei ? ' · <span class="mono">' + esc(I.formatImei(r.imei)) + '</span>' : ''}</div></div>`,
      body: `
        <div class="dsection">${stepper}</div>
        ${w ? `<div class="dsection"><div class="notice info">${icon('shield')}<span><b>Under store warranty</b> until ${d(w.sale.warrantyUntil)} — sold ${d(w.sale.date)} to ${esc(w.sale.customerName)} (${esc(w.sale.saleId)}). ${I.claimBlocker(w) ? '' : `You can also <a href="#" onclick="DEV.claim('${w.id}');return false">claim it from ${esc(Inv.supplierName(w.supplierId))}</a>.`}</span></div></div>` : ''}
        <div class="dsection"><h4>Issue</h4><p style="margin:0;font-size:14px">${esc(r.issue)}</p></div>
        <div class="dsection"><h4>Details</h4><div class="kv">
          <div><small>Device</small><b>${u ? `<a href="#" onclick="DEV.open('${u.id}');return false">${esc(r.productName)}</a>` : esc(r.productName)}</b></div>
          <div><small>Customer</small><b>${r.customerId ? `<a href="#" onclick="PPL.customer('${r.customerId}');return false">${esc(r.customerName)}</a>` : 'Walk-in'}</b><div class="cellsub">${r.customerPhone ? `<a href="tel:${esc(r.customerPhone)}">${esc(r.customerPhone)}</a>` : ''}</div></div>
          <div><small>Repaired by</small><b>${esc(r.technician)}</b></div>
          <div><small>Date received</small><b>${d(r.receivedDate)}</b></div>
          <div><small>${r.status === 'delivered' ? 'Handed over' : 'Expected handover'}</small><b>${r.status === 'delivered' ? d(r.deliveredDate || r.handoverDate) : r.handoverDate ? d(r.handoverDate) : 'Not set'}</b></div>
          <div><small>Days in shop</small><b>${I.daysBetween(r.receivedDate, r.status === 'delivered' ? r.deliveredDate || r.handoverDate : I.todayStr())}</b></div>
        </div></div>
        <div class="dsection"><h4>Money</h4><div class="kv">
          <div><small>Repair cost <span class="muted">(parts / technician)</span></small><b class="sensitive">${usd(r.costMinor)}</b></div>
          <div><small>Charge to customer</small><b>${r.chargeMinor ? usd(r.chargeMinor) : 'Free'}</b></div>
          <div class="full"><small>Profit</small><b class="sensitive" style="color:${profit >= 0 ? 'var(--ok-text)' : 'var(--bad-text)'}">${usd(profit)}</b></div>
        </div></div>
        ${r.notes ? `<div class="dsection"><h4>Notes</h4><p style="margin:0">${esc(r.notes)}</p></div>` : ''}
        <div class="dsection"><h4>History</h4><div class="timeline">${r.history.slice().reverse().map((h) => `<div class="tl"><b>${esc(h.event)}</b> <small>· ${d(h.date)}</small></div>`).join('')}</div></div>`,
      foot: `${nx ? `<button class="btn primary" onclick="REP.act('${r.id}','${nx}')">${icon(nx === 'delivered' ? 'check' : 'arrow')}${esc(I.REPAIR_ACTIONS[nx])}</button>` : ''}
        ${(I.REPAIR_FLOW[r.status] || []).filter((a) => a !== nx).map((a) => `<button class="btn ${a === 'cancelled' ? 'danger' : ''}" onclick="REP.act('${r.id}','${a}')">${a === 'repairing' && r.status === 'ready' ? 'Back to repairing' : esc(I.REPAIR_ACTIONS[a])}</button>`).join('')}
        <span style="flex:1"></span>
        ${r.status === 'ready' && r.customerPhone ? `<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/961${I.normPhone(r.customerPhone)}?text=${encodeURIComponent(`Hello ${r.customerName}, your ${r.productName} is ready for pickup at TechStore (${r.id}).${r.chargeMinor ? ' Amount: ' + M.formatMinor(r.chargeMinor, 'USD') + '.' : ''}`)}">${icon('share')}Notify</a>` : ''}
        ${['delivered', 'cancelled'].includes(r.status) ? '' : `<button class="btn ghost" onclick="REP.form({id:'${r.id}'})">${icon('edit')}Edit</button>`}
        <button class="btn ghost" onclick="REP.ticket('${r.id}')">${icon('printer')}Ticket</button>`
    };
  }

  /* ---------- status actions ---------- */
  async function act(id, to) {
    const r = S().repairs.find((x) => x.id === id);
    if (to === 'delivered') { handover(r); return; }
    const opts = {};
    if (to === 'cancelled') {
      const res = await confirmDialog({ title: 'Cancel repair · ' + id, message: 'The device should be returned to the customer unrepaired.', confirm: 'Cancel repair', tone: 'danger', input: { label: 'Reason', required: true, multiline: true, placeholder: 'e.g. Customer declined the price' } });
      if (!res.ok) return;
      opts.note = res.value;
    }
    try { Inv.moveRepair(id, to, opts); toast(`${id} → ${I.REPAIR_STATUS[to].label}`, 'ok'); render.keepScroll = true; render(); Drawer.refresh(); }
    catch (e) { toast(e.message, 'bad'); }
  }
  function handover(r) {
    openModal('Hand over to customer · ' + r.id, `<p style="margin:0 0 12px">${esc(r.productName)}${r.customerName ? ' → <b>' + esc(r.customerName) + '</b>' : ''}</p>
      <div class="formgrid"><div class="field"><label for="hoDate">Handover date</label><input id="hoDate" type="date" min="${r.receivedDate}" value="${I.todayStr()}"><div class="ferr" data-err="date"></div></div>
      <div class="field"><label>Amount to collect</label><div class="value" style="font-size:22px;font-weight:800;padding-top:6px">${r.chargeMinor ? usd(r.chargeMinor) : 'Free'}</div></div>
      ${r.chargeMinor ? `<div class="field full"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="hoCash" checked> Customer paid ${usd(r.chargeMinor)} in cash (adds to the drawer)</label></div>` : ''}</div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="REP.saveHandover('${r.id}')">${icon('check')}Confirm handover</button>`, { size: 'narrow' });
  }
  function saveHandover(id) {
    try {
      Inv.moveRepair(id, 'delivered', { date: $('#hoDate').value, paidCash: $('#hoCash') ? $('#hoCash').checked : false });
      closeModal(); toast(`${id} handed over`, 'ok', { action: { label: 'Ticket', fn: () => REP.ticket(id) } }); render.keepScroll = true; render(); Drawer.refresh();
    } catch (e) { showErrors({ date: e.message }, $('#modalBody')); }
  }

  /* ---------- form ---------- */
  function form(prefill = {}) {
    const r = prefill.id ? S().repairs.find((x) => x.id === prefill.id) : null;
    const c = prefill.customerId ? Inv.customer(prefill.customerId) : null;
    const v = r || { imei: prefill.imei || '', productName: '', customerName: c ? c.name : '', customerPhone: c ? c.phone : '', issue: '', technician: '', costMinor: null, chargeMinor: null, receivedDate: I.todayStr(), handoverDate: '', notes: '' };
    const products = [...new Set([...S().units.map((u) => u.name), ...S().repairs.map((x) => x.productName)])].sort();
    openModal(r ? 'Edit repair · ' + r.id : 'New repair', `
      <datalist id="rfProducts">${products.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <datalist id="rfTechs">${S().technicians.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <datalist id="rfCustomers">${S().customers.map((x) => `<option value="${esc(x.name)}">${esc(x.phone)}</option>`).join('')}</datalist>
      <div class="formsection"><div class="flabel">1 · Device</div><div class="formgrid">
        <div class="field"><label for="rfImei">IMEI <span class="opt">optional — fills in the phone and customer if you sold it</span></label><input id="rfImei" class="mono" inputmode="numeric" maxlength="20" value="${esc(v.imei || '')}" oninput="REP.rfImei()"><div class="ferr" data-err="imei"></div></div>
        <div class="field"><label for="rfProduct">Device name</label><input id="rfProduct" list="rfProducts" autocomplete="off" placeholder="e.g. iPhone 13" value="${esc(v.productName)}"><div class="ferr" data-err="productName"></div></div>
        <div class="field full" id="rfLinked"></div>
        <div class="field full"><label for="rfIssue">What is the issue?</label><textarea id="rfIssue" placeholder="e.g. Broken screen, battery drains fast, not charging">${esc(v.issue)}</textarea><div class="quick" style="margin-top:6px">${['Broken screen', 'Battery replacement', 'Charging port', 'Water damage', 'Camera', 'Speaker / mic', 'Software / reset'].map((x) => `<button type="button" class="chip" onclick="REP.rfIssue('${x}')">${x}</button>`).join('')}</div><div class="ferr" data-err="issue"></div></div>
      </div></div>
      <div class="formsection"><div class="flabel">2 · Customer</div><div class="formgrid">
        <div class="field"><label for="rfCName">Customer name <span class="opt">optional</span></label><input id="rfCName" list="rfCustomers" autocomplete="off" value="${esc(v.customerName)}" oninput="REP.rfCustomer()"></div>
        <div class="field"><label for="rfCPhone">Customer phone</label><input id="rfCPhone" inputmode="tel" value="${esc(v.customerPhone)}"></div>
      </div></div>
      <div class="formsection"><div class="flabel">3 · Repair</div><div class="formgrid">
        <div class="field full"><label for="rfTech">Who is going to repair it?</label><input id="rfTech" list="rfTechs" autocomplete="off" placeholder="Technician or repair shop" value="${esc(v.technician)}"><div class="quick" style="margin-top:6px">${S().technicians.map((t) => `<button type="button" class="chip" onclick="$('#rfTech').value=this.textContent;$('#rfTech').dispatchEvent(new Event('input',{bubbles:true}))">${esc(t)}</button>`).join('')}</div><div class="ferr" data-err="technician"></div></div>
        <div class="field"><label for="rfCost">Repair cost <span class="opt">what you pay — parts / technician</span></label><div class="inputgroup"><span class="addon left">$</span><input id="rfCost" inputmode="decimal" placeholder="0.00" value="${v.costMinor != null ? M.toInput(v.costMinor, 'USD') : ''}" oninput="REP.rfProfit()"></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="rfCharge">Charge to customer <span class="opt">0 if free / warranty</span></label><div class="inputgroup"><span class="addon left">$</span><input id="rfCharge" inputmode="decimal" placeholder="0.00" value="${v.chargeMinor != null ? M.toInput(v.chargeMinor, 'USD') : ''}" oninput="REP.rfProfit()"></div><div class="helper" id="rfProfit"></div><div class="ferr" data-err="charge"></div></div>
        <div class="field"><label for="rfRecv">Date received</label><input id="rfRecv" type="date" value="${esc(v.receivedDate)}"><div class="ferr" data-err="receivedDate"></div></div>
        <div class="field"><label for="rfHand">Expected handover date</label><input id="rfHand" type="date" value="${esc(v.handoverDate || '')}"><div class="quick" style="margin-top:6px">${[['Today', 0], ['+1 day', 1], ['+3 days', 3], ['+1 week', 7]].map(([l, n]) => `<button type="button" class="chip" onclick="REP.rfDue(${n})">${l}</button>`).join('')}</div><div class="ferr" data-err="handoverDate"></div></div>
        <div class="field full"><label for="rfNotes">Notes <span class="opt">optional — passcode given, accessories left, etc.</span></label><input id="rfNotes" value="${esc(v.notes || '')}"></div>
      </div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="rfSave" onclick="REP.save('${r ? r.id : ''}')">${icon('check')}${r ? 'Save changes' : 'Save repair'}</button>`, { size: 'wide', focus: prefill.imei ? '#rfIssue' : '#rfImei' });
    rfImei(true);
    rfProfit();
  }
  function rfImei(initial) {
    const box = $('#rfLinked');
    const q = I.cleanImei($('#rfImei').value);
    const u = q.length === 15 ? Inv.findByImei(q) : null;
    if (!u) { box.innerHTML = ''; box.classList.add('hide'); return; }
    box.classList.remove('hide');
    if (!$('#rfProduct').value) $('#rfProduct').value = u.name;
    if (u.sale && !$('#rfCName').value) { $('#rfCName').value = u.sale.customerName; $('#rfCPhone').value = u.sale.customerPhone; }
    const w = u.sale ? I.warrantyStatus(u.sale.warrantyUntil) : { state: 'none' };
    box.innerHTML = `<div class="notice ${['active', 'expiring'].includes(w.state) ? 'info' : ''}">${icon(['active', 'expiring'].includes(w.state) ? 'shield' : 'phone')}<span><b>${esc(u.name)}</b> · ${DEV.spec(u)} · <a href="#" onclick="closeModal();DEV.open('${u.id}');return false">${u.id}</a><br>${u.sale ? `Sold ${d(u.sale.date)} to ${esc(u.sale.customerName)} · customer warranty ${warrantyBadge(u.sale.warrantyUntil)}${['active', 'expiring'].includes(w.state) ? ' — consider charging $0.' : ''}` : 'Not sold — ' + I.UNIT_STATUS[u.status].label.toLowerCase()}</span></div>`;
    if (!initial && ['active', 'expiring'].includes(w.state) && !$('#rfCharge').value) { $('#rfCharge').value = '0.00'; rfProfit(); }
  }
  function rfCustomer() {
    const n = $('#rfCName').value.trim().toLowerCase();
    const c = S().customers.find((x) => x.name.toLowerCase() === n);
    if (c && !$('#rfCPhone').value) $('#rfCPhone').value = c.phone;
  }
  function rfIssue(t) { const el = $('#rfIssue'); el.value = el.value.trim() ? el.value.trim() + ', ' + t.toLowerCase() : t; el.dispatchEvent(new Event('input', { bubbles: true })); }
  function rfDue(n) { const b = I.isDate($('#rfRecv').value) ? $('#rfRecv').value : I.todayStr(); const dt = new Date(b + 'T00:00:00'); dt.setDate(dt.getDate() + n); $('#rfHand').value = I.todayStr(dt); $('#rfHand').dispatchEvent(new Event('input', { bubbles: true })); }
  function rfProfit() {
    const c = pm($('#rfCost').value), ch = pm($('#rfCharge').value);
    $('#rfProfit').innerHTML = Number.isInteger(c) && Number.isInteger(ch) ? `Profit <b class="sensitive" style="color:${ch >= c ? 'var(--ok-text)' : 'var(--bad-text)'}">${usd(ch - c)}</b>` : '';
  }
  function save(id) {
    const btn = $('#rfSave');
    if (btn.disabled) return;
    const cost = pm($('#rfCost').value), charge = pm($('#rfCharge').value);
    const data = {
      imei: $('#rfImei').value, productName: $('#rfProduct').value, customerName: $('#rfCName').value, customerPhone: $('#rfCPhone').value,
      issue: $('#rfIssue').value, technician: $('#rfTech').value, costMinor: cost == null ? null : Number.isNaN(cost) ? -1 : cost,
      chargeMinor: charge == null ? 0 : Number.isNaN(charge) ? -1 : charge, receivedDate: $('#rfRecv').value, handoverDate: $('#rfHand').value, notes: $('#rfNotes').value
    };
    btn.disabled = true;
    try {
      const r = id ? (Inv.updateRepair(id, data), S().repairs.find((x) => x.id === id)) : Inv.addRepair(data);
      closeModal(); toast(id ? 'Repair updated' : `Repair ${r.id} saved`, 'ok', id ? {} : { action: { label: 'Ticket', fn: () => REP.ticket(r.id) } });
      render.keepScroll = true; render(); Drawer.refresh();
    } catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }

  function ticket(id) {
    const r = S().repairs.find((x) => x.id === id);
    openModal('Repair ticket', `<div class="receipt">
      ${Brand.receiptHead()}<div class="c">Repair ticket</div><hr>
      <div class="rl"><span>Ticket</span><b>${r.id}</b></div><div class="rl"><span>Received</span><span>${d(r.receivedDate)}</span></div>
      <div class="rl"><span>${r.status === 'delivered' ? 'Handed over' : 'Ready by'}</span><span>${r.status === 'delivered' ? d(r.deliveredDate || r.handoverDate) : r.handoverDate ? d(r.handoverDate) : '—'}</span></div><hr>
      <div class="rl"><span>Customer</span><span>${esc(r.customerName || 'Walk-in')}</span></div>${r.customerPhone ? `<div class="rl"><span>Phone</span><span>${esc(r.customerPhone)}</span></div>` : ''}<hr>
      <div class="rl"><span>Device</span><span>${esc(r.productName)}</span></div>${r.imei ? `<div class="rl"><span>IMEI</span><span>${esc(r.imei)}</span></div>` : ''}
      <div class="rl" style="display:block"><span>Issue:</span><div>${esc(r.issue)}</div></div><hr>
      <div class="rl tot"><span>${r.status === 'delivered' ? 'Paid' : 'Estimated charge'}</span><span>${r.chargeMinor ? usd(r.chargeMinor) : 'Free'}</span></div>
      <div class="rl"><span>Status</span><b>${esc(I.REPAIR_STATUS[r.status].label.toUpperCase())}</b></div>
      <div class="c" style="margin-top:10px">Bring this ticket to collect your device. Devices not collected within 60 days may be disposed of.</div>
      <div class="c">Prototype ticket — not a tax invoice.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  function exportCsv() {
    downloadCsv(`techstore-repairs-${I.todayStr()}.csv`, [['Ref', 'Device', 'IMEI', 'Customer', 'Customer phone', 'Issue', 'Technician', 'Cost USD', 'Charge USD', 'Received', 'Expected handover', 'Handed over', 'Status'],
      ...S().repairs.map((r) => [r.id, r.productName, r.imei, r.customerName, r.customerPhone, r.issue, r.technician, M.toInput(r.costMinor, 'USD'), M.toInput(r.chargeMinor || 0, 'USD'), r.receivedDate, r.handoverDate, r.deliveredDate, I.REPAIR_STATUS[r.status].label])]);
    toast('Repairs exported', 'ok');
  }

  pages.repairs = page;
  return { page, setF, open, act, saveHandover, form, rfImei, rfCustomer, rfIssue, rfDue, rfProfit, save, ticket, exportCsv, line };
})();
