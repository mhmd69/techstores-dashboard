/*
 * Money-transfer domain: providers, coverage, fees, status state machine,
 * cash effects and monthly profit. Pure functions — no DOM, no storage.
 *
 * IMPORTANT: no provider API is connected. A transfer only becomes
 * "completed" when an operator records the provider's confirmation
 * reference. The app never fabricates a provider confirmation.
 */
(function (root, factory) {
  const M = typeof module === 'object' && module.exports ? require('./money.js') : root.TSMoney;
  const api = factory(M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSTransfers = api;
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';

  const TRANSFER_CURRENCIES = ['USD', 'LBP'];

  const PROVIDERS = [
    { id: 'alansari',  name: 'Al Ansari', full: 'Al Ansari Exchange',      initials: 'AA', color: '#0f766e',
      coverage: 'International', types: ['send'],            rule: { kind: 'exclude', countries: ['LB'] },
      ruleText: 'International destinations (outside Lebanon)' },
    { id: 'fouad',     name: 'Fouad',     full: 'Fouad Money Transfer',    initials: 'FD', color: '#b45309',
      coverage: 'Syria',         types: ['send'],            rule: { kind: 'only', countries: ['SY'] },
      ruleText: 'Syria only' },
    { id: 'moneygram', name: 'MoneyGram', full: 'MoneyGram',               initials: 'MG', color: '#dc2626',
      coverage: 'Worldwide',     types: ['send', 'receive'], rule: { kind: 'all' },
      ruleText: 'All countries' },
    { id: 'bob',       name: 'BOB',       full: 'BOB Finance',             initials: 'BOB', color: '#1d4ed8',
      coverage: 'Lebanon',       types: ['send', 'receive'], rule: { kind: 'only', countries: ['LB'] },
      ruleText: 'Lebanon only (domestic)' }
  ];

  // Illustrative fee schedules — replace with the store's contracted rates.
  const DEFAULT_PROVIDER_CONFIG = {
    alansari:  { enabled: true, fixed: { USD: 500, LBP: 450000 }, percentBp: 100, shareBp: 3000, receive: { USD: 0,   LBP: 0 } },
    fouad:     { enabled: true, fixed: { USD: 300, LBP: 270000 }, percentBp: 150, shareBp: 4000, receive: { USD: 0,   LBP: 0 } },
    moneygram: { enabled: true, fixed: { USD: 499, LBP: 450000 }, percentBp: 100, shareBp: 2500, receive: { USD: 200, LBP: 180000 } },
    bob:       { enabled: true, fixed: { USD: 200, LBP: 180000 }, percentBp: 50,  shareBp: 3500, receive: { USD: 100, LBP: 90000 } }
  };

  const STATUS = {
    pending:   { label: 'Pending',   tone: 'pending' },
    submitted: { label: 'Submitted', tone: 'info', receiveLabel: 'Verified' },
    on_hold:   { label: 'On hold',   tone: 'warn' },
    completed: { label: 'Completed', tone: 'ok', receiveLabel: 'Paid out' },
    failed:    { label: 'Failed',    tone: 'bad' },
    cancelled: { label: 'Cancelled', tone: 'muted' },
    refunded:  { label: 'Refunded',  tone: 'purple' }
  };
  const OPEN_STATUSES = ['pending', 'submitted', 'on_hold', 'failed'];

  const TRANSITIONS = {
    pending:   ['submitted', 'cancelled'],
    submitted: ['completed', 'on_hold', 'failed'],
    on_hold:   ['submitted', 'failed', 'cancelled'],
    failed:    ['pending', 'cancelled'],
    completed: ['refunded'],          // send only — see allowedTransitions
    cancelled: [],
    refunded:  []
  };

  const ACTION_LABELS = {
    submitted: { send: 'Submit to provider', receive: 'Verify with provider' },
    completed: { send: 'Confirm delivered',  receive: 'Pay out cash' },
    on_hold:   { send: 'Put on hold',        receive: 'Put on hold' },
    failed:    { send: 'Mark failed',        receive: 'Mark failed' },
    cancelled: { send: 'Cancel & return cash', receive: 'Cancel' },
    pending:   { send: 'Retry',              receive: 'Retry' },
    refunded:  { send: 'Refund customer',    receive: 'Refund' }
  };
  const NOTE_REQUIRED = ['on_hold', 'failed', 'cancelled', 'refunded'];

  // Common destinations; operators can add any other country.
  const COUNTRY_CATALOG = [
    ['LB', 'Lebanon', '+961', 'LBP'], ['SY', 'Syria', '+963', 'SYP'], ['AE', 'United Arab Emirates', '+971', 'AED'],
    ['SA', 'Saudi Arabia', '+966', 'SAR'], ['QA', 'Qatar', '+974', 'QAR'], ['KW', 'Kuwait', '+965', 'KWD'],
    ['JO', 'Jordan', '+962', 'JOD'], ['IQ', 'Iraq', '+964', 'IQD'], ['EG', 'Egypt', '+20', 'EGP'],
    ['TR', 'Türkiye', '+90', 'TRY'], ['CY', 'Cyprus', '+357', 'EUR'], ['FR', 'France', '+33', 'EUR'],
    ['DE', 'Germany', '+49', 'EUR'], ['SE', 'Sweden', '+46', 'SEK'], ['GB', 'United Kingdom', '+44', 'GBP'],
    ['US', 'United States', '+1', 'USD'], ['CA', 'Canada', '+1', 'CAD'], ['AU', 'Australia', '+61', 'AUD'],
    ['BR', 'Brazil', '+55', 'BRL'], ['CI', "Côte d'Ivoire", '+225', 'XOF'], ['NG', 'Nigeria', '+234', 'NGN'],
    ['SN', 'Senegal', '+221', 'XOF'], ['GH', 'Ghana', '+233', 'GHS'], ['MX', 'Mexico', '+52', 'MXN'],
    ['VE', 'Venezuela', '+58', 'VES'], ['AR', 'Argentina', '+54', 'ARS'], ['BE', 'Belgium', '+32', 'EUR'],
    ['IT', 'Italy', '+39', 'EUR'], ['ES', 'Spain', '+34', 'EUR'], ['NL', 'Netherlands', '+31', 'EUR'],
    ['CH', 'Switzerland', '+41', 'CHF'], ['DK', 'Denmark', '+45', 'DKK'], ['OM', 'Oman', '+968', 'OMR'],
    ['BH', 'Bahrain', '+973', 'BHD'], ['PH', 'Philippines', '+63', 'PHP'], ['IN', 'India', '+91', 'INR'],
    ['ET', 'Ethiopia', '+251', 'ETB'], ['LK', 'Sri Lanka', '+94', 'LKR'], ['BD', 'Bangladesh', '+880', 'BDT']
  ];
  const DEFAULT_COUNTRY_CODES = ['LB', 'SY', 'AE', 'SA', 'QA', 'KW', 'FR', 'DE', 'US', 'CA', 'AU', 'TR', 'SE', 'CI', 'BR'];

  function flagOf(iso) {
    if (!/^[A-Z]{2}$/.test(iso || '')) return '🏳️';
    return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  }

  function catalogCountry(code) {
    const row = COUNTRY_CATALOG.find((r) => r[0] === code);
    return row ? { code: row[0], name: row[1], dial: row[2], payout: row[3] } : null;
  }

  function defaultCountries(now = new Date().toISOString()) {
    return DEFAULT_COUNTRY_CODES.map((code) => ({ ...catalogCountry(code), active: true, disabledProviders: [], notes: '', createdAt: now }));
  }

  function provider(id) {
    const p = PROVIDERS.find((x) => x.id === id);
    if (!p) throw new Error('Unknown provider: ' + id);
    return p;
  }

  /** Does the provider's coverage rule include the country? (ignores toggles) */
  function ruleAllows(p, countryCode) {
    const r = p.rule;
    if (r.kind === 'all') return true;
    if (r.kind === 'only') return r.countries.includes(countryCode);
    if (r.kind === 'exclude') return !r.countries.includes(countryCode);
    return false;
  }

  /** Explain why a provider/type/country combination is unavailable, or null if available. */
  function unavailableReason(providerId, type, countryCode, ctx) {
    const p = provider(providerId);
    const cfg = (ctx.config || {})[providerId] || {};
    if (cfg.enabled === false) return `${p.name} is disabled in provider settings`;
    if (!p.types.includes(type)) return `${p.name} is send-only`;
    if (!countryCode) return null;
    const country = (ctx.countries || []).find((c) => c.code === countryCode);
    if (!country) return 'Country is not in your list';
    if (!country.active) return `${country.name} is inactive`;
    if (!ruleAllows(p, countryCode)) return `${p.name} covers ${p.ruleText.toLowerCase()}`;
    if ((country.disabledProviders || []).includes(providerId)) return `${p.name} is turned off for ${country.name}`;
    return null;
  }
  const isAvailable = (providerId, type, countryCode, ctx) => unavailableReason(providerId, type, countryCode, ctx) === null;

  /** Countries a provider can serve for a transfer type. */
  function availableCountries(providerId, type, ctx) {
    return (ctx.countries || []).filter((c) => isAvailable(providerId, type, c.code, ctx));
  }

  /** Suggested customer fee and store commission (both in the transfer currency). */
  function quoteFee(cfg, type, amountMinor, currency) {
    if (!TRANSFER_CURRENCIES.includes(currency)) throw new Error('Unsupported transfer currency');
    if (type === 'receive') {
      return { feeMinor: 0, commissionMinor: (cfg.receive && cfg.receive[currency]) || 0 };
    }
    const fee = ((cfg.fixed && cfg.fixed[currency]) || 0) + M.bpOf(amountMinor, cfg.percentBp || 0);
    return { feeMinor: fee, commissionMinor: M.bpOf(fee, cfg.shareBp || 0) };
  }

  function validateNewTransfer(input, ctx) {
    const e = {};
    const t = input.type;
    if (t !== 'send' && t !== 'receive') e.type = 'Choose send or receive';
    if (!input.providerId) e.providerId = 'Choose a provider';
    if (!input.country) e.country = t === 'receive' ? "Choose the sender's country" : 'Choose a destination country';
    if (!e.type && input.providerId) {
      const why = unavailableReason(input.providerId, t, input.country, ctx);
      if (why) e[input.country ? 'country' : 'providerId'] = why;
    }
    if (!TRANSFER_CURRENCIES.includes(input.currency)) e.currency = 'Choose USD or LBP';
    if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) e.amount = 'Enter an amount greater than zero';
    if (!Number.isInteger(input.feeMinor) || input.feeMinor < 0) e.fee = 'Fee cannot be negative';
    if (!Number.isInteger(input.commissionMinor) || input.commissionMinor < 0) e.commission = 'Commission cannot be negative';
    if (t === 'send' && !e.fee && !e.commission && input.commissionMinor > input.feeMinor) {
      e.commission = 'Store commission cannot exceed the customer fee';
    }
    const s = input.sender || {}, b = input.beneficiary || {};
    if (!String(s.name || '').trim()) e.senderName = 'Sender name is required';
    if (!String(b.name || '').trim()) e.beneficiaryName = 'Beneficiary name is required';
    if (t === 'send' && !String(s.phone || '').trim()) e.senderPhone = 'Sender phone is required';
    if (t === 'receive' && !String(b.phone || '').trim()) e.beneficiaryPhone = 'Beneficiary phone is required';
    if (t === 'receive' && !String(b.idNumber || '').trim()) e.beneficiaryId = 'Check and record the ID before paying out';
    if (t === 'receive' && !String(input.providerRef || '').trim()) e.providerRef = 'Tracking number is required to receive';
    return e;
  }

  /** Build a new transfer record (status "pending"). Throws if invalid. */
  function createTransfer(input, ctx, meta) {
    const errors = validateNewTransfer(input, ctx);
    if (Object.keys(errors).length) {
      const err = new Error('Invalid transfer');
      err.errors = errors;
      throw err;
    }
    const at = meta.now || new Date().toISOString();
    const clean = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, String(v || '').trim()]));
    return {
      id: meta.id,
      idempotencyKey: meta.idempotencyKey || meta.id,
      type: input.type,
      providerId: input.providerId,
      country: input.country,
      currency: input.currency,
      amountMinor: input.amountMinor,
      feeMinor: input.type === 'receive' ? 0 : input.feeMinor,
      commissionMinor: input.commissionMinor,
      commissionUsdMinor: meta.commissionUsdMinor != null ? meta.commissionUsdMinor : (input.currency === 'USD' ? input.commissionMinor : 0),
      volumeUsdMinor: meta.volumeUsdMinor != null ? meta.volumeUsdMinor : (input.currency === 'USD' ? input.amountMinor : 0),
      usdRateSnapshot: meta.usdRateSnapshot || null,
      sender: clean(input.sender),
      beneficiary: clean(input.beneficiary),
      providerRef: String(input.providerRef || '').trim(),
      note: String(input.note || '').trim(),
      status: 'pending',
      createdAt: at,
      updatedAt: at,
      completedAt: null,
      history: [{ at, from: null, to: 'pending', note: input.type === 'send' ? 'Created — cash collected from sender' : 'Created — awaiting provider verification', by: meta.by || 'Operator' }]
    };
  }

  function allowedTransitions(tx) {
    return (TRANSITIONS[tx.status] || []).filter((to) => !(to === 'refunded' && tx.type !== 'send'));
  }

  function statusLabel(status, type) {
    const s = STATUS[status];
    if (!s) return status;
    return (type === 'receive' && s.receiveLabel) || s.label;
  }

  function actionLabel(to, type) {
    return (ACTION_LABELS[to] && ACTION_LABELS[to][type]) || statusLabel(to, type);
  }

  /** Cash drawer movements caused by a status change (or creation when from === null). */
  function cashEffects(tx, from, to) {
    const total = tx.amountMinor + (tx.feeMinor || 0);
    const c = tx.currency;
    if (tx.type === 'send') {
      if (from === null && to === 'pending') return [{ currency: c, delta: total, memo: 'Transfer cash collected' }];
      if (to === 'cancelled') return [{ currency: c, delta: -total, memo: 'Transfer cancelled — cash returned' }];
      if (to === 'refunded') return [{ currency: c, delta: -total, memo: 'Transfer refunded to customer' }];
    } else if (to === 'completed') {
      return [{ currency: c, delta: -tx.amountMinor, memo: 'Transfer paid out to beneficiary' }];
    }
    return [];
  }

  /**
   * Apply a status change. Returns { tx, cash } without mutating the input.
   * Completing requires a provider reference; exceptions require a note.
   */
  function transition(tx, to, opts = {}) {
    if (!allowedTransitions(tx).includes(to)) {
      throw new Error(`Cannot move from ${statusLabel(tx.status, tx.type)} to ${statusLabel(to, tx.type)}`);
    }
    const note = String(opts.note || '').trim();
    const ref = String(opts.providerRef || tx.providerRef || '').trim();
    if (to === 'completed' && !ref) throw new Error('Enter the provider confirmation reference first');
    if (NOTE_REQUIRED.includes(to) && !note) throw new Error('Add a short reason for this change');
    const at = opts.now || new Date().toISOString();
    const next = {
      ...tx,
      status: to,
      providerRef: ref,
      updatedAt: at,
      completedAt: to === 'completed' ? at : tx.completedAt,
      history: tx.history.concat([{ at, from: tx.status, to, note, by: opts.by || 'Operator' }])
    };
    return { tx: next, cash: cashEffects(tx, tx.status, to) };
  }

  const monthKey = (iso) => {
    const d = new Date(iso);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  function shiftMonth(key, delta) {
    const [y, m] = key.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /** Profit is recognised when a transfer is completed and stays completed. */
  const earnsProfit = (tx) => tx.status === 'completed' && !!tx.completedAt;

  /**
   * Monthly profit summary in USD minor units.
   * fxTrades: [{ at, pairId, inMinor, from, profitUsdMinor, status }]
   */
  function monthlyProfit(transfers, fxTrades, key) {
    const byProvider = {};
    PROVIDERS.forEach((p) => { byProvider[p.id] = { count: 0, send: 0, receive: 0, volumeUsdMinor: 0, commissionUsdMinor: 0 }; });
    let transferProfit = 0, transferCount = 0;
    transfers.forEach((tx) => {
      if (!earnsProfit(tx) || monthKey(tx.completedAt) !== key) return;
      const b = byProvider[tx.providerId] || (byProvider[tx.providerId] = { count: 0, send: 0, receive: 0, volumeUsdMinor: 0, commissionUsdMinor: 0 });
      b.count += 1; b[tx.type] += 1;
      b.volumeUsdMinor += tx.volumeUsdMinor || 0;
      b.commissionUsdMinor += tx.commissionUsdMinor || 0;
      transferProfit += tx.commissionUsdMinor || 0;
      transferCount += 1;
    });
    const byPair = {};
    let fxProfit = 0, fxCount = 0;
    (fxTrades || []).forEach((t) => {
      if (t.status !== 'completed' || monthKey(t.at) !== key) return;
      const b = byPair[t.pairId] || (byPair[t.pairId] = { count: 0, inMinor: 0, from: t.from, volumeUsdMinor: 0, profitUsdMinor: 0 });
      b.count += 1;
      b.inMinor += t.inMinor;
      b.volumeUsdMinor += t.volumeUsdMinor || 0;
      b.profitUsdMinor += t.profitUsdMinor || 0;
      fxProfit += t.profitUsdMinor || 0;
      fxCount += 1;
    });
    return { key, transferProfit, transferCount, byProvider, fxProfit, fxCount, byPair, total: transferProfit + fxProfit };
  }

  return {
    TRANSFER_CURRENCIES, PROVIDERS, DEFAULT_PROVIDER_CONFIG, STATUS, OPEN_STATUSES, TRANSITIONS, NOTE_REQUIRED,
    COUNTRY_CATALOG, flagOf, catalogCountry, defaultCountries, provider, ruleAllows, unavailableReason, isAvailable,
    availableCountries, quoteFee, validateNewTransfer, createTransfer, allowedTransitions, statusLabel, actionLabel,
    cashEffects, transition, monthKey, shiftMonth, earnsProfit, monthlyProfit
  };
});
