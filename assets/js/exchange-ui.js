/* Currency Exchange module UI: desk calculator, rates, history, cash drawer and rate board. */
const FXU = (() => {
  'use strict';
  const M = TSMoney, FX = TSFx;
  const S = () => Fin.state;
  const ui = { rate: '', pairId: 'USD-LBP', mode: 'give', amount: '', customer: '', idNo: '', key: uid(), hq: '', hpair: 'all', hstatus: 'all', hfrom: '', hto: '', limit: 30, lcur: 'all' };
  const LARGE_USD = 1000000; // $10,000 equivalent

  const basePair = () => Fin.pair(ui.pairId) || S().pairs[0];
  /** Rate typed at the desk for this exchange (micros) or null. */
  const manualRate = () => { if (!String(ui.rate).trim()) return null; try { return M.parseRate(ui.rate); } catch (e) { return NaN; } };
  const pair = () => { const p = basePair(); const r = manualRate(); return Number.isInteger(r) && r > 0 ? { ...p, rate: r } : p; };
  const flag = (c) => `<span class="flag">${M.CURRENCIES[c].flag}</span>`;
  const pairName = (p) => `${p.from} → ${p.to}`;
  const rateText = (p, which = 'rate') => `${M.formatRate(p[which])}`;
  const spreadText = (p) => (FX.spreadBp(p) / 100).toFixed(2) + '%';

  function pageHead(actions) {
    return `<div class="pagehead"><div><div class="eyebrow">Financial services</div><h1>Currency exchange</h1><div class="sub">USD, LBP, AUD, EUR, SAR and USDT exchange with saved rates, spread tracking and a live cash position.</div></div><div class="actions">${actions}</div></div>`;
  }

  function page() {
    const tab = Route.tab || 'desk';
    const s = S();
    const tabs = [['desk', 'coins', 'Exchange desk'], ['rates', 'percent', 'Rates', s.pairs.length], ['history', 'history', 'History', s.fxTrades.length], ['cash', 'wallet', 'Cash drawer']];
    const body = { desk, rates, history, cash }[tab] || desk;
    return pageHead(`<button class="btn" onclick="FXU.board()">${icon('tv')}Rate board</button><button class="btn" onclick="go('exchange','rates')">${icon('edit')}Edit rates</button><button class="btn primary" onclick="go('exchange','desk');setTimeout(()=>{const a=document.getElementById('fxAmount');a&&a.focus()},50)">${icon('plus')}New exchange <span class="kbd">X</span></button>`) +
      `<div class="tabbar" role="tablist">${tabs.map(([id, ic, label, n]) => `<button class="tabbtn ${tab === id ? 'active' : ''}" role="tab" aria-selected="${tab === id}" onclick="go('exchange','${id}')">${icon(ic)}${label}${n != null ? `<span class="count">${n}</span>` : ''}</button>`).join('')}</div>` + body();
  }

  /* ---------- cash strip ---------- */
  function cashStrip() {
    const s = S();
    return `<div class="cashstrip">${Object.keys(M.CURRENCIES).map((c) => {
      const v = s.cash[c] || 0, low = v < (c === 'LBP' ? 5000000 : 10000); // < 5M LBP or < 100 units
      return `<button class="cashcell ${low ? 'low' : ''}" onclick="FXU.adjust('${c}')" title="Count / adjust ${c}"><small>${flag(c)}${c}${c === 'USDT' ? ' wallet' : ''}</small><b>${fmt.money(v, c)}</b></button>`;
    }).join('')}</div>`;
  }

  /* ---------- desk ---------- */
  function desk() {
    const s = S();
    const today = s.fxTrades.filter((t) => isToday(t.at));
    const done = today.filter((t) => t.status === 'completed');
    return cashStrip() + `<div class="grid" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start" id="fxDeskGrid">
      <div class="card panel" id="fxCalc">${calc()}</div>
      <div class="grid">
        <div class="card panel"><div class="paneltitle"><h3>${icon('clock')}Today at the desk</h3><button class="btn sm ghost" onclick="go('exchange','history')">History ${icon('arrow')}</button></div>
          <div class="kv" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px"><div><small>Exchanges</small><b>${done.length}</b></div><div><small>Volume</small><b>${fmt.compact(done.reduce((a, t) => a + (t.volumeUsdMinor || 0), 0), 'USD')}</b></div><div><small>Spread profit</small><b class="sensitive" style="color:var(--ok-text)">${fmt.usd(done.reduce((a, t) => a + t.profitUsdMinor, 0))}</b></div></div>
          ${today.length ? today.slice(0, 7).map(tradeLine).join('') : `<div class="empty">${icon('coins')}<b>No exchanges yet today</b>Record the first one on the left.</div>`}
        </div>
        <div class="card panel"><div class="paneltitle"><h3>Rate sheet</h3><small>Customer rates</small></div>
          ${s.pairs.map((p) => `<div class="statline" style="cursor:pointer" onclick="FXU.pick('${p.id}')"><span>${flag(p.from)} ${pairName(p)}</span><span style="display:flex;gap:10px;align-items:center"><b>${rateText(p)}</b><span class="muted" style="font-size:11px">${esc(p.quote)}</span><button class="tinybtn" aria-label="Edit rate" title="Edit rate" onclick="event.stopPropagation();FXU.editRate('${p.id}')">${icon('edit')}</button></span></div>`).join('')}
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" onclick="FXU.copyRates()">${icon('copy')}Copy for WhatsApp</button><button class="btn sm" onclick="FXU.board()">${icon('tv')}Show board</button></div>
        </div>
      </div></div>`;
  }

  function tradeLine(t) {
    return `<div class="statline"><div style="min-width:0"><div class="cellmain">${flag(t.from)} ${fmt.money(t.inMinor, t.from)} → ${fmt.money(t.outMinor, t.to)}</div><div class="cellsub">${t.id} · ${fmt.time(t.at)} · ${esc(t.customer)}</div></div>
      <div style="display:flex;gap:6px;align-items:center">${t.status === 'completed' ? `<span class="sensitive" style="font-size:11px;color:var(--ok-text);font-weight:700">+${fmt.usd(t.profitUsdMinor)}</span>` : '<span class="badge purple">Reversed</span>'}<button class="tinybtn" aria-label="Receipt" onclick="FXU.receipt('${t.id}')">${icon('printer')}</button></div></div>`;
  }

  function calc() {
    const p = pair();
    const s = S();
    const rev = FX.reversePair(p, s.pairs);
    const inCur = ui.mode === 'give' ? p.from : p.to;
    const quick = { USD: ['50', '100', '500', '1000'], LBP: ['1000000', '5000000', '10000000', '50000000'], EUR: ['50', '100', '500'], AUD: ['50', '100', '500'], SAR: ['100', '500', '1000'], USDT: ['100', '500', '1000'] }[inCur] || [];
    return `<div class="paneltitle"><h3>${icon('coins')}Exchange calculator</h3><span class="badge info">${icon('edit')}Manual rates</span></div>
      <div class="pairgrid" style="margin-bottom:18px">${s.pairs.map((x) => `<button class="pairtile ${x.id === p.id ? 'active' : ''} ${x.enabled ? '' : 'off'}" ${x.enabled ? '' : 'disabled title="Disabled in rate settings"'} onclick="FXU.pick('${x.id}')">
        <div class="pairflags">${flag(x.from)}${x.from}${icon('arrow')}${flag(x.to)}${x.to}</div>
        <div class="pairrate">${rateText(x)}</div>
        <div class="pairmeta"><span>${esc(x.quote)}</span><span class="sensitive">${spreadText(x)}</span></div></button>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
        <div class="seg"><button class="${ui.mode === 'give' ? 'active' : ''}" onclick="FXU.setMode('give')">Customer gives ${p.from}</button><button class="${ui.mode === 'want' ? 'active' : ''}" onclick="FXU.setMode('want')">Customer wants ${p.to}</button></div>
        <span class="helper">${esc(p.quote)} · updated ${fmt.rel(p.updatedAt)}</span>
      </div>
      <div class="field" style="margin-bottom:12px"><label for="fxRate">Rate for this exchange <span class="opt">${esc(p.quote)} — type to change it manually</span></label>
        <div class="inputgroup"><span class="addon left">${icon('edit')}</span><input id="fxRate" inputmode="decimal" autocomplete="off" placeholder="${esc(M.rateToInput(basePair().rate))}" value="${esc(ui.rate)}" oninput="FXU.setRate(this.value)">
        <button type="button" class="addon" style="cursor:pointer;border:0" title="Use the saved rate" onclick="FXU.setRate('',true)">${icon('undo')}Saved ${esc(M.formatRate(basePair().rate))}</button></div>
        <div class="helper" id="fxRateHint"></div></div>
      <div class="field"><label for="fxAmount">${ui.mode === 'give' ? 'Amount received from customer' : 'Amount customer wants'}</label>
        <div class="inputgroup xl"><span class="addon left" style="font-size:20px">${M.CURRENCIES[inCur].flag}</span><input id="fxAmount" inputmode="decimal" autocomplete="off" placeholder="${M.CURRENCIES[inCur].minor ? '0.00' : '0'}" value="${esc(ui.amount)}" oninput="FXU.setAmount(this.value)" onkeydown="if(event.key==='Enter')FXU.record()"><span class="addon">${inCur}</span></div>
        <div class="quick" style="margin-top:6px">${quick.map((v) => `<button class="chip" onclick="FXU.setAmount('${v}',true)">${fmt.money(M.parseMinor(v, inCur), inCur)}</button>`).join('')}<button class="chip" onclick="FXU.setAmount('',true)">${icon('x')}Clear</button></div>
        <div class="ferr" id="fxErr"></div>
      </div>
      <button class="swapbtn" style="margin:12px auto" ${rev ? '' : 'disabled'} title="${rev ? 'Switch to ' + pairName(rev) : 'No reverse pair offered'}" aria-label="Swap direction" onclick="FXU.swap()">${icon('swap')}</button>
      <div id="fxResult">${result()}</div>
      <div class="formgrid" style="margin-top:16px">
        <div class="field"><label for="fxCustomer">Customer <span class="opt">optional</span></label><input id="fxCustomer" placeholder="Walk-in customer" value="${esc(ui.customer)}" oninput="FXU.setField('customer',this.value)"></div>
        <div class="field"><label for="fxId">ID / passport no. <span class="opt" id="fxIdOpt">optional</span></label><input id="fxId" value="${esc(ui.idNo)}" oninput="FXU.setField('idNo',this.value)"><div class="ferr" id="fxIdErr"></div></div>
      </div>
      <div style="display:flex;gap:8px;margin-top:16px"><button class="btn" onclick="FXU.reset()">${icon('refresh')}Reset</button><button class="btn primary lg" style="flex:1" id="fxRecord" onclick="FXU.record()">${icon('check')}Record exchange</button></div>`;
  }

  function currentQuote() {
    const p = pair();
    const inCur = ui.mode === 'give' ? p.from : p.to;
    if (Number.isNaN(manualRate())) return { err: 'Enter a valid rate' };
    if (!String(ui.amount).trim()) return { empty: true };
    let v;
    try { v = M.parseMinor(ui.amount, inCur); } catch (e) { return { err: e.message }; }
    if (v <= 0) return { err: 'Enter an amount greater than zero' };
    try { return { q: ui.mode === 'give' ? FX.quote(p, v) : FX.quoteForTarget(p, v) }; } catch (e) { return { err: e.message }; }
  }

  function result() {
    const p = pair();
    const r = currentQuote();
    const s = S();
    const avail = s.cash[p.to] || 0;
    if (r.empty || r.err) {
      return `<div class="resultbox"><small>${ui.mode === 'give' ? 'Customer receives' : 'Customer must give'}</small><div class="bigamount">${ui.mode === 'give' ? fmt.money(0, p.to) : fmt.money(0, p.from)}</div><div class="rmeta"><span>Rate ${rateText(p)}</span><span>Reference ${rateText(p, 'mid')}</span></div></div>`;
    }
    const q = r.q;
    const short = q.outMinor > avail;
    const usd = Fin.usd(q.inMinor, p.from);
    const large = usd >= LARGE_USD;
    return `<div class="resultbox"><small>${ui.mode === 'give' ? 'Customer receives' : 'Customer must give'}</small>
        <div class="bigamount">${ui.mode === 'give' ? fmt.money(q.outMinor, p.to) : fmt.money(q.inMinor, p.from)}</div>
        <div class="rmeta"><span>${ui.mode === 'give' ? 'For ' + fmt.money(q.inMinor, p.from) : 'Pays out ' + fmt.money(q.outMinor, p.to)}</span><span>Rate ${rateText(p)}</span><span>Reference ${rateText(p, 'mid')}</span></div></div>
      <div class="kv" style="grid-template-columns:repeat(3,1fr);margin-top:12px">
        <div><small>Store spread</small><b class="sensitive" style="color:var(--ok-text)">+${fmt.money(q.profitMinor, p.to)}</b></div>
        <div><small>Profit (USD eq.)</small><b class="sensitive">${fmt.usd(Fin.usd(q.profitMinor, p.to))}</b></div>
        <div><small>${p.to} available</small><b style="color:${short ? 'var(--bad-text)' : 'inherit'}">${fmt.compact(avail, p.to)}</b></div>
      </div>
      ${short ? `<div class="notice bad" style="margin-top:10px">${icon('alert')}<span>Not enough ${p.to} in the drawer. Available ${fmt.money(avail, p.to)}.</span></div>` : ''}
      ${large ? `<div class="notice" style="margin-top:10px">${icon('shield')}<span>Large exchange (≥ $10,000 eq.). Record the customer's name and ID.</span></div>` : ''}`;
  }

  function rateHint() {
    const h = $('#fxRateHint'); if (!h) return;
    const r = manualRate(), b = basePair();
    if (r === null) { h.innerHTML = 'Using the saved customer rate.'; return; }
    if (Number.isNaN(r)) { h.innerHTML = '<span style="color:var(--bad-text)">Enter a valid rate</span>'; return; }
    const loss = FX.spreadBp({ ...b, rate: r }) < 0;
    h.innerHTML = `${r === b.rate ? 'Same as the saved rate.' : `<b>Manual rate</b> for this exchange only.`} ${loss ? '<span style="color:var(--bad-text)">Below the reference rate — you lose money.</span>' : ''} ${r !== b.rate ? `<a href="#" onclick="FXU.saveManualRate();return false">Save as the new rate</a>` : ''}`;
  }
  function setRate(v, repaint) { ui.rate = v; if (repaint) { $('#fxRate').value = v; } rateHint(); refreshResult(); }
  async function saveManualRate() {
    const r = manualRate(), b = basePair();
    if (!Number.isInteger(r)) return;
    const c = await confirmDialog({ title: 'Save new rate?', message: `${esc(b.from)} → ${esc(b.to)}: <b>${M.formatRate(b.rate)}</b> → <b>${M.formatRate(r)}</b> (${esc(b.quote)}). The reference rate stays ${M.formatRate(b.mid)}.`, confirm: 'Save rate' });
    if (!c.ok) return;
    Fin.updateRates([{ id: b.id, rate: r, mid: b.mid, enabled: b.enabled }]);
    ui.rate = ''; render(); toast('Rate saved', 'ok');
  }
  /** Quick edit of a pair's customer + reference rate (from the rate sheet). */
  function editRate(id) {
    const p = Fin.pair(id);
    openModal(`Edit rate · ${p.from} → ${p.to}`, `<div class="formgrid">
      <div class="field"><label for="erRate">Customer rate</label><input id="erRate" inputmode="decimal" value="${esc(M.rateToInput(p.rate))}"><div class="helper">${esc(p.quote)}</div><div class="ferr" data-err="rate"></div></div>
      <div class="field"><label for="erMid">Reference rate <span class="opt">your cost</span></label><input id="erMid" inputmode="decimal" value="${esc(M.rateToInput(p.mid))}"><div class="ferr" data-err="mid"></div></div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="FXU.saveEditRate('${id}')">${icon('check')}Save rate</button>`, { size: 'narrow', focus: '#erRate' });
  }
  function saveEditRate(id) {
    const p = Fin.pair(id); let rate, mid;
    try { rate = M.parseRate($('#erRate').value); } catch (e) { showErrors({ rate: e.message }, $('#modalBody')); return; }
    try { mid = M.parseRate($('#erMid').value); } catch (e) { showErrors({ mid: e.message }, $('#modalBody')); return; }
    Fin.updateRates([{ id, rate, mid, enabled: p.enabled }]);
    closeModal(); render(); toast(`${p.from} → ${p.to} rate saved`, 'ok');
  }

  function refreshResult() {
    rateHint();
    const el = $('#fxResult');
    if (el) el.innerHTML = result();
    const r = currentQuote();
    const p = pair();
    const large = r.q && Fin.usd(r.q.inMinor, p.from) >= LARGE_USD;
    const opt = $('#fxIdOpt');
    if (opt) opt.textContent = large ? 'required' : 'optional';
    const err = $('#fxErr');
    if (err) err.textContent = r.err || '';
    const btn = $('#fxRecord');
    if (btn) btn.disabled = !r.q || r.q.outMinor > (S().cash[p.to] || 0);
  }

  function pick(id) {
    if (Route.page !== 'exchange' || (Route.tab && Route.tab !== 'desk')) go('exchange', 'desk');
    ui.pairId = id; ui.amount = ''; ui.rate = ''; ui.key = uid();
    const el = $('#fxCalc');
    if (el) { el.innerHTML = calc(); refreshResult(); const a = $('#fxAmount'); if (a && window.matchMedia('(pointer:fine)').matches) a.focus(); }
  }
  function setMode(m) { ui.mode = m; ui.amount = ''; $('#fxCalc').innerHTML = calc(); refreshResult(); $('#fxAmount').focus(); }
  function setAmount(v, repaint) { ui.amount = v; if (repaint) { $('#fxAmount').value = v; $('#fxAmount').focus(); } refreshResult(); }
  function setField(k, v) { ui[k] = v; }
  function swap() {
    const p = pair();
    const rev = FX.reversePair(p, S().pairs);
    if (!rev) return;
    const r = currentQuote();
    ui.pairId = rev.id; ui.rate = '';
    ui.mode = 'give';
    ui.amount = r.q ? M.toInput(r.q.outMinor, p.to) : '';
    ui.key = uid();
    $('#fxCalc').innerHTML = calc();
    refreshResult();
  }
  function reset() { ui.amount = ''; ui.customer = ''; ui.idNo = ''; ui.key = uid(); $('#fxCalc').innerHTML = calc(); refreshResult(); }

  async function record() {
    const p = pair();
    const r = currentQuote();
    if (!r.q) { $('#fxErr').textContent = r.err || 'Enter an amount'; $('#fxAmount').focus(); return; }
    const q = r.q;
    if (Fin.usd(q.inMinor, p.from) >= LARGE_USD && !ui.idNo.trim()) { $('#fxIdErr').textContent = 'ID is required for large exchanges'; $('#fxId').focus(); return; }
    const c = await confirmDialog({
      title: 'Confirm exchange',
      message: `<span style="display:block;font-size:13px">Receive <b>${fmt.money(q.inMinor, p.from)}</b> from ${esc(ui.customer || 'the customer')}<br>Pay out <b style="font-size:16px">${fmt.money(q.outMinor, p.to)}</b><br><span class="muted">Rate ${rateText(p)} (${esc(p.quote)})${p.rate !== basePair().rate ? ' — <b>manual rate</b>' : ''}</span></span>`,
      confirm: 'Record exchange'
    });
    if (!c.ok) return;
    try {
      const t = Fin.recordFx(p.id, q.inMinor, ui.customer, ui.idNo, ui.key, { rate: manualRate() || undefined });
      ui.amount = ''; ui.customer = ''; ui.idNo = ''; ui.rate = ''; ui.key = uid();
      render();
      toast(`${t.id} recorded · pay out ${fmt.money(t.outMinor, t.to)}`, 'ok', { action: { label: 'Receipt', fn: () => receipt(t.id) } });
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function reverse(id) {
    const t = S().fxTrades.find((x) => x.id === id);
    const r = await confirmDialog({ title: 'Reverse ' + id + '?', message: `Return <b>${fmt.money(t.inMinor, t.from)}</b> to the customer and take back <b>${fmt.money(t.outMinor, t.to)}</b>. The profit is removed from reports.`, confirm: 'Reverse exchange', tone: 'danger', input: { label: 'Reason', required: true, placeholder: 'e.g. Customer changed their mind' } });
    if (!r.ok) return;
    try { Fin.reverseFx(id, r.value); toast(id + ' reversed', 'ok'); render(); } catch (e) { toast(e.message, 'bad'); }
  }

  function receipt(id) {
    const t = S().fxTrades.find((x) => x.id === id);
    const p = Fin.pair(t.pairId) || t;
    openModal('Exchange receipt', `<div class="receipt">${Brand.receiptHead()}<div class="c">Currency exchange</div><hr>
      <div class="rl"><span>Reference</span><b>${t.id}</b></div><div class="rl"><span>Date</span><span>${fmt.dateTime(t.at)}</span></div><div class="rl"><span>Customer</span><span>${esc(t.customer)}</span></div>${t.idNumber ? `<div class="rl"><span>ID</span><span>${esc(t.idNumber)}</span></div>` : ''}<hr>
      <div class="rl"><span>Received</span><span>${fmt.money(t.inMinor, t.from)}</span></div><div class="rl"><span>Rate</span><span>${M.formatRate(t.rate)} ${esc(p.quote || '')}</span></div><div class="rl tot"><span>Paid out</span><span>${fmt.money(t.outMinor, t.to)}</span></div><hr>
      <div class="rl"><span>Status</span><b>${t.status.toUpperCase()}</b></div>${t.note ? `<div class="rl"><span>Note</span><span>${esc(t.note)}</span></div>` : ''}<div class="c" style="margin-top:10px">Prototype receipt — not a tax invoice.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  /* ---------- rates ---------- */
  function rates() {
    const s = S();
    return `<div class="card panel" style="margin-bottom:16px"><div class="paneltitle"><h3>${icon('percent')}Rate settings</h3><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm" onclick="FXU.copyRates()">${icon('copy')}Copy rates</button><button class="btn sm" onclick="FXU.board()">${icon('tv')}Rate board</button><button class="btn sm ghost" onclick="FXU.resetRates()">${icon('undo')}Sample rates</button><button class="btn sm primary" onclick="FXU.saveRates()">${icon('check')}Save all rates</button></div></div>
      <div class="notice" style="margin-bottom:14px">${icon('info')}<span><b>Customer rate</b> is what you apply at the counter. <b>Reference rate</b> is your fair or cost rate, used to measure spread profit. These are sample values, not live market quotes — confirm the authorised store rate each morning.</span></div>
      <div class="tablewrap"><table class="table"><thead><tr><th>On</th><th>Pair</th><th>Quoted as</th><th>Reference rate</th><th>Customer rate</th><th>Margin helper</th><th class="r">Spread</th><th>Example</th><th>Updated</th></tr></thead><tbody>
      ${s.pairs.map((p) => `<tr>
        <td><label class="switch"><input type="checkbox" id="rt-${p.id}-en" ${p.enabled ? 'checked' : ''} aria-label="Enabled"><span></span></label></td>
        <td><div class="pairflags">${flag(p.from)}${p.from} ${icon('arrow')} ${flag(p.to)}${p.to}</div></td>
        <td class="muted">${esc(p.quote)}</td>
        <td><input class="input" style="width:120px" id="rt-${p.id}-mid" inputmode="decimal" value="${M.rateToInput(p.mid)}" oninput="FXU.previewRate('${p.id}')"></td>
        <td><input class="input" style="width:120px;font-weight:700" id="rt-${p.id}-rate" inputmode="decimal" value="${M.rateToInput(p.rate)}" oninput="FXU.previewRate('${p.id}')"></td>
        <td><div style="display:flex;gap:4px"><input class="input" style="width:64px" id="rt-${p.id}-m" placeholder="%" inputmode="decimal" value="${(FX.spreadBp(p) / 100).toFixed(2)}"><button class="tinybtn" onclick="FXU.applyMargin('${p.id}')">Apply</button></div></td>
        <td class="r"><b id="rt-${p.id}-sp" class="sensitive">${spreadText(p)}</b></td>
        <td class="muted" id="rt-${p.id}-ex">${example(p)}</td>
        <td class="muted">${fmt.rel(p.updatedAt)}</td></tr>`).join('')}
      </tbody></table></div><div class="ferr" id="rtErr" style="margin-top:8px"></div></div>
      <div class="card panel"><div class="paneltitle"><h3>${icon('history')}Rate change log</h3><small>${s.rateHistory.length} changes</small></div>
      ${s.rateHistory.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>When</th><th>Pair</th><th>Customer rate</th><th>Reference rate</th></tr></thead><tbody>${s.rateHistory.slice(0, 40).map((h) => `<tr><td>${fmt.dateTime(h.at)}</td><td>${h.pairId.replace('-', ' → ')}</td><td>${M.formatRate(h.oldRate)} → <b>${M.formatRate(h.newRate)}</b></td><td>${M.formatRate(h.oldMid)} → <b>${M.formatRate(h.newMid)}</b></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('history')}<b>No changes yet</b>Every saved rate change is logged here with the old and new values.</div>`}</div>`;
  }
  function example(p) {
    const amt = { USD: 10000, LBP: 9000000, EUR: 10000, AUD: 10000, SAR: 37500, USDT: 10000 }[p.from];
    try { return `${fmt.money(amt, p.from)} → ${fmt.money(FX.quote(p, amt).outMinor, p.to)}`; } catch (e) { return '—'; }
  }
  function readRow(id) {
    const mid = M.parseRate($(`#rt-${id}-mid`).value);
    const rate = M.parseRate($(`#rt-${id}-rate`).value);
    return { ...Fin.pair(id), mid, rate, enabled: $(`#rt-${id}-en`).checked };
  }
  function previewRate(id) {
    try {
      const p = readRow(id);
      const bp = FX.spreadBp(p);
      $(`#rt-${id}-sp`).textContent = (bp / 100).toFixed(2) + '%';
      $(`#rt-${id}-sp`).style.color = bp < 0 ? 'var(--bad-text)' : '';
      $(`#rt-${id}-ex`).textContent = example(p);
    } catch (e) { $(`#rt-${id}-sp`).textContent = '—'; }
  }
  function applyMargin(id) {
    try {
      const p = readRow(id);
      const bp = M.parsePercentBp($(`#rt-${id}-m`).value || '0');
      if (bp >= 10000) throw new Error('Margin must be under 100%');
      const mid = BigInt(p.mid);
      const r = p.mode === 'multiply' ? M.divRound(mid * BigInt(10000 - bp), 10000n, 'down') : M.divRound(mid * 10000n, BigInt(10000 - bp), 'up');
      $(`#rt-${id}-rate`).value = M.rateToInput(Number(r));
      previewRate(id);
    } catch (e) { toast(e.message, 'bad'); }
  }
  async function saveRates() {
    const changes = [];
    const neg = [];
    try {
      S().pairs.forEach((p) => { const r = readRow(p.id); changes.push({ id: p.id, rate: r.rate, mid: r.mid, enabled: r.enabled }); if (FX.spreadBp(r) < 0) neg.push(pairName(p)); });
    } catch (e) { $('#rtErr').textContent = e.message; toast(e.message, 'bad'); return; }
    if (neg.length) {
      const c = await confirmDialog({ title: 'Negative spread', message: `The customer rate is better than your reference rate for <b>${esc(neg.join(', '))}</b>, so these exchanges would lose money. Save anyway?`, confirm: 'Save anyway', tone: 'danger' });
      if (!c.ok) return;
    }
    Fin.updateRates(changes);
    toast('Rates saved and logged', 'ok');
    render();
  }
  async function resetRates() {
    const r = await confirmDialog({ title: 'Restore sample rates?', message: 'All six pairs will be reset to the illustrative sample rates. The change is logged.', confirm: 'Restore' });
    if (!r.ok) return;
    Fin.updateRates(FX.defaultPairs().map((p) => ({ id: p.id, rate: p.rate, mid: p.mid, enabled: true })));
    toast('Sample rates restored', 'ok');
    render();
  }
  function rateLines() {
    return S().pairs.filter((p) => p.enabled).map((p) => `${M.CURRENCIES[p.from].flag} ${p.from} → ${p.to}: ${M.formatRate(p.rate)} (${p.quote})`).join('\n');
  }
  function copyRates() { copyText(`${Brand.name()} exchange rates · ${fmt.dateTime(new Date().toISOString())}\n${rateLines()}\nRates subject to change.`, 'Rates copied — paste into WhatsApp'); }

  function board() {
    const s = S();
    openModal('Rate board', `<div class="rateboard" id="rateBoard">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap"><div><div style="color:#a5b4fc;font-weight:800;letter-spacing:2px;font-size:11px">${esc(Brand.name().toUpperCase())} · EXCHANGE</div><h2>Today's rates</h2></div><div style="color:#9fb0d0;font-size:13px">${new Date().toLocaleString(LOC(), { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}</div></div>
      <div class="rbgrid">${s.pairs.filter((p) => p.enabled).map((p) => `<div class="rbcell"><div class="pairflags">${flag(p.from)} ${p.from} <span style="opacity:.5">→</span> ${flag(p.to)} ${p.to}</div><div class="rbrate">${M.formatRate(p.rate)}</div><small>${esc(p.quote)}</small></div>`).join('')}</div>
      <div style="margin-top:18px;color:#7f8db0;font-size:11px">Rates are indicative and may change without notice.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn" onclick="FXU.copyRates()">${icon('copy')}Copy text</button><button class="btn primary" onclick="FXU.fullscreen()">${icon('tv')}Full screen</button>`, { size: 'full' });
  }
  /** Full screen rate board. Where the browser has no full screen (iPhone Safari, some kiosks) it fills the window instead; tap ✕ or press Esc to leave. */
  function fullscreen() {
    const el = $('#rateBoard'); if (!el) return;
    const fake = () => {
      el.classList.add('fsfake');
      if (!el.querySelector('.fsclose')) el.insertAdjacentHTML('afterbegin', `<button class="fsclose" aria-label="Exit full screen" onclick="event.stopPropagation();FXU.exitFull()">${icon('x')}</button>`);
      document.addEventListener('keydown', escFull);
    };
    if (el.requestFullscreen && document.fullscreenEnabled !== false) el.requestFullscreen().catch(fake); else fake();
  }
  function escFull(e) { if (e.key === 'Escape') exitFull(); }
  function exitFull() { const el = $('#rateBoard'); if (el) { el.classList.remove('fsfake'); const x = el.querySelector('.fsclose'); if (x) x.remove(); } document.removeEventListener('keydown', escFull); }

  /* ---------- history ---------- */
  function filteredTrades() {
    const q = ui.hq.trim().toLowerCase();
    return S().fxTrades.filter((t) => {
      if (ui.hpair !== 'all' && t.pairId !== ui.hpair) return false;
      if (ui.hstatus !== 'all' && t.status !== ui.hstatus) return false;
      const d = localDate(t.at);
      if (ui.hfrom && d < ui.hfrom) return false;
      if (ui.hto && d > ui.hto) return false;
      if (q && !(t.id + ' ' + t.customer + ' ' + (t.idNumber || '')).toLowerCase().includes(q)) return false;
      return true;
    });
  }
  function history() {
    const s = S();
    return `<div class="card panel"><div class="filterbar">
        <div class="searchfield">${icon('search')}<input placeholder="Search reference or customer…" value="${esc(ui.hq)}" oninput="FXU.hSet('hq',this.value)"></div>
        <select aria-label="Pair" onchange="FXU.hSet('hpair',this.value)"><option value="all">All pairs</option>${s.pairs.map((p) => `<option value="${p.id}" ${ui.hpair === p.id ? 'selected' : ''}>${pairName(p)}</option>`).join('')}</select>
        <select aria-label="Status" onchange="FXU.hSet('hstatus',this.value)">${[['all', 'All statuses'], ['completed', 'Completed'], ['reversed', 'Reversed']].map(([v, l]) => `<option value="${v}" ${ui.hstatus === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="date" aria-label="From" value="${ui.hfrom}" onchange="FXU.hSet('hfrom',this.value)"><input type="date" aria-label="To" value="${ui.hto}" onchange="FXU.hSet('hto',this.value)">
        <span style="flex:1"></span><button class="btn" onclick="FXU.exportCsv()">${icon('download')}Export</button>
      </div><div id="fxHist">${histTable()}</div></div>`;
  }
  function histTable() {
    const list = filteredTrades();
    const shown = list.slice(0, ui.limit);
    const done = list.filter((t) => t.status === 'completed');
    if (!list.length) return `<div class="empty">${icon('coins')}<b>No exchanges found</b>Change the filters or record an exchange.</div>`;
    return `<div class="helper" style="margin-bottom:10px">${list.length} exchanges · ${fmt.usd(done.reduce((a, t) => a + (t.volumeUsdMinor || 0), 0))} volume · <span class="sensitive">${fmt.usd(done.reduce((a, t) => a + t.profitUsdMinor, 0))}</span> spread profit</div>
      <div class="tablewrap"><table class="table"><thead><tr><th>Reference</th><th>Pair</th><th class="r">Received</th><th class="r">Paid out</th><th class="r">Rate</th><th class="r">Profit</th><th>Customer</th><th>Status</th><th></th></tr></thead><tbody>
      ${shown.map((t) => `<tr><td><div class="cellmain mono">${t.id}</div><div class="cellsub">${fmt.dateTime(t.at)}</div></td><td>${flag(t.from)} ${t.from} → ${t.to}</td><td class="r"><b>${fmt.money(t.inMinor, t.from)}</b></td><td class="r">${fmt.money(t.outMinor, t.to)}</td><td class="r">${M.formatRate(t.rate)}</td><td class="r sensitive" style="color:${t.status === 'completed' ? 'var(--ok-text)' : 'var(--muted)'}">${t.status === 'completed' ? '+' : ''}${fmt.usd(t.status === 'completed' ? t.profitUsdMinor : 0)}</td><td>${esc(t.customer)}</td>
        <td>${t.status === 'completed' ? '<span class="badge dot ok">Completed</span>' : `<span class="badge dot purple" title="${esc(t.note || '')}">Reversed</span>`}</td>
        <td><div class="rowactions"><button class="tinybtn" onclick="FXU.receipt('${t.id}')" aria-label="Print receipt ${t.id}" title="Print receipt">${icon('printer')}</button>${t.status === 'completed' ? `<button class="tinybtn" onclick="FXU.reverse('${t.id}')">${icon('undo')}Reverse</button>` : ''}</div></td></tr>`).join('')}
      </tbody></table></div>${list.length > shown.length ? `<div style="text-align:center;margin-top:14px"><button class="btn" onclick="FXU.hMore()">Show more</button></div>` : ''}`;
  }
  let ht;
  function hSet(k, v) { ui[k] = v; ui.limit = 30; clearTimeout(ht); ht = setTimeout(() => { $('#fxHist').innerHTML = histTable(); }, k === 'hq' ? 120 : 0); }
  function hMore() { ui.limit += 30; $('#fxHist').innerHTML = histTable(); }
  function exportCsv() {
    const list = filteredTrades();
    downloadCsv(`techstore-exchanges-${localDate(new Date().toISOString())}.csv`, [['Reference', 'Time', 'Pair', 'Received', 'Currency in', 'Paid out', 'Currency out', 'Rate', 'Reference rate', 'Profit USD', 'Customer', 'ID', 'Status', 'Note'],
      ...list.map((t) => [t.id, t.at, t.pairId, M.toInput(t.inMinor, t.from), t.from, M.toInput(t.outMinor, t.to), t.to, M.rateToInput(t.rate), M.rateToInput(t.mid), M.toInput(t.status === 'completed' ? t.profitUsdMinor : 0, 'USD'), t.customer, t.idNumber || '', t.status, t.note || ''])]);
    toast(`Exported ${list.length} exchanges`, 'ok');
  }

  /* ---------- cash drawer ---------- */
  function cash() {
    const s = S();
    const ledger = s.cashLedger.filter((l) => ui.lcur === 'all' || l.currency === ui.lcur);
    const todayIn = (c) => s.cashLedger.filter((l) => l.currency === c && isToday(l.at) && l.delta > 0 && l.ref !== 'OPENING').reduce((a, l) => a + l.delta, 0);
    const todayOut = (c) => s.cashLedger.filter((l) => l.currency === c && isToday(l.at) && l.delta < 0).reduce((a, l) => a + l.delta, 0);
    const totalUsd = Object.keys(M.CURRENCIES).reduce((a, c) => { try { return a + Fin.usd(s.cash[c] || 0, c); } catch (e) { return a; } }, 0);
    return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin-bottom:16px">
      ${Object.keys(M.CURRENCIES).map((c) => `<div class="card kpi"><div class="kpihead"><span>${flag(c)} ${esc(M.CURRENCIES[c].name)}</span><button class="tinybtn" onclick="FXU.adjust('${c}')">${icon('edit')}Count</button></div><div class="value" style="font-size:22px">${fmt.money(s.cash[c] || 0, c)}</div><div class="sub"><span style="color:var(--ok-text)">${fmt.money(todayIn(c), c, { signed: true })}</span> in · <span style="color:var(--bad-text)">${fmt.money(todayOut(c), c)}</span> out today</div></div>`).join('')}
      <div class="card kpi" style="background:linear-gradient(135deg,var(--accent-soft),var(--surface))"><div class="kpihead">Total position<span class="kicon purple">${icon('wallet')}</span></div><div class="value" style="font-size:22px">${fmt.usd(totalUsd)}</div><div class="sub">USD equivalent at reference rates</div></div>
    </div>
    <div class="card panel"><div class="paneltitle"><h3>${icon('receipt')}Cash movements</h3><div class="seg">${['all', ...Object.keys(M.CURRENCIES)].map((c) => `<button class="${ui.lcur === c ? 'active' : ''}" onclick="FXU.lcur('${c}')">${c === 'all' ? 'All' : c}</button>`).join('')}</div></div>
      ${ledger.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>When</th><th>Reference</th><th>Description</th><th class="r">Movement</th><th class="r">Balance after</th></tr></thead><tbody>${ledger.slice(0, 80).map((l) => `<tr><td>${fmt.dateTime(l.at)}</td><td class="mono">${l.ref && l.ref.startsWith('TR-') ? `<a href="#" onclick="TRX.open('${l.ref}');return false">${l.ref}</a>` : esc(l.ref)}</td><td>${esc(l.memo)}</td><td class="r" style="color:${l.delta >= 0 ? 'var(--ok-text)' : 'var(--bad-text)'};font-weight:700">${fmt.money(l.delta, l.currency, { signed: true })}</td><td class="r">${fmt.money(l.balance, l.currency)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('wallet')}<b>No movements</b></div>`}
      <div class="helper" style="margin-top:10px">Prototype cash ledger stored on this device. Every transfer, exchange, POS cash sale and count adjustment is listed with the balance after it.</div></div>`;
  }
  function lcur(c) { ui.lcur = c; render(); }

  function adjust(c) {
    const s = S();
    openModal(`Count ${c} cash`, `<div class="paysummary"><div class="muted">EXPECTED BALANCE</div><div class="amount">${fmt.money(s.cash[c] || 0, c)}</div><div class="helper">From the local ledger</div></div>
      <div class="formgrid" style="margin-top:14px"><div class="field full"><label for="adjAmt">Counted amount</label><div class="inputgroup xl"><input id="adjAmt" inputmode="decimal" value="${M.toInput(s.cash[c] || 0, c)}" oninput="FXU.adjPreview('${c}')"><span class="addon">${c}</span></div><div class="ferr" id="adjErr"></div></div>
      <div class="field full"><label for="adjReason">Reason</label><input id="adjReason" placeholder="e.g. End-of-day count, bank deposit, float top-up"></div></div>
      <div class="calcbox" id="adjDiff">Difference: ${fmt.money(0, c)}</div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="FXU.adjSave('${c}')">${icon('check')}Save count</button>`, { size: 'narrow', focus: '#adjAmt' });
  }
  function adjPreview(c) {
    try { const v = M.parseMinor($('#adjAmt').value, c); const d = v - (S().cash[c] || 0); $('#adjDiff').innerHTML = `Difference: <b style="color:${d < 0 ? 'var(--bad-text)' : d > 0 ? 'var(--ok-text)' : 'inherit'}">${fmt.money(d, c, { signed: true })}</b>`; $('#adjErr').textContent = ''; }
    catch (e) { $('#adjErr').textContent = e.message; }
  }
  function adjSave(c) {
    try {
      const v = M.parseMinor($('#adjAmt').value, c);
      const d = Fin.adjustCash(c, v, $('#adjReason').value);
      closeModal();
      toast(d ? `${c} adjusted ${fmt.money(d, c, { signed: true })}` : 'Count matches — no adjustment needed', 'ok');
      render();
    } catch (e) { $('#adjErr').textContent = e.message; }
  }

  return { setRate, saveManualRate, editRate, saveEditRate, page, pick, setMode, setAmount, setField, swap, reset, record, reverse, receipt, previewRate, applyMargin, saveRates, resetRates, copyRates, board, fullscreen, exitFull, hSet, hMore, exportCsv, lcur, adjust, adjPreview, adjSave, refreshResult };
})();
