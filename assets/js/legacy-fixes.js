/*
 * v5 bug sweep: legacy buttons that only showed a toast now do real work,
 * and Finance & accounts shows the live cash drawer and lets you record expenses.
 * Loads after dashboard.js, before shell.js.
 */
const LFX = (() => {
  'use strict';
  const M = TSMoney, V = TSSvc;
  const CUR = ['USD', 'LBP', 'EUR', 'AUD', 'SAR', 'USDT'];
  const EXP_CATS = ['Rent', 'Electricity / generator', 'Internet', 'Salaries', 'Shop supplies', 'Transport', 'Maintenance', 'Other'];

  /* ---------- sales history: real CSV export ---------- */
  function exportSales() {
    downloadCsv(`techstore-sales-${V.todayStr()}.csv`, [['Sale ID', 'Customer', 'Items', 'Amount', 'Currency', 'Method', 'Time', 'Status'],
      ...sales.map((s) => [s.id, s.customer, s.items, s.amount, s.currency, s.method, s.at || s.time, s.status])]);
    toast(`${sales.length} sales exported`, 'ok');
  }

  /* ---------- reports: earnings by feature for the last 12 months ---------- */
  function exportEarnings() {
    const now = V.todayStr().slice(0, 7);
    const months = [...Array(12)].map((_, i) => TSTransfers.shiftMonth(now, -i));
    const rows = [['Month', ...V.FEATURES.flatMap(([, l]) => [l + ' revenue USD', l + ' profit USD']), 'Total profit USD']];
    months.forEach((k) => { const e = DASH.earnings(k); rows.push([k, ...V.FEATURES.flatMap(([id]) => [M.toInput(e.by[id].revenue, 'USD'), M.toInput(e.by[id].profit, 'USD')]), M.toInput(e.total.profit, 'USD')]); });
    downloadCsv(`techstore-earnings-by-feature-${now}.csv`, rows);
    toast('Earnings report exported (12 months)', 'ok');
  }

  /* ---------- finance: live cash + expenses ---------- */
  const expenses = () => Fin.state.cashLedger.filter((l) => String(l.ref || '').startsWith('EXP-'));
  function finance() {
    const s = Fin.state, mk = V.todayStr().slice(0, 7);
    const e = DASH.earnings(mk);
    const exMonth = expenses().filter((l) => localDate(l.at).startsWith(mk));
    const exUsd = exMonth.reduce((a, l) => a - Fin.usd(l.delta, l.currency), 0);
    const ledger = s.cashLedger.slice(0, 60);
    return DEV.pageHead('Management', 'Finance &amp; accounts', 'Your live cash drawer, expenses and net profit — every sale, transfer, exchange and bill moves the drawer automatically.',
      `<button class="btn" onclick="go('exchange','cash')">${icon('wallet')}Count cash</button><button class="btn primary" onclick="LFX.expenseForm()">${icon('plus')}Record expense</button>`) +
      `<div class="grid kpis">
        ${DEV.kpi('Profit this month', `<span class="sensitive">${fmt.usd(e.total.profit)}</span>`, 'All features — see Overview', 'trending', 'ok', "go('overview')")}
        ${DEV.kpi('Expenses this month', `<span class="sensitive">${fmt.usd(exUsd)}</span>`, `${exMonth.length} recorded`, 'receipt', exUsd ? 'warn' : 'ok')}
        ${DEV.kpi('Net profit', `<span class="sensitive">${fmt.usd(e.total.profit - exUsd)}</span>`, 'Profit − expenses', 'dollar', e.total.profit - exUsd >= 0 ? 'ok' : 'bad')}
        ${DEV.kpi('Cash USD', fmt.money(s.cash.USD, 'USD'), fmt.compact(s.cash.LBP, 'LBP') + ' in drawer', 'wallet', 'purple', "go('exchange','cash')")}
      </div>
      <div class="grid two" style="grid-template-columns:1fr 2fr">
        <div class="card panel"><div class="paneltitle"><h3>${icon('wallet')}Cash drawer</h3></div>${CUR.filter((c) => s.cash[c] != null).map((c) => `<div class="statline"><span>${c}</span><b>${fmt.money(s.cash[c], c)}</b></div>`).join('')}
          <div class="helper" style="margin-top:10px">Bank and provider settlement balances are not connected in this prototype.</div></div>
        <div class="card panel"><div class="paneltitle"><h3>${icon('history')}Cash movements</h3><button class="btn sm" onclick="LFX.exportLedger()">${icon('download')}Export</button></div>
          ${ledger.length ? `<div class="tablewrap"><table class="table"><thead><tr><th>When</th><th>Reference</th><th>Description</th><th class="r">Amount</th><th class="r">Balance</th></tr></thead><tbody>${ledger.map((l) => `<tr><td>${fmt.dateTime(l.at)}</td><td class="mono">${esc(l.ref || '')}</td><td style="white-space:normal;min-width:180px">${esc(l.memo || '')}</td><td class="r" style="color:${l.delta < 0 ? 'var(--bad-text)' : 'var(--ok-text)'}"><b>${M.formatMinor(l.delta, l.currency, { signed: true })}</b></td><td class="r">${fmt.money(l.balance, l.currency)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('wallet')}<b>No cash movements yet</b></div>`}</div>
      </div>`;
  }
  let expKey;
  function expenseForm() {
    expKey = uid();
    openModal('Record expense', `<div class="formgrid">
      <div class="field"><label for="exCat">Category</label><select id="exCat">${EXP_CATS.map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div class="field"><label for="exDate">Date</label><input id="exDate" type="date" max="${V.todayStr()}" value="${V.todayStr()}"></div>
      <div class="field"><label for="exAmt">Amount</label><input id="exAmt" inputmode="decimal" placeholder="0.00"><div class="ferr" data-err="amount"></div></div>
      <div class="field"><label for="exCur">Currency</label><select id="exCur">${['USD', 'LBP', 'EUR'].map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div class="field full"><label for="exNote">Note</label><input id="exNote" placeholder="e.g. December rent"><div class="ferr" data-err="note"></div></div>
      <div class="field full"><label class="checkrow"><input type="checkbox" id="exCash" checked> Paid in cash from the drawer</label></div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="LFX.saveExpense()">${icon('check')}Save expense</button>`, { size: 'narrow', focus: '#exAmt' });
  }
  function saveExpense() {
    const cur = $('#exCur').value, errs = {};
    let amt = null;
    try { amt = M.parseMinor($('#exAmt').value, cur); } catch (e) { errs.amount = e.message; }
    if (amt != null && amt <= 0) errs.amount = 'Enter an amount above zero';
    const note = $('#exNote').value.trim(), cat = $('#exCat').value;
    if (!note) errs.note = 'Add a short description';
    if (Object.keys(errs).length) { showErrors(errs, $('#modalBody')); return; }
    if (!expKey) return; // idempotency: one save per form
    expKey = null;
    if (!$('#exCash').checked) { toast('Only cash expenses are tracked in this prototype — tick “Paid in cash”', 'warn'); expKey = uid(); return; }
    const ref = 'EXP-' + Date.now().toString(36).toUpperCase();
    Fin.postCash(cur, -amt, ref, `${cat} · ${note} (${$('#exDate').value})`);
    Fin.audit(`Expense ${M.formatMinor(amt, cur)} · ${cat}`);
    Fin.save();
    closeModal(); toast('Expense recorded and taken from the cash drawer', 'ok'); render();
  }
  function exportLedger() {
    downloadCsv(`techstore-cash-movements-${V.todayStr()}.csv`, [['When', 'Reference', 'Description', 'Currency', 'Amount', 'Balance'],
      ...Fin.state.cashLedger.map((l) => [l.at, l.ref, l.memo, l.currency, M.toInput(l.delta, l.currency), M.toInput(l.balance, l.currency)])]);
  }

  /* ---------- wire legacy pages ---------- */
  const legacySales = pages.sales, legacyOrders = pages.orders, legacyReports = pages.reports;
  pages.sales = () => legacySales().replace(`onclick="toast('Export prepared in demo')"`, 'onclick="LFX.exportSales()"');
  pages.orders = () => legacyOrders().replace(`onclick="toast('Orders exported')"`, `onclick="toast('Online store is not connected — there are no real orders to export yet','warn')"`);
  pages.reports = () => legacyReports().replace(`onclick="toast('Report export prepared')"`, 'onclick="LFX.exportEarnings()"').replace(/onclick="toast\('Report opened in demo'\);return false"/g, `onclick="go('overview');return false"`);
  pages.finance = finance;

  return { exportSales, exportEarnings, expenseForm, saveExpense, exportLedger, finance };
})();
