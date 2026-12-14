/* Money Transfers module UI: overview, transactions, detail drawer, new transfer,
   countries, providers and monthly profits. */
const TRX = (() => {
  'use strict';
  const M = TSMoney, T = TSTransfers, FX = TSFx;
  const S = () => Fin.state;
  const ui = {
    f: { q: '', provider: 'all', type: 'all', status: 'all', country: 'all', from: '', to: '' },
    limit: 30,
    cq: '', cfilter: 'all',
    month: T.monthKey(new Date().toISOString())
  };

  /* ---------- small renderers ---------- */
  const tones = { pending: 'pending', info: 'info', warn: 'warn', ok: 'ok', bad: 'bad', muted: 'muted', purple: 'purple' };
  const statusPill = (status, type) => `<span class="badge dot ${tones[(T.STATUS[status] || {}).tone] || 'muted'}">${esc(T.statusLabel(status, type))}</span>`;
  /* Logos: an uploaded logo (saved on this device) wins; else the company's site icon, loaded by the browser.
     If the image cannot load (offline, blocked) it is removed and the coloured initials show instead. */
  /* Logos, sharpest first:
     1. a logo you uploaded (SVG kept as vector; images stored at 256 px),
     2. built-in vector marks (MoneyGram mark from Simple Icons, CC0),
     3. the company's high-resolution app icon (only accepted if it is at least 96 px — never a blurry favicon),
     4. a crisp lettered badge in the provider's colour. */
  const VECTOR = {
    moneygram: { bg: '#DA291C', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M24 12c0 6.6274-5.3726 12-12 12S0 18.6274 0 12c0-1.8257.4071-3.5554 1.1374-5.1051C.6514 8.1257.433 9.3446.433 10.4863c0 5.4334 4.3868 6.2203 6.2537 6.2023 2.8371-.0257 6.1543-1.416 8.9485-3.9909l-.4714 2.6494c-.1054.606.2906 1.1392.8957 1.1426h.2503c.6274 0 1.0732-.5108 1.1863-1.1426l1.0063-5.6622c.12-.6283-.2932-1.14-.9214-1.14h-5.6726c-.6309 0-1.2077.3342-1.32.9677l-.0446.2554c-.09.6026.33 1.0569.9317 1.0569h2.9589a9.48 9.48 0 0 0-.1414.1388c-2.04 1.9312-4.5558 2.988-6.6403 2.988-2.0803 0-4.41-1.3123-4.41-4.2686C3.2426 3.5546 8.9906 0 12 0c6.6137 0 12 5.3726 12 12"/></svg>' }
  };
  const HIRES = {
    alansari: ['https://alansariexchange.com/apple-touch-icon.png', 'https://www.alansariexchange.com/apple-touch-icon.png'],
    bob: ['https://bob-finance.com/apple-touch-icon.png', 'https://www.bob-finance.com/apple-touch-icon.png']
  };
  const goodLogo = {}; // id -> url that loaded at a good size (this session)
  const provBadge = (id, size = '') => {
    const p = T.provider(id);
    const up = Prefs.get('provLogos', {})[id];
    if (up) return `<span class="provbadge logo ${size}" title="${esc(p.full)}"><img src="${up}" alt="${esc(p.name)}"></span>`;
    if (VECTOR[id]) return `<span class="provbadge vec ${size}" style="background:${VECTOR[id].bg}" title="${esc(p.full)}">${VECTOR[id].svg}</span>`;
    const tries = Prefs.get('webLogos', true) && HIRES[id] ? (goodLogo[id] ? [goodLogo[id]] : HIRES[id]) : [];
    return `<span class="provbadge ${size}" style="background:${p.color}" title="${esc(p.full)}"><b>${p.initials}</b>${tries.length ? `<img class="try" alt="" data-id="${id}" data-i="0" data-srcs='${JSON.stringify(tries)}' src="${tries[0]}" referrerpolicy="no-referrer" onload="TRX.logoLoaded(this)" onerror="TRX.logoNext(this)">` : ''}</span>`;
  };
  function logoNext(img) {
    const list = JSON.parse(img.dataset.srcs), i = +img.dataset.i + 1;
    if (i >= list.length) { img.remove(); return; }
    img.dataset.i = i; img.src = list[i];
  }
  function logoLoaded(img) {
    if (img.naturalWidth < 96) { logoNext(img); return; } // too small = would look pixelated
    goodLogo[img.dataset.id] = img.src;
    img.classList.remove('try'); img.parentElement.classList.add('logo');
  }
  function uploadLogo(id, input) {
    const f = input.files && input.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast('Choose an image file (PNG, JPG, SVG)', 'bad'); return; }
    const r = new FileReader();
    if (f.type === 'image/svg+xml') { // vector: keep as-is, always sharp
      if (f.size > 200000) { toast('That SVG is too large (max 200 KB)', 'bad'); return; }
      r.onload = () => { const all = Prefs.get('provLogos', {}); all[id] = r.result; Prefs.set('provLogos', all); toast(`${T.provider(id).name} logo saved`, 'ok'); render(); };
      r.readAsDataURL(f); return;
    }
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128);
        const k = Math.min(232 / img.width, 232 / img.height); const w = img.width * k, h = img.height * k;
        x.imageSmoothingQuality = 'high'; x.drawImage(img, (256 - w) / 2, (256 - h) / 2, w, h);
        const all = Prefs.get('provLogos', {}); all[id] = c.toDataURL('image/png'); Prefs.set('provLogos', all);
        toast(`${T.provider(id).name} logo saved`, 'ok'); render();
      };
      img.onerror = () => toast('Could not read that image', 'bad');
      img.src = r.result;
    };
    r.readAsDataURL(f);
  }
  function clearLogo(id) { const all = Prefs.get('provLogos', {}); delete all[id]; Prefs.set('provLogos', all); toast('Logo removed — using the default', 'info'); render(); }
  const typeTag = (type) => type === 'send' ? `<span class="typeic send">${icon('send')}Send</span>` : `<span class="typeic receive">${icon('receive')}Receive</span>`;
  const country = (code) => S().countries.find((c) => c.code === code) || T.catalogCountry(code) || { code, name: code };
  const countryTag = (code) => { const c = country(code); return `<span class="flag">${T.flagOf(code)}</span> ${esc(c.name)}`; };
  const money = (m, c) => fmt.money(m, c);
  const route = (tx) => tx.type === 'send' ? `Lebanon → ${country(tx.country).name}` : `${country(tx.country).name} → Lebanon`;
  const party = (tx) => tx.type === 'send' ? tx.sender.name : tx.beneficiary.name;
  const otherParty = (tx) => tx.type === 'send' ? tx.beneficiary.name : tx.sender.name;

  function pageHead(title, sub, actions) {
    return `<div class="pagehead"><div><div class="eyebrow">Financial services</div><h1>${title}</h1><div class="sub">${sub}</div></div><div class="actions">${actions}</div></div>`;
  }

  const SHORT = { submitted: { send: 'Submit', receive: 'Verify' }, completed: { send: 'Confirm', receive: 'Pay out' }, pending: { send: 'Retry', receive: 'Retry' } };
  const shortAction = (to, type) => (SHORT[to] && SHORT[to][type]) || T.actionLabel(to, type);

  function nextForward(tx) {
    const order = { pending: 'submitted', submitted: 'completed', on_hold: 'submitted', failed: 'pending' };
    const to = order[tx.status];
    return to && T.allowedTransitions(tx).includes(to) ? to : null;
  }

  /* ---------- page ---------- */
  function page() {
    const tab = Route.tab || 'overview';
    const s = S();
    const open = s.transfers.filter((t) => T.OPEN_STATUSES.includes(t.status)).length;
    const tabs = [
      ['overview', 'grid', 'Overview'],
      ['transactions', 'receipt', 'Transactions', s.transfers.length],
      ['countries', 'globe', 'Countries', s.countries.length],
      ['providers', 'shield', 'Providers', T.PROVIDERS.length],
      ['profits', 'chart', 'Monthly profits']
    ];
    const body = { overview, transactions, countries, providers, profits }[tab] || overview;
    return pageHead('Money transfers', 'Send and receive with Al Ansari, Fouad, MoneyGram and BOB. Track every status and your commissions.',
      `<button class="btn" onclick="TRX.exportCsv()">${icon('download')}Export</button>
       <button class="btn" onclick="TRX.newTransfer({type:'receive'})">${icon('receive')}Receive</button>
       <button class="btn primary" onclick="TRX.newTransfer()">${icon('send')}New transfer <span class="kbd">T</span></button>`) +
      `<div class="notice info" style="margin-bottom:16px">${icon('info')}<span><b>Manual recording mode.</b> No provider API is connected. Process each transfer in the provider's own system, then record its status and confirmation reference here. A record is not proof of a completed remittance until it shows <b>Completed</b> with a provider reference.</span></div>` +
      `<div class="tabbar" role="tablist">${tabs.map(([id, ic, label, n]) => `<button class="tabbtn ${tab === id ? 'active' : ''}" role="tab" aria-selected="${tab === id}" onclick="go('transfers','${id}')">${icon(ic)}${label}${id === 'transactions' && open ? `<span class="count alert">${open} open</span>` : n != null ? `<span class="count">${n}</span>` : ''}</button>`).join('')}</div>` +
      body();
  }

  /* ---------- overview ---------- */
  function overview() {
    const s = S(), txs = s.transfers;
    const mk = T.monthKey(new Date().toISOString()), pk = T.shiftMonth(mk, -1);
    const cur = T.monthlyProfit(txs, s.fxTrades, mk), prev = T.monthlyProfit(txs, s.fxTrades, pk);
    const today = txs.filter((t) => isToday(t.createdAt) && !['cancelled'].includes(t.status));
    const todayVol = today.reduce((a, t) => a + (t.volumeUsdMinor || 0), 0);
    const open = txs.filter((t) => T.OPEN_STATUSES.includes(t.status));
    const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return d.toDateString(); });
    const daily = days.map((d) => txs.filter((t) => new Date(t.createdAt).toDateString() === d).length);
    const kpis = [
      ['Transfers today', today.length, `${fmt.usd(todayVol)} volume (USD eq.)`, 'transfer', '', sparkline(daily)],
      ['Needs action', open.length, `${open.filter((t) => t.status === 'pending').length} pending · ${open.filter((t) => ['on_hold', 'failed'].includes(t.status)).length} exceptions`, 'clock', open.length ? 'warn' : 'ok', '', "go('transfers','transactions');TRX.quickStatus('open')"],
      ['Commission this month', `<span class="sensitive">${fmt.usd(cur.transferProfit)}</span>`, trendChip(cur.transferProfit, prev.transferProfit), 'dollar', 'ok', '', "go('transfers','profits')"],
      ['Completed this month', cur.transferCount, trendChip(cur.transferCount, prev.transferCount), 'check', 'purple', '', "go('transfers','profits')"]
    ];
    return `<div class="grid kpis">${kpis.map(([l, v, sub, ic, tone, extra, click]) => `<div class="card kpi ${click ? 'clickable' : ''}" ${click ? `onclick="${click}" tabindex="0" role="button"` : ''}><div class="kpihead">${l}<span class="kicon ${tone}">${icon(ic)}</span></div><div class="value">${v}</div><div class="sub">${sub}</div>${extra || ''}</div>`).join('')}</div>` +
      `<div class="grid provgrid">${T.PROVIDERS.map((p) => providerCard(p, cur.byProvider[p.id])).join('')}</div>` +
      `<div class="grid two" style="margin-bottom:16px">
        <div class="card panel"><div class="paneltitle"><h3>${icon('alert')}Needs attention</h3><button class="btn sm ghost" onclick="go('transfers','transactions');TRX.quickStatus('open')">View all ${icon('arrow')}</button></div>${attentionList(open)}</div>
        <div class="card panel"><div class="paneltitle"><h3>Status pipeline</h3><small>All time · click to filter</small></div>${pipeline(txs)}</div>
      </div>` +
      `<div class="card panel"><div class="paneltitle"><h3>Recent transactions</h3><button class="btn sm ghost" onclick="go('transfers','transactions')">All transactions ${icon('arrow')}</button></div>${txTable(txs.slice(0, 8), true)}</div>`;
  }

  function providerCard(p, stat) {
    const cfg = S().config[p.id];
    const st = stat || { count: 0, volumeUsdMinor: 0, commissionUsdMinor: 0 };
    const nCountries = T.availableCountries(p.id, 'send', Fin.ctx()).length;
    return `<div class="card provcard ${cfg.enabled ? '' : 'off'}" style="--pc:${p.color}">
      <div class="provhead">${provBadge(p.id, 'lg')}<div style="flex:1;min-width:0"><b>${p.name}</b><small>${esc(p.full)}</small></div>${cfg.enabled ? '' : '<span class="badge muted">Disabled</span>'}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge accent">${icon('globe', '')}${p.coverage}</span>${p.types.includes('receive') ? '<span class="badge ok">Send &amp; Receive</span>' : '<span class="badge warn">Send only</span>'}<span class="badge outline">${nCountries} ${nCountries === 1 ? 'country' : 'countries'}</span></div>
      <div class="provstats"><div><small>Month</small><b>${st.count}</b></div><div><small>Volume</small><b>${fmt.compact(st.volumeUsdMinor, 'USD')}</b></div><div><small>Earned</small><b class="sensitive">${fmt.compact(st.commissionUsdMinor, 'USD')}</b></div></div>
      <div class="provactions">
        <button class="btn sm primary" ${cfg.enabled ? '' : 'disabled'} onclick="TRX.newTransfer({type:'send',providerId:'${p.id}'})">${icon('send')}Send</button>
        <button class="btn sm" ${cfg.enabled && p.types.includes('receive') ? '' : 'disabled'} title="${p.types.includes('receive') ? '' : p.name + ' is send-only'}" onclick="TRX.newTransfer({type:'receive',providerId:'${p.id}'})">${icon('receive')}Receive</button>
        <button class="btn sm ghost" aria-label="${p.name} settings" title="Fees & settings" onclick="go('transfers','providers')">${icon('settings')}</button>
      </div></div>`;
  }

  function attentionList(open) {
    const list = open.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 6);
    if (!list.length) return `<div class="empty">${icon('check')}<b>All clear</b>No transfers are waiting on you.</div>`;
    return list.map((tx) => {
      const nx = nextForward(tx);
      return `<div class="statline" style="cursor:pointer" onclick="TRX.open('${tx.id}')">
        <div style="display:flex;gap:10px;align-items:center;min-width:0">${provBadge(tx.providerId, 'sm')}<div style="min-width:0"><div class="cellmain">${esc(party(tx))} <span class="muted mono">${tx.id}</span></div><div class="cellsub">${typeTag(tx.type)} · ${countryTag(tx.country)} · ${fmt.rel(tx.updatedAt)}</div></div></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end;flex:none"><b>${money(tx.amountMinor, tx.currency)}</b>${statusPill(tx.status, tx.type)}${nx ? `<button class="tinybtn" title="${esc(T.actionLabel(nx, tx.type))}" onclick="event.stopPropagation();TRX.act('${tx.id}','${nx}')">${esc(shortAction(nx, tx.type))}</button>` : ''}</div></div>`;
    }).join('');
  }

  function pipeline(txs) {
    const total = txs.length || 1;
    const colors = { pending: 'var(--warn)', submitted: 'var(--info)', on_hold: '#f59e0b', completed: 'var(--ok)', failed: 'var(--bad)', cancelled: 'var(--faint)', refunded: 'var(--purple)' };
    return Object.keys(T.STATUS).map((k) => {
      const n = txs.filter((t) => t.status === k).length;
      return `<div class="hbar" onclick="go('transfers','transactions');TRX.quickStatus('${k}')"><span>${T.STATUS[k].label}</span><div class="htrack"><span style="width:${(n / total) * 100}%;background:${colors[k]}"></span></div><b>${n}</b></div>`;
    }).join('');
  }

  /* ---------- transactions ---------- */
  function filtered() {
    const f = ui.f, q = f.q.trim().toLowerCase();
    return S().transfers.filter((t) => {
      if (f.provider !== 'all' && t.providerId !== f.provider) return false;
      if (f.type !== 'all' && t.type !== f.type) return false;
      if (f.status === 'open' ? !T.OPEN_STATUSES.includes(t.status) : f.status !== 'all' && t.status !== f.status) return false;
      if (f.country !== 'all' && t.country !== f.country) return false;
      const d = localDate(t.createdAt);
      if (f.from && d < f.from) return false;
      if (f.to && d > f.to) return false;
      if (q) {
        const hay = [t.id, t.providerRef, t.sender.name, t.sender.phone, t.beneficiary.name, t.beneficiary.phone, country(t.country).name, T.provider(t.providerId).name].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function transactions() {
    const s = S(), f = ui.f;
    const opts = (arr, sel) => arr.map(([v, l]) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
    return `<div class="card panel">
      <div class="filterbar">
        <div class="searchfield">${icon('search')}<input id="trQ" placeholder="Search reference, name, phone, provider ref…" value="${esc(f.q)}" oninput="TRX.setF('q',this.value)"></div>
        <select aria-label="Provider" onchange="TRX.setF('provider',this.value)">${opts([['all', 'All providers'], ...T.PROVIDERS.map((p) => [p.id, p.name])], f.provider)}</select>
        <select aria-label="Type" onchange="TRX.setF('type',this.value)">${opts([['all', 'Send & receive'], ['send', 'Send'], ['receive', 'Receive']], f.type)}</select>
        <select aria-label="Country" onchange="TRX.setF('country',this.value)">${opts([['all', 'All countries'], ...s.countries.map((c) => [c.code, T.flagOf(c.code) + ' ' + c.name])], f.country)}</select>
        <input type="date" aria-label="From date" value="${f.from}" onchange="TRX.setF('from',this.value)">
        <input type="date" aria-label="To date" value="${f.to}" onchange="TRX.setF('to',this.value)">
        <button class="btn ghost sm" onclick="TRX.clearF()">${icon('x')}Clear</button>
      </div>
      <div class="quick" id="trChips" style="margin-bottom:14px">${statusChips()}</div>
      <div id="trTable">${tableBlock()}</div></div>`;
  }

  function statusChips() {
    const base = S().transfers;
    const cnt = (k) => k === 'all' ? base.length : k === 'open' ? base.filter((t) => T.OPEN_STATUSES.includes(t.status)).length : base.filter((t) => t.status === k).length;
    const keys = [['all', 'All'], ['open', 'Open'], ...Object.keys(T.STATUS).map((k) => [k, T.STATUS[k].label])];
    return keys.map(([k, l]) => `<button class="chip ${ui.f.status === k ? 'active' : ''}" onclick="TRX.setF('status','${k}')">${l}<span class="count">${cnt(k)}</span></button>`).join('');
  }

  function tableBlock() {
    const list = filtered();
    const shown = list.slice(0, ui.limit);
    const vol = list.reduce((a, t) => a + (t.volumeUsdMinor || 0), 0);
    const com = list.filter(T.earnsProfit).reduce((a, t) => a + (t.commissionUsdMinor || 0), 0);
    return `<div class="helper" style="margin-bottom:10px">${list.length} transaction${list.length === 1 ? '' : 's'} · ${fmt.usd(vol)} volume (USD eq.) · <span class="sensitive">${fmt.usd(com)}</span> earned on completed</div>` +
      txTable(shown) +
      (list.length > shown.length ? `<div style="text-align:center;margin-top:14px"><button class="btn" onclick="TRX.more()">Show ${Math.min(30, list.length - shown.length)} more</button></div>` : '');
  }

  function txTable(list, compact) {
    if (!list.length) return `<div class="empty">${icon('search')}<b>No transactions found</b>Try clearing the filters or record a new transfer.<div style="margin-top:12px"><button class="btn primary sm" onclick="TRX.newTransfer()">${icon('plus')}New transfer</button></div></div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Reference</th><th>Provider</th><th>Type</th><th>Customer</th><th>Country</th><th class="r">Amount</th>${compact ? '' : '<th class="r">Fee</th><th class="r">Commission</th>'}<th>Status</th><th></th></tr></thead><tbody>${list.map((tx) => {
      const nx = nextForward(tx);
      return `<tr class="clickrow" onclick="TRX.open('${tx.id}')">
        <td><div class="cellmain mono">${tx.id}</div><div class="cellsub">${fmt.dateTime(tx.createdAt)}</div></td>
        <td><div style="display:flex;gap:8px;align-items:center">${provBadge(tx.providerId, 'sm')}<span>${T.provider(tx.providerId).name}</span></div></td>
        <td>${typeTag(tx.type)}</td>
        <td><div class="cellmain">${esc(party(tx))}</div><div class="cellsub">→ ${esc(otherParty(tx))}</div></td>
        <td>${countryTag(tx.country)}</td>
        <td class="r"><b>${money(tx.amountMinor, tx.currency)}</b></td>
        ${compact ? '' : `<td class="r">${tx.feeMinor ? money(tx.feeMinor, tx.currency) : '—'}</td><td class="r sensitive">${money(tx.commissionMinor, tx.currency)}</td>`}
        <td>${statusPill(tx.status, tx.type)}</td>
        <td onclick="event.stopPropagation()"><div class="rowactions" style="flex-wrap:nowrap">${nx ? `<button class="tinybtn" title="${esc(T.actionLabel(nx, tx.type))}" onclick="TRX.act('${tx.id}','${nx}')">${esc(shortAction(nx, tx.type))}</button>` : ''}<button class="tinybtn" aria-label="Receipt" title="Receipt" onclick="TRX.receipt('${tx.id}')">${icon('printer')}</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  let qTimer;
  function setF(k, v) {
    ui.f[k] = v;
    ui.limit = 30;
    const refresh = () => { const t = $('#trTable'); if (t) t.innerHTML = tableBlock(); const c = $('#trChips'); if (c) c.innerHTML = statusChips(); };
    if (k === 'q') { clearTimeout(qTimer); qTimer = setTimeout(refresh, 120); } else refresh();
  }
  function clearF() { ui.f = { q: '', provider: 'all', type: 'all', status: 'all', country: 'all', from: '', to: '' }; render(); }
  function quickStatus(st) { ui.f.status = st; render(); }
  function more() { ui.limit += 30; $('#trTable').innerHTML = tableBlock(); }

  /* ---------- detail drawer ---------- */
  function open(id) { Drawer.show(() => drawer(id)); }

  function stepper(tx) {
    const labels = tx.type === 'send' ? ['Created', 'Submitted', 'Completed'] : ['Created', 'Verified', 'Paid out'];
    const st = tx.status;
    const reached = { pending: 0, submitted: 1, on_hold: 1, failed: 1, completed: 2, refunded: 2, cancelled: tx.history.some((h) => h.to === 'submitted') ? 1 : 0 }[st];
    const exc = ['on_hold', 'failed', 'cancelled'].includes(st);
    let html = '<div class="stepper">';
    labels.forEach((l, i) => {
      let cls = '', ic = String(i + 1);
      if (i < reached || (i === reached && ['completed', 'refunded'].includes(st)) || (i === 0)) { cls = 'done'; ic = icon('check'); }
      if (i === reached && !['completed', 'refunded'].includes(st) && i > 0) { cls = 'current'; ic = String(i + 1); }
      if (st === 'pending' && i === 1) { cls = 'current'; }
      if (exc && i === reached + (st === 'cancelled' ? 1 : 0)) { cls = st === 'on_hold' ? 'current' : 'bad'; ic = st === 'on_hold' ? icon('pause') : icon('x'); l = T.STATUS[st].label; }
      if (i > 0) html += `<div class="stepline ${cls === 'done' ? 'done' : ''}"></div>`;
      html += `<div class="step ${cls}"><i>${ic}</i>${l}</div>`;
    });
    if (st === 'refunded') html += `<div class="stepline done"></div><div class="step bad"><i>${icon('undo')}</i>Refunded</div>`;
    return html + '</div>';
  }

  function drawer(id) {
    const tx = Fin.getTransfer(id);
    if (!tx) return null;
    const p = T.provider(tx.providerId);
    const c = country(tx.country);
    const allowed = T.allowedTransitions(tx);
    const nx = nextForward(tx);
    const total = tx.amountMinor + tx.feeMinor;
    const lockedRef = ['completed', 'refunded'].includes(tx.status) && tx.providerRef;
    const tlTone = (to) => ({ completed: 'ok', failed: 'bad', cancelled: 'bad', refunded: 'bad', on_hold: 'warn' }[to] || '');
    return {
      head: `<div><h2><span class="mono">${tx.id}</span>${statusPill(tx.status, tx.type)}${tx.sample ? '<span class="badge muted">Sample</span>' : ''}</h2><div class="sub" style="margin-top:5px;display:flex;gap:8px;align-items:center">${provBadge(tx.providerId, 'sm')}${esc(p.full)} · ${typeTag(tx.type)}</div></div>`,
      body: `
        <div class="dsection">${stepper(tx)}</div>
        <div class="dsection"><div class="bluebox"><div class="sub">${tx.type === 'send' ? 'AMOUNT SENT' : 'AMOUNT TO PAY OUT'}</div><div class="bigamount">${money(tx.amountMinor, tx.currency)}</div><p>${esc(route(tx))} · payout currency ${esc(c.payout || '—')}</p></div></div>
        <div class="dsection"><h4>Money</h4><div class="kv">
          <div><small>Amount</small><b>${money(tx.amountMinor, tx.currency)}</b></div>
          <div><small>Customer fee</small><b>${tx.feeMinor ? money(tx.feeMinor, tx.currency) : '—'}</b></div>
          <div><small>${tx.type === 'send' ? 'Collected from sender' : 'Paid to beneficiary'}</small><b>${money(tx.type === 'send' ? total : tx.amountMinor, tx.currency)}</b></div>
          <div><small>Store commission</small><b class="sensitive">${money(tx.commissionMinor, tx.currency)}${tx.currency !== 'USD' ? ` <span class="muted">≈ ${fmt.usd(tx.commissionUsdMinor)}</span>` : ''}</b></div>
          ${tx.usdRateSnapshot ? `<div class="full"><small>USD valuation rate snapshot</small><b>${M.formatRate(tx.usdRateSnapshot)} LBP / USD</b></div>` : ''}
        </div></div>
        <div class="dsection"><h4>Parties</h4><div class="kv">
          <div><small>Sender</small><b>${esc(tx.sender.name)}</b><div class="cellsub">${esc(tx.sender.phone || '—')}${tx.sender.idNumber ? ' · ID ' + esc(tx.sender.idNumber) : ''}</div></div>
          <div><small>Beneficiary</small><b>${esc(tx.beneficiary.name)}</b><div class="cellsub">${esc(tx.beneficiary.phone || '—')}${tx.beneficiary.idNumber ? ' · ID ' + esc(tx.beneficiary.idNumber) : ''}</div></div>
          <div><small>${tx.type === 'send' ? 'Destination' : 'Origin'}</small><b>${countryTag(tx.country)}</b></div>
          <div><small>Created</small><b>${fmt.dateTime(tx.createdAt)}</b></div>
          ${tx.note ? `<div class="full"><small>Note</small><b style="font-weight:500">${esc(tx.note)}</b></div>` : ''}
        </div></div>
        <div class="dsection"><h4>Provider reference</h4>
          ${lockedRef ? `<div class="kv"><div class="full"><small>Confirmation reference</small><b class="mono">${esc(tx.providerRef)}</b> <button class="tinybtn" onclick="copyText('${esc(tx.providerRef)}')">${icon('copy')}Copy</button></div></div>`
            : `<div style="display:flex;gap:8px"><input class="input" id="refInput" placeholder="${tx.type === 'send' ? 'MTCN / provider reference' : 'Tracking number'}" value="${esc(tx.providerRef)}"><button class="btn" onclick="TRX.saveRef('${tx.id}')">Save</button></div><div class="helper" style="margin-top:6px">Required before marking ${tx.type === 'send' ? 'completed' : 'paid out'}.</div>`}
        </div>
        <div class="dsection"><h4>Status history</h4><div class="timeline">${tx.history.slice().reverse().map((h) => `<div class="tl ${tlTone(h.to)}"><b>${h.from === h.to ? 'Note' : esc(T.statusLabel(h.to, tx.type))}</b> <small>· ${fmt.dateTime(h.at)} · ${esc(h.by || 'Operator')}</small>${h.note ? `<p>${esc(h.note)}</p>` : ''}</div>`).join('')}</div></div>`,
      foot: `${nx ? `<button class="btn primary" onclick="TRX.act('${tx.id}','${nx}')">${icon(nx === 'completed' ? 'check' : 'arrow')}${esc(T.actionLabel(nx, tx.type))}</button>` : ''}
        ${allowed.filter((a) => a !== nx).map((a) => `<button class="btn ${['cancelled', 'failed', 'refunded'].includes(a) ? 'danger' : ''}" onclick="TRX.act('${tx.id}','${a}')">${esc(T.actionLabel(a, tx.type))}</button>`).join('')}
        <span style="flex:1"></span>
        <button class="btn ghost" title="Repeat for same customer" onclick="TRX.repeat('${tx.id}')">${icon('repeat')}Repeat</button>
        <button class="btn ghost" onclick="TRX.receipt('${tx.id}')">${icon('printer')}Receipt</button>`
    };
  }

  function saveRef(id) {
    try { Fin.setProviderRef(id, $('#refInput').value); toast('Provider reference saved', 'ok'); Drawer.refresh(); render(); } catch (e) { toast(e.message, 'bad'); }
  }

  async function act(id, to) {
    const tx = Fin.getTransfer(id);
    if (!tx) return;
    const opts = {};
    if (to === 'completed') {
      const msg = tx.type === 'send'
        ? `Confirm that <b>${esc(T.provider(tx.providerId).name)}</b> shows <b>${money(tx.amountMinor, tx.currency)}</b> to <b>${esc(tx.beneficiary.name)}</b> as sent successfully.`
        : `Pay <b>${money(tx.amountMinor, tx.currency)}</b> in cash to <b>${esc(tx.beneficiary.name)}</b>. Confirm the provider has released this transfer and you checked the beneficiary's ID (${esc(tx.beneficiary.idNumber || 'not recorded')}). Drawer balance: ${money(S().cash[tx.currency], tx.currency)}.`;
      const r = await confirmDialog({ title: T.actionLabel(to, tx.type), message: msg, confirm: T.actionLabel(to, tx.type), input: { label: 'Provider confirmation reference', placeholder: 'e.g. MTCN or receipt number', required: true, value: tx.providerRef } });
      if (!r.ok) return;
      opts.providerRef = r.value;
    } else if (T.NOTE_REQUIRED.includes(to)) {
      const danger = ['cancelled', 'failed', 'refunded'].includes(to);
      const extra = to === 'cancelled' && tx.type === 'send' ? ` Return <b>${money(tx.amountMinor + tx.feeMinor, tx.currency)}</b> to the sender.` : to === 'refunded' ? ` Only do this after ${esc(T.provider(tx.providerId).name)} has confirmed the reversal. <b>${money(tx.amountMinor + tx.feeMinor, tx.currency)}</b> will be returned and the commission removed from profits.` : '';
      const r = await confirmDialog({ title: T.actionLabel(to, tx.type) + ' · ' + tx.id, message: `This change is permanent and is kept in the status history.${extra}`, confirm: T.actionLabel(to, tx.type), tone: danger ? 'danger' : 'primary', input: { label: 'Reason', placeholder: 'Short reason for the record', required: true, multiline: true } });
      if (!r.ok) return;
      opts.note = r.value;
    }
    try {
      Fin.moveTransfer(id, to, opts);
      toast(`${id} → ${T.statusLabel(to, tx.type)}`, 'ok');
      render();
      Drawer.refresh();
    } catch (e) { toast(e.message, 'bad'); }
  }

  /* ---------- new transfer ---------- */
  let nt = null;
  function newTransfer(prefill = {}) {
    const ctx = Fin.ctx();
    nt = {
      key: uid(), type: prefill.type || 'send', providerId: prefill.providerId || null, country: prefill.country || '', currency: prefill.currency || 'USD', auto: true,
      sender: prefill.sender || {}, beneficiary: prefill.beneficiary || {}
    };
    if (nt.providerId && !T.provider(nt.providerId).types.includes(nt.type)) nt.type = 'send';
    autoCountry(ctx);
    const names = [...new Set(S().transfers.map((t) => t.sender.name))].slice(0, 200);
    openModal(nt.type === 'send' ? 'New money transfer' : 'Receive money transfer', `
      <datalist id="ntPeople">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="modalsplit"><div>
        <div class="formsection"><div class="flabel">1 · Operation</div>
          <div class="seg block" id="ntType"><button type="button" data-v="send" onclick="TRX.ntSet('type','send')">${icon('send')}Send money</button><button type="button" data-v="receive" onclick="TRX.ntSet('type','receive')">${icon('receive')}Receive money</button></div>
        </div>
        <div class="formsection"><div class="flabel">2 · Provider</div><div class="optgrid" id="ntProviders"></div><div class="ferr" data-err="providerId"></div></div>
        <div class="formsection"><div class="flabel">3 · Route</div>
          <div class="field"><label for="ntCountry" id="ntCountryLabel">Destination country <a href="#" onclick="closeModal();go('transfers','countries');return false" style="font-weight:600;font-size:11px">Manage countries</a></label><select id="ntCountry" onchange="TRX.ntSet('country',this.value)"></select><div class="helper" id="ntCountryHint"></div><div class="ferr" data-err="country"></div></div>
        </div>
        <div class="formsection"><div class="flabel">4 · Amount</div>
          <div class="formgrid">
            <div class="field full"><label>Currency</label><div class="seg" id="ntCur">${T.TRANSFER_CURRENCIES.map((c) => `<button type="button" data-v="${c}" onclick="TRX.ntSet('currency','${c}')">${M.CURRENCIES[c].flag} ${c}</button>`).join('')}</div></div>
            <div class="field full"><label for="ntAmount">Amount</label><div class="inputgroup xl"><input id="ntAmount" inputmode="decimal" placeholder="0.00" autocomplete="off" oninput="TRX.ntCalc()"><span class="addon" id="ntCurAddon">USD</span></div><div class="quick" id="ntQuick" style="margin-top:4px"></div><div class="ferr" data-err="amount"></div></div>
            <div class="field"><label for="ntFee">Customer fee <span class="opt" id="ntFeeHint"></span></label><input id="ntFee" inputmode="decimal" oninput="TRX.ntManual()"><div class="ferr" data-err="fee"></div></div>
            <div class="field"><label for="ntComm">Store commission</label><input id="ntComm" class="sensitive" inputmode="decimal" oninput="TRX.ntManual()"><div class="ferr" data-err="commission"></div></div>
            <div class="field full"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="ntAuto" checked onchange="TRX.ntAutoToggle(this.checked)"> Calculate fee &amp; commission from provider schedule</label></div>
          </div>
        </div>
        <div class="formsection"><div class="flabel">5 · Parties</div>
          <div class="formgrid">
            <div class="field"><label for="ntSName">Sender name</label><input id="ntSName" list="ntPeople" autocomplete="off" value="${esc(nt.sender.name || '')}" onchange="TRX.ntFillPerson()"><div class="ferr" data-err="senderName"></div></div>
            <div class="field"><label for="ntSPhone">Sender phone <span class="opt" id="ntSPhoneOpt"></span></label><input id="ntSPhone" inputmode="tel" value="${esc(nt.sender.phone || '')}"><div class="ferr" data-err="senderPhone"></div></div>
            <div class="field full"><label for="ntSId">Sender ID / passport no. <span class="opt">optional</span></label><input id="ntSId" value="${esc(nt.sender.idNumber || '')}"></div>
            <div class="field"><label for="ntBName">Beneficiary name</label><input id="ntBName" autocomplete="off" value="${esc(nt.beneficiary.name || '')}"><div class="ferr" data-err="beneficiaryName"></div></div>
            <div class="field"><label for="ntBPhone">Beneficiary phone <span class="opt" id="ntBPhoneOpt"></span></label><input id="ntBPhone" inputmode="tel" value="${esc(nt.beneficiary.phone || '')}"><div class="ferr" data-err="beneficiaryPhone"></div></div>
            <div class="field full" id="ntBIdWrap"><label for="ntBId">Beneficiary ID checked</label><input id="ntBId" placeholder="ID / passport number" value="${esc(nt.beneficiary.idNumber || '')}"><div class="ferr" data-err="beneficiaryId"></div></div>
          </div>
        </div>
        <div class="formsection"><div class="flabel">6 · Reference &amp; notes</div>
          <div class="formgrid">
            <div class="field full"><label for="ntRef" id="ntRefLabel">Provider reference</label><input id="ntRef" placeholder="MTCN / tracking number"><div class="ferr" data-err="providerRef"></div></div>
            <div class="field full"><label for="ntNote">Internal note <span class="opt">optional</span></label><textarea id="ntNote" placeholder="Anything the team should know"></textarea></div>
          </div>
        </div>
      </div>
      <div><div class="summarycard" id="ntSummary"></div></div></div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn" onclick="TRX.ntSave(true)">${icon('printer')}Save &amp; print</button><button class="btn primary" onclick="TRX.ntSave(false)">${icon('check')}Save as pending</button>`,
      { size: 'wide', focus: '#ntAmount' });
    ntPaint();
  }

  function autoCountry(ctx) {
    if (!nt.providerId) return;
    const avail = T.availableCountries(nt.providerId, nt.type, ctx);
    if (nt.country && !avail.some((c) => c.code === nt.country)) nt.country = '';
    if (!nt.country && avail.length === 1) nt.country = avail[0].code;
  }

  function ntSet(k, v) {
    nt[k] = v;
    const ctx = Fin.ctx();
    if (k === 'type' && nt.providerId && !T.provider(nt.providerId).types.includes(v)) nt.providerId = null;
    if (k === 'type' || k === 'providerId') autoCountry(ctx);
    $('#modalTitle').textContent = nt.type === 'send' ? 'New money transfer' : 'Receive money transfer';
    ntPaint();
  }

  function ntPaint() {
    const ctx = Fin.ctx();
    $$('#ntType button').forEach((b) => b.classList.toggle('active', b.dataset.v === nt.type));
    $$('#ntCur button').forEach((b) => b.classList.toggle('active', b.dataset.v === nt.currency));
    $('#ntCurAddon').textContent = nt.currency;
    $('#ntAmount').placeholder = nt.currency === 'LBP' ? '0' : '0.00';
    $('#ntQuick').innerHTML = (nt.currency === 'USD' ? ['100', '200', '500', '1000', '2000'] : ['1000000', '5000000', '10000000', '25000000'])
      .map((v) => `<button type="button" class="chip" onclick="document.getElementById('ntAmount').value='${v}';TRX.ntCalc()">${fmt.money(M.parseMinor(v, nt.currency), nt.currency)}</button>`).join('');
    $('#ntProviders').innerHTML = T.PROVIDERS.map((p) => {
      const why = T.unavailableReason(p.id, nt.type, null, ctx);
      const nAvail = T.availableCountries(p.id, nt.type, ctx).length;
      const reason = why || (!nAvail ? 'No active countries' : '');
      return `<button type="button" class="optcard ${nt.providerId === p.id ? 'active' : ''}" ${reason ? `disabled title="${esc(reason)}"` : ''} onclick="TRX.ntSet('providerId','${p.id}')">${provBadge(p.id)}<div><b>${p.name}</b><small>${reason ? esc(reason) : esc(p.coverage) + ' · ' + (p.types.length > 1 ? 'Send & receive' : 'Send only')}</small></div></button>`;
    }).join('');
    const sel = $('#ntCountry');
    $('#ntCountryLabel').firstChild.textContent = nt.type === 'send' ? 'Destination country ' : "Sender's country ";
    if (!nt.providerId) {
      sel.innerHTML = '<option value="">Choose a provider first</option>';
      sel.disabled = true;
      $('#ntCountryHint').textContent = '';
    } else {
      const avail = T.availableCountries(nt.providerId, nt.type, ctx);
      sel.disabled = false;
      sel.innerHTML = `<option value="">Select country…</option>` + avail.map((c) => `<option value="${c.code}" ${nt.country === c.code ? 'selected' : ''}>${T.flagOf(c.code)} ${esc(c.name)} (${c.payout || '—'})</option>`).join('');
      const p = T.provider(nt.providerId);
      $('#ntCountryHint').textContent = `${p.name}: ${p.ruleText}. ${avail.length} active ${avail.length === 1 ? 'country' : 'countries'} available.`;
    }
    const isR = nt.type === 'receive';
    $('#ntSPhoneOpt').textContent = isR ? 'optional' : '';
    $('#ntBPhoneOpt').textContent = isR ? '' : 'optional';
    $('#ntBIdWrap').classList.toggle('hide', !isR);
    $('#ntRefLabel').innerHTML = isR ? 'Tracking number (MTCN / reference)' : 'Provider reference <span class="opt">if already issued</span>';
    $('#ntFee').disabled = isR;
    ntCalc();
  }

  function readMinor(sel, code) {
    const v = $(sel).value.trim();
    if (!v) return { v: null };
    try { return { v: M.parseMinor(v, code) }; } catch (e) { return { err: e.message }; }
  }

  function ntCalc() {
    if (!nt) return;
    const amt = readMinor('#ntAmount', nt.currency);
    const cfg = nt.providerId ? S().config[nt.providerId] : null;
    if (nt.auto && cfg && amt.v) {
      const q = T.quoteFee(cfg, nt.type, amt.v, nt.currency);
      $('#ntFee').value = M.toInput(q.feeMinor, nt.currency);
      $('#ntComm').value = M.toInput(q.commissionMinor, nt.currency);
    } else if (nt.auto && !amt.v) { $('#ntFee').value = ''; $('#ntComm').value = ''; }
    if (nt.type === 'receive') $('#ntFee').value = '0';
    $('#ntFeeHint').textContent = cfg && nt.type === 'send' ? `${M.formatMinor(cfg.fixed[nt.currency] || 0, nt.currency)} + ${M.bpToPercent(cfg.percentBp)}%` : (nt.type === 'receive' ? 'no fee on receive' : '');
    ntSummary(amt);
  }
  function ntManual() { if (nt.auto) { nt.auto = false; $('#ntAuto').checked = false; } ntSummary(readMinor('#ntAmount', nt.currency)); }
  function ntAutoToggle(v) { nt.auto = v; ntCalc(); }

  function ntFillPerson() {
    const name = $('#ntSName').value.trim().toLowerCase();
    const last = S().transfers.find((t) => t.sender.name.toLowerCase() === name);
    if (!last) return;
    if (!$('#ntSPhone').value) $('#ntSPhone').value = last.sender.phone || '';
    if (!$('#ntSId').value) $('#ntSId').value = last.sender.idNumber || '';
    toast('Filled sender details from previous transfer ' + last.id, 'info');
  }

  function ntSummary(amt) {
    const c = nt.currency;
    const fee = readMinor('#ntFee', c).v || 0;
    const com = readMinor('#ntComm', c).v || 0;
    const a = amt.v || 0;
    const p = nt.providerId ? T.provider(nt.providerId) : null;
    const isR = nt.type === 'receive';
    const cashNow = S().cash[c] || 0;
    const short = isR && a > cashNow;
    const usd = a ? Fin.usd(a, c) : 0;
    $('#ntSummary').innerHTML = `<h4>Summary</h4>
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px">${p ? provBadge(p.id, 'lg') : `<span class="provbadge lg" style="background:var(--line-2)">?</span>`}<div><b>${p ? esc(p.full) : 'No provider selected'}</b><div class="cellsub">${nt.country ? esc(isR ? country(nt.country).name + ' → Lebanon' : 'Lebanon → ' + country(nt.country).name) : 'Choose a route'}</div></div></div>
      <div class="statline"><span class="muted">${isR ? 'Amount to pay out' : 'Amount to send'}</span><b>${money(a, c)}</b></div>
      ${isR ? '' : `<div class="statline"><span class="muted">Customer fee</span><b>${money(fee, c)}</b></div>`}
      <div class="statline"><span><b>${isR ? 'Customer receives' : 'Customer pays'}</b></span><b style="font-size:20px">${money(isR ? a : a + fee, c)}</b></div>
      <div class="statline"><span class="muted">Store commission</span><b class="sensitive" style="color:var(--ok-text)">+${money(com, c)}</b></div>
      ${c !== 'USD' && a ? `<div class="statline"><span class="muted">USD equivalent</span><b>${fmt.usd(usd)}</b></div>` : ''}
      <div class="notice ${short ? 'bad' : 'info'}" style="margin-top:12px">${icon(short ? 'alert' : 'wallet')}<span>${isR
        ? (short ? `Drawer has only ${money(cashNow, c)} — not enough to pay out.` : `Pay-out happens when you mark it <b>Paid out</b>. Drawer: ${money(cashNow, c)}.`)
        : `On save, <b>${money(a + fee, c)}</b> is added to the ${c} drawer and the transfer is <b>Pending</b> until you submit it to ${p ? esc(p.name) : 'the provider'}.`}</span></div>
      ${usd >= 1000000 ? `<div class="notice" style="margin-top:8px">${icon('shield')}<span>Large transfer (≥ $10,000 eq.). Check and record full ID and source of funds.</span></div>` : ''}`;
  }

  function ntSave(print) {
    const c = nt.currency;
    const errors = {};
    const amt = readMinor('#ntAmount', c), fee = readMinor('#ntFee', c), com = readMinor('#ntComm', c);
    if (amt.err) errors.amount = amt.err;
    if (fee.err) errors.fee = fee.err;
    if (com.err) errors.commission = com.err;
    const input = {
      idempotencyKey: nt.key, type: nt.type, providerId: nt.providerId, country: nt.country, currency: c,
      amountMinor: amt.v || 0, feeMinor: nt.type === 'receive' ? 0 : (fee.v || 0), commissionMinor: com.v || 0,
      sender: { name: $('#ntSName').value, phone: $('#ntSPhone').value, idNumber: $('#ntSId').value },
      beneficiary: { name: $('#ntBName').value, phone: $('#ntBPhone').value, idNumber: nt.type === 'receive' ? $('#ntBId').value : '' },
      providerRef: $('#ntRef').value, note: $('#ntNote').value
    };
    Object.assign(errors, T.validateNewTransfer(input, Fin.ctx()), errors);
    if (Object.keys(errors).length) { showErrors(errors, $('#modalBody')); toast('Please fix the highlighted fields', 'warn'); return; }
    try {
      const tx = Fin.addTransfer(input);
      nt = null;
      closeModal();
      render();
      if (print) receipt(tx.id);
      else toast(`${tx.id} saved as pending`, 'ok', { action: { label: 'View', fn: () => open(tx.id) } });
    } catch (e) {
      if (e.errors) showErrors(e.errors, $('#modalBody'));
      toast(e.message, 'bad');
    }
  }

  function repeat(id) {
    const tx = Fin.getTransfer(id);
    Drawer.hide();
    newTransfer({ type: tx.type, providerId: tx.providerId, country: tx.country, currency: tx.currency, sender: tx.sender, beneficiary: { name: tx.beneficiary.name, phone: tx.beneficiary.phone } });
  }

  function receipt(id) {
    const tx = Fin.getTransfer(id);
    const p = T.provider(tx.providerId);
    const done = tx.status === 'completed';
    openModal('Transfer receipt', `<div class="receipt">
      ${Brand.receiptHead()}<div class="c">Money transfer ${tx.type === 'send' ? 'send' : 'payout'} slip</div><hr>
      <div class="rl"><span>Reference</span><b>${tx.id}</b></div>
      <div class="rl"><span>Date</span><span>${fmt.dateTime(tx.createdAt)}</span></div>
      <div class="rl"><span>Provider</span><span>${esc(p.full)}</span></div>
      <div class="rl"><span>Route</span><span>${esc(route(tx))}</span></div>
      <div class="rl"><span>Provider ref</span><span>${esc(tx.providerRef || '—')}</span></div><hr>
      <div class="rl"><span>Sender</span><span>${esc(tx.sender.name)}</span></div>
      <div class="rl"><span>Beneficiary</span><span>${esc(tx.beneficiary.name)}</span></div><hr>
      <div class="rl"><span>Amount</span><span>${money(tx.amountMinor, tx.currency)}</span></div>
      ${tx.type === 'send' ? `<div class="rl"><span>Fee</span><span>${money(tx.feeMinor, tx.currency)}</span></div><div class="rl tot"><span>Total paid</span><span>${money(tx.amountMinor + tx.feeMinor, tx.currency)}</span></div>` : `<div class="rl tot"><span>Paid out</span><span>${money(tx.amountMinor, tx.currency)}</span></div>`}
      <hr><div class="rl"><span>Status</span><b>${esc(T.statusLabel(tx.status, tx.type).toUpperCase())}</b></div>
      <div class="c" style="margin-top:10px">${done ? 'Confirmed by operator against provider reference.' : 'Status not yet confirmed by provider. This slip is not proof of delivery.'}</div>
      <div class="c">Prototype receipt — not a tax invoice.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { size: 'narrow', printable: true });
  }

  function exportCsv() {
    const list = Route.tab === 'transactions' ? filtered() : S().transfers;
    downloadCsv(`techstore-transfers-${localDate(new Date().toISOString())}.csv`, [
      ['Reference', 'Created', 'Provider', 'Type', 'Country', 'Sender', 'Sender phone', 'Beneficiary', 'Beneficiary phone', 'Currency', 'Amount', 'Fee', 'Store commission', 'Commission USD eq', 'Status', 'Provider ref', 'Completed'],
      ...list.map((t) => [t.id, t.createdAt, T.provider(t.providerId).name, t.type, t.country, t.sender.name, t.sender.phone, t.beneficiary.name, t.beneficiary.phone, t.currency,
        M.toInput(t.amountMinor, t.currency), M.toInput(t.feeMinor, t.currency), M.toInput(t.commissionMinor, t.currency), M.toInput(t.commissionUsdMinor, 'USD'), T.statusLabel(t.status, t.type), t.providerRef, t.completedAt || ''])
    ]);
    toast(`Exported ${list.length} transfers`, 'ok');
  }

  /* ---------- countries ---------- */
  function countries() {
    const s = S();
    const q = ui.cq.toLowerCase();
    const list = s.countries.filter((c) => (ui.cfilter === 'all' || (ui.cfilter === 'active') === c.active) && (!q || (c.name + ' ' + c.code + ' ' + c.payout).toLowerCase().includes(q)));
    const usage = {};
    s.transfers.forEach((t) => { const u = usage[t.country] || (usage[t.country] = { n: 0, v: 0 }); u.n++; u.v += t.volumeUsdMinor || 0; });
    const missing = T.COUNTRY_CATALOG.filter((r) => !s.countries.some((c) => c.code === r[0]));
    const ctx = Fin.ctx();
    return `<div class="grid kpis" style="grid-template-columns:repeat(4,minmax(0,1fr))">
        ${[['Countries', s.countries.length, 'globe', ''], ['Active', s.countries.filter((c) => c.active).length, 'check', 'ok'], ['Inactive', s.countries.filter((c) => !c.active).length, 'pause', 'warn'],
          ['Top destination', (() => { const top = Object.entries(usage).sort((a, b) => b[1].n - a[1].n)[0]; return top ? T.flagOf(top[0]) + ' ' + esc(country(top[0]).name) : '—'; })(), 'flag', 'purple']]
          .map(([l, v, ic, tone]) => `<div class="card kpi"><div class="kpihead">${l}<span class="kicon ${tone}">${icon(ic)}</span></div><div class="value" style="font-size:${String(v).length > 12 ? 17 : 26}px">${v}</div></div>`).join('')}
      </div>
      <div class="card panel">
        <div class="filterbar">
          <div class="searchfield">${icon('search')}<input placeholder="Search countries…" value="${esc(ui.cq)}" oninput="TRX.cSearch(this.value)" id="cQ"></div>
          <div class="seg">${['all', 'active', 'inactive'].map((k) => `<button class="${ui.cfilter === k ? 'active' : ''}" onclick="TRX.cFilter('${k}')">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
          <span style="flex:1"></span>
          <div class="menuwrap"><button class="btn" onclick="toggleMenu('cMenu',event)">${icon('plus')}Quick add ${icon('chevdown')}</button>
            <div class="menu" id="cMenu" style="max-height:340px;overflow:auto"><div class="menuhead">Common destinations</div>${missing.length ? missing.map((r) => `<button onclick="TRX.quickAdd('${r[0]}')"><span class="flag">${T.flagOf(r[0])}</span>${esc(r[1])}<span class="muted" style="margin-left:auto;font-size:11px">${r[3]}</span></button>`).join('') : '<div class="menuitem muted">All catalog countries added</div>'}</div></div>
          <button class="btn primary" onclick="TRX.countryModal()">${icon('plus')}Add country</button>
        </div>
        <div id="cTable">${countryTable(list, usage, ctx)}</div>
      </div>`;
  }

  function countryTable(list, usage, ctx) {
    if (!list.length) return `<div class="empty">${icon('globe')}<b>No countries match</b>Add a country or change the filter.</div>`;
    return `<div class="tablewrap"><table class="table"><thead><tr><th>Country</th><th>Dial code</th><th>Payout currency</th><th>Available providers</th><th class="r">Transfers</th><th class="r">Volume</th><th>Active</th><th></th></tr></thead><tbody>${list.map((c) => {
      const u = usage[c.code] || { n: 0, v: 0 };
      const provs = T.PROVIDERS.map((p) => {
        const sendOk = T.isAvailable(p.id, 'send', c.code, ctx), recvOk = T.isAvailable(p.id, 'receive', c.code, ctx);
        const ok = sendOk || recvOk;
        const tip = ok ? `${p.name}: ${[sendOk && 'send', recvOk && 'receive'].filter(Boolean).join(' & ')}` : (T.unavailableReason(p.id, 'send', c.code, ctx) || '');
        return `<span class="provbadge sm" title="${esc(tip)}" style="background:${ok ? p.color : 'var(--line-2)'};${ok ? '' : 'color:var(--muted);box-shadow:none'}">${p.initials}</span>`;
      }).join(' ');
      return `<tr><td><div style="display:flex;gap:10px;align-items:center"><span class="flag" style="font-size:22px">${T.flagOf(c.code)}</span><div><div class="cellmain">${esc(c.name)}</div><div class="cellsub mono">${c.code}${c.notes ? ' · ' + esc(c.notes) : ''}</div></div></div></td>
        <td>${esc(c.dial || '—')}</td><td><span class="badge outline">${esc(c.payout || '—')}</span></td><td><div style="display:flex;gap:4px">${provs}</div></td>
        <td class="r">${u.n ? `<a href="#" onclick="TRX.filterCountry('${c.code}');return false">${u.n}</a>` : '0'}</td><td class="r">${fmt.compact(u.v, 'USD')}</td>
        <td><label class="switch" title="${c.active ? 'Deactivate' : 'Activate'}"><input type="checkbox" ${c.active ? 'checked' : ''} onchange="TRX.toggleCountry('${c.code}')" aria-label="Active"><span></span></label></td>
        <td><div class="rowactions"><button class="tinybtn" onclick="TRX.countryModal('${c.code}')">${icon('edit')}Edit</button><button class="tinybtn" ${u.n ? 'disabled title="Used by transfers — deactivate instead"' : ''} onclick="TRX.deleteCountry('${c.code}')" aria-label="Delete">${icon('trash')}</button></div></td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function cSearch(v) {
    ui.cq = v;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      const s = S(), q = v.toLowerCase();
      const usage = {};
      s.transfers.forEach((t) => { const u = usage[t.country] || (usage[t.country] = { n: 0, v: 0 }); u.n++; u.v += t.volumeUsdMinor || 0; });
      const list = s.countries.filter((c) => (ui.cfilter === 'all' || (ui.cfilter === 'active') === c.active) && (!q || (c.name + ' ' + c.code + ' ' + c.payout).toLowerCase().includes(q)));
      $('#cTable').innerHTML = countryTable(list, usage, Fin.ctx());
    }, 100);
  }
  function cFilter(k) { ui.cfilter = k; render(); }
  function filterCountry(code) { clearF(); ui.f.country = code; go('transfers', 'transactions'); }
  function toggleCountry(code) {
    const on = Fin.toggleCountry(code);
    toast(`${country(code).name} ${on ? 'activated' : 'deactivated'}`, on ? 'ok' : 'warn', { action: { label: 'Undo', fn: () => { Fin.toggleCountry(code); render(); } } });
    render();
  }
  function quickAdd(code) {
    try { Fin.upsertCountry({ ...T.catalogCountry(code), active: true }); toast(`${T.catalogCountry(code).name} added`, 'ok'); render(); } catch (e) { toast(e.message, 'bad'); }
  }
  async function deleteCountry(code) {
    const r = await confirmDialog({ title: 'Remove ' + country(code).name + '?', message: 'The country will be removed from your list. You can add it again later.', confirm: 'Remove', tone: 'danger' });
    if (!r.ok) return;
    try { Fin.removeCountry(code); toast('Country removed', 'ok'); render(); } catch (e) { toast(e.message, 'bad'); }
  }

  function countryModal(code) {
    const c = code ? S().countries.find((x) => x.code === code) : { code: '', name: '', dial: '', payout: '', active: true, disabledProviders: [], notes: '' };
    const used = code && S().transfers.some((t) => t.country === code);
    openModal(code ? 'Edit ' + c.name : 'Add country', `
      <div class="formgrid">
        <div class="field full"><label>Start from the list <span class="opt">optional</span></label><select id="cfPreset" onchange="TRX.cfPreset(this.value)"><option value="">Choose a common country…</option>${T.COUNTRY_CATALOG.map((r) => `<option value="${r[0]}">${T.flagOf(r[0])} ${esc(r[1])}</option>`).join('')}</select></div>
        <div class="field"><label for="cfName">Country name</label><input id="cfName" value="${esc(c.name)}"><div class="ferr" data-err="name"></div></div>
        <div class="field"><label for="cfCode">ISO code <span class="opt">2 letters</span></label><div class="inputgroup"><span class="addon left" id="cfFlag" style="font-size:18px">${T.flagOf(c.code)}</span><input id="cfCode" maxlength="2" style="text-transform:uppercase" value="${esc(c.code)}" ${used ? 'disabled' : ''} oninput="TRX.cfCodeChanged()"></div><div class="ferr" data-err="code"></div></div>
        <div class="field"><label for="cfDial">Dial code</label><input id="cfDial" placeholder="+33" value="${esc(c.dial)}"></div>
        <div class="field"><label for="cfPayout">Payout currency</label><input id="cfPayout" maxlength="4" placeholder="EUR" style="text-transform:uppercase" value="${esc(c.payout)}"></div>
        <div class="field full"><label class="checkrow" style="cursor:pointer"><input type="checkbox" id="cfActive" ${c.active ? 'checked' : ''}> Active — available for new transfers</label></div>
        <div class="field full"><label>Providers serving this country</label><div class="optgrid" id="cfProviders"></div><div class="helper">Coverage rules come from each provider. You can switch a provider off for this country.</div></div>
        <div class="field full"><label for="cfNotes">Notes <span class="opt">optional</span></label><input id="cfNotes" placeholder="e.g. Payout in USD only, cut-off 4pm" value="${esc(c.notes || '')}"></div>
      </div>`,
      `<button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="TRX.cfSave('${code || ''}')">${icon('check')}${code ? 'Save changes' : 'Add country'}</button>`);
    cfProviders(c.disabledProviders || []);
  }
  function cfProviders(disabled) {
    const code = ($('#cfCode').value || '').toUpperCase();
    $('#cfProviders').innerHTML = T.PROVIDERS.map((p) => {
      const allowed = /^[A-Z]{2}$/.test(code) && T.ruleAllows(p, code);
      return `<label class="checkrow ${allowed ? '' : 'disabled'}" title="${allowed ? '' : esc(p.name + ' covers ' + p.ruleText.toLowerCase())}">${provBadge(p.id, 'sm')}<span style="flex:1"><b>${p.name}</b><div class="cellsub">${allowed ? (p.types.length > 1 ? 'Send & receive' : 'Send only') : esc(p.ruleText)}</div></span><input type="checkbox" data-prov="${p.id}" ${allowed ? '' : 'disabled'} ${allowed && !disabled.includes(p.id) ? 'checked' : ''}></label>`;
    }).join('');
  }
  function cfCodeChanged() {
    const code = $('#cfCode').value.toUpperCase();
    $('#cfFlag').textContent = T.flagOf(code);
    const disabled = $$('#cfProviders input[data-prov]').filter((i) => !i.disabled && !i.checked).map((i) => i.dataset.prov);
    cfProviders(disabled);
  }
  function cfPreset(code) {
    const r = T.catalogCountry(code);
    if (!r) return;
    $('#cfName').value = r.name;
    if (!$('#cfCode').disabled) $('#cfCode').value = r.code;
    $('#cfDial').value = r.dial;
    $('#cfPayout').value = r.payout;
    cfCodeChanged();
  }
  function cfSave(original) {
    const data = {
      name: $('#cfName').value, code: ($('#cfCode').value || '').toUpperCase(), dial: $('#cfDial').value, payout: $('#cfPayout').value, active: $('#cfActive').checked, notes: $('#cfNotes').value,
      disabledProviders: $$('#cfProviders input[data-prov]').filter((i) => !i.disabled && !i.checked).map((i) => i.dataset.prov)
    };
    const errors = {};
    if (!data.name.trim()) errors.name = 'Name is required';
    if (!/^[A-Z]{2}$/.test(data.code)) errors.code = 'Use a 2-letter ISO code';
    if (Object.keys(errors).length) { showErrors(errors, $('#modalBody')); return; }
    try { Fin.upsertCountry(data, original || undefined); closeModal(); toast(original ? 'Country updated' : `${data.name} added`, 'ok'); render(); }
    catch (e) { showErrors({ code: e.message }, $('#modalBody')); }
  }

  /* ---------- providers ---------- */
  function providers() {
    const s = S();
    return `<div class="notice" style="margin-bottom:16px">${icon('alert')}<span>Fee schedules below are <b>illustrative samples</b>. Enter the fees and commission shares from your signed agreement with each provider. Changes apply to new transfers only — saved transfers keep the fee they were recorded with.</span></div>
      <div class="helper" style="margin:-6px 0 14px">${icon('info')}MoneyGram uses its vector mark. Al Ansari and BOB use their high-resolution app icon when it can be loaded, otherwise a sharp lettered badge. For the exact official logo, use <b>Logo</b> to upload it — an <b>SVG</b> or a PNG of at least 256 px stays sharp. Uploaded logos stay on this device.</div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(420px,1fr))">${T.PROVIDERS.map((p) => {
        const cfg = s.config[p.id];
        const recv = p.types.includes('receive');
        const sample = T.quoteFee(cfg, 'send', 50000, 'USD');
        const nSend = T.availableCountries(p.id, 'send', Fin.ctx()).length, nRecv = recv ? T.availableCountries(p.id, 'receive', Fin.ctx()).length : 0;
        return `<div class="card panel provcard ${cfg.enabled ? '' : 'off'}" style="--pc:${p.color}">
          <div class="provhead">${provBadge(p.id, 'lg')}<div style="flex:1"><b>${esc(p.full)}</b><small>${esc(p.ruleText)} · ${recv ? 'Send & receive' : 'Send only'}</small></div>
            <label class="btn sm ghost" title="Upload ${esc(p.name)} logo" style="cursor:pointer">${icon('edit')}Logo<input type="file" accept="image/*" hidden onchange="TRX.uploadLogo('${p.id}',this)"></label>${Prefs.get('provLogos', {})[p.id] ? `<button class="tinybtn" title="Remove uploaded logo" aria-label="Remove uploaded logo" onclick="TRX.clearLogo('${p.id}')">${icon('x')}</button>` : ''}
            <label class="switch" title="Enable provider"><input type="checkbox" id="pf-${p.id}-en" ${cfg.enabled ? 'checked' : ''} aria-label="Enabled"><span></span></label></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="badge outline">${nSend} send countries</span>${recv ? `<span class="badge outline">${nRecv} receive countries</span>` : ''}<span class="badge muted">${icon('zap')}API: not connected · manual</span></div>
          <div class="formgrid">
            <div class="field"><label>Fixed fee (USD)</label><div class="inputgroup"><span class="addon left">$</span><input id="pf-${p.id}-fu" inputmode="decimal" value="${M.toInput(cfg.fixed.USD, 'USD')}"></div></div>
            <div class="field"><label>Fixed fee (LBP)</label><div class="inputgroup"><input id="pf-${p.id}-fl" inputmode="numeric" value="${M.toInput(cfg.fixed.LBP, 'LBP')}"><span class="addon">LBP</span></div></div>
            <div class="field"><label>Variable fee</label><div class="inputgroup"><input id="pf-${p.id}-pc" inputmode="decimal" value="${M.bpToPercent(cfg.percentBp)}"><span class="addon">% of amount</span></div></div>
            <div class="field"><label>Store share of fee</label><div class="inputgroup"><input id="pf-${p.id}-sh" inputmode="decimal" value="${M.bpToPercent(cfg.shareBp)}"><span class="addon">%</span></div></div>
            ${recv ? `<div class="field"><label>Commission per payout (USD)</label><div class="inputgroup"><span class="addon left">$</span><input id="pf-${p.id}-ru" inputmode="decimal" value="${M.toInput(cfg.receive.USD, 'USD')}"></div></div>
            <div class="field"><label>Commission per payout (LBP)</label><div class="inputgroup"><input id="pf-${p.id}-rl" inputmode="numeric" value="${M.toInput(cfg.receive.LBP, 'LBP')}"><span class="addon">LBP</span></div></div>` : ''}
          </div>
          <div class="calcbox" style="margin-top:0"><div class="helper">Example: sending <b>$500.00</b> → customer fee <b>${fmt.usd(sample.feeMinor)}</b>, store earns <b class="sensitive">${fmt.usd(sample.commissionMinor)}</b>${recv ? ` · each payout earns <b class="sensitive">${fmt.usd(cfg.receive.USD)}</b>` : ''}</div></div>
          <div class="ferr" id="pf-${p.id}-err"></div>
          <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn ghost sm" onclick="TRX.resetProvider('${p.id}')">${icon('undo')}Sample defaults</button><button class="btn primary sm" onclick="TRX.saveProvider('${p.id}')">${icon('check')}Save ${p.name}</button></div>
        </div>`;
      }).join('')}</div>`;
  }
  function saveProvider(id) {
    const p = T.provider(id);
    const g = (k) => $(`#pf-${id}-${k}`);
    try {
      const cfg = {
        enabled: g('en').checked,
        fixed: { USD: M.parseMinor(g('fu').value || '0', 'USD'), LBP: M.parseMinor(g('fl').value || '0', 'LBP') },
        percentBp: M.parsePercentBp(g('pc').value || '0'),
        shareBp: M.parsePercentBp(g('sh').value || '0'),
        receive: p.types.includes('receive') ? { USD: M.parseMinor(g('ru').value || '0', 'USD'), LBP: M.parseMinor(g('rl').value || '0', 'LBP') } : { USD: 0, LBP: 0 }
      };
      Fin.updateProviderConfig(id, cfg);
      toast(`${p.name} settings saved`, 'ok');
      render();
    } catch (e) { $(`#pf-${id}-err`).textContent = e.message; toast(e.message, 'bad'); }
  }
  async function resetProvider(id) {
    const r = await confirmDialog({ title: 'Restore sample fees?', message: `Replace ${T.provider(id).name}'s fee schedule with the illustrative defaults.`, confirm: 'Restore' });
    if (!r.ok) return;
    Fin.updateProviderConfig(id, JSON.parse(JSON.stringify(T.DEFAULT_PROVIDER_CONFIG[id])));
    toast('Sample fees restored', 'ok');
    render();
  }

  /* ---------- monthly profits ---------- */
  function profits() {
    const s = S();
    const mk = ui.month, pk = T.shiftMonth(mk, -1);
    const cur = T.monthlyProfit(s.transfers, s.fxTrades, mk), prev = T.monthlyProfit(s.transfers, s.fxTrades, pk);
    const thisMonth = T.monthKey(new Date().toISOString());
    const months = [...Array(6)].map((_, i) => T.shiftMonth(mk, i - 5));
    const series = months.map((k) => T.monthlyProfit(s.transfers, s.fxTrades, k));
    const max = Math.max(...series.map((x) => x.total), 1);
    const volume = Object.values(cur.byProvider).reduce((a, b) => a + b.volumeUsdMinor, 0);
    const pairs = s.pairs;
    return `<div class="filterbar" style="justify-content:space-between">
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn icon" aria-label="Previous month" onclick="TRX.month(-1)">${icon('chevleft')}</button>
          <input type="month" class="input" style="width:auto" value="${mk}" max="${thisMonth}" onchange="TRX.setMonth(this.value)" aria-label="Month">
          <button class="btn icon" aria-label="Next month" ${mk >= thisMonth ? 'disabled' : ''} onclick="TRX.month(1)">${icon('chevright')}</button>
          ${mk !== thisMonth ? `<button class="btn ghost sm" onclick="TRX.setMonth('${thisMonth}')">This month</button>` : '<span class="badge accent">Month to date</span>'}
        </div>
        <div style="display:flex;gap:8px"><button class="btn" onclick="TRX.exportProfit()">${icon('download')}Export CSV</button><button class="btn" onclick="TRX.printProfit()">${icon('printer')}Print report</button></div>
      </div>
      <div class="grid kpis">
        <div class="card kpi"><div class="kpihead">Transfer commissions<span class="kicon">${icon('transfer')}</span></div><div class="value sensitive">${fmt.usd(cur.transferProfit)}</div>${trendChip(cur.transferProfit, prev.transferProfit)}</div>
        <div class="card kpi"><div class="kpihead">Exchange spread profit<span class="kicon ok">${icon('coins')}</span></div><div class="value sensitive">${fmt.usd(cur.fxProfit)}</div>${trendChip(cur.fxProfit, prev.fxProfit)}</div>
        <div class="card kpi" style="background:linear-gradient(135deg,var(--accent-soft),var(--surface))"><div class="kpihead">Total profit<span class="kicon purple">${icon('sparkles')}</span></div><div class="value sensitive">${fmt.usd(cur.total)}</div>${trendChip(cur.total, prev.total)}</div>
        <div class="card kpi"><div class="kpihead">Completed operations<span class="kicon warn">${icon('check')}</span></div><div class="value">${cur.transferCount + cur.fxCount}</div><div class="sub">${cur.transferCount} transfers · ${cur.fxCount} exchanges</div></div>
      </div>
      <div class="grid two" style="margin-bottom:16px">
        <div class="card panel"><div class="paneltitle"><h3>Profit trend</h3><small>6 months · USD equivalent · click a month</small></div>
          <div class="vchart">${series.map((x) => `<div class="vcol ${x.key === mk ? 'sel' : ''}" onclick="TRX.setMonth('${x.key}')" title="${fmt.month(x.key)}: ${fmt.usd(x.total)}"><span class="vval sensitive">${fmt.compact(x.total, 'USD')}</span><div class="vstack" style="height:${Math.max((x.total / max) * 180, 4)}px"><div class="vseg a" style="height:${x.total ? (x.transferProfit / x.total) * 100 : 0}%"></div><div class="vseg b" style="height:${x.total ? (x.fxProfit / x.total) * 100 : 0}%"></div></div><span class="vlabel">${fmt.monthShort(x.key)}</span></div>`).join('')}</div>
          <div class="legend"><span><i class="dot"></i>Transfer commissions</span><span><i class="dot b"></i>Exchange spread</span></div></div>
        <div class="card panel"><div class="paneltitle"><h3>Profit mix</h3><small>${fmt.month(mk)}</small></div>
          ${[...T.PROVIDERS.map((p) => [p.name, cur.byProvider[p.id].commissionUsdMinor, p.color]), ['Currency exchange', cur.fxProfit, '#14b8a6']].map(([l, v, col]) => `<div class="hbar" style="cursor:default"><span>${esc(l)}</span><div class="htrack"><span style="width:${cur.total ? (v / cur.total) * 100 : 0}%;background:${col}"></span></div><b class="sensitive">${fmt.usd(v)}</b></div>`).join('')}
          <div class="divider"></div>
          <div class="statline"><span class="muted">Transfer volume (completed)</span><b>${fmt.usd(volume)}</b></div>
          <div class="statline"><span class="muted">Average commission / transfer</span><b class="sensitive">${cur.transferCount ? fmt.usd(Math.round(cur.transferProfit / cur.transferCount)) : '—'}</b></div>
          <div class="statline"><span class="muted">Effective take rate</span><b class="sensitive">${fmt.pct(cur.transferProfit, volume)}</b></div>
        </div>
      </div>
      <div class="grid two">
        <div class="card panel"><div class="paneltitle"><h3>By provider</h3><small>Completed transfers · recognised on completion date</small></div>
          <div class="tablewrap"><table class="table"><thead><tr><th>Provider</th><th class="r">Send</th><th class="r">Receive</th><th class="r">Volume</th><th class="r">Commission</th><th class="r">Share</th></tr></thead><tbody>
          ${T.PROVIDERS.map((p) => { const b = cur.byProvider[p.id]; return `<tr><td><div style="display:flex;gap:8px;align-items:center">${provBadge(p.id, 'sm')}${p.name}</div></td><td class="r">${b.send}</td><td class="r">${p.types.includes('receive') ? b.receive : '—'}</td><td class="r">${fmt.usd(b.volumeUsdMinor)}</td><td class="r sensitive"><b>${fmt.usd(b.commissionUsdMinor)}</b></td><td class="r">${fmt.pct(b.commissionUsdMinor, cur.transferProfit)}</td></tr>`; }).join('')}
          <tr><td><b>Total</b></td><td class="r"><b>${Object.values(cur.byProvider).reduce((a, b) => a + b.send, 0)}</b></td><td class="r"><b>${Object.values(cur.byProvider).reduce((a, b) => a + b.receive, 0)}</b></td><td class="r"><b>${fmt.usd(volume)}</b></td><td class="r sensitive"><b>${fmt.usd(cur.transferProfit)}</b></td><td class="r">100%</td></tr>
          </tbody></table></div></div>
        <div class="card panel"><div class="paneltitle"><h3>By exchange pair</h3><small>Completed exchanges · spread vs reference rate</small></div>
          <div class="tablewrap"><table class="table"><thead><tr><th>Pair</th><th class="r">Trades</th><th class="r">Volume in</th><th class="r">Profit (USD)</th></tr></thead><tbody>
          ${pairs.map((p) => { const b = cur.byPair[p.id] || { count: 0, inMinor: 0, profitUsdMinor: 0 }; return `<tr><td><span class="flag">${M.CURRENCIES[p.from].flag}</span> ${p.from} → ${p.to}</td><td class="r">${b.count}</td><td class="r">${fmt.money(b.inMinor, p.from)}</td><td class="r sensitive"><b>${fmt.usd(b.profitUsdMinor)}</b></td></tr>`; }).join('')}
          <tr><td><b>Total</b></td><td class="r"><b>${cur.fxCount}</b></td><td class="r"></td><td class="r sensitive"><b>${fmt.usd(cur.fxProfit)}</b></td></tr>
          </tbody></table></div></div>
      </div>
      <div class="helper" style="margin-top:14px">Profits are valued in USD using the reference rate snapshot saved with each operation. Cancelled, failed, refunded and reversed operations are excluded. Prototype figures from local data — reconcile against provider statements before relying on them.</div>`;
  }
  function month(d) { ui.month = T.shiftMonth(ui.month, d); render(); }
  function setMonth(k) { if (/^\d{4}-\d{2}$/.test(k)) { ui.month = k; render(); } }
  function exportProfit() {
    const s = S(), r = T.monthlyProfit(s.transfers, s.fxTrades, ui.month);
    const rows = [[Brand.name() + ' monthly profit report', fmt.month(ui.month)], [], ['Section', 'Item', 'Count', 'Volume USD eq', 'Profit USD']];
    T.PROVIDERS.forEach((p) => { const b = r.byProvider[p.id]; rows.push(['Transfers', p.full, b.count, M.toInput(b.volumeUsdMinor, 'USD'), M.toInput(b.commissionUsdMinor, 'USD')]); });
    s.pairs.forEach((p) => { const b = r.byPair[p.id] || { count: 0, volumeUsdMinor: 0, profitUsdMinor: 0 }; rows.push(['Exchange', p.from + ' to ' + p.to, b.count, M.toInput(b.volumeUsdMinor || 0, 'USD'), M.toInput(b.profitUsdMinor, 'USD')]); });
    rows.push([], ['Total', '', r.transferCount + r.fxCount, '', M.toInput(r.total, 'USD')]);
    downloadCsv(`techstore-profit-${ui.month}.csv`, rows);
    toast('Profit report exported', 'ok');
  }
  function printProfit() {
    const s = S(), r = T.monthlyProfit(s.transfers, s.fxTrades, ui.month);
    openModal('Monthly profit report', `<div class="receipt" style="max-width:520px">${Brand.receiptHead()}<div class="c">Profit report · ${fmt.month(ui.month)}</div><hr>
      ${T.PROVIDERS.map((p) => `<div class="rl"><span>${esc(p.full)} (${r.byProvider[p.id].count})</span><span>${fmt.usd(r.byProvider[p.id].commissionUsdMinor)}</span></div>`).join('')}
      <div class="rl tot"><span>Transfer commissions</span><span>${fmt.usd(r.transferProfit)}</span></div><hr>
      ${s.pairs.map((p) => { const b = r.byPair[p.id] || { count: 0, profitUsdMinor: 0 }; return `<div class="rl"><span>${p.from} → ${p.to} (${b.count})</span><span>${fmt.usd(b.profitUsdMinor)}</span></div>`; }).join('')}
      <div class="rl tot"><span>Exchange spread</span><span>${fmt.usd(r.fxProfit)}</span></div><hr>
      <div class="rl tot"><span>TOTAL PROFIT</span><span>${fmt.usd(r.total)}</span></div>
      <div class="c" style="margin-top:10px">USD equivalent at saved reference rates. Prototype data.</div></div>`,
      `<button class="btn" onclick="closeModal()">Close</button><button class="btn primary" onclick="window.print()">${icon('printer')}Print</button>`, { printable: true });
  }

  return {
    page, open, act, saveRef, newTransfer, ntSet, ntCalc, ntManual, ntAutoToggle, ntFillPerson, ntSave, repeat, receipt, exportCsv,
    setF, clearF, quickStatus, more, cSearch, cFilter, filterCountry, toggleCountry, quickAdd, deleteCountry, countryModal, cfPreset, cfCodeChanged, cfSave,
    saveProvider, resetProvider, month, setMonth, exportProfit, printProfit,
    statusPill, provBadge, typeTag, countryTag, party, uploadLogo, clearLogo, logoNext, logoLoaded
  };
})();
