// QA crawl of the TechStore dashboard through the Playwright MCP server.
// Phase A: every page and tab, in English desktop, English phone and Arabic dark phone:
//          console errors, broken text (undefined/NaN/[object]), horizontal overflow, unnamed buttons, screenshots.
// Phase B: on every page and tab (English desktop), click every button in the page content
//          (fresh state each time), record JS errors, what opened, and submit any opened form empty.
// Usage: node qa-crawl.js <out-dir> [A|B|AB]
const fs = require('fs');
const path = require('path');
const { connect } = require('./mcp-client.js');

const URL0 = process.env.APP_URL || 'file://' + path.resolve(__dirname, '../../index.html');
const OUT = process.argv[2] || './qa-out';
const PHASES = process.argv[3] || 'AB';
const WORKER = Number(process.argv[4] || 0), WORKERS = Number(process.argv[5] || 1);
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(path.join(OUT, 'log.txt'), s + '\n'); };
const findings = [];
const add = (f) => { findings.push(f); log('  !!', f.severity, f.where, '—', f.what); };

const CHECK_JS = `() => {
  const W = document.documentElement.clientWidth;
  const main = document.querySelector('#content');
  const txt = main ? main.innerText : '';
  const bad = [];
  for (const re of [/\\bundefined\\b/, /\\bNaN\\b/, /\\[object [A-Za-z]+\\]/, /\\bnull\\b/, /Invalid Date/, /\\$-?Infinity/, /\\{n\\}/]) { const m = txt.match(new RegExp('.{0,30}' + re.source + '.{0,30}')); if (m) bad.push(m[0].replace(/\\s+/g, ' ')); }
  const over = [...document.querySelectorAll('#content *, .topbar *')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === 'auto' || ox === 'scroll' || ox === 'hidden') return false; } const cs = getComputedStyle(e); if (cs.position === 'fixed') return false; return r.right > W + 2 || r.left < -2; })
    .slice(0, 4).map((e) => (e.tagName.toLowerCase() + '.' + String(e.className).split(' ').slice(0, 2).join('.') + ' "' + (e.innerText || '').trim().slice(0, 25) + '" right=' + Math.round(e.getBoundingClientRect().right)));
  const docOver = document.documentElement.scrollWidth > W + 1;
  const unnamed = [...document.querySelectorAll('#content button, .topbar button')].filter((b) => b.offsetParent && !(b.innerText || '').trim() && !b.getAttribute('aria-label') && !b.title).length;
  const brokenImg = [...document.querySelectorAll('#content img')].filter((i) => i.complete && i.naturalWidth === 0 && !/^https?:/.test(i.src)).length;
  let latin = [];
  if (document.documentElement.dir === 'rtl' && main) {
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    let n; while ((n = walker.nextNode())) { const t = n.nodeValue.trim(); const el = n.parentElement; if (!t || !el || !el.offsetParent || el.closest('.mono,input,code,[dir=ltr],.cellsub,.brandmark')) continue;
      if (/[A-Za-z]{4,}\\s+[A-Za-z]{3,}/.test(t) && !/[\\u0600-\\u06FF]/.test(t) && !/^(TechStore|USD|LBP|EUR|IMEI|iPhone|Galaxy|Samsung|Apple|Pixel|Western|MoneyGram|Whish|OMT|Netflix|Shahid|Spotify|Alfa|touch|PUBG|ChatGPT|Google|Xbox|PlayStation|AirPods|MacBook|USB)/i.test(t)) latin.push(t.slice(0, 40)); }
  }
  return { title: document.title, hash: location.hash, bad, over, docOver, unnamed, brokenImg, latin: [...new Set(latin)].slice(0, 6), modal: !!document.querySelector('#modalback.open') };
}`;

async function fresh(c, hashPath, prefs) {
  await c.call('browser_navigate', { url: 'about:blank' });
  await c.call('browser_navigate', { url: URL0 + '#/overview' });
  await c.call('browser_evaluate', { function: `() => { localStorage.clear(); ${prefs ? `localStorage.setItem('techstore_ui_prefs', ${JSON.stringify(JSON.stringify(prefs))});` : ''} }` });
  await c.call('browser_navigate', { url: 'about:blank' });
  await c.call('browser_navigate', { url: URL0 + '#/' + hashPath });
}
async function errorsSince(c) {
  const t = await c.call('browser_console_messages', { level: 'error' });
  return t.split('\n').filter((l) => /^\s*-?\s*\[?(ERROR|error)|TypeError|ReferenceError|SyntaxError|Uncaught|is not (a function|defined)/.test(l) && !/ERR_|net::|favicon|fonts\.g|Failed to load resource/.test(l)).map((l) => l.trim().slice(0, 300));
}
const evalJson = async (c, fn) => { const t = await c.call('browser_evaluate', { function: fn }); const m = t.match(/### Result\n([\s\S]*?)(\n###|$)/); try { return JSON.parse(m ? m[1].trim() : t); } catch (e) { return { raw: (m ? m[1] : t).slice(0, 300) }; } };

(async () => {
  const c = await connect(['--snapshot-mode', 'none']);
  await c.call('browser_navigate', { url: URL0 + '#/overview' });
  const routes = await evalJson(c, `() => { const r = []; NAV.forEach(([g, list]) => list.forEach(([id]) => { r.push(id); const t = (typeof TAB_NAMES !== 'undefined' && TAB_NAMES[id]) || {}; Object.keys(t).forEach((k) => r.push(id + '/' + k)); })); return [...new Set(r)]; }`);
  log('ROUTES', routes.length, routes.join(' '));
  fs.writeFileSync(path.join(OUT, 'routes.json'), JSON.stringify(routes));

  /* ---------- Phase A ---------- */
  if (PHASES.includes('A')) {
    const variants = [['en-desktop', 1366, 900, { lang: 'en' }], ['en-phone', 390, 844, { lang: 'en' }], ['ar-phone-dark', 390, 844, { lang: 'ar', theme: 'dark' }], ['en-tablet', 768, 1024, { lang: 'en' }]];
    for (const [vn, w, h, prefs] of variants) {
      await c.call('browser_resize', { width: w, height: h });
      log('== Phase A', vn);
      for (const r of routes) {
        await fresh(c, r, prefs);
        await c.call('browser_wait_for', { time: 0.4 });
        const errs = await errorsSince(c);
        const ck = await evalJson(c, CHECK_JS);
        const where = `${vn} #/${r}`;
        errs.forEach((e) => add({ severity: 'error', where, what: 'JS error: ' + e }));
        (ck.bad || []).forEach((b) => add({ severity: 'bug', where, what: 'Broken text: "' + b + '"' }));
        if (ck.docOver) add({ severity: 'layout', where, what: 'Page scrolls sideways. ' + (ck.over || []).join(' | ') });
        else (ck.over || []).forEach((o) => add({ severity: 'layout', where, what: 'Element outside the screen: ' + o }));
        if (ck.unnamed) add({ severity: 'a11y', where, what: ck.unnamed + ' icon button(s) without a label' });
        if (ck.brokenImg) add({ severity: 'bug', where, what: ck.brokenImg + ' broken image(s)' });
        if ((ck.latin || []).length) add({ severity: 'i18n', where, what: 'English left in Arabic: ' + ck.latin.join(' / ') });
        if (vn !== 'en-tablet' && !r.includes('/')) await c.call('browser_take_screenshot', { filename: path.resolve(OUT, 'shots', `${vn}-${r.replace(/\//g, '_')}.png`), fullPage: false }).catch(() => {});
        log('  ok', where, ck.title || '');
      }
    }
  }

  /* ---------- Phase B ---------- */
  if (PHASES.includes('B')) {
    await c.call('browser_resize', { width: 1366, height: 900 });
    log('== Phase B (click every button)');
    let clicks = 0; const done = new Set();
    for (const r of routes.filter((x, i) => (process.env.ONLY ? x === process.env.ONLY : i % WORKERS === WORKER))) {
      await fresh(c, r, { lang: 'en' });
      const snap = await c.call('browser_snapshot', {});
      const pg = r.split('/')[0];
      const items = targets(snap).filter((x) => !done.has(pg + '|' + x.key));
      items.forEach((x) => done.add(pg + '|' + x.key));
      log(`  #/${r}: ${items.length} controls`);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        await c.call('browser_navigate', { url: 'about:blank' }); await c.call('browser_navigate', { url: URL0 + '#/' + r });
        const s2 = await c.call('browser_snapshot', {});
        let now = targets(s2).find((x) => x.key === it.key);
        if (!now) { // a click changed language or similar: back to English and try again
          await c.call('browser_evaluate', { function: `() => { const p = JSON.parse(localStorage.getItem('techstore_ui_prefs') || '{}'); p.lang = 'en'; localStorage.setItem('techstore_ui_prefs', JSON.stringify(p)); }` });
          await c.call('browser_navigate', { url: 'about:blank' }); await c.call('browser_navigate', { url: URL0 + '#/' + r });
          now = targets(await c.call('browser_snapshot', {})).find((x) => x.key === it.key);
          if (!now) { add({ severity: 'warn', where: `#/${r} → ${it.role} "${it.name}"`, what: 'Control not found again after reload (skipped)' }); continue; }
        }
        const where = `#/${r} → ${it.role} "${it.name}"`;
        let out = '';
        try { out = await c.call('browser_click', { element: it.role + ' ' + it.name, target: now.ref }); } catch (e) { out = String(e.message); if (!/dialog|modal state/i.test(out)) { add({ severity: 'warn', where, what: 'Could not click: ' + out.slice(0, 160) }); continue; } }
        clicks++;
        if (/File chooser/i.test(out)) { await c.call('browser_file_upload', { paths: [process.env.QA_FILE || path.join(__dirname, 'qa-logo.png')] }).catch((e) => add({ severity: 'warn', where, what: 'upload failed ' + e.message.slice(0, 100) })); await c.call('browser_wait_for', { time: 0.8 }); out += ' (uploaded test file)'; }
        else if (/Modal state|dialog/i.test(out)) { await c.call('browser_handle_dialog', { accept: true }).catch(() => {}); }
        await c.call('browser_wait_for', { time: 0.3 });
        let errs = await errorsSince(c);
        const st = await evalJson(c, `() => { const m = document.querySelector('#modalback.open .modal'); const t = document.querySelector('.toast:last-child'); return { hash: location.hash, modal: m ? (m.querySelector('h2, .modalhead') || {}).innerText : '', toast: t ? t.innerText : '', primary: m ? [...m.querySelectorAll('.modalfoot .btn.primary, .modalfoot .btn:last-child')].map((b) => b.innerText.trim()).filter(Boolean)[0] || '' : '' }; }`);
        errs.forEach((e) => add({ severity: 'error', where, what: 'JS error after click: ' + e }));
        const ck = await evalJson(c, CHECK_JS);
        (ck.bad || []).forEach((b) => add({ severity: 'bug', where, what: 'Broken text after click: "' + b + '"' }));
        let res = (/uploaded test file/.test(out) ? '[uploaded test file] ' : '') + (st.modal ? `opened "${String(st.modal).split('\n')[0]}"` : st.hash !== '#/' + r ? `went to ${st.hash}` : st.toast ? `toast "${st.toast}"` : 'no visible change');
        // Try the opened form: submit it empty (should show errors or work, never crash)
        if (st.modal && st.primary && !/close|print|cancel|done/i.test(st.primary)) {
          const out2 = await c.call('browser_evaluate', { function: `() => { const m = document.querySelector('#modalback.open .modal'); const b = [...m.querySelectorAll('.modalfoot .btn.primary')].pop() || [...m.querySelectorAll('.modalfoot .btn')].pop(); b.click(); return 'clicked ' + b.innerText.trim(); }` }).catch((e) => String(e.message));
          if (/Modal state|dialog/i.test(out2)) await c.call('browser_handle_dialog', { accept: true }).catch(() => {});
          await c.call('browser_wait_for', { time: 0.3 });
          const e2 = await errorsSince(c);
          e2.filter((e) => !errs.includes(e)).forEach((e) => add({ severity: 'error', where: where + ' → submit "' + st.primary + '"', what: 'JS error on empty submit: ' + e }));
          const st2 = await evalJson(c, `() => ({ errs: [...document.querySelectorAll('#modalback.open .ferr, #modalback.open .err, #modalback.open [data-err]')].map((e) => e.innerText.trim()).filter(Boolean).slice(0, 3), open: !!document.querySelector('#modalback.open'), toast: (document.querySelector('.toast:last-child') || {}).innerText || '' })`);
          res += ` · empty "${st.primary}": ${st2.errs && st2.errs.length ? 'shows errors (' + st2.errs.join('; ') + ')' : st2.open ? 'stays open' + (st2.toast ? ', toast "' + st2.toast + '"' : ', NO message') : 'closed' + (st2.toast ? ', toast "' + st2.toast + '"' : '')}`;
          if (st2.open && !(st2.errs && st2.errs.length) && !st2.toast) add({ severity: 'ux', where: where + ' → "' + st.primary + '"', what: 'Empty form: nothing happens and no message tells the user what is missing' });
          if (!st2.open && /save|record|add|sell|create|send|confirm/i.test(st.primary) && !/close|done/i.test(st.primary)) add({ severity: 'check', where: where + ' → "' + st.primary + '"', what: 'Empty form was accepted and closed: ' + (st2.toast || '(no message)') });
        }
        log('    ·', where, '→', res);
      }
    }
    log('clicks', clicks);
  }
  fs.writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify(findings, null, 1));
  log('DONE findings', findings.length);
  c.close();
})().catch((e) => { log('FATAL', e.stack || e); process.exit(1); });

/** Buttons, tabs and clickable rows inside the main content, from an MCP snapshot. Duplicate names count once. */
function targets(snap) {
  const lines = snap.split('\n');
  const mi = lines.findIndex((l) => /- main\b/.test(l));
  if (mi < 0) return [];
  const ind = lines[mi].search(/\S/);
  const out = [], seen = new Map();
  for (let i = mi + 1; i < lines.length; i++) {
    const l = lines[i]; const d = l.search(/\S/);
    if (d <= ind && l.trim()) break;
    const m = l.match(/- (button|tab|link|row|checkbox|switch|menuitem) "([^"]*)"[^\n]*\[ref=([a-z0-9]+)\]/);
    if (!m) continue;
    if (m[1] === 'row' && !/cursor=pointer/.test(l)) continue;
    if (m[1] === 'link' && /Skip to content/.test(m[2])) continue;
    const name = m[2].replace(/\s+/g, ' ').slice(0, 60);
    const base = m[1] + ':' + (m[1] === 'row' ? 'row' : name.replace(/[\d$,.]+/g, '#'));
    const n = (seen.get(base) || 0) + 1; seen.set(base, n);
    if (n > (m[1] === 'row' ? 2 : 1)) continue;
    out.push({ role: m[1], name, ref: m[3], key: base + '#' + n });
  }
  return out;
}
