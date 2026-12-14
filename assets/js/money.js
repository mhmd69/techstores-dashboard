/*
 * TechStore money primitives.
 *
 * Every monetary amount is an integer count of the currency's minor unit
 * (USD cents, whole LBP, ...). Exchange rates are integers scaled by 10^6
 * ("rate micros"). Multiplication and division run on BigInt so that no
 * authoritative value ever passes through binary floating point.
 *
 * Works in the browser (window.TSMoney) and in Node (require) for tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSMoney = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CURRENCIES = {
    USD:  { code: 'USD',  name: 'US Dollar',          symbol: '$',    minor: 2, flag: '🇺🇸', prefix: true },
    LBP:  { code: 'LBP',  name: 'Lebanese Pound',     symbol: 'LBP',  minor: 0, flag: '🇱🇧', prefix: false },
    AUD:  { code: 'AUD',  name: 'Australian Dollar',  symbol: 'A$',   minor: 2, flag: '🇦🇺', prefix: true },
    EUR:  { code: 'EUR',  name: 'Euro',               symbol: '€',    minor: 2, flag: '🇪🇺', prefix: true },
    SAR:  { code: 'SAR',  name: 'Saudi Riyal',        symbol: 'SAR',  minor: 2, flag: '🇸🇦', prefix: false },
    // USDT is tracked to the cent in this prototype; production may need 6 dp.
    USDT: { code: 'USDT', name: 'Tether (USDT)',      symbol: 'USDT', minor: 2, flag: '₮',  prefix: false }
  };

  const RATE_DECIMALS = 6;
  const RATE_SCALE = 1000000n;
  const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

  function cur(code) {
    const c = CURRENCIES[code];
    if (!c) throw new Error('Unsupported currency: ' + code);
    return c;
  }
  const pow10 = (n) => 10n ** BigInt(n);

  /** Parse a non-negative decimal string into a BigInt scaled by 10^decimals. */
  function parseDecimal(input, decimals) {
    const s = String(input == null ? '' : input).trim().replace(/[,\s]/g, '');
    const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
    if (!s || !m || (m[1] === '' && !m[2])) throw new Error('Enter a valid positive number');
    const intPart = m[1] || '0';
    const frac = m[2] || '';
    if (frac.length > decimals) {
      throw new Error(decimals === 0 ? 'Whole numbers only' : `Use at most ${decimals} decimal place${decimals > 1 ? 's' : ''}`);
    }
    return BigInt(intPart) * pow10(decimals) + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0');
  }

  function toSafeNumber(big) {
    if (big > MAX_SAFE || big < -MAX_SAFE) throw new Error('Amount is too large');
    return Number(big);
  }

  /** "12.50" + USD -> 1250. Throws on invalid input or too many decimals. */
  function parseMinor(input, code) {
    return toSafeNumber(parseDecimal(input, cur(code).minor));
  }

  /** "89500" -> 89500000000 (rate micros). Must be > 0. */
  function parseRate(input) {
    const v = parseDecimal(input, RATE_DECIMALS);
    if (v <= 0n) throw new Error('Rate must be greater than zero');
    return toSafeNumber(v);
  }

  function groupDigits(s) {
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatScaled(value, decimals, opts = {}) {
    let v = BigInt(value);
    const neg = v < 0n;
    if (neg) v = -v;
    const scale = pow10(decimals);
    let i = (v / scale).toString();
    let f = decimals ? (v % scale).toString().padStart(decimals, '0') : '';
    if (opts.trim && f) f = f.replace(/0+$/, '');
    if (opts.minFraction && f.length < opts.minFraction) f = f.padEnd(opts.minFraction, '0');
    if (opts.group !== false) i = groupDigits(i);
    return (neg ? '-' : '') + i + (f ? '.' + f : '');
  }

  /** 123456 + USD -> "$1,234.56"; 900000 + LBP -> "900,000 LBP". */
  function formatMinor(minor, code, opts = {}) {
    const c = cur(code);
    const n = Number(minor) || 0;
    const neg = n < 0;
    const body = formatScaled(Math.abs(n), c.minor, opts);
    const sign = neg ? '−' : (opts.signed && n > 0 ? '+' : '');
    if (opts.plain) return sign + body;
    return c.prefix ? `${sign}${c.symbol}${body}` : `${sign}${body} ${c.symbol}`;
  }

  /** Compact display: 125000000 LBP -> "125M LBP". Display only. */
  function formatCompact(minor, code) {
    const c = cur(code);
    const major = Number(minor) / 10 ** c.minor;
    const abs = Math.abs(major);
    let s;
    if (abs >= 1e9) s = (major / 1e9).toFixed(abs >= 1e10 ? 0 : 1) + 'B';
    else if (abs >= 1e6) s = (major / 1e6).toFixed(abs >= 1e7 ? 0 : 1) + 'M';
    else if (abs >= 1e3) s = (major / 1e3).toFixed(abs >= 1e5 ? 0 : 1) + 'K';
    else return formatMinor(minor, code);
    s = s.replace('.0', '');
    return c.prefix ? c.symbol + s : s + ' ' + c.symbol;
  }

  /** Minor units back into an input-friendly string ("12.50"). */
  function toInput(minor, code) {
    return formatScaled(Number(minor) || 0, cur(code).minor, { group: false });
  }

  function formatRate(micros) {
    return formatScaled(micros, RATE_DECIMALS, { trim: true });
  }
  function rateToInput(micros) {
    return formatScaled(micros, RATE_DECIMALS, { trim: true, group: false });
  }

  /** Integer division of BigInts with an explicit rounding mode. */
  function divRound(num, den, rounding) {
    if (den === 0n) throw new Error('Division by zero');
    const neg = (num < 0n) !== (den < 0n);
    const n = num < 0n ? -num : num;
    const d = den < 0n ? -den : den;
    let q = n / d;
    const r = n % d;
    if (r !== 0n) {
      if (rounding === 'up') q += 1n;
      else if (rounding === 'half-up' && r * 2n >= d) q += 1n;
      // 'down' truncates toward zero
    }
    return neg ? -q : q;
  }

  /**
   * Convert minor units between currencies.
   * mode 'multiply': to = from × rate   (rate = units of `to` per 1 `from`)
   * mode 'divide':   to = from ÷ rate   (rate = units of `from` per 1 `to`)
   */
  function convert(amountMinor, from, to, rateMicros, mode = 'multiply', rounding = 'down') {
    const a = BigInt(amountMinor);
    const r = BigInt(rateMicros);
    if (r <= 0n) throw new Error('Rate must be greater than zero');
    const fm = pow10(cur(from).minor);
    const tm = pow10(cur(to).minor);
    const out = mode === 'multiply'
      ? divRound(a * r * tm, RATE_SCALE * fm, rounding)
      : divRound(a * RATE_SCALE * tm, r * fm, rounding);
    return toSafeNumber(out);
  }

  /** Smallest input that converts to at least `targetMinor`. */
  function requiredInput(targetMinor, from, to, rateMicros, mode = 'multiply') {
    const t = BigInt(targetMinor);
    const r = BigInt(rateMicros);
    const fm = pow10(cur(from).minor);
    const tm = pow10(cur(to).minor);
    let guess = mode === 'multiply'
      ? divRound(t * RATE_SCALE * fm, r * tm, 'up')
      : divRound(t * r * fm, RATE_SCALE * tm, 'up');
    // Guard against the floor in convert() leaving us one unit short.
    while (BigInt(convert(guess, from, to, rateMicros, mode, 'down')) < t) guess += 1n;
    return toSafeNumber(guess);
  }

  /** Basis-point share of an amount (100 bp = 1%). */
  function bpOf(minor, bp, rounding = 'half-up') {
    return toSafeNumber(divRound(BigInt(minor) * BigInt(bp), 10000n, rounding));
  }

  /** Percentage string "1.25" -> 125 bp. */
  function parsePercentBp(input) {
    const v = parseDecimal(input, 2);
    if (v > 10000n) throw new Error('Percentage cannot exceed 100%');
    return Number(v);
  }
  function bpToPercent(bp) {
    return formatScaled(bp, 2, { trim: true, group: false });
  }

  return {
    CURRENCIES, RATE_DECIMALS, RATE_SCALE,
    cur, parseDecimal, parseMinor, parseRate, formatMinor, formatCompact, toInput,
    formatRate, rateToInput, divRound, convert, requiredInput, bpOf, parsePercentBp, bpToPercent
  };
});
