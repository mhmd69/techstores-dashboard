#!/usr/bin/env node
// Local dev server: serves landing/public and a mock of /api/public/* built from
// docs/API-CONTRACT.md, on http://localhost:5173 by default.
//
//   node dev/mock-server.js               # normal data
//   MOCK_EMPTY=1 node dev/mock-server.js  # nothing published yet (version 0)
//   PORT=5180 MOCK_DELAY=400 node dev/mock-server.js
//
// Test phone numbers for the order form:
//   70 000 429  -> 429 rate_limited with Retry-After: 5
//   70 000 500  -> first try of each Idempotency-Key fails with 500, the retry succeeds
//   any number  -> after 3 open orders, 429 too_many_open_orders

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PRODUCTS, STORE, CONTENT, LOGO_SVG } from './mock-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://pos-wallycell.evolve-tech.org; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL = /[\u0000-\u001F\u007F]/;
const CONTROL_BUT_NL = /[\u0000-\u0009\u000B-\u001F\u007F]/;

export function createMockServer({ empty = false, delay = 0, origins = ['http://localhost:5173'], log = false, pageCap = 50 } = {}) {
  const stock = new Map(PRODUCTS.map((p) => [p.id, p.stock]));
  const idem = new Map(); // key -> { fp, status, body }
  const failedOnce = new Set();
  const orders = [];
  const hits = new Map(); // ip|bucket -> [timestamps]
  const calls = []; // request log for tests

  const publicProduct = (p) => ({ id: p.id, name: p.name, nameAr: p.nameAr, category: p.category, price: p.price, inStock: (stock.get(p.id) || 0) > 0 });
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
    const etag = 'W/"' + crypto.createHash('sha1').update(text).digest('base64url').slice(0, 20) + '"';
    const headers = { ETag: etag, 'Cache-Control': 'public, max-age=60', ...rl };
    if (req.headers['if-none-match'] === etag) return send(res, 304, undefined, headers);
    return send(res, 200, data, headers);
  }

  function cors(req, res) {
    const origin = req.headers.origin;
    if (!origin) return true;
    if (!origins.includes(origin)) return true; // no CORS headers: the browser blocks it
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Expose-Headers', 'ETag, Idempotent-Replay, Retry-After, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key, If-None-Match', 'Access-Control-Max-Age': '600' });
      res.end();
      return false;
    }
    return true;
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

  async function readBody(req, max) {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > max) return { tooBig: true };
      chunks.push(c);
    }
    return { text: Buffer.concat(chunks).toString('utf8') };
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
      id: crypto.randomUUID(),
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

  function serveStatic(req, res, pathname) {
    let rel = decodeURIComponent(pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    let file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep) && file !== ROOT) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // Like Cloudflare Pages with no 404.html: unknown paths get the app shell.
      if (path.extname(rel)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      file = path.join(ROOT, 'index.html');
    }
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const ip = req.socket.remoteAddress || 'local';
    const p = url.pathname;
    if (log) console.log(req.method, req.url);
    try {
      if (p.startsWith('/api/') || p.startsWith('/uploads/')) {
        calls.push({ method: req.method, path: p + url.search, headers: { ...req.headers }, at: Date.now() });
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (!cors(req, res)) return;
      }
      if (p === '/uploads/logo.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(LOGO_SVG); return; }
      if (!p.startsWith('/api/')) return serveStatic(req, res, p);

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
            offset = JSON.parse(Buffer.from(c, 'base64url').toString()).o;
            if (!Number.isInteger(offset) || offset < 0) throw new Error('bad');
          } catch { return err(res, 400, 'invalid_cursor', 'Invalid cursor', undefined, rlh); }
        }
        let items = empty ? [] : listed();
        if (search) { const s = search.toLowerCase(); items = items.filter((x) => x.name.toLowerCase().includes(s) || (x.nameAr || '').includes(search)); }
        if (category) items = items.filter((x) => x.category === category);
        const size = Math.min(lim, pageCap); // pageCap lets tests see several pages
        const page = items.slice(offset, offset + size).map(publicProduct);
        const next = offset + size < items.length ? Buffer.from(JSON.stringify({ o: offset + size })).toString('base64url') : null;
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
    } catch (e) {
      console.error(e);
      if (!res.headersSent) err(res, 500, 'internal', 'Internal error');
    }
  });

  return { server, orders, calls, stock, reset() { orders.length = 0; calls.length = 0; idem.clear(); hits.clear(); failedOnce.clear(); for (const p of PRODUCTS) stock.set(p.id, p.stock); } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5173);
  const { server } = createMockServer({ empty: process.env.MOCK_EMPTY === '1', delay: Number(process.env.MOCK_DELAY || 0), origins: (process.env.LANDING_ORIGINS || `http://localhost:${port}`).split(','), log: process.env.MOCK_LOG === '1' });
  server.listen(port, 'localhost', () => {
    console.log(`Wallycell landing + mock API: http://localhost:${port}`);
    if (process.env.MOCK_EMPTY === '1') console.log('Mode: nothing published yet (version 0)');
  });
}
