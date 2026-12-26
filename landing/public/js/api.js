// Client for the public API (/api/public/* only). Anonymous: no cookies, no credentials.
// GETs keep the ETag and data; within max-age they are reused, after that they are
// revalidated with If-None-Match and a 304 keeps the saved copy.

export class ApiError extends Error {
  constructor({ status, code, message, details, retryAfter }) {
    super(message || code);
    this.name = 'ApiError';
    this.status = status; // 0 means no answer (network error)
    this.code = code;
    this.details = details;
    this.retryAfter = retryAfter; // seconds, or null
  }
  get retryable() {
    // No answer, or a server failure: safe to send again with the same Idempotency-Key.
    return this.status === 0 || this.status >= 500;
  }
}

export function parseRetryAfter(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (Number.isFinite(n) && n >= 0) return Math.ceil(n);
  const when = Date.parse(value);
  if (Number.isFinite(when)) return Math.max(0, Math.ceil((when - Date.now()) / 1000));
  return null;
}

function parseMaxAge(cacheControl) {
  const m = /max-age=(\d+)/i.exec(cacheControl || '');
  return m && !/no-cache|no-store/i.test(cacheControl) ? Number(m[1]) : 0;
}

async function readError(res) {
  let body = null;
  try { body = await res.json(); } catch { /* not JSON */ }
  const e = body && body.error;
  return new ApiError({
    status: res.status,
    code: (e && typeof e.code === 'string' && e.code) || (res.status >= 500 ? 'internal' : 'http_' + res.status),
    message: e && e.message,
    details: e && e.details,
    retryAfter: parseRetryAfter(res.headers.get('Retry-After')),
  });
}

const CACHE_KEY = 'wallycell.api.cache.v1';

export function createApi({ base, fetchImpl = globalThis.fetch.bind(globalThis), storage = null, now = () => Date.now() }) {
  const root = String(base || '').replace(/\/+$/, '');
  const cache = new Map();
  try {
    const saved = storage && JSON.parse(storage.getItem(CACHE_KEY) || 'null');
    if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved)) cache.set(k, v);
  } catch { /* ignore broken cache */ }

  function persist() {
    if (!storage) return;
    try {
      // Keep the newest 60 entries so sessionStorage stays small.
      const entries = [...cache.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, 60);
      storage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch { /* quota: ignore */ }
  }

  async function get(path) {
    const hit = cache.get(path);
    if (hit && now() - hit.at < hit.maxAge * 1000) return hit.data;
    const headers = { Accept: 'application/json' };
    if (hit && hit.etag) headers['If-None-Match'] = hit.etag;
    let res;
    try {
      res = await fetchImpl(root + path, { method: 'GET', headers, credentials: 'omit', mode: 'cors' });
    } catch (err) {
      throw new ApiError({ status: 0, code: 'network', message: String(err && err.message || err) });
    }
    if (res.status === 304 && hit) {
      hit.at = now();
      hit.maxAge = parseMaxAge(res.headers.get('Cache-Control')) || hit.maxAge;
      hit.etag = res.headers.get('ETag') || hit.etag;
      persist();
      return hit.data;
    }
    if (!res.ok) throw await readError(res);
    const data = await res.json();
    const etag = res.headers.get('ETag');
    const maxAge = parseMaxAge(res.headers.get('Cache-Control'));
    if (etag || maxAge) {
      cache.set(path, { data, etag, maxAge, at: now() });
      persist();
    }
    return data;
  }

  function query(params) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
    const s = q.toString();
    return s ? '?' + s : '';
  }

  return {
    base: root,
    store: () => get('/api/public/store'),
    content: () => get('/api/public/content'),
    products: ({ search, category, limit = 24, cursor } = {}) => get('/api/public/products' + query({ search, category, limit, cursor })),
    product: (id) => get('/api/public/products/' + encodeURIComponent(id)),

    // One POST. The caller owns the Idempotency-Key and reuses it on retry.
    async placeOrder(body, idempotencyKey) {
      let res;
      try {
        res = await fetchImpl(root + '/api/public/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(body),
          credentials: 'omit',
          mode: 'cors',
        });
      } catch (err) {
        throw new ApiError({ status: 0, code: 'network', message: String(err && err.message || err) });
      }
      if (!res.ok) throw await readError(res);
      let order;
      try { order = await res.json(); } catch {
        throw new ApiError({ status: res.status, code: 'internal', message: 'Bad response body' });
      }
      return { order, replay: res.headers.get('Idempotent-Replay') === 'true' };
    },

    resolve(path) {
      // logoUrl and image blocks can be paths on the API host.
      return resolveAssetUrl(root, path);
    },
  };
}

export function resolveAssetUrl(root, value) {
  if (typeof value !== 'string' || !value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/') && !value.startsWith('//')) return root + value;
  return null;
}
