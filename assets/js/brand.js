/*
 * Store profile: name, logo, phone and address.
 * Used in the sidebar, the phone top bar, the browser tab icon, receipts, slips and box stickers.
 * Saved in this browser's preferences (techstore_ui_prefs). The logo is resized in the browser
 * to at most 256 px and saved as a PNG data URL, so it works offline and never leaves the device.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TSBrand = api;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
  const MAX_FILE = 5 * 1024 * 1024; // 5 MB before resizing
  const MAX_SIDE = 256;
  const NAME_MAX = 40;

  /** Checks a picked file (type and size). Returns an error message, or '' when it can be used. */
  function checkLogoFile(f) {
    if (!f) return 'Choose an image file';
    if (!LOGO_TYPES.includes(String(f.type).toLowerCase())) return 'Use a PNG, JPG, WEBP, GIF or SVG image';
    if (!(f.size > 0)) return 'This file is empty';
    if (f.size > MAX_FILE) return 'The image is too big (max 5 MB)';
    return '';
  }

  /** Size that fits inside max × max and keeps the shape. Never enlarges. */
  function fitSize(w, h, max = MAX_SIDE) {
    w = Number(w); h = Number(h);
    if (!(w > 0) || !(h > 0)) return { w: max, h: max };
    const k = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }

  /** Trims, collapses spaces and limits the store name. Empty → ''. */
  function cleanName(s) {
    return String(s ?? '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX);
  }

  /** One or two letters for the round mark when there is no logo ("Tech Store" → "TS", "متجر" → "م"). */
  function initials(name) {
    const words = cleanName(name).split(' ').filter(Boolean);
    if (!words.length) return 'T';
    const first = (w) => Array.from(w)[0];
    return (words.length > 1 ? first(words[0]) + first(words[1]) : first(words[0])).toUpperCase();
  }

  /** Only data:image URLs made by this app are accepted as a saved logo. */
  function isLogo(v) {
    return typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 600000;
  }

  return { checkLogoFile, fitSize, cleanName, initials, isLogo, LOGO_TYPES, MAX_FILE, MAX_SIDE, NAME_MAX };
}));

/* ---------- browser part ---------- */
if (typeof window !== 'undefined' && typeof Prefs !== 'undefined') {
  window.Brand = (() => {
    const B = TSBrand;
    const name = () => B.cleanName(Prefs.get('storeName', 'TechStore')) || 'TechStore';
    const logo = () => (B.isLogo(Prefs.get('storeLogo', '')) ? Prefs.get('storeLogo', '') : '');
    const phone = () => String(Prefs.get('storePhone', '') || '').trim();
    const address = () => String(Prefs.get('storeAddress', '') || '').trim();

    /** Round mark: the logo, or the initials on the gradient. */
    function mark(cls = '') {
      const l = logo();
      return l ? `<span class="brandmark haslogo ${cls}"><img src="${l}" alt=""></span>` : `<span class="brandmark ${cls}">${esc(B.initials(name()))}</span>`;
    }

    /** Top of every receipt and slip: logo, name, phone and address. */
    function receiptHead() {
      const l = logo(), line = [phone(), address()].filter(Boolean).join(' · ');
      return `<div class="rhead">${l ? `<img class="rlogo" src="${l}" alt="">` : ''}<h3>${esc(name().toUpperCase())}</h3>${line ? `<div class="c rcontact">${esc(line)}</div>` : ''}</div>`;
    }

    function favicon() {
      const l = logo();
      const href = l || `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#4f46e5"/><text x="16" y="21.5" font-family="Arial" font-weight="900" font-size="${B.initials(name()).length > 1 ? 13 : 18}" fill="white" text-anchor="middle">${esc(B.initials(name()))}</text></svg>`)}`;
      let el = document.querySelector('link[rel=icon]');
      if (!el) { el = document.createElement('link'); el.rel = 'icon'; document.head.appendChild(el); }
      el.href = href;
      let a = document.querySelector('link[rel=apple-touch-icon]');
      if (l) { if (!a) { a = document.createElement('link'); a.rel = 'apple-touch-icon'; document.head.appendChild(a); } a.href = l; } else if (a) a.remove();
    }

    /** Puts the name and logo everywhere the shell shows them. */
    function apply() {
      const n = name();
      document.querySelectorAll('[data-store-name]').forEach((el) => { el.textContent = n; });
      document.querySelectorAll('[data-store-mark]').forEach((el) => { el.outerHTML = mark().replace('class="brandmark', 'data-store-mark class="brandmark'); });
      favicon();
    }

    /** Reads a file, resizes it on a canvas and returns a PNG data URL (keeps transparency). */
    function readLogo(file) {
      return new Promise((resolve, reject) => {
        const err = B.checkLogoFile(file);
        if (err) { reject(new Error(err)); return; }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const { w, h } = B.fitSize(img.naturalWidth || 256, img.naturalHeight || 256);
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
            let out = c.toDataURL('image/png');
            if (out.length > 400000) out = c.toDataURL('image/webp', 0.9);
            if (!B.isLogo(out)) { reject(new Error('This image could not be used. Try a PNG or JPG.')); return; }
            resolve(out);
          } catch (e) { reject(new Error('This image could not be used. Try a PNG or JPG.')); } finally { URL.revokeObjectURL(url); }
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file is not a readable image')); };
        img.src = url;
      });
    }

    return { name, logo, phone, address, mark, receiptHead, apply, readLogo, favicon };
  })();
}
