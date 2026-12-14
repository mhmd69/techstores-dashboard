/*
 * Currency-exchange domain: directional pairs, quotes and spread profit.
 *
 * Each pair is one direction the store trades in. `rate` is the customer
 * rate the store applies; `mid` is the reference rate used to measure the
 * store's spread profit. Both are rate micros (see money.js).
 */
(function (root, factory) {
  const M = typeof module === 'object' && module.exports ? require('./money.js') : root.TSMoney;
  const api = factory(M);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSFx = api;
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';

  // Sample rates for demonstration only — not live market quotes.
  const DEFAULT_PAIRS = [
    { id: 'USD-LBP',  from: 'USD',  to: 'LBP', mode: 'multiply', rate: '89000',  mid: '89500',  quote: 'LBP per 1 USD' },
    { id: 'AUD-USD',  from: 'AUD',  to: 'USD', mode: 'multiply', rate: '0.635',  mid: '0.65',   quote: 'USD per 1 AUD' },
    { id: 'EUR-USD',  from: 'EUR',  to: 'USD', mode: 'multiply', rate: '1.06',   mid: '1.08',   quote: 'USD per 1 EUR' },
    { id: 'LBP-USD',  from: 'LBP',  to: 'USD', mode: 'divide',   rate: '90000',  mid: '89500',  quote: 'LBP per 1 USD' },
    { id: 'SAR-USD',  from: 'SAR',  to: 'USD', mode: 'divide',   rate: '3.80',   mid: '3.75',   quote: 'SAR per 1 USD' },
    { id: 'USDT-USD', from: 'USDT', to: 'USD', mode: 'multiply', rate: '0.99',   mid: '1',      quote: 'USD per 1 USDT' }
  ];

  function defaultPairs(now = new Date().toISOString()) {
    return DEFAULT_PAIRS.map((p) => ({
      id: p.id, from: p.from, to: p.to, mode: p.mode, quote: p.quote,
      rate: M.parseRate(p.rate), mid: M.parseRate(p.mid), enabled: true, updatedAt: now
    }));
  }

  /** Quote what the customer receives for `amountMinor` of pair.from. */
  function quote(pair, amountMinor) {
    if (!Number.isInteger(amountMinor) || amountMinor <= 0) throw new Error('Amount must be greater than zero');
    const out = M.convert(amountMinor, pair.from, pair.to, pair.rate, pair.mode, 'down');
    const midOut = M.convert(amountMinor, pair.from, pair.to, pair.mid, pair.mode, 'down');
    return { inMinor: amountMinor, outMinor: out, midOutMinor: midOut, profitMinor: midOut - out };
  }

  /** Quote the input the customer must hand over to receive `targetMinor` of pair.to. */
  function quoteForTarget(pair, targetMinor) {
    if (!Number.isInteger(targetMinor) || targetMinor <= 0) throw new Error('Amount must be greater than zero');
    const input = M.requiredInput(targetMinor, pair.from, pair.to, pair.rate, pair.mode);
    return quote(pair, input);
  }

  /** Store spread versus the reference rate, in basis points (positive = store earns). */
  function spreadBp(pair) {
    const r = BigInt(pair.rate), mid = BigInt(pair.mid);
    // multiply: customer gets rate/mid of fair value; divide: mid/rate of fair value.
    const num = pair.mode === 'multiply' ? (mid - r) : (r - mid);
    const den = pair.mode === 'multiply' ? mid : r;
    return Number(M.divRound(num * 10000n, den, 'half-up'));
  }

  /**
   * Value an amount in USD minor units using reference (mid) rates.
   * Looks for a CODE→USD pair, else a USD→CODE pair (inverted).
   */
  function usdValue(minor, code, pairs) {
    if (code === 'USD') return minor;
    if (!minor) return 0;
    const direct = pairs.find((p) => p.from === code && p.to === 'USD');
    if (direct) return M.convert(minor, code, 'USD', direct.mid, direct.mode, 'half-up');
    const inverse = pairs.find((p) => p.from === 'USD' && p.to === code);
    if (inverse) {
      const mode = inverse.mode === 'multiply' ? 'divide' : 'multiply';
      return M.convert(minor, code, 'USD', inverse.mid, mode, 'half-up');
    }
    throw new Error('No reference rate to value ' + code + ' in USD');
  }

  /** Find the pair trading in the opposite direction, if the store offers one. */
  function reversePair(pair, pairs) {
    return pairs.find((p) => p.from === pair.to && p.to === pair.from) || null;
  }

  return { DEFAULT_PAIRS, defaultPairs, quote, quoteForTarget, spreadBp, usdValue, reversePair };
});
