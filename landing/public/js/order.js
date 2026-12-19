// Building and sending an order.
//
// Idempotency-Key rules (from the API guide):
// - one UUID v4 per order attempt, made when the customer presses Send;
// - kept in sessionStorage with the exact body, so a retry, a double click or a reload
//   sends the SAME key with the SAME body;
// - if anything in the body changes, a new key is made;
// - after a 201 the key is thrown away.

const KEY = 'wallycell.order.attempt.v1';

export const LIMITS = { name: 200, phone: 32, address: 500, notes: 1000 };

// Lebanese local (03 123 456, 71 123 456) or international (+961 3 123 456).
// Spaces and dashes allowed. The server is the final judge (422 invalid_phone).
export function phoneLooksValid(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > LIMITS.phone) return false;
  if (!/^\+?[0-9][0-9\s-]*$/.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

// The API refuses control characters (only \n is allowed, in address and notes).
function clean(s, { multiline = false } = {}) {
  let v = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  v = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '');
  if (!multiline) v = v.replace(/\n+/g, ' ');
  return v.trim();
}

export function validate(form) {
  const errors = {};
  const name = clean(form.name);
  if (!name) errors.name = 'checkout.nameRequired';
  else if (name.length > LIMITS.name) errors.name = 'checkout.nameTooLong';
  const phone = clean(form.phone);
  if (!phone) errors.phone = 'checkout.phoneRequired';
  else if (!phoneLooksValid(phone)) errors.phone = 'checkout.phoneInvalid';
  if (clean(form.address, { multiline: true }).length > LIMITS.address) errors.address = 'checkout.tooLong';
  if (clean(form.notes, { multiline: true }).length > LIMITS.notes) errors.notes = 'checkout.tooLong';
  return errors;
}

// Lines carry only productId and qty. No prices: the server uses its own.
export function buildBody(cart, form) {
  const customer = { name: clean(form.name), phone: clean(form.phone) };
  const address = clean(form.address, { multiline: true });
  if (address) customer.address = address;
  const body = {
    customer,
    lines: cart.lines.map((l) => ({ productId: l.id, qty: l.qty })),
    currency: cart.currency,
  };
  const notes = clean(form.notes, { multiline: true });
  if (notes) body.notes = notes;
  body.website = typeof form.website === 'string' ? form.website : ''; // honeypot, empty for people
  return body;
}

// Stable text of a body, keys sorted, to tell whether it changed.
export function fingerprint(value) {
  if (Array.isArray(value)) return '[' + value.map(fingerprint).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + fingerprint(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function uuidv4(cryptoImpl = globalThis.crypto) {
  if (cryptoImpl && typeof cryptoImpl.randomUUID === 'function') return cryptoImpl.randomUUID();
  const b = new Uint8Array(16);
  cryptoImpl.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// The key for this body: the saved one if the body is unchanged, else a new one.
export function keyFor(storage, body, makeId = uuidv4) {
  const fp = fingerprint(body);
  try {
    const saved = JSON.parse(storage.getItem(KEY) || 'null');
    if (saved && saved.fp === fp && UUID_V4.test(saved.key)) return saved.key;
  } catch { /* ignore */ }
  const key = makeId();
  try { storage.setItem(KEY, JSON.stringify({ fp, key })); } catch { /* ignore */ }
  return key;
}

export function forgetKey(storage) {
  try { storage.removeItem(KEY); } catch { /* ignore */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Send with automatic retries on "no answer" or 5xx, always with the same key and body.
// 4xx errors are returned at once for the page to handle.
export async function submit(api, storage, body, { delays = [1500, 4000], onRetry = () => {}, wait = sleep } = {}) {
  const key = keyFor(storage, body);
  for (let attempt = 0; ; attempt++) {
    try {
      const result = await api.placeOrder(body, key);
      forgetKey(storage);
      return { ...result, key };
    } catch (err) {
      if (err && err.retryable && attempt < delays.length) {
        onRetry(attempt + 1, err);
        await wait(delays[attempt]);
        continue;
      }
      if (err && err.code === 'idempotency_conflict') forgetKey(storage);
      err.idempotencyKey = key;
      throw err;
    }
  }
}
