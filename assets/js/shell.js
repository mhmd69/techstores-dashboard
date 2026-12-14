/* App shell: routing, navigation, command palette, shortcuts, notifications, theme. Loaded last. */
const Route = { page: 'overview', tab: '' };

const NAV = [
  ['Workspace', [['overview', 'grid', 'Overview'], ['customers', 'users', 'Customers'], ['pos', 'cart', 'Point of Sale'], ['sales', 'trending', 'Sales history'], ['payments', 'receipt', 'Payments & receipts']]],
  ['Store management', [['products', 'box', 'Products & inventory'], ['repairs', 'wrench', 'Repairs'], ['purchases', 'truck', 'Suppliers & purchases'], ['sim', 'phone', 'SIM cards & recharge'], ['subscriptions', 'repeat', 'Subscriptions']]],
  ['Financial services', [['transfers', 'transfer', 'Money transfers'], ['exchange', 'coins', 'Currency exchange'], ['bills', 'file', 'Bill payments']]],
  ['Online business', [['orders', 'bag', 'Online orders'], ['website', 'globe', 'Website manager']]],
  ['Management', [['finance', 'wallet', 'Finance & accounts'], ['reports', 'chart', 'Reports'], ['settings', 'settings', 'Settings']]]
];
const PAGE_NAMES = Object.fromEntries(NAV.flatMap(([, items]) => items.map(([id, , label]) => [id, label])));
const TAB_NAMES = {
  transfers: { overview: 'Overview', transactions: 'Transactions', countries: 'Countries', providers: 'Providers', profits: 'Monthly profits' },
  products: { catalog: 'Catalog', devices: 'Phones by IMEI', warranty: 'Warranty' },
  purchases: { suppliers: 'Suppliers', purchases: 'Purchases', claims: 'Defects & exchanges' },
  exchange: { desk: 'Exchange desk', rates: 'Rates', history: 'History', cash: 'Cash drawer' }
};

pages.transfers = () => TRX.page();
pages.exchange = () => FXU.page();

/* ---------- settings: extra cards ---------- */
const legacySettings = pages.settings;
pages.settings = () => {
  const theme = document.documentElement.dataset.theme || 'light';
  const extra = `<div class="grid two" style="margin-top:16px">
    ${card('Appearance & privacy', `<div class="statline"><span>Theme</span><div class="seg"><button class="${theme === 'light' ? 'active' : ''}" onclick="Shell.setTheme('light')">${icon('sun')}Light</button><button class="${theme === 'dark' ? 'active' : ''}" onclick="Shell.setTheme('dark')">${icon('moon')}Dark</button></div></div>
      <div class="statline"><span>Compact sidebar</span><label class="switch"><input type="checkbox" ${document.body.classList.contains('sb-collapsed') ? 'checked' : ''} onchange="Shell.toggleSidebar()"><span></span></label></div>
      <div class="statline"><span>Privacy mode <span class="helper">— blur profits and commissions on customer-facing screens</span></span><label class="switch"><input type="checkbox" ${document.body.classList.contains('privacy') ? 'checked' : ''} onchange="Shell.togglePrivacy()"><span></span></label></div>
      <div class="statline"><span>Keyboard shortcuts</span><button class="btn sm" onclick="Shell.shortcuts()">${icon('keyboard')}View</button></div>`)}
    ${card('Financial services providers', TSTransfers.PROVIDERS.map((p) => `<div class="statline"><span style="display:flex;gap:8px;align-items:center">${TRX.provBadge(p.id, 'sm')}${esc(p.full)} <span class="muted">· ${p.coverage}</span></span>${status(Fin.state.config[p.id].enabled ? 'Manual mode' : 'Disabled')}</div>`).join('') + `<button class="btn sm" style="margin-top:10px" onclick="go('transfers','providers')">${icon('settings')}Fees &amp; coverage</button>`)}
    ${card('Workspace data', `<div class="notice" style="margin-bottom:12px">${icon('alert')}<span>Data is stored only in this browser. Export a backup before clearing browser data.</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="Shell.backup()">${icon('download')}Export backup (JSON)</button><button class="btn" onclick="Shell.clearSamples()">${icon('sparkles')}Remove sample transactions</button><button class="btn danger" onclick="Shell.resetAll()">${icon('refresh')}Reset demo data</button></div>`)}
    ${card('Activity log', (Fin.state.audit.slice(0, 8).map((a) => `<div class="statline"><span>${esc(a.action)}</span><span class="muted" style="font-size:11px;white-space:nowrap">${fmt.rel(a.at)}</span></div>`).join('') || '<div class="empty">No activity yet</div>'))}
  </div>`;
  // The legacy "Store configuration" card only showed a toast; replace it with the real, saved preferences.
  const mine = card('Make it yours', `<div class="formgrid">
        <div class="field full"><label for="setOwner">Your name</label><input id="setOwner" value="${esc(Prefs.get('ownerName', 'Mhamad'))}" maxlength="30" onchange="Shell.setPref('ownerName',this.value)"><div class="helper">Used in the Overview greeting</div></div></div>
      <div class="statline"><span>Language</span><div class="seg" translate="no"><button class="${I18N.isAr() ? '' : 'active'}" onclick="I18N.set('en')">English</button><button class="${I18N.isAr() ? 'active' : ''}" onclick="I18N.set('ar')">العربية</button></div></div>
      <div class="statline"><span>Style</span><div class="seg"><button class="${Prefs.get('style', 'fresh') === 'fresh' ? 'active' : ''}" onclick="Shell.setStyle('fresh')">Fresh</button><button class="${Prefs.get('style', 'fresh') === 'classic' ? 'active' : ''}" onclick="Shell.setStyle('classic')">Classic</button></div></div>
      <div class="statline"><span>Text size</span><div class="seg"><button class="${Prefs.get('textsize', 'normal') === 'normal' ? 'active' : ''}" onclick="Shell.setTextSize('normal')">Normal</button><button class="${Prefs.get('textsize', 'normal') === 'large' ? 'active' : ''}" onclick="Shell.setTextSize('large')">Large</button></div></div>
      <div class="statline"><span>Accent colour</span><div class="swatches">${ACCENTS.map(([id, label, c]) => `<button class="swatch ${Prefs.get('accent', 'indigo') === id ? 'on' : ''}" style="--sw:${c}" title="${label}" aria-label="${label}" onclick="Shell.setAccent('${id}')"></button>`).join('')}</div></div>
      <div class="statline"><span>Density</span><div class="seg"><button class="${Prefs.get('density', 'comfy') === 'comfy' ? 'active' : ''}" onclick="Shell.setDensity('comfy')">Comfortable</button><button class="${Prefs.get('density', 'comfy') === 'compact' ? 'active' : ''}" onclick="Shell.setDensity('compact')">Compact</button></div></div>
      <div class="statline"><span>Corners</span><div class="seg"><button class="${Prefs.get('radius', 'round') === 'round' ? 'active' : ''}" onclick="Shell.setRadius('round')">Rounded</button><button class="${Prefs.get('radius', 'round') === 'sharp' ? 'active' : ''}" onclick="Shell.setRadius('sharp')">Sharp</button></div></div>
      <div class="statline"><span>Company logos from the web <span class="helper">— transfer providers</span></span><label class="switch"><input type="checkbox" ${Prefs.get('webLogos', true) ? 'checked' : ''} onchange="Shell.setPref('webLogos',this.checked)"><span></span></label></div>`);
  const lg = Brand.logo();
  const profile = `<div class="card panel storeprofile" id="storeProfile"><div class="paneltitle"><h3>${icon('store')}Store profile</h3><span class="helper">Shown in the menu, on receipts and on box stickers</span></div>
    <div class="spgrid">
      <div class="splogo">
        <div class="logobox ${lg ? 'has' : ''}" id="logoBox">${lg ? `<img src="${lg}" alt="Store logo">` : `<span class="logoph">${esc(TSBrand.initials(Brand.name()))}</span>`}</div>
        <input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" hidden onchange="Shell.pickLogo(this)">
        <div class="logobtns"><button class="btn sm primary" id="logoUpload" onclick="$('#logoFile').click()">${icon('upload')}${lg ? 'Change logo' : 'Upload logo'}</button>${lg ? `<button class="btn sm ghost" id="logoRemove" onclick="Shell.removeLogo()">${icon('trash')}Remove</button>` : ''}</div>
        <div class="helper" style="text-align:center">PNG or JPG, square works best. Max 5 MB.</div>
      </div>
      <div class="spfields">
        <div class="field"><label for="setStore">Store name</label><input id="setStore" value="${esc(Brand.name())}" maxlength="${TSBrand.NAME_MAX}" autocomplete="organization" oninput="Shell.profilePreview()"><div class="ferr" data-err="setStore"></div></div>
        <div class="formgrid" style="margin-top:12px">
          <div class="field"><label for="setPhone">Store phone <span class="muted">(optional)</span></label><input id="setPhone" type="tel" dir="ltr" inputmode="tel" maxlength="24" value="${esc(Brand.phone())}" placeholder="03 123 456" oninput="Shell.profilePreview()"></div>
          <div class="field"><label for="setAddress">Address <span class="muted">(optional)</span></label><input id="setAddress" maxlength="60" value="${esc(Brand.address())}" placeholder="Hamra street, Beirut" oninput="Shell.profilePreview()"></div>
        </div>
        <div class="spprev"><div><small>Menu</small><div class="spside" id="spSide">${Brand.mark()}<b>${esc(Brand.name())}</b></div></div><div><small>Receipt</small><div class="receipt sprec" id="spRec">${Brand.receiptHead()}</div></div></div>
        <div class="spactions"><button class="btn primary" id="saveProfile" onclick="Shell.saveProfile()">${icon('check')}Save store profile</button></div>
      </div>
    </div></div>`;
  let base = legacySettings();
  const i = base.indexOf('Store configuration'), j = base.indexOf('Integrations');
  if (i > 0 && j > i) { const from = base.lastIndexOf('<div class="card', i), to = base.lastIndexOf('<div class="card', j); if (from >= 0 && to > from) base = base.slice(0, from) + mine + base.slice(to); }
  // store profile first, full width
  const g = base.indexOf('<div class="grid two">');
  if (g >= 0) base = base.slice(0, g) + profile + base.slice(g); else base = profile + base;
  return base + extra;
};

/* ---------- navigation ---------- */
const NAV_COLORS = { overview: '#6366f1', customers: '#0891b2', pos: '#0ea5e9', sales: '#2563eb', payments: '#64748b', products: '#7c3aed', repairs: '#f59e0b', purchases: '#9333ea',
  sim: '#ec4899', subscriptions: '#14b8a6', transfers: '#10b981', exchange: '#8b5cf6', bills: '#475569', orders: '#f97316', website: '#06b6d4', finance: '#16a34a', reports: '#0284c7', settings: '#64748b' };
function buildNav() {
  $('#nav').innerHTML = NAV.map(([label, items]) => `<div class="navlabel">${label.toUpperCase()}</div>` + items.map(([id, ic, name]) => `<button data-page="${id}" title="${esc(name)}"><span class="nico" style="--nc:${NAV_COLORS[id] || '#6366f1'}">${icon(ic)}</span><span class="navtext">${name}</span><span class="navbadge hide" data-badge="${id}"></span></button>`).join('')).join('');
  // phone: bottom bar with the 4 most used places + the full menu
  const bn = $('#bottomnav');
  if (bn) bn.innerHTML = [['overview', 'grid', 'Home'], ['pos', 'cart', 'Sell'], ['__new', 'plus', 'New'], ['customers', 'users', 'Customers'], ['__menu', 'menu', 'Menu']]
    .map(([id, ic, l]) => `<button data-bn="${id}" class="${id === '__new' ? 'primary' : ''}" onclick="Shell.bottom('${id}', event)">${icon(ic)}<span>${l}</span></button>`).join('');
}
function updateBadges() {
  const open = Fin.state.transfers.filter((t) => TSTransfers.OPEN_STATUSES.includes(t.status)).length;
  const lowStock = products.filter((p) => p.stock < 5).length;
  const set = (id, n) => { const b = document.querySelector(`[data-badge="${id}"]`); if (b) { b.textContent = n; b.classList.toggle('hide', !n); } };
  set('transfers', open);
  set('products', lowStock);
  const repAlert = Inv.state.repairs.filter((x) => x.status === 'ready' || TSInv.repairOverdue(x)).length;
  const openClaims = Inv.state.claims.filter((c) => c.status === 'open').length;
  set('repairs', Inv.state.repairs.filter((x) => ['received', 'repairing', 'ready'].includes(x.status)).length);
  set('purchases', openClaims);
  const pendBills = Svc.state.bills.filter((b) => b.status === 'pending').length;
  const subsSoon = Svc.state.subs.filter((x) => x.status === 'active' && x.unit === 'months' && TSSvc.expiryStatus(x.endDate).state === 'expiring' && !SVC.renewedSub(x)).length;
  const linesSoon = Svc.state.sims.filter((r) => r.status !== 'cancelled' && r.kind === 'validity' && TSSvc.expiryStatus(r.validUntil, undefined, 5).state === 'expiring' && !SVC.renewedLater(r)).length;
  set('bills', pendBills); set('subscriptions', subsSoon); set('sim', linesSoon);
  const total = open + lowStock + (pending.length ? 1 : 0) + repAlert + openClaims + pendBills + subsSoon + linesSoon;
  const nb = $('#notifCount');
  nb.textContent = total; nb.classList.toggle('hide', !total);
}

function parseHash() {
  const [p, t] = (location.hash || '').replace(/^#\/?/, '').split('/');
  Route.page = pages[p] ? p : 'overview';
  Route.tab = t || '';
}
function go(p, tab) {
  const target = '#/' + p + (tab ? '/' + tab : '');
  if (location.hash === target) render();
  else location.hash = target;
  $('#sidebar').classList.remove('open');
}
function render() {
  page = Route.page; // keep legacy global in sync
  $$('#nav button[data-page]').forEach((b) => { const on = b.dataset.page === Route.page; b.classList.toggle('active', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  $$('#bottomnav button[data-bn]').forEach((b) => b.classList.toggle('active', b.dataset.bn === Route.page));
  const tabName = TAB_NAMES[Route.page] && Route.tab ? TAB_NAMES[Route.page][Route.tab] : '';
  $('#crumb').innerHTML = `<b>${esc(PAGE_NAMES[Route.page])}</b>${tabName ? `<span style="color:var(--faint)">/</span><span>${esc(tabName)}</span>` : ''}`;
  document.title = `${PAGE_NAMES[Route.page]}${tabName ? ' · ' + tabName : ''} — ${Brand.name()}`;
  const y = window.scrollY;
  const el = $('#content');
  el.innerHTML = pages[Route.page]();
  if (Route.page === 'pos') renderCart();
  if (Route.page === 'exchange' && (!Route.tab || Route.tab === 'desk')) FXU.refreshResult();
  if (render.keepScroll) window.scrollTo(0, y);
  updateBadges();
}
window.addEventListener('hashchange', () => { parseHash(); render.keepScroll = false; render(); window.scrollTo(0, 0); });

/* ---------- command palette ---------- */
const Palette = (() => {
  let items = [], sel = 0;
  function commands() {
    const nav = NAV.flatMap(([g, list]) => list.map(([id, ic, name]) => ({ group: 'Go to', icon: ic, label: name, run: () => go(id) })));
    const subs = [
      ['transfers', 'transactions', 'receipt', 'Transfers · Transactions'], ['transfers', 'countries', 'globe', 'Transfers · Countries'],
      ['transfers', 'providers', 'shield', 'Transfers · Providers & fees'], ['transfers', 'profits', 'chart', 'Monthly profits'],
      ['exchange', 'rates', 'percent', 'Exchange · Rates'], ['exchange', 'history', 'history', 'Exchange · History'], ['exchange', 'cash', 'wallet', 'Cash drawer'],
      ['products', 'devices', 'phone', 'Phones by IMEI'], ['products', 'warranty', 'shield', 'Warranty tracker'], ['purchases', 'claims', 'alert', 'Supplier defects & exchanges']
    ].map(([p, t, ic, l]) => ({ group: 'Go to', icon: ic, label: l, run: () => go(p, t) }));
    const actions = [
      { icon: 'send', label: 'New transfer (send)', hint: 'T', run: () => TRX.newTransfer() },
      { icon: 'receive', label: 'Receive a transfer', run: () => TRX.newTransfer({ type: 'receive' }) },
      ...TSTransfers.PROVIDERS.map((p) => ({ icon: 'send', label: `Send with ${p.name}`, run: () => TRX.newTransfer({ providerId: p.id }) })),
      { icon: 'coins', label: 'New currency exchange', hint: 'X', run: () => go('exchange', 'desk') },
      ...Fin.state.pairs.map((p) => ({ icon: 'coins', label: `Exchange ${p.from} → ${p.to}`, run: () => { go('exchange', 'desk'); setTimeout(() => FXU.pick(p.id), 30); } })),
      { icon: 'plus', label: 'Add country', run: () => { go('transfers', 'countries'); setTimeout(() => TRX.countryModal(), 30); } },
      { icon: 'tv', label: 'Open rate board', run: () => FXU.board() },
      { icon: 'copy', label: 'Copy exchange rates', run: () => FXU.copyRates() },
      { icon: 'cart', label: 'New sale', run: () => go('pos') },
      { icon: 'box', label: 'Add product (with supplier purchase)', run: () => DEV.generalProduct() },
      { icon: 'phone', label: 'Add phone (IMEI)', run: () => DEV.addPhone() },
      { icon: 'tag', label: 'Sell phone', run: () => DEV.sell() },
      { icon: 'wrench', label: 'New repair', hint: 'R', run: () => REP.form() },
      { icon: 'users', label: 'Add customer', run: () => PPL.personForm('customer') },
      { icon: 'refresh', label: 'Recharge a line (1 month … 1 year)', run: () => SVC.simForm('validity') },
      { icon: 'dollar', label: 'Send $ credit to a number', run: () => SVC.simForm('credit') },
      { icon: 'repeat', label: 'New subscription', run: () => SVC.subForm() },
      { icon: 'file', label: 'New bill payment', run: () => SVC.billForm() },
      { icon: 'truck', label: 'Buy stock from a supplier', run: () => DEV.generalProduct() },
      { icon: 'printer', label: 'Print a phone description', run: () => go('products', 'devices') },
      { icon: 'truck', label: 'Add supplier', run: () => PPL.personForm('supplier') },
      { icon: 'download', label: 'Export phones CSV', run: () => DEV.exportCsv() },
      { icon: 'download', label: 'Export transfers CSV', run: () => TRX.exportCsv() },
      { icon: 'download', label: 'Export monthly profit report', run: () => TRX.exportProfit() }
    ].map((a) => ({ group: 'Actions', ...a }));
    const prefs = [
      { icon: 'moon', label: 'Toggle dark mode', run: () => Shell.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark') },
      { icon: 'eyeoff', label: 'Toggle privacy mode', run: () => Shell.togglePrivacy() },
      { icon: 'dchevleft', label: 'Toggle compact sidebar', hint: '[', run: () => Shell.toggleSidebar() },
      { icon: 'keyboard', label: 'Keyboard shortcuts', hint: '?', run: () => Shell.shortcuts() }
    ].map((a) => ({ group: 'Preferences', ...a }));
    return [...actions, ...nav, ...subs, ...prefs];
  }
  function dataResults(q) {
    if (q.length < 2) return [];
    const out = [];
    Fin.state.transfers.filter((t) => (t.id + ' ' + t.sender.name + ' ' + t.beneficiary.name + ' ' + t.providerRef + ' ' + t.sender.phone).toLowerCase().includes(q)).slice(0, 5)
      .forEach((t) => out.push({ group: 'Transfers', icon: t.type === 'send' ? 'send' : 'receive', label: `${t.id} · ${TRX.party(t)}`, hint: fmt.money(t.amountMinor, t.currency), run: () => TRX.open(t.id) }));
    products.filter((p) => (p.name + ' ' + p.sku).toLowerCase().includes(q)).slice(0, 4)
      .forEach((p) => out.push({ group: 'Products', icon: 'box', label: p.name, hint: p.sku, run: () => { go('products'); setTimeout(() => { $('#productSearch').value = p.name; filterProducts(); }, 30); } }));
    const qi = TSInv.cleanImei(q), qp = TSInv.normPhone(q);
    Inv.state.units.filter((u) => (/^\d{4,}$/.test(qi) && (u.imei1.includes(qi) || (u.imei2 || '').includes(qi))) || (u.id + ' ' + u.name + ' ' + u.color).toLowerCase().includes(q)).slice(0, 5)
      .forEach((u) => out.push({ group: 'Phones', icon: 'phone', label: `${u.name} · ${u.storageGb}GB ${u.color}`, hint: TSInv.UNIT_STATUS[u.status].label + ' · ' + u.imei1, run: () => DEV.open(u.id) }));
    Inv.state.customers.filter((c) => c.name.toLowerCase().includes(q) || (qp.length >= 3 && TSInv.normPhone(c.phone).includes(qp))).slice(0, 4)
      .forEach((c) => out.push({ group: 'Customers', icon: 'users', label: c.name, hint: c.phone, run: () => PPL.customer(c.id) }));
    Inv.state.suppliers.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3)
      .forEach((c) => out.push({ group: 'Suppliers', icon: 'truck', label: c.name, hint: c.phone, run: () => PPL.supplier(c.id) }));
    Inv.state.repairs.filter((x) => (x.id + ' ' + x.productName + ' ' + x.customerName + ' ' + x.issue).toLowerCase().includes(q)).slice(0, 4)
      .forEach((x) => out.push({ group: 'Repairs', icon: 'wrench', label: `${x.id} · ${x.productName}`, hint: TSInv.REPAIR_STATUS[x.status].label, run: () => REP.open(x.id) }));
    Fin.state.countries.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3)
      .forEach((c) => out.push({ group: 'Countries', icon: 'globe', label: TSTransfers.flagOf(c.code) + ' ' + c.name, run: () => { go('transfers', 'countries'); setTimeout(() => TRX.countryModal(c.code), 30); } }));
    return out;
  }
  function paint() {
    const q = $('#palInput').value.trim().toLowerCase();
    // Rank: label starts with query > a word starts with it > contains it > group match.
    const score = (c) => { const l = c.label.toLowerCase(); return l.startsWith(q) ? 0 : (' ' + l).includes(' ' + q) ? 1 : l.includes(q) ? 2 : 3; };
    const base = commands().filter((c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q))
      .map((c, i) => ({ c, i, s: q ? score(c) : 0 })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.c);
    items = [...dataResults(q), ...base].slice(0, 40);
    sel = Math.min(sel, Math.max(items.length - 1, 0));
    let g = '';
    $('#palList').innerHTML = items.length ? items.map((it, i) => {
      const head = it.group !== g ? `<div class="palgroup">${esc(it.group)}</div>` : '';
      g = it.group;
      return head + `<button class="palitem ${i === sel ? 'sel' : ''}" data-i="${i}" onmousemove="Palette.hover(${i})" onclick="Palette.run(${i})">${icon(it.icon)}<span>${esc(it.label)}</span>${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</button>`;
    }).join('') : `<div class="empty">${icon('search')}<b>No results</b>Try another word.</div>`;
    const s = $('#palList .sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
  }
  function open() { $('#palette').classList.add('open'); $('#palInput').value = ''; sel = 0; paint(); setTimeout(() => $('#palInput').focus(), 10); }
  function close() { $('#palette').classList.remove('open'); }
  function run(i) { const it = items[i]; close(); if (it) setTimeout(it.run, 10); }
  function key(e) {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); paint(); e.preventDefault(); }
    else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
    else if (e.key === 'Escape') close();
  }
  return { open, close, paint, run, key, hover: (i) => { if (sel !== i) { sel = i; $$('#palList .palitem').forEach((b) => b.classList.toggle('sel', +b.dataset.i === i)); } }, isOpen: () => $('#palette').classList.contains('open') };
})();

/* ---------- shell actions ---------- */
const ACCENTS = [['indigo', 'Indigo', '#4f46e5'], ['blue', 'Ocean blue', '#2563eb'], ['teal', 'Teal', '#0d9488'], ['green', 'Emerald', '#059669'], ['orange', 'Sunset', '#ea580c'], ['rose', 'Rose', '#e11d48'], ['violet', 'Violet', '#7c3aed'], ['slate', 'Graphite', '#334155']];
const Shell = {
  bottom(id, ev) {
    if (id === '__menu') { ev.stopPropagation(); $('#sidebar').classList.toggle('open'); return; }
    if (id === '__new') { toggleMenu('newMenu', ev); return; }
    go(id);
  },
  setStyle(v) { Prefs.set('style', v); Shell.applyLook(); render.keepScroll = true; render(); },
  setTextSize(v) { Prefs.set('textsize', v); Shell.applyLook(); render.keepScroll = true; render(); },
  setPref(k, v) {
    Prefs.set(k, typeof v === 'string' ? v.trim() : v);
    Shell.applyLook();
    toast('Saved', 'ok', { duration: 1200 });
    render.keepScroll = true; render();
  },
  profilePreview() {
    const n = TSBrand.cleanName($('#setStore').value) || 'TechStore';
    const ph = $('#setPhone').value.trim(), ad = $('#setAddress').value.trim(), lg = Brand.logo();
    $('#spSide').innerHTML = (lg ? `<span class="brandmark haslogo"><img src="${lg}" alt=""></span>` : `<span class="brandmark">${esc(TSBrand.initials(n))}</span>`) + `<b>${esc(n)}</b>`;
    const line = [ph, ad].filter(Boolean).join(' · ');
    $('#spRec').innerHTML = `<div class="rhead">${lg ? `<img class="rlogo" src="${lg}" alt="">` : ''}<h3>${esc(n.toUpperCase())}</h3>${line ? `<div class="c rcontact">${esc(line)}</div>` : ''}</div>`;
    if (!lg) $('#logoBox').innerHTML = `<span class="logoph">${esc(TSBrand.initials(n))}</span>`;
  },
  saveProfile() {
    const n = TSBrand.cleanName($('#setStore').value);
    if (!n) { showErrors({ setStore: 'Enter the store name' }, $('#storeProfile')); $('#setStore').focus(); return; }
    Prefs.set('storeName', n);
    Prefs.set('storePhone', $('#setPhone').value.trim().slice(0, 24));
    Prefs.set('storeAddress', $('#setAddress').value.trim().slice(0, 60));
    Shell.applyLook();
    toast('Store profile saved', 'ok');
    render.keepScroll = true; render();
  },
  async pickLogo(input) {
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    try {
      const data = await Brand.readLogo(f);
      Prefs.set('storeLogo', data);
      let stored = ''; try { stored = JSON.parse(localStorage.getItem('techstore_ui_prefs') || '{}').storeLogo; } catch (e) { /* ignore */ }
      if (stored !== data) { Prefs.set('storeLogo', ''); throw new Error('Not enough browser storage to save the logo. Try a smaller image.'); }
      Shell.applyLook();
      toast('Logo saved', 'ok');
      render.keepScroll = true; render();
    } catch (e) { toast(e.message || 'This image could not be used', 'bad'); }
  },
  async removeLogo() {
    const r = await confirmDialog({ title: 'Remove the logo?', message: 'The sidebar, receipts and stickers go back to the store initials.', confirm: 'Remove logo', tone: 'danger' });
    if (!r.ok) return;
    Prefs.set('storeLogo', '');
    Shell.applyLook(); toast('Logo removed', 'ok');
    render.keepScroll = true; render();
  },
  setAccent(id) { Prefs.set('accent', id); Shell.applyLook(); render.keepScroll = true; render(); },
  setDensity(d) { Prefs.set('density', d); Shell.applyLook(); render.keepScroll = true; render(); },
  setRadius(r) { Prefs.set('radius', r); Shell.applyLook(); render.keepScroll = true; render(); },
  applyLook() {
    const h = document.documentElement;
    h.dataset.accent = Prefs.get('accent', 'indigo');
    h.dataset.density = Prefs.get('density', 'comfy');
    h.dataset.radius = Prefs.get('radius', 'round');
    h.dataset.style = Prefs.get('style', 'fresh');
    h.dataset.textsize = Prefs.get('textsize', 'normal');
    Brand.apply();
  },
  setTheme(t) {
    document.documentElement.dataset.theme = t;
    Prefs.set('theme', t);
    $('#themeBtn').innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
    $('meta[name=theme-color]').content = t === 'dark' ? '#090d18' : '#0b1020';
    if (Route.page === 'settings') render();
  },
  toggleSidebar() {
    const on = document.body.classList.toggle('sb-collapsed');
    Prefs.set('sidebar', on);
  },
  togglePrivacy() {
    const on = document.body.classList.toggle('privacy');
    Prefs.set('privacy', on);
    $('#privacyBtn').classList.toggle('on', on);
    $('#privacyBtn').innerHTML = icon(on ? 'eyeoff' : 'eye');
    toast(on ? 'Privacy mode on — profits are blurred (hover to reveal)' : 'Privacy mode off', 'info');
    if (Route.page === 'settings') render();
  },
  notifications(ev) {
    const s = Fin.state, T = TSTransfers;
    const open = s.transfers.filter((t) => T.OPEN_STATUSES.includes(t.status));
    const exc = open.filter((t) => ['on_hold', 'failed'].includes(t.status));
    const low = products.filter((p) => p.stock < 5);
    const rows = [];
    if (exc.length) rows.push(`<button onclick="go('transfers','transactions');TRX.quickStatus('${exc[0].status}')"><span class="kicon bad">${icon('alert')}</span><div class="notifitem"><div><b>${exc.length} transfer exception${exc.length > 1 ? 's' : ''}</b><small>On hold or failed — needs follow-up</small></div></div></button>`);
    if (open.length) rows.push(`<button onclick="go('transfers','transactions');TRX.quickStatus('open')"><span class="kicon warn">${icon('transfer')}</span><div class="notifitem"><div><b>${open.length} open transfer${open.length > 1 ? 's' : ''}</b><small>Pending submission or confirmation</small></div></div></button>`);
    const ready = Inv.state.repairs.filter((x) => x.status === 'ready');
    const overdue = Inv.state.repairs.filter((x) => TSInv.repairOverdue(x));
    const claims = Inv.state.claims.filter((c) => c.status === 'open');
    const expiring = Inv.state.units.filter((u) => u.sale && u.status === 'sold' && TSInv.warrantyStatus(u.sale.warrantyUntil).state === 'expiring');
    if (overdue.length) rows.push(`<button onclick="REP.setF('f','overdue')"><span class="kicon bad">${icon('clock')}</span><div class="notifitem"><div><b>${overdue.length} repair${overdue.length > 1 ? 's' : ''} overdue</b><small>${esc(overdue.slice(0, 2).map((x) => x.productName).join(', '))}</small></div></div></button>`);
    if (ready.length) rows.push(`<button onclick="REP.setF('f','ready')"><span class="kicon ok">${icon('wrench')}</span><div class="notifitem"><div><b>${ready.length} repair${ready.length > 1 ? 's' : ''} ready for pickup</b><small>Notify the customers</small></div></div></button>`);
    if (claims.length) rows.push(`<button onclick="go('purchases','claims')"><span class="kicon warn">${icon('truck')}</span><div class="notifitem"><div><b>${claims.length} defect claim${claims.length > 1 ? 's' : ''} with suppliers</b><small>Record the result when they answer</small></div></div></button>`);
    if (expiring.length) rows.push(`<button onclick="go('products','warranty')"><span class="kicon info">${icon('shield')}</span><div class="notifitem"><div><b>${expiring.length} customer warrant${expiring.length > 1 ? 'ies' : 'y'} ending soon</b><small>Within 30 days</small></div></div></button>`);
    if (low.length) rows.push(`<button onclick="go('products')"><span class="kicon warn">${icon('box')}</span><div class="notifitem"><div><b>${low.length} products low or out of stock</b><small>${esc(low.slice(0, 2).map((p) => p.name).join(', '))}</small></div></div></button>`);
    const bills = Svc.state.bills.filter((b) => b.status === 'pending');
    if (bills.length) rows.push(`<button onclick="SVC.billSet('billF','pending')"><span class="kicon warn">${icon('file')}</span><div class="notifitem"><div><b>${bills.length} bill payment${bills.length > 1 ? 's' : ''} pending</b><small>${esc(bills.slice(0, 2).map((b) => b.company + ' · ' + b.account).join(', '))}</small></div></div></button>`);
    const subs = Svc.state.subs.filter((x) => x.status === 'active' && x.unit === 'months' && TSSvc.expiryStatus(x.endDate).state === 'expiring' && !SVC.renewedSub(x));
    if (subs.length) rows.push(`<button onclick="SVC.subSet('subF','soon')"><span class="kicon info">${icon('repeat')}</span><div class="notifitem"><div><b>${subs.length} subscription${subs.length > 1 ? 's' : ''} ending this week</b><small>Offer a renewal</small></div></div></button>`);
    const lines = Svc.state.sims.filter((r) => r.status !== 'cancelled' && r.kind === 'validity' && TSSvc.expiryStatus(r.validUntil, undefined, 5).state === 'expiring' && !SVC.renewedLater(r));
    if (lines.length) rows.push(`<button onclick="SVC.simSet('simF','expiring')"><span class="kicon info">${icon('phone')}</span><div class="notifitem"><div><b>${lines.length} line${lines.length > 1 ? 's' : ''} ending in ≤5 days</b><small>${esc(lines.slice(0, 2).map((r) => r.network + ' ' + r.number).join(', '))}</small></div></div></button>`);
    if (pending.length) rows.push(`<button onclick="go('pos')"><span class="kicon info">${icon('clock')}</span><div class="notifitem"><div><b>${pending.length} offline sale${pending.length > 1 ? 's' : ''} queued</b><small>Waiting for synchronisation</small></div></div></button>`);
    $('#notifMenu').innerHTML = `<div class="menuhead">Notifications</div>${rows.join('') || `<div class="empty" style="padding:20px">${icon('check')}<b>You're all caught up</b></div>`}`;
    toggleMenu('notifMenu', ev);
  },
  shortcuts() {
    const rows = [['Ctrl / ⌘ + K', 'Open command palette'], ['/', 'Search everything'], ['T', 'New money transfer'], ['X', 'Currency exchange desk'], ['R', 'New repair'], ['C', 'Add customer'], ['[', 'Toggle compact sidebar'], ['D', 'Toggle dark mode'], ['P', 'Toggle privacy mode'], ['?', 'Show this help'], ['Esc', 'Close dialogs and panels']];
    openModal('Keyboard shortcuts', rows.map(([k, d]) => `<div class="statline"><span>${d}</span><span class="kbd">${k}</span></div>`).join(''), '<button class="btn primary" onclick="closeModal()">Got it</button>', { size: 'narrow' });
  },
  backup() {
    const data = { exportedAt: new Date().toISOString(), note: 'TechStore prototype backup — local demo data, not an authoritative ledger', financial: Fin.state, inventory: Inv.state, services: Svc.state, preferences: { storeName: Brand.name(), storeLogo: Brand.logo(), storePhone: Brand.phone(), storeAddress: Brand.address(), ownerName: Prefs.get('ownerName', '') }, legacy: JSON.parse(localStorage.getItem('techstore_v2_state') || 'null') };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `techstore-backup-${localDate(new Date().toISOString())}.json`;
    a.click();
    toast('Backup downloaded', 'ok');
  },
  async clearSamples() {
    const r = await confirmDialog({ title: 'Remove sample transactions?', message: 'All sample transfers and exchanges are deleted. Your own records, countries, rates and cash balances are kept.', confirm: 'Remove samples', tone: 'danger' });
    if (!r.ok) return;
    Fin.clearSamples(); toast('Sample transactions removed', 'ok'); render();
  },
  async resetAll() {
    const r = await confirmDialog({ title: 'Reset all demo data?', message: 'Transfers, exchanges, countries, rates, cash balances, phones, customers, suppliers, repairs, SIM recharges, subscriptions and bills return to the original sample data. This cannot be undone.', confirm: 'Reset everything', tone: 'danger', input: { label: 'Type RESET to confirm', required: true } });
    if (!r.ok) return;
    if (r.value !== 'RESET') { toast('Reset cancelled — confirmation text did not match', 'warn'); return; }
    Fin.reset(); Inv.reset(); Svc.reset(); toast('Demo data reset', 'ok'); render();
  }
};

/* ---------- keyboard ---------- */
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); Palette.isOpen() ? Palette.close() : Palette.open(); return; }
  if (e.key === 'Escape') {
    if (Palette.isOpen()) Palette.close();
    else if (modalOpen()) closeModal();
    else if (Drawer.isOpen()) Drawer.hide();
    else $$('.menu.open').forEach((m) => m.classList.remove('open'));
    return;
  }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || modalOpen() || Palette.isOpen()) return;
  const k = e.key;
  if (k === '/') { e.preventDefault(); Palette.open(); }
  else if (k === 't' || k === 'T') { e.preventDefault(); TRX.newTransfer(); }
  else if (k === 'x' || k === 'X') { e.preventDefault(); go('exchange', 'desk'); setTimeout(() => { const a = $('#fxAmount'); if (a) a.focus(); }, 40); }
  else if (k === 'r' || k === 'R') { e.preventDefault(); REP.form(); }
  else if (k === 'c' || k === 'C') { e.preventDefault(); PPL.personForm('customer'); }
  else if (k === '[') Shell.toggleSidebar();
  else if (k === 'd' || k === 'D') Shell.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  else if (k === 'p' || k === 'P') Shell.togglePrivacy();
  else if (k === '?') Shell.shortcuts();
});

/* ---------- boot ---------- */
(function boot() {
  buildNav();
  Shell.applyLook();
  Shell.setTheme(Prefs.get('theme', window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  if (Prefs.get('sidebar', false)) document.body.classList.add('sb-collapsed');
  if (Prefs.get('privacy', false)) { document.body.classList.add('privacy'); $('#privacyBtn').classList.add('on'); $('#privacyBtn').innerHTML = icon('eyeoff'); }
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-page]'); if (b) go(b.dataset.page); });
  $('#mobilemenu').onclick = (e) => { e.stopPropagation(); $('#sidebar').classList.toggle('open'); };
  $('#content').addEventListener('click', () => $('#sidebar').classList.remove('open'));
  $('#content').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.kpi.clickable')) { e.preventDefault(); e.target.click(); } });
  Fin.onChange(() => updateBadges());
  Svc.onChange(() => updateBadges());
  if (Inv.onChange) Inv.onChange(() => updateBadges());
  parseHash();
  render();
  $('#langLabel').textContent = I18N.isAr() ? 'EN' : 'ع';
  I18N.start();
})();
