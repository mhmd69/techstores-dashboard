/*
 * SIM & recharge, Subscriptions, Bill payments screens. Overrides the static legacy pages.
 * Manual recording: no telecom, subscription or utility provider is connected.
 */
const SVC = (() => {
  'use strict';
  const V = TSSvc, M = TSMoney;
  const S = () => Svc.state;
  const { usd, d, kpi, pageHead, tabbar, pm } = DEV;
  const ui = { simF: 'all', simQ: '', subF: 'active', subQ: '', billF: 'all', billQ: '' };
  const mk = () => V.todayStr().slice(0, 7);
  const inMonth = (date) => String(date || '').slice(0, 7) === mk();
  const people = () => `<datalist id="svPeople">${Inv.state.customers.map((c) => `<option value="${esc(c.name)}">${esc(c.phone)}</option>`).join('')}</datalist>`;
  const fillAttr = (nameId, phoneId) => `oninput="SVC.fillPhone('${nameId}','${phoneId}')"`;
  function fillPhone(nameId, phoneId) {
    const n = $('#' + nameId).value.trim().toLowerCase();
    const c = Inv.state.customers.find((x) => x.name.toLowerCase() === n);
    if (c && $('#' + phoneId) && !$('#' + phoneId).value) $('#' + phoneId).value = c.phone;
  }
  const methodSeg = (id, list, cur) => `<div class="seg" id="${id}">${list.map((m) => `<button type="button" data-v="${m}" class="${m === cur ? 'active' : ''}" onclick="$$('#${id} button').forEach(b=>b.classList.toggle('active',b===this))">${m}</button>`).join('')}</div>`;
  /* Payment: Cash USD / Cash LBP / Card / Whish Money / OMT. Wallets ask for the transfer reference. */
  const paySeg = (id, cur = 'Cash USD') => `<div class="seg payseg" id="${id}">${V.PAYMENT_METHODS.map((m) => `<button type="button" data-v="${m}" class="${m === cur ? 'active' : ''}" onclick="SVC.pickPay('${id}','${m}')">${PAY_ICON[m] ? `<span class="payico" style="--pc:${PAY_ICON[m]}"></span>` : ''}${m}</button>`).join('')}</div>
    <div class="helper" id="${id}Hint">${payHint(cur)}</div>
    <div class="${V.WALLETS.includes(cur) ? '' : 'hide'}" id="${id}RefWrap" style="margin-top:8px"><input id="${id}Ref" placeholder="Whish / OMT transfer reference (optional)" autocomplete="off"></div>`;
  const PAY_ICON = { 'Whish Money': '#e4007c', OMT: '#ffcc00' };
  const payHint = (m) => (V.WALLETS.includes(m) ? `${m}: the money arrives in your ${m} account — not added to the cash drawer.` : m === 'Card' ? 'Card: not added to the cash drawer.' : 'Added to the cash drawer.');
  function pickPay(id, m) {
    $$('#' + id + ' button').forEach((b) => b.classList.toggle('active', b.dataset.v === m));
    $('#' + id + 'Hint').textContent = payHint(m);
    $('#' + id + 'RefWrap').classList.toggle('hide', !V.WALLETS.includes(m));
  }
  const segVal = (id) => ($('#' + id + ' .active') || {}).dataset.v;
  const expBadge = (end, soon = 7) => {
    const w = V.expiryStatus(end, V.todayStr(), soon);
    if (w.state === 'none') return '<span class="muted">—</span>';
    if (w.state === 'expired') return `<span class="badge bad">Expired ${-w.daysLeft}d ago</span>`;
    return `<span class="badge ${w.state === 'expiring' ? 'warn' : 'ok'}">${w.daysLeft === 0 ? 'Ends today' : w.daysLeft + 'd left'}</span>`;
  };
  const netBadge = (n) => `<span class="netbadge ${n === 'Alfa' ? 'alfa' : 'touch'}">${esc(n)}</span>`;
  const priceCells = (cost, price) => `<td class="r"><b>${usd(price)}</b><div class="cellsub sensitive">cost ${usd(cost)}</div></td><td class="r sensitive" style="color:${price >= cost ? 'var(--ok-text)' : 'var(--bad-text)'};font-weight:700">${usd(price - cost)}</td>`;
  const profitLine = (costId, priceId, outId) => `oninput="SVC.profit('${costId}','${priceId}','${outId}')"`;
  function profit(costId, priceId, outId) {
    const c = pm($('#' + costId).value), p = pm($('#' + priceId).value);
    $('#' + outId).innerHTML = Number.isInteger(c) && Number.isInteger(p) ? `Profit <b class="sensitive" style="color:${p >= c ? 'var(--ok-text)' : 'var(--bad-text)'}">${usd(p - c)}</b>` : '';
  }
  const money = (v) => { const x = pm(v); return x == null || Number.isNaN(x) ? -1 : x; };

  /* =========================== SIM & RECHARGE =========================== */
  function simPage() {
    const all = S().sims.filter((r) => r.status !== 'cancelled');
    const month = all.filter((r) => inMonth(r.date));
    const today = all.filter((r) => r.date === V.todayStr());
    const expiring = all.filter((r) => r.kind === 'validity' && V.expiryStatus(r.validUntil, V.todayStr(), 5).state === 'expiring' && !renewedLater(r));
    return pageHead('Store management', 'SIM cards &amp; recharge', 'Recharge lines for 1 month to 1 year, send $ credit to a number, and sell new lines. You set the prices.',
      `<button class="btn" onclick="SVC.priceForm()">${icon('tag')}Card prices</button><button class="btn" onclick="SVC.simForm('credit')">${icon('send')}Send $ credit</button><button class="btn" onclick="SVC.simForm('sim')">${icon('phone')}Sell SIM / line</button><button class="btn primary" onclick="SVC.simForm('validity')">${icon('refresh')}Recharge a line</button>`) +
      `<div class="notice" style="margin-bottom:16px">${icon('info')}<span><b>Manual mode.</b> Do the recharge or transfer on the Alfa / touch system, then record it here with your cost and selling price.</span></div>
      <div class="grid kpis">
        ${kpi('Operations today', today.length, `${usd(today.reduce((a, r) => a + r.priceMinor, 0))} sold`, 'zap')}
        ${kpi('Profit this month', `<span class="sensitive">${usd(month.reduce((a, r) => a + r.priceMinor - r.costMinor, 0))}</span>`, `${month.length} operations · ${usd(month.reduce((a, r) => a + r.priceMinor, 0))} sales`, 'dollar', 'ok')}
        ${kpi('$ credit sent · month', usd(month.filter((r) => r.kind === 'credit').reduce((a, r) => a + r.creditMinor, 0)), `${month.filter((r) => r.kind === 'credit').length} transfers`, 'send', 'purple')}
        ${kpi('Lines ending ≤5 days', expiring.length, expiring.length ? 'Call to renew' : 'Nothing due', 'clock', expiring.length ? 'warn' : 'ok', "SVC.simSet('simF','expiring')")}
      </div>
      <div class="card panel"><div class="filterbar">
        <div class="searchfield" style="flex:1;max-width:340px">${icon('search')}<input placeholder="Search number or customer…" value="${esc(ui.simQ)}" oninput="SVC.simSet('simQ',this.value)"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap" id="simChips">${simChips()}</div></div>
        <div id="simTable">${simTable()}</div></div>`;
  }
  const renewedLater = (r) => S().sims.some((x) => x !== r && x.kind === 'validity' && x.status !== 'cancelled' && x.number.replace(/\D/g, '') === r.number.replace(/\D/g, '') && x.date > r.date);
  function simChips() {
    const all = S().sims;
    return [['all', 'All', all.length], ['validity', 'Recharges', all.filter((r) => r.kind === 'validity').length], ['credit', '$ credit', all.filter((r) => r.kind === 'credit').length], ['sim', 'SIM sales', all.filter((r) => r.kind === 'sim').length],
      ['expiring', 'Ending soon', all.filter((r) => r.kind === 'validity' && r.status !== 'cancelled' && V.expiryStatus(r.validUntil, V.todayStr(), 5).state === 'expiring' && !renewedLater(r)).length]]
      .map(([k, l, n]) => `<button class="chip ${ui.simF === k ? 'active' : ''}" onclick="SVC.simSet('simF','${k}')">${l}<span class="count">${n}</span></button>`).join('');
  }
  function simTable() {
    const q = ui.simQ.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    const list = S().sims.filter((r) => {
      if (ui.simF === 'expiring') { if (!(r.kind === 'validity' && r.status !== 'cancelled' && V.expiryStatus(r.validUntil, V.todayStr(), 5).state === 'expiring' && !renewedLater(r))) return false; }
      else if (ui.simF !== 'all' && r.kind !== ui.simF) return false;
      return !q || r.customerName.toLowerCase().includes(q) || (qd.length >= 3 && r.number.replace(/\D/g, '').includes(qd)) || r.id.toLowerCase().includes(q);
    });
    if (!list.length) return `<div class="empty">${icon('phone')}<b>Nothing here yet</b><div style="margin-top:12px"><button class="btn primary sm" onclick="SVC.simForm('validity')">${icon('plus')}Recharge a line</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Ref</th><th>Number</th><th>Operation</th><th>Customer</th><th class="r">Price</th><th class="r">Profit</th><th>Valid until</th><th></th></tr></thead><tbody>${list.map((r) => `
      <tr class="${r.status === 'cancelled' ? 'muted' : ''}"><td><div class="cellmain mono">${r.id}</div><div class="cellsub">${d(r.date)}</div></td>
        <td><div style="display:flex;gap:8px;align-items:center">${netBadge(r.network)}<b class="mono">${esc(r.number)}</b></div></td>
        <td><div class="cellmain">${r.kind === 'validity' ? (r.days ? r.days + ' days' : (r.months === 12 ? '1 year' : r.months + ' month' + (r.months > 1 ? 's' : ''))) + ' recharge' : r.kind === 'credit' ? usd(r.creditMinor) + ' credit sent' : 'New SIM / line'}</div><div class="cellsub">${esc(r.method)}${r.status === 'cancelled' ? ' · <b>Cancelled</b>' : ''}</div></td>
        <td>${esc(r.customerName)}</td>${priceCells(r.costMinor, r.priceMinor)}
        <td>${r.validUntil ? `<div class="cellmain">${d(r.validUntil)}</div>${r.status === 'cancelled' ? '' : renewedLater(r) ? '<span class="badge muted">Renewed</span>' : expBadge(r.validUntil, 5)}` : '<span class="muted">—</span>'}</td>
        <td><div class="rowactions" style="flex-wrap:nowrap">${r.kind === 'validity' && r.status !== 'cancelled' ? `<button class="tinybtn" onclick="SVC.simForm('validity','${r.id}')">${icon('refresh')}Renew</button>` : ''}${r.status !== 'cancelled' ? `<button class="tinybtn" aria-label="Cancel" title="Cancel / refund" onclick="SVC.cancelSim('${r.id}')">${icon('x')}</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`;
  }
  let simTimer;
  function simSet(k, v) {
    ui[k] = v;
    if (Route.page !== 'sim') { go('sim'); return; }
    const paint = () => { $('#simTable').innerHTML = simTable(); $('#simChips').innerHTML = simChips(); };
    if (k === 'simQ') { clearTimeout(simTimer); simTimer = setTimeout(paint, 120); } else paint();
  }
  let simKey, simKind;
  function simForm(kind, renewId) {
    simKey = uid(); simKind = kind;
    const prev = renewId ? S().sims.find((x) => x.id === renewId) : null;
    const pre = prev || {};
    const net0 = pre.network || 'Alfa';
    const listPrice = (m) => { const p = V.priceFor(S().priceList, net0, 'validity', m); return p ? usd(p.priceMinor) : '&nbsp;'; };
    openModal(prev ? 'Renew line ' + prev.number : V.SIM_KINDS[kind].label, `${people()}
      <div class="seg block" id="smKind" style="margin-bottom:14px">${Object.entries(V.SIM_KINDS).map(([k, x]) => `<button type="button" class="${k === kind ? 'active' : ''}" onclick="SVC.simForm('${k}')">${x.short === 'Recharge' ? 'Recharge line' : x.short === '$ credit' ? 'Send $ credit' : 'Sell SIM / line'}</button>`).join('')}</div>
      <div class="formgrid">
        <div class="field"><label>Network</label><div class="seg" id="smNet">${V.NETWORKS.map((n) => `<button type="button" data-v="${n}" class="${n === net0 ? 'active' : ''}" onclick="SVC.pickNet('${n}')">${n}</button>`).join('')}</div><div class="ferr" data-err="network"></div></div>
        <div class="field"><label for="smNumber">Phone number</label><input id="smNumber" class="mono" inputmode="tel" placeholder="03 123 456" value="${esc(pre.number || '')}"><div class="ferr" data-err="number"></div></div>
        ${kind === 'validity' ? `<div class="field full"><label>Recharge for</label><div class="optgrid" id="smDur" style="grid-template-columns:repeat(6,1fr)">${V.DURATIONS.map(([m, l]) => `<button type="button" class="optcard stack ${m === (pre.months || 1) ? 'active' : ''}" data-m="${m}" onclick="SVC.pickDur(${m})"><b>${l}</b><small data-lp="${m}">${listPrice(m)}</small></button>`).join('')}<button type="button" class="optcard stack" data-m="0" onclick="SVC.pickDur(0)"><b>Custom</b><small>days</small></button></div>
          <div class="field hide" id="smDaysWrap" style="margin-top:8px"><label for="smDays">Number of days</label><input id="smDays" type="number" min="1" step="1" placeholder="e.g. 10" oninput="SVC.validHint()"></div><div class="helper" id="smValid"></div><div class="ferr" data-err="months"></div></div>` : ''}
        <div class="field full" style="margin-bottom:-6px"><div class="helper" id="smListNote">${icon('tag')}Prices come from your <a href="#" onclick="SVC.priceForm(true);return false">card price list</a> — you can still change them here for this sale.</div></div>
        ${kind === 'credit' ? `<div class="field full"><label for="smCredit">$ credit sent to the number</label><div class="inputgroup xl"><span class="addon left">$</span><input id="smCredit" inputmode="decimal" placeholder="0.00" oninput="SVC.creditCopy()"></div><div class="quick" style="margin-top:6px">${['1', '2', '5', '10', '20', '50'].map((v) => `<button type="button" class="chip" onclick="$('#smCredit').value='${v}';SVC.creditCopy()">$${v}</button>`).join('')}</div><div class="ferr" data-err="credit"></div></div>` : ''}
        <div class="field"><label for="smCost">Your cost</label><div class="inputgroup"><span class="addon left">$</span><input id="smCost" inputmode="decimal" placeholder="0.00" ${profitLine('smCost', 'smPrice', 'smProfit')}></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="smPrice">Selling price</label><div class="inputgroup"><span class="addon left">$</span><input id="smPrice" inputmode="decimal" placeholder="0.00" ${profitLine('smCost', 'smPrice', 'smProfit')}></div><div class="helper" id="smProfit"></div><div class="ferr" data-err="price"></div></div>
        <div class="field"><label for="smName">Customer <span class="opt">optional</span></label><input id="smName" list="svPeople" autocomplete="off" placeholder="Walk-in" value="${esc(pre.customerName && pre.customerName !== 'Walk-in' ? pre.customerName : '')}"></div>
        <div class="field"><label for="smDate">Date</label><input id="smDate" type="date" value="${V.todayStr()}" oninput="SVC.validHint()"><div class="ferr" data-err="date"></div></div>
        <div class="field full"><label>Payment</label>${paySeg('smMethod')}</div>
        <div class="field full"><label for="smNotes">Notes <span class="opt">optional</span></label><input id="smNotes" placeholder="e.g. bundle name, transaction ID"></div>
      </div>`, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="smSave" onclick="SVC.saveSim()">${icon('check')}Save</button>`, { size: 'wide', focus: '#smNumber' });
    if (kind === 'validity') pickDur(pre.months || 1);
    else fillListPrice();
  }
  /** Fill cost / price from the price list for the current network + operation. */
  function fillListPrice() {
    if (!$('#smCost')) return;
    const net = segVal('smNet'), m = simKind === 'validity' ? +(($('#smDur .active') || {}).dataset || {}).m || 0 : null;
    const p = V.priceFor(S().priceList, net, simKind, m, simKind === 'credit' ? money(($('#smCredit') || {}).value) : null);
    if (!p) return;
    $('#smCost').value = M.toInput(p.costMinor, 'USD'); $('#smPrice').value = M.toInput(p.priceMinor, 'USD'); profit('smCost', 'smPrice', 'smProfit');
  }
  function pickNet(n) {
    $$('#smNet button').forEach((b) => b.classList.toggle('active', b.dataset.v === n));
    $$('#smDur [data-lp]').forEach((el) => { const p = V.priceFor(S().priceList, n, 'validity', +el.dataset.lp); el.textContent = p ? usd(p.priceMinor) : ''; });
    fillListPrice();
  }

  /* ---------- card price list editor ---------- */
  let priceReturn = false;
  function priceForm(fromSim) {
    priceReturn = !!fromSim && simKind;
    const pl = S().priceList, cell = (n, k, f) => `<div class="inputgroup sm"><span class="addon left">$</span><input inputmode="decimal" data-pl="${n}.${k}.${f}" value="${M.toInput(pl[n][k][f + 'Minor'], 'USD')}" oninput="SVC.priceRow('${n}','${k}')"></div><div class="ferr" data-err="${n}.${k}.${f}"></div>`;
    openModal('Card prices — Alfa & touch', `
      <div class="notice info" style="margin-bottom:14px">${icon('info')}<span>Set what each card costs you and what you sell it for. The recharge form fills these in automatically; you can still change the price for one sale.</span></div>
      <div class="seg block" id="plNet" style="margin-bottom:12px">${V.NETWORKS.map((n, i) => `<button type="button" class="${i ? '' : 'active'}" data-v="${n}" onclick="SVC.priceTab('${n}')">${n}</button>`).join('')}</div>
      ${V.NETWORKS.map((n, i) => `<div class="pltab ${i ? 'hide' : ''}" data-net="${n}"><table class="table pricetable"><thead><tr><th>Card</th><th>Your cost</th><th>Selling price</th><th>Profit</th></tr></thead><tbody>
        ${V.PRICE_ITEMS.map(([k, l]) => `<tr><td><b>${l}</b>${k === 'credit' ? '<div class="cellsub">Added on top of the $ credit sent</div>' : ''}</td><td>${cell(n, k, 'cost')}</td><td>${cell(n, k, 'price')}</td><td class="plprofit" data-pp="${n}.${k}"></td></tr>`).join('')}
      </tbody></table>
      <button type="button" class="btn sm" style="margin-top:10px" onclick="SVC.priceCopy('${n}')">${icon('copy')}Copy these prices to ${V.NETWORKS.find((x) => x !== n)}</button></div>`).join('')}
      ${(S().priceLog || [])[0] ? `<div class="helper" style="margin-top:12px">${icon('clock')}Last changed ${fmt.rel(S().priceLog[0].at)}</div>` : ''}`,
      `<button class="btn" onclick="SVC.priceClose()">Cancel</button><button class="btn primary" id="plSave" onclick="SVC.savePrices()">${icon('check')}Save prices</button>`, { size: 'wide' });
    V.NETWORKS.forEach((n) => V.PRICE_ITEMS.forEach(([k]) => priceRow(n, k)));
  }
  function priceTab(n) { $$('#plNet button').forEach((b) => b.classList.toggle('active', b.dataset.v === n)); $$('.pltab').forEach((t) => t.classList.toggle('hide', t.dataset.net !== n)); }
  function priceRow(n, k) {
    const c = money($(`[data-pl="${n}.${k}.cost"]`).value), p = money($(`[data-pl="${n}.${k}.price"]`).value), el = $(`[data-pp="${n}.${k}"]`);
    if (!Number.isInteger(c) || !Number.isInteger(p)) { el.innerHTML = '—'; return; }
    el.innerHTML = `<b class="sensitive" style="color:var(${p - c < 0 ? '--bad-text' : '--ok-text'})">${usd(p - c)}</b>${p - c < 0 ? '<div class="cellsub" style="color:var(--bad-text)">Below cost</div>' : ''}`;
  }
  function priceCopy(from) {
    const to = V.NETWORKS.find((x) => x !== from);
    V.PRICE_ITEMS.forEach(([k]) => ['cost', 'price'].forEach((f) => { $(`[data-pl="${to}.${k}.${f}"]`).value = $(`[data-pl="${from}.${k}.${f}"]`).value; }));
    V.PRICE_ITEMS.forEach(([k]) => priceRow(to, k)); priceTab(to); toast(`Copied ${from} prices to ${to} — check and save`, 'info');
  }
  function readPrices() {
    const out = {};
    V.NETWORKS.forEach((n) => { out[n] = {}; V.PRICE_ITEMS.forEach(([k]) => { out[n][k] = { costMinor: money($(`[data-pl="${n}.${k}.cost"]`).value), priceMinor: money($(`[data-pl="${n}.${k}.price"]`).value) }; }); });
    return out;
  }
  function priceClose() { const back = priceReturn; closeModal(); if (back) simForm(back); }
  function savePrices() {
    try {
      const changed = Svc.setPriceList(readPrices());
      toast(changed.length ? `Card prices saved (${changed.length} changed)` : 'No changes', changed.length ? 'ok' : 'info');
      priceClose(); render.keepScroll = true; render();
    } catch (e) {
      if (e.errors) { showErrors(e.errors, $('#modalBody')); const bad = Object.keys(e.errors)[0]; if (bad) priceTab(bad.split('.')[0]); }
      toast(e.message, 'warn');
    }
  }
  function pickDur(m) {
    $$('#smDur .optcard').forEach((b) => b.classList.toggle('active', +b.dataset.m === m));
    $('#smDaysWrap').classList.toggle('hide', m !== 0);
    if (m) fillListPrice();
    validHint();
  }
  function validHint() {
    const h = $('#smValid'); if (!h) return;
    const m = +(($('#smDur .active') || {}).dataset || {}).m || 0, days = Number(($('#smDays') || {}).value) || 0, date = $('#smDate').value;
    const until = V.isDate(date) && (m || days) ? V.simValidUntil({ kind: 'validity', date, months: m || null, days: m ? null : days }) : '';
    h.innerHTML = until ? `${icon('calendar')}Valid until <b>${d(until)}</b>` : '';
  }
  function creditCopy() { fillListPrice(); }
  function saveSim() {
    const btn = $('#smSave'); if (btn.disabled) return;
    const m = simKind === 'validity' ? +(($('#smDur .active') || {}).dataset || {}).m || 0 : null;
    const data = { kind: simKind, network: segVal('smNet'), number: $('#smNumber').value, months: m || null, days: simKind === 'validity' && !m ? Number($('#smDays').value) || null : null,
      creditMinor: simKind === 'credit' ? money($('#smCredit').value) : 0, costMinor: money($('#smCost').value), priceMinor: money($('#smPrice').value), customerName: $('#smName').value, date: $('#smDate').value, method: segVal('smMethod'), payRef: $('#smMethodRef').value, notes: $('#smNotes').value };
    btn.disabled = true;
    try {
      const r = Svc.addSim(data, simKey);
      closeModal(); render.keepScroll = true; render();
      toast(`${r.id} saved · ${r.network} ${r.number}${r.validUntil ? ' valid until ' + d(r.validUntil) : ''}`, 'ok');
    } catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  async function cancelSim(id) {
    const r = await confirmDialog({ title: 'Cancel ' + id + '?', message: 'Use this if the operation failed on the network or the customer was refunded. A cash USD sale is taken back out of the drawer.', confirm: 'Cancel operation', tone: 'danger', input: { label: 'Reason', required: true } });
    if (!r.ok) return;
    try { Svc.cancelSim(id, r.value); render(); toast(id + ' cancelled', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  }

  /* =========================== SUBSCRIPTIONS =========================== */
  const SERVICES = ['Netflix', 'Shahid VIP', 'OSN+', 'Spotify', 'YouTube Premium', 'Apple Music', 'iCloud+', 'ChatGPT Plus', 'Disney+', 'Anghami Plus', 'PlayStation Plus', 'Xbox Game Pass', 'PUBG UC', 'Free Fire diamonds', 'Google Play credit', 'iTunes card', 'Canva Pro', 'Microsoft 365', 'VPN'];
  function subPage() {
    const all = S().subs;
    const active = all.filter((x) => x.status === 'active' && (x.unit === 'tokens' || V.expiryStatus(x.endDate).state !== 'expired'));
    const soon = all.filter((x) => x.status === 'active' && x.unit === 'months' && V.expiryStatus(x.endDate).state === 'expiring' && !renewedSub(x));
    const expired = all.filter((x) => x.status === 'active' && x.unit === 'months' && V.expiryStatus(x.endDate).state === 'expired' && !renewedSub(x));
    const month = all.filter((x) => x.status !== 'cancelled' && inMonth(x.startDate));
    return pageHead('Store management', 'Subscriptions', 'Sell monthly subscriptions or tokens / credits. Record what you bought it for and what you sold it for.',
      `<button class="btn" onclick="SVC.subForm({unit:'tokens'})">${icon('coins')}Sell tokens</button><button class="btn primary" onclick="SVC.subForm()">${icon('plus')}New subscription</button>`) +
      `<div class="grid kpis">
        ${kpi('Active', active.length, 'Running subscriptions', 'repeat', '', "SVC.subSet('subF','active')")}
        ${kpi('Ending in 7 days', soon.length, soon.length ? 'Contact to renew' : 'Nothing due', 'clock', soon.length ? 'warn' : 'ok', "SVC.subSet('subF','soon')")}
        ${kpi('Expired', expired.length, 'Not renewed', 'alert', expired.length ? 'bad' : 'ok', "SVC.subSet('subF','expired')")}
        ${kpi('Profit this month', `<span class="sensitive">${usd(month.reduce((a, x) => a + x.priceMinor - x.costMinor, 0))}</span>`, `${month.length} sold · ${usd(month.reduce((a, x) => a + x.priceMinor, 0))}`, 'dollar', 'ok')}
      </div>
      ${plansPanel()}
      <div class="card panel"><div class="filterbar"><div class="searchfield" style="flex:1;max-width:340px">${icon('search')}<input placeholder="Search service or customer…" value="${esc(ui.subQ)}" oninput="SVC.subSet('subQ',this.value)"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap" id="subChips">${subChips()}</div></div><div id="subTable">${subTable()}</div></div>`;
  }
  /* ---------- quick-sell plans: tap a tile → only the customer info is left ---------- */
  const PLAN_COLORS = ['#e50914', '#1db954', '#0070d1', '#10a37f', '#f2a900', '#8b5cf6', '#ec4899', '#00b386', '#f97316', '#475569'];
  const planColor = (name) => PLAN_COLORS[[...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % PLAN_COLORS.length];
  const planLen = (p) => (p.unit === 'months' ? (p.quantity === 12 ? '1 year' : p.quantity + (p.quantity > 1 ? ' months' : ' month')) : p.quantity.toLocaleString() + ' tokens');
  let planEditing = false;
  function plansPanel() {
    const plans = S().plans || [];
    const sold = (p) => S().subs.filter((x) => x.status !== 'cancelled' && (x.planId === p.id || x.service.toLowerCase() === p.name.toLowerCase()) && inMonth(x.startDate)).length;
    return `<div class="card panel plans" style="margin-bottom:16px">
      <div class="panelhead"><div><h3>${icon('zap')}Quick sell</h3><div class="sub">Tap a subscription, then just add the customer.</div></div>
        <div style="display:flex;gap:6px">${plans.length ? `<button class="btn sm ${planEditing ? 'primary' : ''}" onclick="SVC.planEdit()">${icon('edit')}${planEditing ? 'Done' : 'Edit tiles'}</button>` : ''}<button class="btn sm" onclick="SVC.planForm()">${icon('plus')}Add subscription</button></div></div>
      <div class="plangrid ${planEditing ? 'editing' : ''}">${plans.map((p, i) => `
        <div class="plantile" style="--pc:${p.color}">
          <button class="planmain" onclick="${planEditing ? `SVC.planForm('${p.id}')` : `SVC.subForm({plan:'${p.id}'})`}" title="${planEditing ? 'Edit' : 'Sell'} ${esc(p.name)}">
            <span class="planbadge">${esc(p.name.trim().slice(0, 1).toUpperCase())}</span>
            <span class="planname" dir="auto">${esc(p.name)}</span>
            <span class="planlen">${planLen(p)}</span>
            <span class="planprice">${usd(p.priceMinor)}</span>
            <span class="planprofit sensitive">+${usd(p.priceMinor - p.costMinor)} profit${sold(p) ? ` · ${sold(p)} this month` : ''}</span>
          </button>
          ${planEditing ? `<div class="planactions"><button class="tinybtn" title="Move left" onclick="SVC.planMove('${p.id}',-1)" ${i ? '' : 'disabled'}>${icon('chevleft')}</button><button class="tinybtn" title="Edit" onclick="SVC.planForm('${p.id}')">${icon('edit')}</button><button class="tinybtn" title="Delete" onclick="SVC.planDelete('${p.id}')">${icon('trash')}</button><button class="tinybtn" title="Move right" onclick="SVC.planMove('${p.id}',1)" ${i < plans.length - 1 ? '' : 'disabled'}>${icon('chevright')}</button></div>` : ''}
        </div>`).join('')}
        <button class="plantile addtile" onclick="SVC.planForm()">${icon('plus')}<span>Add subscription</span></button>
      </div></div>`;
  }
  function planEdit() { planEditing = !planEditing; render.keepScroll = true; render(); }
  function planMove(id, dir) { Svc.movePlan(id, dir); render.keepScroll = true; render(); }
  async function planDelete(id) {
    const p = S().plans.find((x) => x.id === id);
    const r = await confirmDialog({ title: 'Delete ' + p.name + '?', message: 'Only the quick-sell tile is removed. Subscriptions you already sold stay in history.', confirm: 'Delete tile', tone: 'danger' });
    if (!r.ok) return;
    Svc.removePlan(id); render.keepScroll = true; render(); toast(p.name + ' tile deleted', 'ok');
  }
  let planId = null;
  function planForm(id) {
    const p = id ? S().plans.find((x) => x.id === id) : { unit: 'months', quantity: 1, color: PLAN_COLORS[(S().plans.length) % PLAN_COLORS.length] };
    planId = id || null;
    openModal(id ? 'Edit · ' + p.name : 'Add a subscription to Quick sell', `<datalist id="svServices2">${SERVICES.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="notice info" style="margin-bottom:14px">${icon('info')}<span>Set it up once. Next time, tap the tile and only enter the customer.</span></div>
      <div class="formgrid">
        <div class="field full"><label for="plName">Subscription name</label><input id="plName" list="svServices2" autocomplete="off" placeholder="e.g. Netflix Premium, Shahid VIP, PUBG UC 660" value="${esc(p.name || '')}" oninput="SVC.planPreview()"><div class="ferr" data-err="name"></div></div>
        <div class="field"><label>Sold by</label><div class="seg" id="plUnit">${Object.entries(V.SUB_UNITS).map(([k, l]) => `<button type="button" data-v="${k}" class="${p.unit === k ? 'active' : ''}" onclick="$$('#plUnit button').forEach(b=>b.classList.toggle('active',b===this));SVC.planPreview()">${l}</button>`).join('')}</div></div>
        <div class="field"><label for="plQty">How many? <span class="opt">months or tokens</span></label><input id="plQty" type="number" min="1" step="1" value="${esc(p.quantity || '')}" oninput="SVC.planPreview()"><div class="quick" style="margin-top:6px">${[[1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year']].map(([n, l]) => `<button type="button" class="chip" onclick="$('#plQty').value=${n};SVC.planPreview()">${l}</button>`).join('')}</div><div class="ferr" data-err="quantity"></div></div>
        <div class="field"><label for="plCost">What I buy it for</label><div class="inputgroup"><span class="addon left">$</span><input id="plCost" inputmode="decimal" placeholder="0.00" value="${p.costMinor != null ? M.toInput(p.costMinor, 'USD') : ''}" oninput="SVC.planPreview()"></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="plPrice">What I sell it for</label><div class="inputgroup"><span class="addon left">$</span><input id="plPrice" inputmode="decimal" placeholder="0.00" value="${p.priceMinor != null ? M.toInput(p.priceMinor, 'USD') : ''}" oninput="SVC.planPreview()"></div><div class="ferr" data-err="price"></div></div>
        <div class="field full"><label>Tile colour</label><div class="swatches" id="plColor">${PLAN_COLORS.map((c) => `<button type="button" class="swatch ${c === p.color ? 'active' : ''}" data-c="${c}" style="background:${c}" title="${c}" onclick="$$('#plColor .swatch').forEach(b=>b.classList.toggle('active',b===this));SVC.planPreview()"></button>`).join('')}</div></div>
        <div class="field full"><label>Preview</label><div id="plPreview"></div></div>
      </div>`,
      `${id ? `<button class="btn danger" style="margin-right:auto" onclick="closeModal();SVC.planDelete('${id}')">${icon('trash')}Delete</button>` : ''}<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="plSave" onclick="SVC.savePlanForm()">${icon('check')}${id ? 'Save changes' : 'Add to Quick sell'}</button>`, { size: 'wide', focus: '#plName' });
    planPreview();
  }
  function readPlan() {
    const c = $('#plColor .active');
    return { id: planId, name: $('#plName').value, unit: segVal('plUnit'), quantity: Number($('#plQty').value), costMinor: money($('#plCost').value), priceMinor: money($('#plPrice').value), color: c ? c.dataset.c : '#6366f1' };
  }
  function planPreview() {
    const p = readPlan(); const ok = Number.isInteger(p.priceMinor) && p.priceMinor > 0, okc = Number.isInteger(p.costMinor) && p.costMinor >= 0;
    $('#plPreview').innerHTML = `<div class="plangrid" style="grid-template-columns:minmax(0,220px)"><div class="plantile" style="--pc:${p.color}"><div class="planmain"><span class="planbadge">${esc((p.name.trim() || '?').slice(0, 1).toUpperCase())}</span><span class="planname">${esc(p.name.trim() || 'Subscription name')}</span><span class="planlen">${p.quantity > 0 ? planLen(p) : '—'}</span><span class="planprice">${ok ? usd(p.priceMinor) : '$—'}</span><span class="planprofit">${ok && okc ? (p.priceMinor - p.costMinor < 0 ? 'Below cost ' : '+') + usd(p.priceMinor - p.costMinor) + ' profit' : '&nbsp;'}</span></div></div></div>`;
  }
  function savePlanForm() {
    try { const p = Svc.savePlan(readPlan()); closeModal(); render.keepScroll = true; render(); toast(`${p.name} ${planId ? 'updated' : 'added to Quick sell'}`, 'ok'); }
    catch (e) { if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  const renewedSub = (x) => S().subs.some((y) => y.renewedFrom === x.id);
  const subMatch = (x, f) => f === 'all' || (f === 'active' && x.status === 'active' && (x.unit === 'tokens' || V.expiryStatus(x.endDate).state !== 'expired'))
    || (f === 'soon' && x.status === 'active' && x.unit === 'months' && V.expiryStatus(x.endDate).state === 'expiring' && !renewedSub(x))
    || (f === 'expired' && x.status === 'active' && x.unit === 'months' && V.expiryStatus(x.endDate).state === 'expired' && !renewedSub(x))
    || (f === 'tokens' && x.unit === 'tokens') || (f === 'cancelled' && x.status === 'cancelled');
  function subChips() {
    return [['active', 'Active'], ['soon', 'Ending soon'], ['expired', 'Expired'], ['tokens', 'Tokens'], ['cancelled', 'Cancelled'], ['all', 'All']]
      .map(([k, l]) => `<button class="chip ${ui.subF === k ? 'active' : ''}" onclick="SVC.subSet('subF','${k}')">${l}<span class="count">${S().subs.filter((x) => subMatch(x, k)).length}</span></button>`).join('');
  }
  function subTable() {
    const q = ui.subQ.trim().toLowerCase();
    const list = S().subs.filter((x) => subMatch(x, ui.subF) && (!q || (x.service + ' ' + x.customerName + ' ' + x.customerPhone + ' ' + x.id + ' ' + (x.account || '')).toLowerCase().includes(q)));
    if (!list.length) return `<div class="empty">${icon('repeat')}<b>No subscriptions here</b><div style="margin-top:12px"><button class="btn primary sm" onclick="SVC.subForm()">${icon('plus')}New subscription</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Subscription</th><th>Customer</th><th>Length</th><th class="r">Sold for</th><th class="r">Profit</th><th>Ends</th><th></th></tr></thead><tbody>${list.map((x) => `
      <tr><td><div class="cellmain">${esc(x.service)}</div><div class="cellsub"><span class="mono">${x.id}</span>${x.account ? ' · ' + esc(x.account) : ''}${x.status === 'cancelled' ? ' · <b>Cancelled</b>' : ''}</div></td>
        <td><div class="cellmain">${esc(x.customerName)}</div><div class="cellsub">${esc(x.customerPhone || '')}</div></td>
        <td>${x.unit === 'months' ? (x.quantity === 12 ? '1 year' : x.quantity + ' month' + (x.quantity > 1 ? 's' : '')) : x.quantity.toLocaleString() + ' tokens'}<div class="cellsub">from ${d(x.startDate)}</div></td>
        ${priceCells(x.costMinor, x.priceMinor)}
        <td>${x.endDate ? `<div class="cellmain">${d(x.endDate)}</div>${x.status === 'cancelled' ? '' : renewedSub(x) ? '<span class="badge muted">Renewed</span>' : expBadge(x.endDate)}` : '<span class="muted">—</span>'}</td>
        <td><div class="rowactions" style="flex-wrap:nowrap">${x.status !== 'cancelled' && !renewedSub(x) ? `<button class="tinybtn" onclick="SVC.subForm({renew:'${x.id}'})">${icon('refresh')}Renew</button>` : ''}${x.status !== 'cancelled' ? `<button class="tinybtn" aria-label="Cancel" title="Cancel" onclick="SVC.cancelSub('${x.id}')">${icon('x')}</button>` : ''}${x.customerPhone ? `<a class="tinybtn" title="WhatsApp" target="_blank" rel="noopener" href="https://wa.me/961${TSInv.normPhone(x.customerPhone)}?text=${encodeURIComponent(`Hello ${x.customerName}, your ${x.service} subscription ${x.endDate ? 'ends on ' + d(x.endDate) : ''}. Reply to renew.`)}">${icon('share')}</a>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`;
  }
  let subTimer;
  function subSet(k, v) {
    ui[k] = v;
    if (Route.page !== 'subscriptions') { go('subscriptions'); return; }
    const paint = () => { $('#subTable').innerHTML = subTable(); $('#subChips').innerHTML = subChips(); };
    if (k === 'subQ') { clearTimeout(subTimer); subTimer = setTimeout(paint, 120); } else paint();
  }
  let subKey, subRenew, subPlan;
  function subForm(pre = {}) {
    subKey = uid();
    const old = pre.renew ? S().subs.find((x) => x.id === pre.renew) : null;
    const plan = pre.plan ? S().plans.find((x) => x.id === pre.plan) : null;
    subRenew = old ? old.id : null; subPlan = plan ? plan.id : null;
    const v = old ? { ...old, startDate: old.endDate && old.endDate > V.todayStr() ? old.endDate : V.todayStr() }
      : plan ? { service: plan.name, unit: plan.unit, quantity: plan.quantity, costMinor: plan.costMinor, priceMinor: plan.priceMinor, startDate: V.todayStr() }
      : { unit: pre.unit || 'months', quantity: pre.unit === 'tokens' ? '' : 1, startDate: V.todayStr() };
    const src = old || plan;
    openModal(old ? 'Renew · ' + old.service : plan ? 'Sell · ' + plan.name : 'New subscription', `${people()}<datalist id="svServices">${[...new Set([...S().subs.map((x) => x.service), ...SERVICES])].map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      <div class="formgrid">
        <div class="field full"><label for="sbService">Subscription name</label><input id="sbService" list="svServices" autocomplete="off" placeholder="e.g. Netflix, Shahid, PUBG UC" value="${esc(v.service || '')}" oninput="SVC.subLast()"><div class="ferr" data-err="service"></div></div>
        <div class="field"><label>Sold by</label><div class="seg" id="sbUnit">${Object.entries(V.SUB_UNITS).map(([k, l]) => `<button type="button" data-v="${k}" class="${v.unit === k ? 'active' : ''}" onclick="SVC.subUnit('${k}')">${l}</button>`).join('')}</div></div>
        <div class="field"><label for="sbQty" id="sbQtyLabel">How many?</label><input id="sbQty" type="number" min="1" step="1" value="${esc(v.quantity)}" oninput="SVC.subEnd()"><div class="quick" id="sbQuick" style="margin-top:6px"></div><div class="ferr" data-err="quantity"></div></div>
        <div class="field"><label for="sbCost">What I bought it for</label><div class="inputgroup"><span class="addon left">$</span><input id="sbCost" inputmode="decimal" placeholder="0.00" value="${src ? M.toInput(v.costMinor, 'USD') : ''}" ${profitLine('sbCost', 'sbPrice', 'sbProfit')}></div><div class="ferr" data-err="cost"></div></div>
        <div class="field"><label for="sbPrice">What I sell it for</label><div class="inputgroup"><span class="addon left">$</span><input id="sbPrice" inputmode="decimal" placeholder="0.00" value="${src ? M.toInput(v.priceMinor, 'USD') : ''}" ${profitLine('sbCost', 'sbPrice', 'sbProfit')}></div><div class="helper" id="sbProfit"></div><div class="ferr" data-err="price"></div></div>
        <div class="field"><label for="sbStart">Start date</label><input id="sbStart" type="date" value="${esc(v.startDate)}" oninput="SVC.subEnd()"><div class="ferr" data-err="startDate"></div></div>
        <div class="field"><label for="sbEnd">End date</label><input id="sbEnd" type="date"><div class="helper" id="sbEndHint"></div><div class="ferr" data-err="endDate"></div></div>
        <div class="field"><label for="sbName">Customer</label><input id="sbName" list="svPeople" autocomplete="off" placeholder="Walk-in" value="${esc(old && old.customerName !== 'Walk-in' ? old.customerName : '')}" ${fillAttr('sbName', 'sbPhone')}></div>
        <div class="field"><label for="sbPhone">Customer phone <span class="opt">for renewal reminders</span></label><input id="sbPhone" inputmode="tel" value="${esc(old ? old.customerPhone : '')}"></div>
        <div class="field full"><label for="sbAccount">Account / email / game ID <span class="opt">optional</span></label><input id="sbAccount" value="${esc(old ? old.account || '' : '')}" placeholder="Where it was activated"></div>
        <div class="field full"><label>Payment</label>${paySeg('sbMethod')}</div>
        ${old || pre.plan ? '' : `<div class="field full"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="sbKeep"> Also save as a quick-sell plan (name, length and prices) for next time</label></div>`}
      </div>`, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="sbSave" onclick="SVC.saveSub()">${icon('check')}${old ? 'Renew' : 'Save subscription'}</button>`, { size: 'wide', focus: old ? '#sbPrice' : plan ? '#sbName' : '#sbService' });
    subUnit(v.unit, true);
    profit('sbCost', 'sbPrice', 'sbProfit');
  }
  function subUnit(u, keep) {
    $$('#sbUnit button').forEach((b) => b.classList.toggle('active', b.dataset.v === u));
    $('#sbQtyLabel').textContent = u === 'months' ? 'How many months?' : 'How many tokens / credits?';
    $('#sbQuick').innerHTML = (u === 'months' ? [[1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year']] : [[60, '60'], [325, '325'], [660, '660'], [1800, '1800']]).map(([n, l]) => `<button type="button" class="chip" onclick="$('#sbQty').value=${n};SVC.subEnd()">${l}</button>`).join('');
    if (!keep) $('#sbQty').value = u === 'months' ? 1 : '';
    $('#sbEnd').disabled = u === 'months';
    subEnd();
  }
  function subEnd() {
    const u = segVal('sbUnit'), q = Number($('#sbQty').value), st = $('#sbStart').value;
    if (u === 'months') { $('#sbEnd').value = V.isDate(st) && q > 0 ? V.addMonths(st, q) : ''; $('#sbEndHint').textContent = 'Calculated from the months'; }
    else $('#sbEndHint').textContent = 'Optional for tokens';
  }
  function subLast() {
    const n = $('#sbService').value.trim().toLowerCase();
    const last = S().subs.find((x) => x.service.toLowerCase() === n);
    if (last && !$('#sbCost').value) { $('#sbCost').value = M.toInput(last.costMinor, 'USD'); $('#sbPrice').value = M.toInput(last.priceMinor, 'USD'); subUnit(last.unit); $('#sbQty').value = last.quantity; subEnd(); profit('sbCost', 'sbPrice', 'sbProfit'); }
  }
  function saveSub() {
    const btn = $('#sbSave'); if (btn.disabled) return;
    const data = { service: $('#sbService').value, unit: segVal('sbUnit'), quantity: Number($('#sbQty').value), costMinor: money($('#sbCost').value), priceMinor: money($('#sbPrice').value),
      startDate: $('#sbStart').value, endDate: $('#sbEnd').value, customerName: $('#sbName').value, customerPhone: $('#sbPhone').value, account: $('#sbAccount').value, method: segVal('sbMethod'), payRef: $('#sbMethodRef').value, renewedFrom: subRenew, planId: subPlan };
    btn.disabled = true;
    try {
      const x = Svc.addSub(data, subKey);
      if ($('#sbKeep') && $('#sbKeep').checked) { try { Svc.savePlan({ name: x.service, unit: x.unit, quantity: x.quantity, costMinor: x.costMinor, priceMinor: x.priceMinor, color: planColor(x.service) }); toast('Saved as a quick-sell plan', 'ok'); } catch (e2) { toast(e2.message === 'Please fix the highlighted fields' ? 'A plan with this name already exists' : e2.message, 'info'); } }
      closeModal(); render.keepScroll = true; render(); toast(`${x.service} saved${x.endDate ? ' · ends ' + d(x.endDate) : ''}`, 'ok'); }
    catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  async function cancelSub(id) {
    const r = await confirmDialog({ title: 'Cancel ' + id + '?', message: 'The subscription is kept in history and removed from active lists and profit.', confirm: 'Cancel subscription', tone: 'danger', input: { label: 'Reason', required: true } });
    if (!r.ok) return;
    try { Svc.cancelSub(id, r.value); render(); toast(id + ' cancelled', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  }

  /* =========================== BILL PAYMENTS =========================== */
  const BILL_ICON = { electricity: 'zap', generator: 'zap', internet: 'globe', water: 'refresh', phone: 'phone', mobile: 'phone', other: 'file' };
  function billPage() {
    const all = S().bills;
    const pending = all.filter((b) => b.status === 'pending');
    const month = all.filter((b) => b.status === 'paid' && inMonth(b.closedDate || b.date));
    const feeUsd = month.reduce((a, b) => a + Fin.usd(b.feeMinor, b.currency), 0);
    return pageHead('Financial services', 'Bill payments', 'Collect electricity, generator, internet, water and phone bills. Your fee is your profit.',
      `<button class="btn primary" onclick="SVC.billForm()">${icon('plus')}New bill payment</button>`) +
      `<div class="grid servicegrid" style="margin-bottom:16px">${Object.entries(V.BILL_TYPES).slice(0, 6).map(([k, l]) => `<button class="card service clickable" style="text-align:left;cursor:pointer" onclick="SVC.billForm({type:'${k}'})"><div class="kicon">${icon(BILL_ICON[k])}</div><div><b>${l}</b><small>${all.filter((b) => b.type === k).length} payments · tap to pay</small></div></button>`).join('')}</div>
      <div class="grid kpis">
        ${kpi('Waiting to be paid', pending.length, pending.length ? 'Pay on the provider system, then mark paid' : 'All paid', 'clock', pending.length ? 'warn' : 'ok', "SVC.billSet('billF','pending')")}
        ${kpi('Paid this month', month.length, `${usd(month.filter((b) => b.currency === 'USD').reduce((a, b) => a + b.amountMinor, 0))} + ${fmt.compact(month.filter((b) => b.currency === 'LBP').reduce((a, b) => a + b.amountMinor, 0), 'LBP')}`, 'check', 'ok', "SVC.billSet('billF','paid')")}
        ${kpi('Fees earned · month', `<span class="sensitive">${usd(feeUsd)}</span>`, 'USD equivalent', 'dollar', 'purple')}
        ${kpi('Accounts served', new Set(all.map((b) => b.company + '|' + b.account)).size, 'All time', 'users')}
      </div>
      <div class="card panel"><div class="filterbar"><div class="searchfield" style="flex:1;max-width:340px">${icon('search')}<input placeholder="Search account, company or reference…" value="${esc(ui.billQ)}" oninput="SVC.billSet('billQ',this.value)"></div>
        <div style="display:flex;gap:6px" id="billChips">${billChips()}</div></div><div id="billTable">${billTable()}</div></div>`;
  }
  function billChips() {
    return [['all', 'All'], ['pending', 'Pending'], ['paid', 'Paid'], ['cancelled', 'Cancelled']]
      .map(([k, l]) => `<button class="chip ${ui.billF === k ? 'active' : ''}" onclick="SVC.billSet('billF','${k}')">${l}<span class="count">${S().bills.filter((b) => k === 'all' || b.status === k).length}</span></button>`).join('');
  }
  function billTable() {
    const q = ui.billQ.trim().toLowerCase();
    const list = S().bills.filter((b) => (ui.billF === 'all' || b.status === ui.billF) && (!q || [b.id, b.company, b.account, b.customerName, b.ref].join(' ').toLowerCase().includes(q)));
    if (!list.length) return `<div class="empty">${icon('file')}<b>No bill payments here</b><div style="margin-top:12px"><button class="btn primary sm" onclick="SVC.billForm()">${icon('plus')}New bill payment</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Ref</th><th>Bill</th><th>Account</th><th class="r">Amount</th><th class="r">Fee</th><th>Status</th><th></th></tr></thead><tbody>${list.map((b) => `
      <tr><td><div class="cellmain mono">${b.id}</div><div class="cellsub">${d(b.date)}</div></td>
        <td><div style="display:flex;gap:8px;align-items:center"><span class="kicon" style="width:28px;height:28px">${icon(BILL_ICON[b.type])}</span><div><div class="cellmain">${esc(b.company)}</div><div class="cellsub">${esc(V.BILL_TYPES[b.type])}</div></div></div></td>
        <td><div class="cellmain mono">${esc(b.account)}</div>${b.customerName || b.customerPhone ? `<div class="cellsub">${esc([b.customerName, b.customerPhone].filter(Boolean).join(' · '))}</div>` : ''}</td>
        <td class="r"><b>${fmt.money(b.amountMinor, b.currency)}</b></td><td class="r sensitive">${fmt.money(b.feeMinor, b.currency)}</td>
        <td><span class="badge dot ${V.BILL_STATUS[b.status].tone}">${V.BILL_STATUS[b.status].label}</span>${b.ref ? `<div class="cellsub mono">${esc(b.ref)}</div>` : ''}</td>
        <td><div class="rowactions" style="flex-wrap:nowrap">${b.status === 'pending' ? `<button class="tinybtn" onclick="SVC.payBill('${b.id}')">${icon('check')}Mark paid</button><button class="tinybtn" aria-label="Cancel" title="Cancel" onclick="SVC.cancelBill('${b.id}')">${icon('x')}</button>` : ''}<button class="tinybtn" aria-label="Receipt" title="Receipt" onclick="SVC.billReceipt('${b.id}')">${icon('printer')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
  }
  let billTimer;
  function billSet(k, v) {
    ui[k] = v;
    if (Route.page !== 'bills') { go('bills'); return; }
    const paint = () => { $('#billTable').innerHTML = billTable(); $('#billChips').innerHTML = billChips(); };
    if (k === 'billQ') { clearTimeout(billTimer); billTimer = setTimeout(paint, 120); } else paint();
  }
  let billKey;
  function billForm(pre = {}) {
    billKey = uid();
    const companies = [...new Set(S().bills.map((b) => b.company).concat(['EDL', 'IDM', 'Ogero', 'Terranet', 'Sodetel', 'Alfa postpaid', 'touch postpaid', 'Water establishment']))];
    openModal('New bill payment', `${people()}<datalist id="svCompanies">${companies.map((c) => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="svAccounts">${[...new Set(S().bills.map((b) => b.account))].map((a) => `<option value="${esc(a)}">`).join('')}</datalist>
      <div class="formgrid">
        <div class="field full"><label>Bill type</label><div class="seg" id="blType" style="flex-wrap:wrap">${Object.entries(V.BILL_TYPES).map(([k, l]) => `<button type="button" data-v="${k}" class="${k === (pre.type || 'electricity') ? 'active' : ''}" onclick="SVC.billType('${k}')">${l}</button>`).join('')}</div><div class="ferr" data-err="type"></div></div>
        <div class="field"><label for="blCompany">Company / provider</label><input id="blCompany" list="svCompanies" autocomplete="off" placeholder="e.g. EDL, IDM, Ogero" value="${esc(V.BILL_COMPANY[pre.type || 'electricity'] || '')}"><div class="ferr" data-err="company"></div></div>
        <div class="field"><label for="blAccount">Subscriber / account number</label><input id="blAccount" list="svAccounts" class="mono" autocomplete="off" oninput="SVC.billLast()"><div class="ferr" data-err="account"></div><div class="helper" id="blLastHint"></div></div>
        <div class="field"><label>Currency</label>${methodSeg('blCur', ['USD', 'LBP'], 'USD')}</div>
        <div class="field"><label for="blDate">Date</label><input id="blDate" type="date" value="${V.todayStr()}"><div class="ferr" data-err="date"></div></div>
        <div class="field"><label for="blAmount">Bill amount</label><input id="blAmount" inputmode="decimal" placeholder="0" oninput="SVC.billTotal()"><div class="ferr" data-err="amount"></div></div>
        <div class="field"><label for="blFee">Your fee</label><input id="blFee" inputmode="decimal" placeholder="0" oninput="SVC.billTotal()"><div class="ferr" data-err="fee"></div></div>
        <div class="field full" id="blTotal"></div>
        <div class="field"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="blCash" checked> Customer paid in cash (adds to the drawer)</label></div>
        <div class="field"><label for="blRef">Provider receipt no. <span class="opt">if already paid — marks it Paid</span></label><input id="blRef" class="mono"></div>
        <div class="field"><label for="blPhone">Phone to tell when paid <span class="opt">optional</span></label><input id="blPhone" inputmode="tel" placeholder="03 123 456"></div>
      </div>`, `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" id="blSave" onclick="SVC.saveBill()">${icon('check')}Save bill payment</button>`, { size: 'wide', focus: '#blAccount' });
  }
  /** Bill type picked: select it and put the usual company in (unless one was typed). */
  function billType(k) {
    $$('#blType button').forEach((b) => b.classList.toggle('active', b.dataset.v === k));
    const c = $('#blCompany'), known = Object.values(V.BILL_COMPANY);
    if (!c.value.trim() || known.includes(c.value.trim())) c.value = V.BILL_COMPANY[k] || '';
    (c.value ? $('#blAccount') : c).focus();
  }
  function billLast() {
    const a = $('#blAccount').value.trim();
    const last = S().bills.find((b) => b.account === a);
    if (!last) return;
    $('#blCompany').value = last.company;
    if (!$('#blPhone').value) $('#blPhone').value = last.customerPhone || '';
    const n = S().bills.filter((b) => b.account === a).length;
    $('#blLastHint').textContent = `Known account · paid here ${n} time${n > 1 ? 's' : ''} · last ${fmt.money(last.amountMinor, last.currency)}`;
    $$('#blType button').forEach((b) => b.classList.toggle('active', b.dataset.v === last.type));
    $$('#blCur button').forEach((b) => b.classList.toggle('active', b.dataset.v === last.currency));
    if (!$('#blFee').value) $('#blFee').value = M.toInput(last.feeMinor, last.currency);
  }
  function billTotal() {
    const cur = segVal('blCur');
    const p = (v) => { try { return String(v).trim() ? M.parseMinor(v, cur) : 0; } catch (e) { return NaN; } };
    const a = p($('#blAmount').value), f = p($('#blFee').value);
    $('#blTotal').innerHTML = Number.isInteger(a) && Number.isInteger(f) && a > 0 ? `<div class="bluebox" style="padding:12px 16px;display:flex;justify-content:space-between;align-items:center"><span>Collect from customer</span><b style="font-size:20px">${fmt.money(a + f, cur)}</b></div>` : '';
  }
  function saveBill() {
    const btn = $('#blSave'); if (btn.disabled) return;
    const cur = segVal('blCur');
    const p = (v, allowEmpty) => { try { return String(v).trim() ? M.parseMinor(v, cur) : (allowEmpty ? 0 : -1); } catch (e) { return -1; } };
    const data = { type: segVal('blType'), company: $('#blCompany').value, account: $('#blAccount').value, customerName: '', customerPhone: $('#blPhone').value, currency: cur,
      amountMinor: p($('#blAmount').value), feeMinor: p($('#blFee').value, true), date: $('#blDate').value, method: $('#blCash').checked ? 'Cash' : 'Other', ref: $('#blRef').value.trim() };
    btn.disabled = true;
    try { const b = Svc.addBill(data, billKey); closeModal(); render.keepScroll = true; render(); toast(`${b.id} saved · ${b.status === 'paid' ? 'paid' : 'waiting to be paid'}`, 'ok', { action: { label: 'Receipt', fn: () => SVC.billReceipt(b.id) } }); }
    catch (e) { btn.disabled = false; if (e.errors) showErrors(e.errors, $('#modalBody')); toast(e.message, 'warn'); }
  }
  async function payBill(id) {
    const r = await confirmDialog({ title: 'Mark ' + id + ' as paid', message: 'Pay it on the provider system first, then enter the receipt number it gives you.', confirm: 'Mark paid', input: { label: 'Provider receipt / reference', required: true } });
    if (!r.ok) return;
    try { Svc.moveBill(id, 'paid', { ref: r.value }); render(); toast(id + ' paid', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  }
  async function cancelBill(id) {
    const r = await confirmDialog({ title: 'Cancel ' + id + '?', message: 'If the customer paid in cash, the amount is returned from the drawer.', confirm: 'Cancel bill', tone: 'danger', input: { label: 'Reason', required: true } });
    if (!r.ok) return;
    try { Svc.moveBill(id, 'cancelled', { note: r.value }); render(); toast(id + ' cancelled', 'ok'); } catch (e) { toast(e.message, 'bad'); }
  }
  function billReceipt(id) {
    const b = S().bills.find((x) => x.id === id);
    openModal('Bill payment receipt', `<div class="receipt">${Brand.receiptHead()}<div class="c">Bill payment</div><hr>
      <div class="rl"><span>Reference</span><b>${b.id}</b></div><div class="rl"><span>Date</span><span>${d(b.date)}</span></div><hr>
      <div class="rl"><span>Bill</span><span>${esc(V.BILL_TYPES[b.type])}</span></div><div class="rl"><span>Company</span><span>${esc(b.company)}</span></div><div class="rl"><span>Account</span><span>${esc(b.account)}</span></div>${b.customerName ? `<div class="rl"><span>Customer</span><span>${esc(b.customerName)}</span></div>` : ''}<hr>
      <div class="rl"><span>Bill amount</span><span>${fmt.money(b.amountMinor, b.currency)}</span></div><div class="rl"><span>Service fee</span><span>${fmt.money(b.feeMinor, b.currency)}</span></div><div class="rl tot"><span>Total</span><span>${fmt.money(b.amountMinor + b.feeMinor, b.currency)}</span></div><hr>
      <div class="rl"><span>Status</span><b>${V.BILL_STATUS[b.status].label.toUpperCase()}</b></div>${b.ref ? `<div class="rl"><span>Provider receipt</span><span>${esc(b.ref)}</span></div>` : ''}
      <div class="c" style="margin-top:10px">${b.status === 'paid' ? 'Paid on the provider system by the operator.' : 'Not yet paid to the provider — this is a collection slip only.'}</div><div class="c">Prototype receipt.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  pages.sim = simPage;
  pages.subscriptions = subPage;
  pages.bills = billPage;
  Svc.onChange(() => { if (typeof updateBadges === 'function') updateBadges(); });

  return { pickPay, billType, planEdit, planMove, planDelete, planForm, planPreview, savePlanForm, priceForm, priceTab, priceRow, priceCopy, priceClose, savePrices, pickNet, fillListPrice, fillPhone, profit, simSet, simForm, pickDur, validHint, creditCopy, saveSim, cancelSim, subSet, subForm, subUnit, subEnd, subLast, saveSub, cancelSub, billSet, billForm, billLast, billTotal, saveBill, payBill, cancelBill, billReceipt, renewedSub, renewedLater };
})();
