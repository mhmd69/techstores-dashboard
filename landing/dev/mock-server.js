#!/usr/bin/env node
// Local dev server: serves landing/public and the mock of /api/public/* (mock-api.js)
// on http://localhost:5173 by default.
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
import { fileURLToPath } from 'node:url';
import { createMockApi } from './mock-api.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://pos-wallycell.evolve-tech.org; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export function createMockServer({ empty = false, delay = 0, origins = ['http://localhost:5173'], log = false, pageCap = 50 } = {}) {
  // Sample product photos: /uploads/sample-<kind>.webp is public/img/<kind>.webp ("phones" is the hero photo).
  const uploads = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'img')).filter((x) => x.endsWith('.webp'))) {
    const kind = f === 'hero-phones.webp' ? 'phones' : f.replace('.webp', '');
    uploads['/uploads/sample-' + kind + '.webp'] = { type: 'image/webp', body: fs.readFileSync(path.join(ROOT, 'img', f)) };
  }
  const api = createMockApi({ empty, pageCap, uploads });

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
    const p = new URL(req.url, 'http://x').pathname;
    if (log) console.log(req.method, req.url);
    try {
      if (p.startsWith('/api/') || p.startsWith('/uploads/')) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (!cors(req, res)) return;
        await api.handle(req, res, { ip: req.socket.remoteAddress || 'local' });
        return;
      }
      serveStatic(req, res, p);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end('{"error":{"code":"internal","message":"Internal error"}}'); }
    }
  });

  return { server, orders: api.orders, calls: api.calls, stock: api.stock, reset: api.reset };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 5173);
  const { server } = createMockServer({ empty: process.env.MOCK_EMPTY === '1', delay: Number(process.env.MOCK_DELAY || 0), origins: (process.env.LANDING_ORIGINS || `http://localhost:${port}`).split(','), log: process.env.MOCK_LOG === '1' });
  server.listen(port, 'localhost', () => {
    console.log(`Wallycell landing + mock API: http://localhost:${port}`);
    if (process.env.MOCK_EMPTY === '1') console.log('Mode: nothing published yet (version 0)');
  });
}
