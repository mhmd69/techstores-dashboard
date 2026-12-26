// Cart rules. A cart holds one currency only (the API rejects mixed carts with
// 422 currency_mismatch), at most 20 lines and 1 to 10 of each product.
// The saved price is only for the preview; the server prices the order itself.

import { isMoney, multiply, sum } from './money.js';

export const MAX_QTY = 10;
export const MAX_LINES = 20;
const KEY = 'wallycell.cart.v1';

export function emptyCart() {
  return { currency: null, lines: [] };
}

// Only the main photo path is kept, for the cart lines. Nothing here is trusted: it is re-read from the API.
const mainPhoto = (list) => (Array.isArray(list) && typeof list[0] === 'string' && list[0].length <= 500 ? [list[0]] : []);

function snapshot(p) {
  return { name: String(p.name || ''), nameAr: p.nameAr || null, category: p.category || null, price: isMoney(p.price) ? { ...p.price } : null, inStock: !!p.inStock, images: mainPhoto(p.images) };
}

// Why a product cannot be added, or null if it can.
export function addBlocker(cart, product, qty = 1) {
  if (!product || !isMoney(product.price)) return 'unpriced';
  if (!product.inStock) return 'out_of_stock';
  if (cart.currency && cart.currency !== product.price.currency) return 'currency_mismatch';
  const line = cart.lines.find((l) => l.id === product.id);
  if (!line && cart.lines.length >= MAX_LINES) return 'max_lines';
  if ((line ? line.qty : 0) + qty > MAX_QTY) return 'max_qty';
  return null;
}

export function add(cart, product, qty = 1) {
  const why = addBlocker(cart, product, qty);
  if (why) return { cart, error: why };
  const lines = cart.lines.map((l) => ({ ...l }));
  const line = lines.find((l) => l.id === product.id);
  if (line) { line.qty += qty; line.item = snapshot(product); }
  else lines.push({ id: product.id, qty, item: snapshot(product) });
  return { cart: { currency: product.price.currency, lines }, error: null };
}

export function setQty(cart, id, qty) {
  const q = Math.max(1, Math.min(MAX_QTY, Math.trunc(Number(qty)) || 1));
  return { ...cart, lines: cart.lines.map((l) => (l.id === id ? { ...l, qty: q } : l)) };
}

export function remove(cart, id) {
  const lines = cart.lines.filter((l) => l.id !== id);
  return { currency: lines.length ? cart.currency : null, lines };
}

// Refresh a line from a fresh product read. `product` null means 404 (gone).
export function refresh(cart, id, product) {
  return {
    ...cart,
    lines: cart.lines.map((l) => {
      if (l.id !== id) return l;
      if (!product) return { ...l, gone: true };
      const changed = l.item.price && isMoney(product.price) && l.item.price.amount !== product.price.amount;
      return { ...l, gone: false, item: snapshot(product), priceChanged: !!(l.priceChanged || changed) };
    }),
  };
}

// A line that cannot be ordered as it is.
export function lineProblem(cart, l) {
  if (l.gone) return 'gone';
  if (!isMoney(l.item.price)) return 'unpriced';
  if (l.item.price.currency !== cart.currency) return 'currency_mismatch';
  if (!l.item.inStock) return 'out_of_stock';
  return null;
}

export function count(cart) {
  return cart.lines.reduce((n, l) => n + l.qty, 0);
}

export function previewTotal(cart) {
  if (!cart.currency || !cart.lines.length) return null;
  const parts = cart.lines.filter((l) => !l.gone).map((l) => multiply(l.item.price, l.qty));
  if (parts.some((p) => !p)) return null;
  return sum(parts, cart.currency);
}

export function load(storage) {
  try {
    const c = JSON.parse(storage.getItem(KEY) || 'null');
    if (!c || !Array.isArray(c.lines)) return emptyCart();
    const lines = c.lines
      .filter((l) => l && typeof l.id === 'string' && l.id && l.item && Number.isInteger(l.qty))
      .slice(0, MAX_LINES)
      .map((l) => ({ id: l.id, qty: Math.max(1, Math.min(MAX_QTY, l.qty)), item: snapshot(l.item) }));
    const currency = lines.length && isMoney(lines[0].item.price) ? lines[0].item.price.currency : null;
    return { currency, lines };
  } catch {
    return emptyCart();
  }
}

export function save(storage, cart) {
  try {
    storage.setItem(KEY, JSON.stringify({ lines: cart.lines.map(({ id, qty, item }) => ({ id, qty, item })) }));
  } catch { /* storage full or blocked */ }
}
