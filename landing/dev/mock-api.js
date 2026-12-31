// The mock of /api/public/* as a plain request handler, with no Node-only APIs,
// so it runs both behind the dev server (mock-server.js) and inside the
// single-file preview (preview/wallycell-preview.html), where it answers fetch().
// Shapes and error codes follow docs/API-CONTRACT.md. Test data only.

import { PRODUCTS, STORE, CONTENT, LOGO_SVG } from './mock-data.js';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u001F\u007F]/;
const CONTROL_BUT_NL = /[\u0000-\u0009\u000B-\u001F\u007F]/;

// Small portable helpers (no Buffer, no node:crypto).
function hash(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}
const b64urlEncode = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlDecode = (s) => { if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad'); return atob(s.replace(/-/g, '+').replace(/_/g, '/')); };
const uuid = () => globalThis.crypto.randomUUID();

// `uploads`: optional map of /uploads/... path -> { type, body } for sample photos (the dev server passes it).
export function createMockApi({ empty = false, pageCap = 50, uploads = {} } = {}) {
  const stock = new Map(PRODUCTS.map((p) => [p.id, p.stock]));
  const idem = new Map(); // key -> { fp, status, body }
  const failedOnce = new Set();
  const orders = [];
  const hits = new Map(); // ip|bucket -> [timestamps]
  const calls = []; // request log for tests

  const publicProduct = (p) => ({ id: p.id, name: p.name, nameAr: p.nameAr, category: p.category, price: p.price, inStock: (stock.get(p.id) || 0) > 0, images: p.images || [], description: p.description || null });
  const listed = () => PRODUCTS.filter((p) => p.active !== false && p.price);

  function limit(ip, bucket, max, windowMs) {
    const k = ip + '|' + bucket;
    const now = Date.now();
    const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
    arr.push(now);
    hits.set(k, arr);
    const remaining = Math.max(0, max - arr.length);
    const reset = Math.ceil((windowMs - (now - arr[0])) / 1000);
    return { ok: arr.length <= max, max, remaining, reset };
  }

  function send(res, status, body, headers = {}) {
    const text = body === undefined ? '' : JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
    res.end(status === 304 ? undefined : text);
  }
  const err = (res, status, code, message, details, headers) => send(res, status, { error: details === undefined ? { code, message } : { code, message, details } }, headers);

  function cached(req, res, data, rl) {
    const text = JSON.stringify(data);
    const etag = 'W/"' + hash(text) + '"';
    const headers = { ETag: etag, 'Cache-Control': 'public, max-age=60', ...rl };
    if (req.headers['if-none-match'] === etag) return send(res, 304, undefined, headers);
    return send(res, 200, data, headers);
  }

  const rlHeaders = (r) => ({ 'RateLimit-Limit': String(r.max), 'RateLimit-Remaining': String(r.remaining), 'RateLimit-Reset': String(r.reset) });

  function phoneOk(p) {
    if (typeof p !== 'string' || /[A-Za-z]/.test(p)) return false;
    const s = p.replace(/[\s-]/g, '');
    return /^(\+961|00961)?0?[0-9]{7,8}$/.test(s);
  }

  function fingerprint(v) {
    if (Array.isArray(v)) return '[' + v.map(fingerprint).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + fingerprint(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }

  function validateBody(b) {
    const problems = [];
    const str = (v, path, { min = 0, max, req = false, nl = false } = {}) => {
      if (v === undefined) { if (req) problems.push({ path, message: 'Required' }); return; }
      if (typeof v !== 'string') { problems.push({ path, message: 'Expected string' }); return; }
      if (v.length < min) problems.push({ path, message: 'Too short' });
      if (max && v.length > max) problems.push({ path, message: 'Too long' });
      if ((nl ? CONTROL_BUT_NL : CONTROL).test(v)) problems.push({ path, message: 'Control characters' });
    };
    if (!b || typeof b !== 'object' || Array.isArray(b)) return [{ path: '', message: 'Expected object' }];
    if (!b.customer || typeof b.customer !== 'object') problems.push({ path: 'customer', message: 'Required' });
    else {
      str(b.customer.name, 'customer.name', { min: 1, max: 200, req: true });
      if (typeof b.customer.phone !== 'string' || b.customer.phone.length > 32) problems.push({ path: 'customer.phone', message: 'Invalid' });
      str(b.customer.address, 'customer.address', { max: 500, nl: true });
    }
    if (!Array.isArray(b.lines) || b.lines.length < 1 || b.lines.length > 20) problems.push({ path: 'lines', message: '1 to 20 lines' });
    else b.lines.forEach((l, i) => {
      if (!l || typeof l.productId !== 'string' || !l.productId || l.productId.length > 64) problems.push({ path: `lines.${i}.productId`, message: 'Invalid' });
      if (!l || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 10) problems.push({ path: `lines.${i}.qty`, message: '1 to 10' });
    });
    if (b.currency !== 'USD' && b.currency !== 'LBP') problems.push({ path: 'currency', message: 'USD or LBP' });
    str(b.notes, 'notes', { max: 1000, nl: true });
    if (b.website !== undefined && (typeof b.website !== 'string' || b.website.length > 200)) problems.push({ path: 'website', message: 'Invalid' });
    return problems;
  }

  // req.bodyText (preview) or an async iterable of byte chunks (Node request).
  async function readBody(req, max) {
    if (typeof req.bodyText === 'string') {
      return new TextEncoder().encode(req.bodyText).length > max ? { tooBig: true } : { text: req.bodyText };
    }
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > max) return { tooBig: true };
      chunks.push(c);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { all.set(c, at); at += c.length; }
    return { text: new TextDecoder().decode(all) };
  }

  async function placeOrder(req, res, ip) {
    const rlMin = limit(ip, 'orders-min', 10, 60_000);
    const rlHour = limit(ip, 'orders-hour', 30, 3_600_000);
    const rl = rlHeaders(rlMin);
    if (!rlMin.ok || !rlHour.ok) return err(res, 429, 'rate_limited', 'Too many requests, try again later', undefined, { 'Retry-After': String(rlMin.ok ? rlHour.reset : rlMin.reset), ...rl });
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return err(res, 415, 'unsupported_media_type', 'Content-Type must be application/json', undefined, rl);
    const raw = await readBody(req, 16 * 1024);
    if (raw.tooBig) return err(res, 413, 'payload_too_large', 'Request body too large', undefined, rl);
    const key = req.headers['idempotency-key'];
    if (!key) return err(res, 400, 'idempotency_key_required', 'Idempotency-Key header is required', undefined, rl);
    if (!UUID_V4.test(key)) return err(res, 400, 'idempotency_key_invalid', 'Idempotency-Key must be a UUID v4', undefined, rl);
    let body;
    try { body = JSON.parse(raw.text); } catch { return err(res, 400, 'validation_failed', 'Body is not valid JSON', [], rl); }
    const problems = validateBody(body);
    if (problems.length) return err(res, 400, 'validation_failed', 'Invalid request', problems, rl);

    const fp = fingerprint(body);
    const prev = idem.get(key);
    if (prev) {
      if (prev.fp !== fp) return err(res, 422, 'idempotency_conflict', 'Idempotency-Key was used with a different body', undefined, rl);
      return send(res, prev.status, prev.body, { 'Idempotent-Replay': 'true', ...rl });
    }

    // Test hook: the first try of a key fails like a crashed server.
    if (body.customer.phone.replace(/\D/g, '') === '70000500' && !failedOnce.has(key)) {
      failedOnce.add(key);
      return err(res, 500, 'internal', 'Internal error', undefined, rl);
    }
    if (body.customer.phone.replace(/\D/g, '') === '70000429') {
      return err(res, 429, 'rate_limited', 'Too many requests, try again later', undefined, { 'Retry-After': '5', ...rl, 'RateLimit-Remaining': '0' });
    }

    if (body.website) return err(res, 422, 'rejected', 'Rejected', undefined, rl);
    if (!phoneOk(body.customer.phone)) return err(res, 422, 'invalid_phone', 'Phone number is not valid', undefined, rl);
    const seen = new Set();
    for (const l of body.lines) {
      if (seen.has(l.productId)) return err(res, 422, 'duplicate_line', 'Product listed twice', { productId: l.productId }, rl);
      seen.add(l.productId);
    }
    const lines = [];
    for (const l of body.lines) {
      const p = PRODUCTS.find((x) => x.id === l.productId && x.active !== false);
      if (!p) return err(res, 422, 'unknown_product', 'Unknown product', { productId: l.productId }, rl);
      if (!p.price) return err(res, 422, 'unpriced_product', 'Product has no price', { productId: l.productId }, rl);
      if (p.price.currency !== body.currency) return err(res, 422, 'currency_mismatch', 'Product is not priced in the requested currency', { productId: l.productId }, rl);
      lines.push({ p, qty: l.qty });
    }
    for (const { p, qty } of lines) {
      if ((stock.get(p.id) || 0) < qty) return err(res, 409, 'out_of_stock', 'Product is out of stock', { productId: p.id }, rl);
    }
    const phoneKey = body.customer.phone.replace(/\D/g, '').replace(/^(00961|961)/, '').replace(/^0/, '');
    if (orders.filter((o) => o.phoneKey === phoneKey && o.status === 'new').length >= 3) {
      return err(res, 429, 'too_many_open_orders', 'Too many open orders for this phone', undefined, rl);
    }
    for (const { p, qty } of lines) stock.set(p.id, stock.get(p.id) - qty);
    const number = orders.length + 1;
    const outLines = lines.map(({ p, qty }) => ({ productId: p.id, name: p.name, qty, unitPrice: { ...p.price }, lineTotal: { amount: p.price.amount * qty, currency: p.price.currency } }));
    const order = {
      id: uuid(),
      number,
      reference: 'W-' + String(number).padStart(6, '0'),
      status: 'new',
      currency: body.currency,
      total: { amount: outLines.reduce((s, l) => s + l.lineTotal.amount, 0), currency: body.currency },
      lines: outLines,
      createdAt: new Date().toISOString(),
    };
    orders.push({ ...order, phoneKey, request: body });
    idem.set(key, { fp, status: 201, body: order });
    return send(res, 201, order, rl);
  }

  // Answers one request on res (writeHead/setHeader/end). Returns false if the path is not the API's.
  async function handle(req, res, { ip = 'local' } = {}) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (!p.startsWith('/api/') && !p.startsWith('/uploads/')) return false;
    calls.push({ method: req.method, path: p + url.search, headers: { ...req.headers }, at: Date.now() });
    if (p === '/uploads/logo.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(LOGO_SVG); return true; }
    if (uploads[p]) { res.writeHead(200, { 'Content-Type': uploads[p].type, 'Cache-Control': 'public, max-age=60' }); res.end(uploads[p].body); return true; }
    if (p.startsWith('/uploads/')) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return true; }
    await route();
    return true;

    async function route() {
      if (p === '/api/public/orders') {
        if (req.method !== 'POST') return err(res, 405, 'method_not_allowed', 'Method not allowed');
        return await placeOrder(req, res, ip);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return err(res, 405, 'method_not_allowed', 'Method not allowed');
      const rl = limit(ip, 'reads', 120, 60_000);
      const rlh = rlHeaders(rl);
      if (!rl.ok) return err(res, 429, 'rate_limited', 'Too many requests, try again later', undefined, { 'Retry-After': String(rl.reset), ...rlh });

      if (p === '/api/public/store') return cached(req, res, empty ? { version: 0, profile: null } : STORE, rlh);
      if (p === '/api/public/content') return cached(req, res, empty ? { version: 0, blocks: [] } : CONTENT, rlh);
      if (p === '/api/public/products') {
        const q = url.searchParams;
        const search = q.get('search');
        const category = q.get('category');
        const lim = q.has('limit') ? Number(q.get('limit')) : 24;
        if (!Number.isInteger(lim) || lim < 1 || lim > 50) return err(res, 400, 'validation_failed', 'limit must be 1 to 50', [{ path: 'limit' }], rlh);
        if ((search !== null && (search.length < 1 || search.length > 100)) || (category !== null && (category.length < 1 || category.length > 100))) return err(res, 400, 'validation_failed', 'Invalid query', [], rlh);
        let offset = 0;
        if (q.has('cursor')) {
          const c = q.get('cursor');
          try {
            if (c.length > 32) throw new Error('long');
            offset = JSON.parse(b64urlDecode(c)).o;
            if (!Number.isInteger(offset) || offset < 0) throw new Error('bad');
          } catch { return err(res, 400, 'invalid_cursor', 'Invalid cursor', undefined, rlh); }
        }
        let items = empty ? [] : listed();
        if (search) { const s = search.toLowerCase(); items = items.filter((x) => x.name.toLowerCase().includes(s) || (x.nameAr || '').includes(search)); }
        if (category) items = items.filter((x) => x.category === category);
        const size = Math.min(lim, pageCap); // pageCap lets tests see several pages
        const page = items.slice(offset, offset + size).map(publicProduct);
        const next = offset + size < items.length ? b64urlEncode(JSON.stringify({ o: offset + size })) : null;
        return cached(req, res, { items: page, nextCursor: next }, rlh);
      }
      const m = /^\/api\/public\/products\/([^/]{1,64})$/.exec(p);
      if (m) {
        const id = decodeURIComponent(m[1]);
        const prod = empty ? null : listed().find((x) => x.id === id);
        if (!prod) return err(res, 404, 'not_found', 'Not found', undefined, rlh);
        return cached(req, res, publicProduct(prod), rlh);
      }
      return err(res, 404, 'not_found', 'Not found', undefined, rlh);
    }
  }

  return { handle, orders, calls, stock, reset() { orders.length = 0; calls.length = 0; idem.clear(); hits.clear(); failedOnce.clear(); for (const p of PRODUCTS) stock.set(p.id, p.stock); } };
}
