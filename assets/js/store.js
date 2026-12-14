/*
 * Financial-services state for the prototype (transfers, FX, cash drawer).
 *
 * PROTOTYPE ONLY: data lives in this browser's localStorage. It is not an
 * authoritative ledger. All amounts are integer minor units (see money.js).
 */
const Fin = (() => {
  'use strict';
  const KEY = 'techstore_v3_fin';
  const M = TSMoney, FX = TSFx, T = TSTransfers;
  const CASH_CODES = Object.keys(M.CURRENCIES);
  const listeners = [];
  let s = null;

  const nowIso = () => new Date().toISOString();
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- seed data (fictional, deterministic) ---------- */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const FIRST = ['Ahmad', 'Maya', 'Rami', 'Omar', 'Lara', 'Karim', 'Nour', 'Hadi', 'Rana', 'Ziad', 'Yara', 'Fadi', 'Hiba', 'Samir', 'Jana', 'Tarek', 'Dina', 'Khaled', 'Mira', 'Bilal'];
  const LAST = ['Khalil', 'Nader', 'Haddad', 'Saleh', 'Mansour', 'Aoun', 'Fares', 'Daher', 'Sleiman', 'Hajj', 'Karam', 'Ghanem', 'Rizk', 'Tannous', 'Saab'];

  function legacyCash() {
    try {
      const d = JSON.parse(localStorage.getItem('techstore_v2_state') || 'null');
      if (d && d.cashBalances) {
        return { USD: Math.round(Number(d.cashBalances.USD || 0) * 100), LBP: Math.round(Number(d.cashBalances.LBP || 0)) };
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function seed() {
    const r = rng(20261207);
    // Random business-hours timestamp (09:00–19:30) between start and end, never in the future.
    const when = (start, end) => {
      const days = Math.max(1, Math.round((end - start) / 864e5));
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + Math.floor(r() * days), 9 + Math.floor(r() * 10), Math.floor(r() * 60));
      const nowMs = Date.now();
      return d.getTime() > nowMs ? new Date(nowMs - (5 + r() * 240) * 60e3) : d;
    };
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const name = () => pick(FIRST) + ' ' + pick(LAST);
    const phone = () => pick(['03', '70', '71', '76', '81']) + ' ' + String(100 + Math.floor(r() * 900)) + ' ' + String(100 + Math.floor(r() * 900));
    const countries = T.defaultCountries();
    const config = clone(T.DEFAULT_PROVIDER_CONFIG);
    const pairs = FX.defaultPairs();
    const ctx = { countries, config };
    const transfers = [], fxTrades = [];
    const now = new Date();
    let trSeq = 2700, fxSeq = 5100;

    for (let back = 5; back >= 0; back--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const monthEnd = back === 0 ? now : new Date(now.getFullYear(), now.getMonth() - back + 1, 0, 20);
      const nTr = 22 + Math.floor(r() * 12) + (5 - back) * 2;
      for (let i = 0; i < nTr; i++) {
        const created = when(monthStart, monthEnd);
        const providerId = pick(['moneygram', 'moneygram', 'alansari', 'alansari', 'fouad', 'fouad', 'bob', 'bob', 'bob']);
        const p = T.provider(providerId);
        const type = p.types.includes('receive') && r() < 0.4 ? 'receive' : 'send';
        const options = T.availableCountries(providerId, type, ctx);
        const country = pick(options).code;
        const currency = providerId === 'bob' && r() < 0.45 ? 'LBP' : 'USD';
        const amountMinor = currency === 'USD' ? (5 + Math.floor(r() * 150)) * 1000 : (10 + Math.floor(r() * 300)) * 100000;
        const q = T.quoteFee(config[providerId], type, amountMinor, currency);
        const ageH = (now - created) / 3600e3;
        let status = 'completed';
        if (ageH < 6) status = pick(['pending', 'pending', 'submitted']);
        else if (ageH < 60) status = pick(['submitted', 'completed', 'completed', 'on_hold', 'failed', 'pending']);
        else { const x = r(); status = x < 0.9 ? 'completed' : x < 0.95 ? 'cancelled' : (type === 'send' ? 'refunded' : 'completed'); }
        const ref = p.initials.slice(0, 2) + '-' + String(10000000 + Math.floor(r() * 89999999));
        const sender = { name: name(), phone: phone(), idNumber: type === 'send' ? 'LB-' + Math.floor(100000 + r() * 899999) : '' };
        const beneficiary = { name: name(), phone: type === 'receive' ? phone() : '', idNumber: type === 'receive' ? 'LB-' + Math.floor(100000 + r() * 899999) : '' };
        const id = 'TR-' + (++trSeq);
        const tx = T.createTransfer({
          type, providerId, country, currency, amountMinor, feeMinor: q.feeMinor, commissionMinor: q.commissionMinor,
          sender, beneficiary, providerRef: type === 'receive' ? ref : ''
        }, ctx, {
          id, now: created.toISOString(),
          commissionUsdMinor: FX.usdValue(q.commissionMinor, currency, pairs),
          volumeUsdMinor: FX.usdValue(amountMinor, currency, pairs),
          usdRateSnapshot: currency === 'LBP' ? pairs.find((x) => x.id === 'USD-LBP').mid : null
        });
        let cur = tx;
        const step = (to, mins, opts = {}) => {
          const at = new Date(Math.min(created.getTime() + mins * 60e3, now.getTime())).toISOString();
          cur = T.transition(cur, to, { ...opts, now: at }).tx;
        };
        if (status !== 'pending') {
          if (status === 'cancelled') step('cancelled', 20, { note: 'Customer cancelled at the counter' });
          else {
            step('submitted', 6 + r() * 20);
            if (status === 'on_hold') step('on_hold', 40, { note: 'Provider requested additional sender ID' });
            if (status === 'failed') step('failed', 50, { note: 'Provider rejected: beneficiary name mismatch' });
            if (status === 'completed' || status === 'refunded') step('completed', 30 + r() * 240, { providerRef: ref });
            if (status === 'refunded') step('refunded', 60 * 24, { note: 'Provider reversal confirmed' });
          }
        }
        cur.sample = true;
        transfers.push(cur);
      }
      const nFx = 26 + Math.floor(r() * 14) + (5 - back) * 2;
      for (let i = 0; i < nFx; i++) {
        const at = when(monthStart, monthEnd);
        const pair = pick(['USD-LBP', 'USD-LBP', 'USD-LBP', 'LBP-USD', 'LBP-USD', 'LBP-USD', 'EUR-USD', 'SAR-USD', 'AUD-USD', 'USDT-USD', 'USDT-USD']);
        const pr = pairs.find((x) => x.id === pair);
        const inMinor = {
          USD: (2 + Math.floor(r() * 60)) * 1000, LBP: (5 + Math.floor(r() * 200)) * 100000, EUR: (5 + Math.floor(r() * 80)) * 1000,
          SAR: (10 + Math.floor(r() * 300)) * 1000, AUD: (5 + Math.floor(r() * 60)) * 1000, USDT: (10 + Math.floor(r() * 200)) * 1000
        }[pr.from];
        const q = FX.quote(pr, inMinor);
        fxTrades.push({
          id: 'FX-' + (++fxSeq), at: at.toISOString(), pairId: pr.id, from: pr.from, to: pr.to, inMinor, outMinor: q.outMinor,
          rate: pr.rate, mid: pr.mid, profitMinor: q.profitMinor, profitUsdMinor: FX.usdValue(q.profitMinor, pr.to, pairs),
          volumeUsdMinor: FX.usdValue(inMinor, pr.from, pairs), customer: r() < 0.6 ? 'Walk-in customer' : name(), idNumber: '',
          status: r() < 0.97 ? 'completed' : 'reversed', note: '', sample: true
        });
      }
    }
    transfers.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    fxTrades.sort((a, b) => b.at.localeCompare(a.at));
    const lc = legacyCash();
    const cash = { USD: lc ? lc.USD : 845000, LBP: lc ? lc.LBP : 125000000, AUD: 180000, EUR: 320000, SAR: 450000, USDT: 600000 };
    return {
      version: 3, countries, config, pairs, transfers, fxTrades, cash,
      cashLedger: CASH_CODES.map((c) => ({ id: 'OPEN-' + c, at: nowIso(), currency: c, delta: cash[c], balance: cash[c], ref: 'OPENING', memo: 'Opening balance (sample)' })),
      rateHistory: [], audit: [{ at: nowIso(), action: 'Workspace created with sample data' }],
      seq: { transfer: trSeq, fx: fxSeq }
    };
  }

  /* ---------- persistence ---------- */
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d && d.version === 3 && Array.isArray(d.transfers)) {
        s = d;
        CASH_CODES.forEach((c) => { if (!Number.isInteger(s.cash[c])) s.cash[c] = 0; });
        T.PROVIDERS.forEach((p) => { if (!s.config[p.id]) s.config[p.id] = clone(T.DEFAULT_PROVIDER_CONFIG[p.id]); });
        return;
      }
    } catch (e) { console.warn('Could not restore financial data', e); }
    s = seed();
    save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { console.warn('Local save unavailable', e); }
    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }
  function audit(action) {
    s.audit.unshift({ at: nowIso(), action });
    if (s.audit.length > 300) s.audit.length = 300;
  }

  /* ---------- cash ---------- */
  function postCash(currency, delta, ref, memo) {
    if (!delta) return;
    s.cash[currency] = (s.cash[currency] || 0) + delta;
    s.cashLedger.unshift({ id: 'CL-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: nowIso(), currency, delta, balance: s.cash[currency], ref, memo });
    if (s.cashLedger.length > 1000) s.cashLedger.length = 1000;
  }
  function adjustCash(currency, newBalanceMinor, reason) {
    if (!Number.isInteger(newBalanceMinor) || newBalanceMinor < 0) throw new Error('Enter a valid counted balance');
    if (!String(reason || '').trim()) throw new Error('Add a reason for the adjustment');
    const delta = newBalanceMinor - (s.cash[currency] || 0);
    if (!delta) return 0;
    postCash(currency, delta, 'ADJUST', 'Cash count adjustment: ' + reason.trim());
    audit(`Cash adjusted ${M.formatMinor(delta, currency, { signed: true })} (${reason.trim()})`);
    save();
    return delta;
  }
  /** Legacy POS bridge: USD in floating dollars → cents, LBP whole. */
  function postLegacyCash(currency, majorAmount, ref, memo) {
    const minor = currency === 'USD' ? Math.round(majorAmount * 100) : Math.round(majorAmount);
    postCash(currency, minor, ref, memo);
    save();
  }

  /* ---------- transfers ---------- */
  const ctx = () => ({ countries: s.countries, config: s.config });
  const getTransfer = (id) => s.transfers.find((t) => t.id === id);

  function addTransfer(input) {
    const id = 'TR-' + (s.seq.transfer + 1);
    const usdLbp = s.pairs.find((p) => p.id === 'USD-LBP');
    const tx = T.createTransfer(input, ctx(), {
      id,
      idempotencyKey: input.idempotencyKey,
      commissionUsdMinor: FX.usdValue(input.commissionMinor, input.currency, s.pairs),
      volumeUsdMinor: FX.usdValue(input.amountMinor, input.currency, s.pairs),
      usdRateSnapshot: input.currency === 'LBP' && usdLbp ? usdLbp.mid : null
    });
    if (input.idempotencyKey && s.transfers.some((t) => t.idempotencyKey === input.idempotencyKey)) {
      throw new Error('This transfer was already saved');
    }
    s.seq.transfer += 1;
    s.transfers.unshift(tx);
    T.cashEffects(tx, null, 'pending').forEach((c) => postCash(c.currency, c.delta, id, c.memo));
    audit(`Created ${tx.type} transfer ${id} via ${T.provider(tx.providerId).name}`);
    save();
    return tx;
  }

  function moveTransfer(id, to, opts = {}) {
    const i = s.transfers.findIndex((t) => t.id === id);
    if (i < 0) throw new Error('Transfer not found');
    const cur = s.transfers[i];
    if (cur.type === 'receive' && to === 'completed' && (s.cash[cur.currency] || 0) < cur.amountMinor) {
      throw new Error(`Not enough ${cur.currency} in the drawer to pay out ${M.formatMinor(cur.amountMinor, cur.currency)}`);
    }
    const res = T.transition(cur, to, opts);
    s.transfers[i] = res.tx;
    res.cash.forEach((c) => postCash(c.currency, c.delta, id, c.memo));
    audit(`${id}: ${T.statusLabel(cur.status, cur.type)} → ${T.statusLabel(to, cur.type)}`);
    save();
    return res.tx;
  }

  function setProviderRef(id, ref) {
    const tx = getTransfer(id);
    if (!tx) throw new Error('Transfer not found');
    const v = String(ref || '').trim();
    if (!v) throw new Error('Enter a reference');
    if (['completed', 'refunded'].includes(tx.status) && tx.providerRef) throw new Error('Reference is locked after completion');
    tx.providerRef = v;
    tx.updatedAt = nowIso();
    tx.history.push({ at: tx.updatedAt, from: tx.status, to: tx.status, note: 'Provider reference recorded: ' + v, by: 'Operator' });
    audit(`${id}: provider reference recorded`);
    save();
  }

  /* ---------- countries ---------- */
  function upsertCountry(data, originalCode) {
    const code = String(data.code || '').trim().toUpperCase();
    const name = String(data.name || '').trim();
    if (!/^[A-Z]{2}$/.test(code)) throw new Error('ISO code must be 2 letters (e.g. FR)');
    if (!name) throw new Error('Country name is required');
    if (code !== originalCode && s.countries.some((c) => c.code === code)) throw new Error(code + ' is already in your list');
    if (originalCode && code !== originalCode && s.transfers.some((t) => t.country === originalCode)) {
      throw new Error('ISO code cannot change once transfers use this country');
    }
    const record = {
      code, name, dial: String(data.dial || '').trim(), payout: String(data.payout || '').trim().toUpperCase().slice(0, 4),
      active: data.active !== false, disabledProviders: data.disabledProviders || [], notes: String(data.notes || '').trim()
    };
    const i = s.countries.findIndex((c) => c.code === (originalCode || code));
    if (i >= 0) s.countries[i] = { ...s.countries[i], ...record };
    else s.countries.push({ ...record, createdAt: nowIso() });
    s.countries.sort((a, b) => a.name.localeCompare(b.name));
    audit(`${i >= 0 ? 'Updated' : 'Added'} country ${name}`);
    save();
  }
  function toggleCountry(code) {
    const c = s.countries.find((x) => x.code === code);
    if (!c) return;
    c.active = !c.active;
    audit(`${c.active ? 'Activated' : 'Deactivated'} ${c.name}`);
    save();
    return c.active;
  }
  function removeCountry(code) {
    if (s.transfers.some((t) => t.country === code)) throw new Error('Country has transfers — deactivate it instead');
    s.countries = s.countries.filter((c) => c.code !== code);
    audit('Removed country ' + code);
    save();
  }

  /* ---------- providers ---------- */
  function updateProviderConfig(id, cfg) {
    s.config[id] = { ...s.config[id], ...cfg };
    audit(`Updated ${T.provider(id).name} fee schedule`);
    save();
  }

  /* ---------- FX ---------- */
  function updateRates(changes) {
    const at = nowIso();
    changes.forEach((ch) => {
      const p = s.pairs.find((x) => x.id === ch.id);
      if (!p) return;
      if (p.rate === ch.rate && p.mid === ch.mid && p.enabled === ch.enabled) return;
      s.rateHistory.unshift({ at, pairId: p.id, oldRate: p.rate, newRate: ch.rate, oldMid: p.mid, newMid: ch.mid });
      p.rate = ch.rate; p.mid = ch.mid; p.updatedAt = at;
      if (typeof ch.enabled === 'boolean') p.enabled = ch.enabled;
    });
    if (s.rateHistory.length > 500) s.rateHistory.length = 500;
    audit('Exchange rates updated');
    save();
  }

  /** opts.rate: customer rate typed at the desk for this one exchange (micros). */
  function recordFx(pairId, inMinor, customer, idNumber, idempotencyKey, opts = {}) {
    const base = s.pairs.find((x) => x.id === pairId);
    if (!base || !base.enabled) throw new Error('This pair is not available');
    if (opts.rate != null && !(Number.isInteger(opts.rate) && opts.rate > 0)) throw new Error('Enter a valid rate');
    const p = opts.rate ? { ...base, rate: opts.rate } : base;
    if (idempotencyKey && s.fxTrades.some((t) => t.idempotencyKey === idempotencyKey)) throw new Error('This exchange was already recorded');
    const q = FX.quote(p, inMinor);
    if ((s.cash[p.to] || 0) < q.outMinor) throw new Error(`Not enough ${p.to} available (${M.formatMinor(s.cash[p.to] || 0, p.to)})`);
    const id = 'FX-' + (s.seq.fx + 1);
    s.seq.fx += 1;
    const trade = {
      id, idempotencyKey, at: nowIso(), pairId, from: p.from, to: p.to, inMinor, outMinor: q.outMinor, rate: p.rate, mid: p.mid,
      profitMinor: q.profitMinor, profitUsdMinor: FX.usdValue(q.profitMinor, p.to, s.pairs), volumeUsdMinor: FX.usdValue(inMinor, p.from, s.pairs),
      customer: String(customer || '').trim() || 'Walk-in customer', idNumber: String(idNumber || '').trim(), status: 'completed', note: '',
      manualRate: opts.rate && opts.rate !== base.rate ? true : undefined, savedRate: opts.rate && opts.rate !== base.rate ? base.rate : undefined
    };
    s.fxTrades.unshift(trade);
    postCash(p.from, inMinor, id, `Exchange ${p.from}→${p.to}: received`);
    postCash(p.to, -q.outMinor, id, `Exchange ${p.from}→${p.to}: paid out`);
    audit(`Recorded exchange ${id} (${p.id})`);
    save();
    return trade;
  }

  function reverseFx(id, note) {
    const t = s.fxTrades.find((x) => x.id === id);
    if (!t || t.status !== 'completed') throw new Error('Only completed exchanges can be reversed');
    if (!String(note || '').trim()) throw new Error('Add a reason for the reversal');
    if ((s.cash[t.from] || 0) < t.inMinor) throw new Error(`Not enough ${t.from} to return to the customer`);
    t.status = 'reversed'; t.note = note.trim(); t.reversedAt = nowIso();
    postCash(t.from, -t.inMinor, id, 'Exchange reversed: returned to customer');
    postCash(t.to, t.outMinor, id, 'Exchange reversed: received back');
    audit(`Reversed exchange ${id}: ${note.trim()}`);
    save();
  }

  /* ---------- maintenance ---------- */
  function reset() { s = seed(); save(); }
  function clearSamples() {
    s.transfers = s.transfers.filter((t) => !t.sample);
    s.fxTrades = s.fxTrades.filter((t) => !t.sample);
    audit('Sample transactions removed');
    save();
  }

  load();
  return {
    get state() { return s; },
    onChange: (fn) => listeners.push(fn),
    save, audit, postCash, adjustCash, postLegacyCash,
    ctx, getTransfer, addTransfer, moveTransfer, setProviderRef,
    upsertCountry, toggleCountry, removeCountry, updateProviderConfig,
    updateRates, recordFx, reverseFx, reset, clearSamples,
    pair: (id) => s.pairs.find((p) => p.id === id),
    usd: (minor, code) => FX.usdValue(minor, code, s.pairs)
  };
})();
