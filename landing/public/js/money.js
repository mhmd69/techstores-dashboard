// Money is { amount, currency } with amount as an integer in the smallest unit.
// USD has 2 decimals (1250 = $12.50). LBP has none (150000 = 150,000 LBP).
// No floating point maths here: cents are split off as digits of a string.

export const CURRENCIES = ['USD', 'LBP'];

export function isMoney(m) {
  return !!m && CURRENCIES.includes(m.currency) && Number.isSafeInteger(m.amount) && m.amount >= 0;
}

function group(digits) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// The number part only, e.g. "12.50" or "150,000".
export function formatAmount(m) {
  if (!isMoney(m)) return '';
  const s = String(m.amount);
  if (m.currency === 'USD') {
    const p = s.padStart(3, '0');
    return group(p.slice(0, -2)) + '.' + p.slice(-2);
  }
  return group(s);
}

// Full display text. The currency is always shown next to the amount.
export function formatMoney(m, lang = 'en') {
  if (!isMoney(m)) return '';
  const n = formatAmount(m);
  if (m.currency === 'USD') return '$' + n;
  return lang === 'ar' ? n + ' ل.ل.' : n + ' LBP';
}

// amount × qty, still an integer. Returns null if it would not be safe.
export function multiply(m, qty) {
  if (!isMoney(m) || !Number.isSafeInteger(qty) || qty < 0) return null;
  const amount = m.amount * qty;
  return Number.isSafeInteger(amount) ? { amount, currency: m.currency } : null;
}

// Sum of money values that all share one currency. Null if they mix or overflow.
export function sum(list, currency) {
  let amount = 0;
  for (const m of list) {
    if (!isMoney(m) || m.currency !== currency) return null;
    amount += m.amount;
    if (!Number.isSafeInteger(amount)) return null;
  }
  return { amount, currency };
}
