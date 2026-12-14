/*
 * Code 128 barcode → SVG (no library, works offline). Used for IMEI stickers on phone boxes.
 * Digits are packed in pairs (code set C) so a 15-digit IMEI stays short enough for a 50 mm label;
 * other text uses code set B. Any standard 1D scanner reads Code 128.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSBarcode = api;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  // bar/space widths for symbol values 0–106 (106 = stop, 7 elements)
  const P = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
    '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
    '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
    '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
    '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
    '114131 311141 411131 211412 211214 211232 2331112').split(' ');
  const START_B = 104, START_C = 105, CODE_B = 100, CODE_C = 99, STOP = 106;

  /** Symbol values (with start, checksum and stop) for a text. */
  function encode(text) {
    const s = String(text);
    if (!s.length) throw new Error('Nothing to encode');
    if (/[^\x20-\x7e]/.test(s)) throw new Error('Only plain characters can be encoded');
    const vals = [];
    let set = null, i = 0;
    const digitRun = (k) => { let n = 0; while (k + n < s.length && /\d/.test(s[k + n])) n++; return n; };
    while (i < s.length) {
      const run = digitRun(i);
      // use C for 4+ digits (or a whole all-digit text of 2+), in even pairs
      if (run >= 4 || (run >= 2 && run === s.length - i && (set === 'C' || i === 0))) {
        if (set !== 'C') { vals.push(set ? CODE_C : START_C); set = 'C'; }
        const pairs = Math.floor(run / 2);
        for (let k = 0; k < pairs; k++) { vals.push(Number(s.substr(i, 2))); i += 2; }
        continue;
      }
      if (set !== 'B') { vals.push(set ? CODE_B : START_B); set = 'B'; }
      vals.push(s.charCodeAt(i) - 32); i++;
    }
    const check = vals.reduce((a, v, k) => a + v * (k === 0 ? 1 : k), 0) % 103;
    return [...vals, check, STOP];
  }

  /** Module widths (bar, space, bar, …) including the 10-module quiet zones. */
  function modules(text) {
    return encode(text).map((v) => P[v]).join('').split('').map(Number);
  }

  /** SVG string. opts.height in modules units (default 40), opts.quiet modules each side (default 10). */
  function svg(text, opts = {}) {
    const w = modules(text), quiet = opts.quiet ?? 10, h = opts.height ?? 40;
    let x = quiet, bars = '';
    w.forEach((n, k) => { if (k % 2 === 0) bars += `M${x} 0h${n}v${h}h-${n}z`; x += n; });
    const total = x + quiet;
    return `<svg class="barcode" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${h}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ${String(text).replace(/[<>&"]/g, '')}"><rect width="${total}" height="${h}" fill="#fff"/><path d="${bars}" fill="#000"/></svg>`;
  }

  return { encode, modules, svg, PATTERNS: P };
}));
