/*
 * Point of Sale = one place to sell everything the shop sells.
 *
 * Design logic:
 *  - Store items (chargers, cases, laptops…) go into the CART: several items, one payment, one receipt.
 *  - Everything else is a SERVICE with its own details (a phone's IMEI and warranty, the number to recharge,
 *    the bill account, the transfer receiver…). Each service opens its own short form from here and prints
 *    its own receipt, so nothing is lost by mixing it into the cart.
 *  - The most sold services are one tap away (Quick sell: subscription tiles and recharge prices),
 *    and one search box finds items, phones (by IMEI), services and subscriptions.
 * Overrides the legacy pages.pos; the cart, checkout and offline queue are the legacy ones.
 */
const POS = (() => {
  const usd = (m) => TSMoney.formatMinor(m, 'USD');
  const TILES = () => {
    const stock = Inv.state.units.filter((u) => u.status === 'in_stock').length;
    const ready = Inv.state.repairs.filter((r) => r.status === 'ready').length;
    const pendingBills = Svc.state.bills.filter((b) => b.status === 'pending').length;
    return [
      // [id, group, icon, colour, label, hint, action, search words]
      ['phone', 'Phones', 'phone', '#7c3aed', 'Sell a phone', stock ? `${stock} in stock · by IMEI` : 'None in stock', 'DEV.sell()', 'imei iphone samsung mobile'],
      ['recharge', 'Telecom', 'refresh', '#ec4899', 'Recharge a line', 'Alfa / touch · 1 month – 1 year', "SVC.simForm('validity')", 'validity alfa touch sim days months'],
      ['credit', 'Telecom', 'send', '#db2777', 'Send $ credit', 'Dollars to a number', "SVC.simForm('credit')", 'credit dollars transfer alfa touch'],
      ['sim', 'Telecom', 'phone', '#be185d', 'Sell a SIM / line', 'New number', "SVC.simForm('sim')", 'sim card line number new'],
      ['sub', 'Subscriptions', 'repeat', '#14b8a6', 'Subscription', 'Netflix, Shahid, games…', 'SVC.subForm()', 'netflix shahid spotify chatgpt pubg playstation tokens'],
      ['bill', 'Bills', 'file', '#475569', 'Pay a bill', pendingBills ? `${pendingBills} waiting to be paid` : 'EDL, internet, water…', 'SVC.billForm()', 'edl electricity generator internet water ogero postpaid'],
      ['send', 'Money', 'send', '#10b981', 'Send money', 'Al Ansari, Fouad, MoneyGram, BOB', 'TRX.newTransfer()', 'transfer remittance whish omt moneygram'],
      ['receive', 'Money', 'receive', '#059669', 'Pay out money', 'Customer receives a transfer', "TRX.newTransfer({type:'receive'})", 'receive payout transfer'],
      ['fx', 'Money', 'coins', '#8b5cf6', 'Exchange currency', 'USD, LBP, EUR, AUD, SAR, USDT', "go('exchange','desk')", 'exchange fx dollar lira euro usdt'],
      ['repair', 'Repairs', 'wrench', '#f59e0b', 'New repair', 'Take a device in', 'REP.form()', 'fix screen battery'],
      ['handover', 'Repairs', 'check', '#d97706', 'Hand over a repair', ready ? `${ready} ready for pickup` : 'Nothing ready yet', "REP.setF('f','ready')", 'pickup collect ready deliver']
    ];
  };

  function quickSell() {
    const plans = (Svc.state.plans || []).slice(0, 8);
    const pl = Svc.state.priceList;
    const rech = [];
    ['Alfa', 'touch'].forEach((n) => [1, 3, 12].forEach((m) => { const p = TSSvc.priceFor(pl, n, 'validity', m); if (p) rech.push([n, m, p.priceMinor]); }));
    return `<div class="posquick">
      ${plans.length ? `<div class="pqrow" data-group="sub"><span class="pqlabel">${icon('repeat')}Subscriptions</span><div class="pqchips">${plans.map((p) => `<button class="pqchip" data-k="${esc((p.name + ' subscription').toLowerCase())}" style="--pc:${p.color}" onclick="SVC.subForm({plan:'${p.id}'})"><span class="pqdot"></span><span dir="auto">${esc(p.name)}</span><b>${usd(p.priceMinor)}</b></button>`).join('')}<button class="pqchip ghost" onclick="go('subscriptions')">${icon('edit')}Edit tiles</button></div></div>` : ''}
      ${rech.length ? `<div class="pqrow"><span class="pqlabel">${icon('refresh')}Recharge</span><div class="pqchips">${rech.map(([n, m, pr]) => `<button class="pqchip" data-k="${esc((n + ' recharge ' + m + ' month').toLowerCase())}" style="--pc:${n === 'Alfa' ? '#e30613' : '#00a0df'}" onclick="POS.recharge('${n}',${m})"><span class="pqdot"></span>${n} · ${m === 12 ? '1 year' : m + (m > 1 ? ' months' : ' month')}<b>${usd(pr)}</b></button>`).join('')}<button class="pqchip ghost" onclick="SVC.priceForm()">${icon('tag')}Card prices</button></div></div>` : ''}
    </div>`;
  }

  function page() {
    const t = DASH.earnings(TSSvc.todayStr()).total;
    const tiles = TILES();
    const cats = [['All', 'All'], ['Smartphones', 'Phones'], ['Accessories', 'Accessories'], ['Laptops', 'Laptops']];
    return head('Point of Sale', 'Sell anything from one place — tap what the customer wants.',
      `<span class="pill" id="posStatus">● ${online ? 'Online' : 'Offline'}</span><button class="btn" onclick="toggleOnline()">${online ? 'Simulate offline' : 'Reconnect'}</button>`) +
      `<div class="postoday"><span>${icon('clock')}<b>Today</b> · ${t.count} sale${t.count === 1 ? '' : 's'}</span><span>Income <b>${usd(t.revenue)}</b></span><span class="sensitive">Profit <b>${usd(t.profit)}</b></span>${pending.length ? `<span class="warn">${pending.length} offline sale${pending.length > 1 ? 's' : ''} queued</span>` : ''}<button class="btn sm ghost" id="posDayCheck" onclick="PAY.setKind('day');PAY.goToday();go('payments')">Today's check${icon('chevright')}</button></div>
      <div class="posgrid">
        <div class="posleft">
          <div class="card panel">
            <div class="searchfield posfind">${icon('search')}<input id="posSearch" placeholder="Search item, IMEI or service…" autocomplete="off" oninput="POS.search()" onkeydown="if(event.key==='Enter')POS.enter()"></div>
            <div class="poshead"><h3>Services</h3><span class="helper">Each opens its own short form and receipt</span></div>
            <div class="postiles" id="posTiles">${tiles.map(([id, g, ic, col, label, hint, act, words]) => `<button class="postile" id="pt-${id}" data-k="${esc((label + ' ' + g + ' ' + hint + ' ' + words).toLowerCase())}" style="--tc:${col}" onclick="${act}"><span class="ptico">${icon(ic)}</span><span class="pttext"><b>${label}</b><small>${esc(hint)}</small></span></button>`).join('')}</div>
            <div class="poshead"><h3>${icon('zap')}Quick sell</h3><span class="helper">One tap, then only the customer details</span></div>
            ${quickSell()}
          </div>
          <div class="card panel" style="margin-top:16px">
            <div class="poshead" style="margin-top:0"><h3>Store items</h3><span class="helper">Tap to add to the cart · phones open Sell phone (IMEI)</span></div>
            <div class="tabs" style="margin-top:6px">${cats.map(([v, l]) => `<button class="tab ${posCategory === v ? 'active' : ''}" data-cat="${v}" onclick="setPosCategory('${v}')">${l}</button>`).join('')}</div>
            <div id="posProducts" class="posproducts"></div>
            <div class="empty" id="posNone" hidden>${icon('search')}<b>Nothing found</b><div class="helper">Try another word, or add the item in Products &amp; inventory</div></div>
          </div>
        </div>
        <div class="card panel poscart">
          <div class="paneltitle"><h3>${icon('cart')}Cart</h3><button class="btn sm" onclick="clearCart()">Clear</button></div>
          <div class="field"><label for="posCustomer">Customer</label><input placeholder="Walk-in customer" id="posCustomer" list="posPeople" autocomplete="off"><datalist id="posPeople">${Inv.state.customers.map((c) => `<option value="${esc(c.name)}">`).join('')}</datalist></div>
          <div id="cartRows" style="margin-top:12px"></div>
          <div class="statline"><span class="muted">Subtotal</span><b id="cartSubtotal">$0.00</b></div>
          <div class="statline"><span class="muted">Discount (USD)</span><input id="posDiscount" type="number" min="0" step="0.01" value="0" class="posdisc" oninput="renderCart()"></div>
          <div class="statline"><b>Total due</b><strong id="cartTotal" style="font-size:21px">$0.00</strong></div>
          <div class="helper" style="margin-top:12px">Saved rate: ${exchangeRate.toLocaleString('en-US')} LBP / USD. Pay in USD, LBP or both at checkout.</div>
          <button class="btn primary" style="width:100%;margin-top:14px;justify-content:center" onclick="openCheckout()">Continue to payment${icon('chevright')}</button>
        </div>
      </div>
      <button class="poscartbar" id="posCartBar" hidden onclick="document.querySelector('.poscart').scrollIntoView({behavior:'smooth',block:'start'})">${icon('cart')}<span id="pcbText"></span><b id="pcbTotal"></b>${icon('chevright')}</button>`;
  }

  /** One search for everything: service tiles, quick-sell chips and store items. */
  function search() {
    const q = ($('#posSearch').value || '').trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const hit = (el) => !words.length || words.every((w) => el.dataset.k.includes(w));
    let n = 0;
    $$('#posTiles .postile, .posquick .pqchip[data-k]').forEach((el) => { const ok = hit(el); el.hidden = !ok; if (ok) n++; });
    $$('.posquick .pqrow').forEach((r) => { r.hidden = !!words.length && !r.querySelector('.pqchip[data-k]:not([hidden])'); });
    renderPosProducts();
    const items = $$('#posProducts button').length;
    const imei = /^\d{4,}$/.test(q.replace(/\s/g, '')) && findUnit(q);
    $('#posNone').hidden = !!(n || items || imei);
  }
  function findUnit(q) {
    const d = q.replace(/\D/g, '');
    if (d.length < 4) return null;
    const stock = Inv.state.units.filter((u) => u.status === 'in_stock');
    const exact = stock.find((u) => u.imei1 === d || u.imei2 === d);
    if (exact) return exact;
    const ends = stock.filter((u) => u.imei1.endsWith(d) || (u.imei2 || '').endsWith(d));
    return ends.length === 1 ? ends[0] : null;
  }
  /** Enter: an IMEI opens Sell phone with that phone; otherwise the first match is opened. */
  function enter() {
    const q = ($('#posSearch').value || '').trim();
    const u = findUnit(q);
    if (u) { DEV.sell({ unitId: u.id }); return; }
    const first = [...$$('#posTiles .postile'), ...$$('.posquick .pqchip[data-k]'), ...$$('#posProducts button')].find((el) => !el.hidden && !el.disabled);
    if (q && first) first.click();
  }
  /** Quick recharge: opens the recharge form with network and duration already chosen. */
  function recharge(net, months) {
    SVC.simForm('validity');
    SVC.pickNet(net);
    const card = $(`#smDur [data-m="${months}"]`);
    if (card) card.click();
    const num = $('#smNumber'); if (num) num.focus();
  }

  /** Phone: the cart is far below, so a bar above the bottom menu shows what is in it. */
  function cartBar() {
    const bar = $('#posCartBar'); if (!bar) return;
    const n = cart.reduce((a, c) => a + c.qty, 0);
    // hide while the cart itself is on screen, so it never covers "Continue to payment"
    const pc = $('.poscart'), r = pc && pc.getBoundingClientRect();
    const cartOnScreen = r && r.top < window.innerHeight - 140 && r.bottom > 0;
    bar.hidden = !n || !!cartOnScreen;
    if (!cartBar.watching) { cartBar.watching = true; window.addEventListener('scroll', () => { if (Route.page === 'pos') cartBar(); }, { passive: true }); window.addEventListener('resize', () => { if (Route.page === 'pos') cartBar(); }); }
    if (n) { $('#pcbText').textContent = `Cart · ${n} item${n > 1 ? 's' : ''}`; $('#pcbTotal').textContent = ($('#cartTotal') || {}).textContent || ''; }
  }
  const legacyRenderCart = window.renderCart;
  window.renderCart = function () { legacyRenderCart(); cartBar(); };
  pages.pos = page;
  // category tabs: match on data-cat (the label is translated in Arabic)
  window.setPosCategory = (c) => { posCategory = c; $$('.tabs .tab[data-cat]').forEach((b) => b.classList.toggle('active', b.dataset.cat === c)); search(); };
  return { page, search, enter, recharge, findUnit, cartBar };
})();
