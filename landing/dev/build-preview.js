#!/usr/bin/env node
// Builds preview/wallycell-preview.html: the whole landing page in ONE file that opens
// from disk (double-click), with the mock API built in and sample data.
// It is for looking at the design and flows only. It is never deployed and sends nothing anywhere.
//
//   node dev/build-preview.js [output.html]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'preview/wallycell-preview.html'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Our modules use a small, regular subset of ES modules, so a few rules bundle them:
// imports become reads from the registry, "export" is dropped and the names are returned.
function wrap(name, code) {
  const exported = [];
  code = code.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'\.\/([\w-]+)\.js';$/gm, (m, ns, mod) => `const ${ns} = __mods['${mod}'];`);
  code = code.replace(/^import\s+\{([^}]+)\}\s+from\s+'\.\/([\w-]+)\.js';$/gm, (m, list, mod) =>
    `const { ${list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\s+as\s+/, ': ')).join(', ')} } = __mods['${mod}'];`);
  if (/^\s*import\s/m.test(code)) throw new Error(`${name}: an import was not bundled`);
  code = code.replace(/^export\s+(async\s+function|function|const|let|class)\s+(\w+)/gm, (m, kind, id) => { exported.push(id); return `${kind} ${id}`; });
  if (/^\s*export\s/m.test(code)) throw new Error(`${name}: an export was not bundled`);
  return `__mods['${name}'] = (() => {\n${code}\nreturn { ${exported.join(', ')} };\n})();\n`;
}

// The generic photos, inlined so the preview needs no network.
const IMG_DIR = path.join(ROOT, 'public/img');
const photoAssets = Object.fromEntries(fs.readdirSync(IMG_DIR).filter((f) => f.endsWith('.webp')).sort()
  .map((f) => ['/img/' + f, 'data:image/webp;base64,' + fs.readFileSync(path.join(IMG_DIR, f)).toString('base64')]));
// The sample product photos (/uploads/sample-<kind>.webp in the mock data) are the same files: aliases, filled in at load.
const photoAliases = Object.fromEntries(Object.keys(photoAssets).map((f) => ['/uploads/sample-' + (f === '/img/hero-phones.webp' ? 'phones' : f.slice(5, -5)) + '.webp', f]));
const svgData = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const { LOGO_SVG } = await import('./mock-data.js');

const shim = `
// Preview only: answer the API from the built-in mock instead of the network.
const { createMockApi } = __mods['mock-api'];
const BASE = 'https://api.preview.invalid';
globalThis.WALLYCELL_PREVIEW = { apiBase: BASE, assets: { '/uploads/logo.svg': ${JSON.stringify(svgData(LOGO_SVG))}, ...${JSON.stringify(photoAssets)} } };
for (const [alias, file] of Object.entries(${JSON.stringify(photoAliases)})) globalThis.WALLYCELL_PREVIEW.assets[alias] = globalThis.WALLYCELL_PREVIEW.assets[file];
const mock = createMockApi({});
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.startsWith(BASE)) return realFetch(input, init);
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 180)); // feel like a network
  const headers = {};
  for (const [k, v] of Object.entries(init.headers || {})) headers[k.toLowerCase()] = String(v);
  const req = { method: init.method || 'GET', url: url.slice(BASE.length), headers, bodyText: typeof init.body === 'string' ? init.body : '' };
  let status = 200; let body = ''; const out = {};
  const res = {
    headersSent: false,
    setHeader(k, v) { out[k] = String(v); },
    writeHead(s, h) { status = s; for (const [k, v] of Object.entries(h || {})) out[k] = String(v); this.headersSent = true; },
    end(b) { body = b == null ? '' : String(b); },
  };
  await mock.handle(req, res, { ip: 'preview' });
  return new Response(status === 304 || status === 204 || body === '' ? null : body, { status, headers: out });
};
`;

const parts = [
  wrap('mock-data', fs.readFileSync(path.join(HERE, 'mock-data.js'), 'utf8')),
  wrap('mock-api', fs.readFileSync(path.join(HERE, 'mock-api.js'), 'utf8')),
  `(() => {${shim}})();\n`,
  ...['money', 'i18n', 'api', 'cart', 'order', 'content', 'description', 'config', 'fx', 'art', 'app'].map((m) => wrap(m, read(`public/js/${m}.js`))),
];
const js = ('const __mods = {};\n' + parts.join('\n')).replace(/<\/script/gi, '<\\/script');

const fontData = 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'public/fonts/alexandria-arabic.woff2')).toString('base64');
const css = read('public/css/site.css').replace('url(/fonts/alexandria-arabic.woff2)', `url(${fontData})`) + `
/* Preview only */
.preview-bar { background: #fff4dc; color: #6b4200; border-block-end: 1px solid #f1d9a6; font-size: .85rem; padding: 8px 0; }
.preview-bar .wrap { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; }
.preview-bar strong { font-weight: 800; }
.preview-bar bdi { font-weight: 700; }
`;

let html = read('public/index.html');
const swap = (a, b) => { if (!html.includes(a)) throw new Error('index.html changed: ' + a); html = html.replace(a, () => b); }; // function form: no $ patterns
swap('<link rel="stylesheet" href="/css/site.css">', `<style>\n${css}</style>`);
swap('  <script type="module" src="/js/app.js"></script>\n', '');
swap('<link rel="preconnect" href="https://pos-wallycell.evolve-tech.org" crossorigin>\n  ', '');
swap('<link rel="icon" href="/favicon.svg" type="image/svg+xml">', `<link rel="icon" href="${svgData(read('public/favicon.svg'))}" type="image/svg+xml">`);
swap('<title>Wallycell</title>', '<title>Wallycell (preview)</title>');
swap('<body>\n', `<body>
  <div class="preview-bar" role="note"><div class="wrap">
    <span><strong>Preview with sample data.</strong> Nothing here is sent to the shop.</span>
    <span>Test phones: <bdi dir="ltr">70 000 429</bdi> (wait message), <bdi dir="ltr">70 000 500</bdi> (server error, then retry).</span>
  </div></div>
`);
swap('</body>', `<script type="module">\n${js}</script>\n</body>`);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`Wrote ${path.relative(process.cwd(), OUT)} (${Math.round(html.length / 1024)} KB)`);
