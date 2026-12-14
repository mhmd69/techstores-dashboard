/*
 * Device inventory, customers, suppliers, supplier claims and repairs (prototype state).
 * PROTOTYPE ONLY: stored in this browser's localStorage. Money = integer USD cents.
 * Loaded after legacy-core.js: links IMEI-tracked phones to the legacy `products`
 * catalog (stock = phones in stock) and records device sales in legacy `sales`.
 */
const Inv = (() => {
  'use strict';
  const KEY = 'techstore_v3_inv';
  const I = TSInv;
  const listeners = [];
  let s = null;
  const today = () => I.todayStr();
  const nowIso = () => new Date().toISOString();

  /* ---------- sample data (fictional) ---------- */
  function seed() {
    let x = 7731;
    const r = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    const pick = (a) => a[Math.floor(r() * a.length)];
    const imei = () => I.withCheckDigit('35' + String(Math.floor(r() * 1e12)).padStart(12, '0'));
    const dayAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return I.todayStr(d); };
    const suppliers = [
      { id: 'SUP-101', name: 'Tech Distribution', contact: 'Fadi Aoun', phone: '01 456 789', address: 'Beirut, Hamra', notes: 'Main Apple supplier · 12-month warranty', createdAt: nowIso(), sample: true },
      { id: 'SUP-102', name: 'Mobile Hub', contact: 'Hiba Karam', phone: '03 222 111', address: 'Jounieh', notes: 'Samsung & accessories · 6-month warranty', createdAt: nowIso(), sample: true },
      { id: 'SUP-103', name: 'Digital Supply', contact: 'Samir Ghanem', phone: '71 909 808', address: 'Tripoli', notes: 'Used / refurbished phones', createdAt: nowIso(), sample: true }
    ];
    const customers = [
      ['CUS-201', 'Ahmad Khalil', '03 123 456'], ['CUS-202', 'Maya Nader', '70 234 567'], ['CUS-203', 'Rami Haddad', '71 345 678'],
      ['CUS-204', 'Lara Mansour', '76 456 789'], ['CUS-205', 'Omar Saleh', '81 567 890'], ['CUS-206', 'Nour Fares', '03 678 901']
    ].map(([id, name, phone]) => ({ id, name, phone, email: '', notes: '', createdAt: nowIso(), sample: true }));

    const units = [];
    let seq = 1000;
    const addUnit = (p, o) => {
      const gb = o.gb || Number((p.name.match(/(\d+)\s*GB/i) || [])[1]) || 256;
      const purchaseDate = o.bought;
      const u = {
        id: 'DV-' + (++seq), name: o.model || p.name.replace(/\s*\d+\s*GB/i, ''), productName: p.name, sku: p.sku, storageGb: gb,
        color: o.color || pick(o.colors || I.COLORS.slice(0, 7)), imei1: imei(), imei2: o.single ? '' : imei(), condition: o.condition || 'New',
        purchaseDate, supplierId: o.supplier, costMinor: Math.round(p.cost * 100), priceMinor: Math.round(p.price * 100),
        supplierWarrantyUntil: o.sw === '' ? '' : I.addMonths(purchaseDate, o.sw || 12), notes: '', status: 'in_stock',
        history: [{ date: purchaseDate, event: 'Bought from ' + suppliers.find((z) => z.id === o.supplier).name }], createdAt: nowIso(), sample: true
      };
      units.push(u);
      return u;
    };
    const sell = (u, c, daysAgo, months) => {
      const date = dayAgo(daysAgo);
      u.status = 'sold';
      u.sale = { customerId: c.id, customerName: c.name, customerPhone: c.phone, date, priceMinor: u.priceMinor, warrantyUntil: months ? I.addMonths(date, months) : '', method: pick(['Cash USD', 'Cash USD', 'Card']), saleId: 'TS-' + (900 + units.indexOf(u)), notes: '' };
      u.history.push({ date, event: `Sold to ${c.name}` });
    };
    const iphone = products.find((p) => p.sku === 'PH-001');
    const galaxy = products.find((p) => p.sku === 'PH-002');
    if (iphone) {
      for (let i = 0; i < iphone.stock; i++) addUnit(iphone, { supplier: 'SUP-101', bought: dayAgo(5 + Math.floor(r() * 60)), colors: ['Natural Titanium', 'Black Titanium', 'White Titanium', 'Blue Titanium'] });
      [[0, 40, 12], [1, 340, 12], [3, 9, 12], [5, 3, 6]].forEach(([ci, ago, m]) => sell(addUnit(iphone, { supplier: 'SUP-101', bought: dayAgo(ago + 20), colors: ['Natural Titanium', 'Black Titanium'] }), customers[ci], ago, m));
    }
    if (galaxy) {
      for (let i = 0; i < galaxy.stock; i++) addUnit(galaxy, { supplier: pick(['SUP-102', 'SUP-102', 'SUP-103']), bought: dayAgo(3 + Math.floor(r() * 90)), gb: pick([128, 256]), sw: 6, colors: ['Onyx Black', 'Marble Grey', 'Cobalt Violet', 'Amber Yellow'] });
      [[2, 70, 6], [4, 15, 6]].forEach(([ci, ago, m]) => sell(addUnit(galaxy, { supplier: 'SUP-102', bought: dayAgo(ago + 10), gb: 256, sw: 6, colors: ['Onyx Black'] }), customers[ci], ago, m));
    }
    // An open supplier claim: sold phone came back with a defect, sent to the supplier for exchange.
    const claims = [];
    const defective = units.find((u) => u.status === 'sold' && u.sku === 'PH-001');
    if (defective) {
      defective.status = 'with_supplier';
      defective.history.push({ date: dayAgo(2), event: 'Customer reported: Face ID not working — sent to Tech Distribution for exchange' });
      claims.push({ id: 'CL-301', supplierId: defective.supplierId, unitId: defective.id, type: 'exchange', issue: 'Face ID not working (customer return under warranty)', openedDate: dayAgo(2), status: 'open', unitPrevStatus: 'sold', sample: true });
    }
    const techs = ['Karim (in-store)', 'Hadi — FixLab', 'Tarek'];
    const repairs = [
      ['iPhone 13', 'Broken screen', 0, 4500, 9000, 6, 1, 'delivered', 1],
      ['Samsung Galaxy A54', 'Battery drains fast — replace battery', 4, 2000, 4500, 3, 2, 'ready', -1],
      ['iPhone 11', 'Not charging — charging port', 1, 1500, 3500, 2, 0, 'repairing', -2],
      ['iPhone 15 Pro 256GB', 'Speaker crackling (under store warranty)', 3, 0, 0, 1, 0, 'received', -4],
      ['Xiaomi Redmi Note 12', 'Water damage — diagnose', 5, 1000, 2500, 8, 1, 'repairing', 3],
      ['iPad 9th gen', 'Cracked glass', 2, 6000, 11000, 20, 0, 'delivered', 14]
    ].map(([name, issue, ci, cost, charge, recvAgo, ti, status, handoverAgo], i) => {
      const c = customers[ci];
      const receivedDate = dayAgo(recvAgo);
      const handoverDate = dayAgo(handoverAgo);
      const linked = name.startsWith('iPhone 15 Pro') ? units.find((u) => u.status === 'sold' && u.sku === 'PH-001' && u.sale.customerId === c.id) : null;
      return {
        id: 'RP-' + (501 + i), productName: name, imei: linked ? linked.imei1 : '', unitId: linked ? linked.id : null, customerId: c.id, customerName: c.name, customerPhone: c.phone,
        issue, technician: techs[ti], costMinor: cost, chargeMinor: charge, receivedDate, handoverDate, deliveredDate: status === 'delivered' ? handoverDate : '',
        status, notes: '', history: [{ date: receivedDate, event: 'Received from ' + c.name }], createdAt: nowIso(), sample: true
      };
    });
    const stockPurchases = seedStockPurchases(suppliers, dayAgo);
    return { version: 1, units, customers, suppliers, claims, repairs, stockPurchases, technicians: techs, seq: { unit: seq, customer: 206, supplier: 103, claim: 301, repair: 506, purchase: 900 + stockPurchases.length } };
  }
  /** Sample bulk purchases of non-IMEI products, matching current catalog stock. */
  function seedStockPurchases(suppliers, dayAgo) {
    const meta = { 'AC-014': ['Apple', 'White', 'SUP-102', 12, 20], 'AC-021': ['Anker', 'Black', 'SUP-102', 6, 9], 'LP-003': ['Apple', 'Midnight', 'SUP-101', 12, 35], 'GM-008': ['Sony', 'Black', 'SUP-103', 6, 50] };
    const out = [];
    products.forEach((p) => {
      const m = meta[p.sku];
      if (!m || p.serialized) return;
      Object.assign(p, { brand: p.brand || m[0], color: p.color || m[1], supplierId: p.supplierId || m[2], warrantyMonths: p.warrantyMonths || m[3] });
      const qty = Math.max(p.stock, 0) + 6;
      out.push({ id: 'PU-' + (901 + out.length), sku: p.sku, productName: p.name, brand: m[0], color: m[1], supplierId: m[2], qty, unitCostMinor: Math.round(p.cost * 100), totalMinor: Math.round(p.cost * 100) * qty, date: dayAgo(m[4]), warrantyMonths: m[3], warrantyUntil: '', notes: '', sample: true });
    });
    persist();
    return out;
  }

  /* ---------- persistence ---------- */
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (d && d.version === 1 && Array.isArray(d.units)) { s = d; if (!s.stockPurchases) { s.stockPurchases = []; s.seq.purchase = 900; } syncStock(); return; }
    } catch (e) { console.warn('Could not restore inventory data', e); }
    s = seed();
    syncStock();
    save();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { console.warn('Local save unavailable', e); }
    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }
  function fail(errors, msg = 'Please fix the highlighted fields') { const e = new Error(msg); e.errors = errors; throw e; }
  const nextId = (k, prefix) => prefix + (++s.seq[k]);

  /** IMEI-tracked catalog products: stock = number of phones in stock. */
  function syncStock() {
    const counts = {};
    s.units.forEach((u) => { if (u.status === 'in_stock') counts[u.sku] = (counts[u.sku] || 0) + 1; });
    let changed = false;
    products.forEach((p) => {
      const tracked = s.units.some((u) => u.sku === p.sku);
      if (tracked) {
        if (!p.serialized) { p.serialized = true; changed = true; }
        const n = counts[p.sku] || 0;
        if (p.stock !== n) { p.stock = n; changed = true; }
      }
    });
    if (changed) persist();
  }

  /* ---------- people ---------- */
  function upsertPerson(kind, data, id) {
    const list = kind === 'customer' ? s.customers : s.suppliers;
    const name = String(data.name || '').trim();
    if (!name) fail({ name: 'Name is required' });
    const dup = I.findPerson(list.filter((p) => p.id !== id), name, data.phone);
    if (dup && I.normPhone(data.phone)) fail({ phone: `This phone already belongs to ${dup.name}` });
    const rec = { name, phone: String(data.phone || '').trim(), notes: String(data.notes || '').trim() };
    if (kind === 'customer') rec.email = String(data.email || '').trim();
    else { rec.contact = String(data.contact || '').trim(); rec.address = String(data.address || '').trim(); }
    if (id) {
      const p = list.find((x) => x.id === id);
      Object.assign(p, rec);
      // keep denormalised names on records in sync
      if (kind === 'customer') {
        s.units.forEach((u) => { if (u.sale && u.sale.customerId === id) { u.sale.customerName = rec.name; u.sale.customerPhone = rec.phone; } });
        s.repairs.forEach((r) => { if (r.customerId === id) { r.customerName = rec.name; r.customerPhone = rec.phone; } });
      }
      save();
      return p;
    }
    const p = { id: kind === 'customer' ? nextId('customer', 'CUS-') : nextId('supplier', 'SUP-'), ...rec, createdAt: nowIso() };
    list.push(p);
    save();
    return p;
  }
  /** Find a customer by phone/name or create one. */
  function ensureCustomer(name, phone) {
    const found = I.findPerson(s.customers, name, phone);
    if (found) {
      if (!found.phone && phone) found.phone = String(phone).trim();
      return found;
    }
    const c = { id: nextId('customer', 'CUS-'), name: String(name).trim(), phone: String(phone || '').trim(), email: '', notes: '', createdAt: nowIso() };
    s.customers.push(c);
    return c;
  }
  function removePerson(kind, id) {
    const used = kind === 'customer'
      ? s.units.some((u) => u.sale && u.sale.customerId === id) || s.repairs.some((r) => r.customerId === id)
      : s.units.some((u) => u.supplierId === id) || (s.stockPurchases || []).some((x) => x.supplierId === id);
    if (used) throw new Error(`This ${kind} has history and cannot be deleted`);
    if (kind === 'customer') s.customers = s.customers.filter((c) => c.id !== id); else s.suppliers = s.suppliers.filter((c) => c.id !== id);
    save();
  }

  /* ---------- devices ---------- */
  function addUnit(data) {
    let supplierId = data.supplierId;
    const unitData = { ...data, imei1: I.cleanImei(data.imei1), imei2: I.cleanImei(data.imei2) };
    const errors = I.validateUnit(unitData, { units: s.units });
    if (data.priceMinor == null) errors.price = 'Enter the selling price';
    if (Object.keys(errors).length) fail(errors);
    if (!supplierId) supplierId = upsertPersonQuiet('supplier', data.supplierName, data.supplierPhone).id;
    const productName = I.variantName(data.name, data.storageGb);
    let product = products.find((p) => p.name.trim().toLowerCase() === productName.toLowerCase());
    if (!product) {
      let sku;
      do { sku = 'PH-' + String(Math.floor(100 + Math.random() * 900)); } while (products.some((p) => p.sku === sku));
      product = { name: productName, sku, category: data.category || 'Smartphones', stock: 0, price: data.priceMinor / 100, cost: data.costMinor / 100, icon: '📱', serialized: true };
      products.push(product);
    }
    const sup = s.suppliers.find((x) => x.id === supplierId);
    const u = {
      id: nextId('unit', 'DV-'), name: String(data.name).trim(), productName: product.name, sku: product.sku, storageGb: data.storageGb, color: String(data.color).trim(),
      imei1: unitData.imei1, imei2: unitData.imei2, condition: data.condition || 'New', purchaseDate: data.purchaseDate, supplierId,
      costMinor: data.costMinor, priceMinor: data.priceMinor, supplierWarrantyUntil: data.supplierWarrantyUntil || '', notes: String(data.notes || '').trim(),
      batteryHealth: data.batteryHealth ?? null, batteryCycles: data.batteryCycles ?? null,
      status: 'in_stock', history: [{ date: data.purchaseDate, event: `Bought from ${sup.name} for $${(data.costMinor / 100).toFixed(2)}` }], createdAt: nowIso()
    };
    s.units.unshift(u);
    if (data.paidCash && data.costMinor) { Fin.postCash('USD', -data.costMinor, u.id, `Bought ${u.productName} from ${sup.name}`); Fin.save(); }
    syncStock();
    persist();
    save();
    return u;
  }
  function upsertPersonQuiet(kind, name, phone) {
    const list = kind === 'customer' ? s.customers : s.suppliers;
    const found = I.findPerson(list, name, phone);
    if (found) return found;
    const p = { id: kind === 'customer' ? nextId('customer', 'CUS-') : nextId('supplier', 'SUP-'), name: String(name).trim(), phone: String(phone || '').trim(), notes: '', createdAt: nowIso() };
    if (kind === 'supplier') { p.contact = ''; p.address = ''; } else p.email = '';
    list.push(p);
    return p;
  }

  function updateUnit(id, data) {
    const u = getUnit(id);
    if (!u) throw new Error('Phone not found');
    const merged = { ...u, ...data, imei1: I.cleanImei(data.imei1 != null ? data.imei1 : u.imei1), imei2: I.cleanImei(data.imei2 != null ? data.imei2 : u.imei2) };
    const errors = I.validateUnit(merged, { units: s.units, ignoreId: id });
    if (Object.keys(errors).length) fail(errors);
    const changed = ['imei1', 'imei2', 'color', 'storageGb', 'costMinor', 'priceMinor', 'supplierWarrantyUntil', 'condition', 'batteryHealth', 'batteryCycles'].filter((k) => merged[k] !== u[k]);
    Object.assign(u, merged);
    if (changed.length) u.history.push({ date: today(), event: 'Edited: ' + changed.join(', ') });
    save();
  }

  function setWarranty(id, which, date) {
    const u = getUnit(id);
    if (date && !I.isDate(date)) throw new Error('Use a valid date');
    if (which === 'supplier') { u.supplierWarrantyUntil = date || ''; u.history.push({ date: today(), event: `Supplier warranty set to ${date || 'none'}` }); }
    else { if (!u.sale) throw new Error('Phone is not sold'); u.sale.warrantyUntil = date || ''; u.history.push({ date: today(), event: `Customer warranty set to ${date || 'none'}` }); }
    save();
  }

  function sellUnit(id, sale) {
    const u = getUnit(id);
    const errors = I.validateSale(sale, u);
    if (Object.keys(errors).length) fail(errors);
    const c = ensureCustomer(sale.customerName, sale.customerPhone);
    const saleId = 'TS-' + nextSale;
    nextSale++;
    u.status = 'sold';
    u.sale = { customerId: c.id, customerName: c.name, customerPhone: c.phone, date: sale.date, priceMinor: sale.priceMinor, warrantyUntil: sale.warrantyUntil || '', method: sale.method, saleId, notes: String(sale.notes || '').trim() };
    u.history.push({ date: sale.date, event: `Sold to ${c.name} (${c.phone}) for $${(sale.priceMinor / 100).toFixed(2)}` });
    // record in legacy sales + payments so Sales history / Payments stay complete
    const time = new Date().toLocaleString();
    const pending = sale.method === 'Card' || sale.method === 'Bank transfer' || sale.method === 'Whish Money' || sale.method === 'OMT';
    sales.unshift({ id: saleId, customer: c.name, items: `${u.productName} · ${u.color} · IMEI ${u.imei1}`, amount: sale.priceMinor / 100, currency: 'USD', method: sale.method, status: pending ? 'Pending verification' : 'Completed', time });
    paymentRecords.unshift({ receipt: 'RC-' + saleId, saleId, customer: c.name, method: sale.method, dueUSD: sale.priceMinor / 100, paidUSD: sale.method === 'Cash USD' ? sale.priceMinor / 100 : 0, paidLBP: 0, rate: exchangeRate, status: pending ? 'Pending verification' : 'Completed', time, type: 'Device sale' });
    if (sale.method === 'Cash USD') { Fin.postCash('USD', sale.priceMinor, saleId, `Sold ${u.productName} (${u.id})`); Fin.save(); }
    syncStock();
    persist();
    save();
    return { unit: u, customer: c, saleId };
  }

  /* ---------- supplier claims ---------- */
  function openClaim(unitId, data) {
    const u = getUnit(unitId);
    const why = I.claimBlocker(u);
    if (why) throw new Error(why);
    if (!String(data.issue || '').trim()) fail({ issue: 'Describe the defect' });
    if (!I.CLAIM_TYPES[data.type]) fail({ type: 'Choose what you want from the supplier' });
    const c = { id: nextId('claim', 'CL-'), supplierId: u.supplierId, unitId, type: data.type, issue: data.issue.trim(), openedDate: data.date || today(), status: 'open', unitPrevStatus: u.status };
    s.claims.unshift(c);
    u.status = 'with_supplier';
    u.history.push({ date: c.openedDate, event: `Sent to ${supplierName(u.supplierId)} — ${I.CLAIM_TYPES[data.type]}: ${c.issue}` });
    syncStock();
    save();
    return c;
  }
  function resolveClaim(claimId, resolution, opts = {}) {
    const i = s.claims.findIndex((c) => c.id === claimId);
    const claim = s.claims[i];
    const u = getUnit(claim.unitId);
    const res = I.resolveClaim(claim, u, resolution, { ...opts, units: s.units, replacementId: resolution === 'exchanged' ? 'DV-' + (s.seq.unit + 1) : null });
    if (res.replacement) { s.seq.unit += 1; s.units.unshift(res.replacement); }
    s.claims[i] = res.claim;
    Object.assign(u, res.unit);
    if (resolution === 'refunded' && opts.cashRefund && res.claim.refundMinor) { Fin.postCash('USD', res.claim.refundMinor, claim.id, `Supplier refund for ${u.id}`); Fin.save(); }
    syncStock();
    save();
    return res;
  }

  /* ---------- repairs ---------- */
  function repairInput(data) {
    return { ...data, imei: I.cleanImei(data.imei) };
  }
  function addRepair(data) {
    const d = repairInput(data);
    const errors = I.validateRepair(d);
    if (Object.keys(errors).length) fail(errors);
    const unit = d.imei ? findByImei(d.imei) : null;
    let c = null;
    if (String(d.customerName || '').trim()) c = ensureCustomer(d.customerName, d.customerPhone);
    const tech = d.technician.trim();
    if (!s.technicians.includes(tech)) s.technicians.push(tech);
    const r = {
      id: nextId('repair', 'RP-'), productName: d.productName.trim(), imei: d.imei, unitId: unit ? unit.id : null,
      customerId: c ? c.id : null, customerName: c ? c.name : '', customerPhone: c ? c.phone : '',
      issue: d.issue.trim(), technician: tech, costMinor: d.costMinor, chargeMinor: d.chargeMinor || 0,
      receivedDate: d.receivedDate, handoverDate: d.handoverDate || '', deliveredDate: '', status: 'received', notes: String(d.notes || '').trim(),
      history: [{ date: d.receivedDate, event: `Received${c ? ' from ' + c.name : ''} — ${d.issue.trim()}` }], createdAt: nowIso()
    };
    s.repairs.unshift(r);
    save();
    return r;
  }
  function updateRepair(id, data) {
    const r = s.repairs.find((x) => x.id === id);
    const d = repairInput({ ...r, ...data });
    const errors = I.validateRepair(d);
    if (Object.keys(errors).length) fail(errors);
    let c = r.customerId ? s.customers.find((x) => x.id === r.customerId) : null;
    if (String(d.customerName || '').trim() && (!c || c.name !== d.customerName.trim() || I.normPhone(c.phone) !== I.normPhone(d.customerPhone))) c = ensureCustomer(d.customerName, d.customerPhone);
    const tech = d.technician.trim();
    if (!s.technicians.includes(tech)) s.technicians.push(tech);
    Object.assign(r, {
      productName: d.productName.trim(), imei: d.imei, unitId: d.imei ? (findByImei(d.imei) || {}).id || null : null, issue: d.issue.trim(), technician: tech,
      costMinor: d.costMinor, chargeMinor: d.chargeMinor || 0, receivedDate: d.receivedDate, handoverDate: d.handoverDate || '', notes: String(d.notes || '').trim(),
      customerId: c ? c.id : null, customerName: c ? c.name : '', customerPhone: c ? c.phone : ''
    });
    r.history.push({ date: today(), event: 'Details edited' });
    save();
  }
  function moveRepair(id, to, opts = {}) {
    const i = s.repairs.findIndex((x) => x.id === id);
    const next = I.moveRepair(s.repairs[i], to, opts);
    s.repairs[i] = next;
    if (to === 'delivered' && opts.paidCash && next.chargeMinor) { Fin.postCash('USD', next.chargeMinor, id, `Repair ${id} — ${next.productName}`); Fin.save(); }
    save();
    return next;
  }

  /* ---------- lookups ---------- */
  /* ---------- bulk purchases of general products (e.g. 100 earphones) ---------- */
  /**
   * data: { sku? (restock existing) | name, category, brand, model, color, description, icon,
   *         supplierId | supplierName/supplierPhone, qty, unitCostMinor, priceMinor, date,
   *         warrantyMonths, warrantyUntil, paidCash, notes }
   * Adds qty to stock, updates cost to the weighted average, links the supplier.
   */
  function addStockPurchase(data) {
    const e = {};
    const existing = data.sku ? products.find((p) => p.sku === data.sku) : null;
    if (!existing && !String(data.name || '').trim()) e.name = 'Product name is required';
    if (!existing && data.newSku && products.some((p) => p.sku === data.newSku)) e.sku = 'This SKU already exists';
    if (!data.supplierId && !String(data.supplierName || '').trim()) e.supplier = 'Who did you buy it from?';
    if (!Number.isInteger(data.qty) || data.qty <= 0) e.qty = 'How many did you buy?';
    if (!Number.isInteger(data.unitCostMinor) || data.unitCostMinor < 0) e.cost = 'Enter the cost per piece';
    if (!existing && !(Number.isInteger(data.priceMinor) && data.priceMinor > 0)) e.price = 'Enter the selling price';
    if (existing && data.priceMinor != null && !(Number.isInteger(data.priceMinor) && data.priceMinor > 0)) e.price = 'Enter a valid price';
    if (!I.isDate(data.date)) e.date = 'Enter the purchase date';
    if (data.warrantyUntil && !I.isDate(data.warrantyUntil)) e.warrantyUntil = 'Use a valid date';
    if (Object.keys(e).length) fail(e);
    const supplierId = data.supplierId || upsertPersonQuiet('supplier', data.supplierName, data.supplierPhone).id;
    let p = existing;
    if (!p) {
      const sku = data.newSku || (({ Accessories: 'AC', Laptops: 'LP', Gaming: 'GM', Smartphones: 'PH', Tablets: 'TB', 'Smart watches': 'SW' }[data.category] || 'PR') + '-' + String(Date.now()).slice(-5));
      p = { name: data.name.trim(), sku, category: data.category || 'Other', stock: 0, price: data.priceMinor / 100, cost: data.unitCostMinor / 100, icon: data.icon || '📦' };
      products.push(p);
    }
    const oldQty = Math.max(0, p.stock), oldCost = Math.round((p.cost || 0) * 100);
    const avg = Math.round((oldQty * oldCost + data.qty * data.unitCostMinor) / (oldQty + data.qty));
    Object.assign(p, {
      stock: oldQty + data.qty, cost: avg / 100, supplierId,
      brand: String(data.brand || p.brand || '').trim(), model: String(data.model || p.model || '').trim(), color: String(data.color || p.color || '').trim(),
      description: String(data.description != null ? data.description : p.description || '').trim(),
      warrantyMonths: data.warrantyMonths != null ? data.warrantyMonths : p.warrantyMonths || 0, warrantyUntil: data.warrantyUntil != null ? data.warrantyUntil : p.warrantyUntil || ''
    });
    if (data.priceMinor) p.price = data.priceMinor / 100;
    const pu = { id: 'PU-' + (++s.seq.purchase), sku: p.sku, productName: p.name, brand: p.brand, color: p.color, supplierId, qty: data.qty, unitCostMinor: data.unitCostMinor, totalMinor: data.qty * data.unitCostMinor,
      date: data.date, warrantyMonths: p.warrantyMonths, warrantyUntil: p.warrantyUntil, notes: String(data.notes || '').trim(), at: nowIso() };
    s.stockPurchases.unshift(pu);
    if (data.paidCash && pu.totalMinor) { Fin.postCash('USD', -pu.totalMinor, pu.id, `Bought ${pu.qty} × ${p.name} from ${supplierName(supplierId)}`); Fin.save(); }
    persist();
    save();
    return { purchase: pu, product: p, created: !existing };
  }

  const getUnit = (id) => s.units.find((u) => u.id === id);
  const findByImei = (imei) => { const c = I.cleanImei(imei); return c ? s.units.find((u) => u.imei1 === c || u.imei2 === c) || null : null; };
  const supplierName = (id) => (s.suppliers.find((x) => x.id === id) || { name: '—' }).name;

  function reset() { s = seed(); syncStock(); save(); }

  load();
  return {
    get state() { return s; },
    onChange: (fn) => listeners.push(fn),
    save, syncStock, upsertPerson, ensureCustomer, removePerson,
    addUnit, updateUnit, setWarranty, sellUnit, openClaim, resolveClaim,
    addRepair, updateRepair, moveRepair, addStockPurchase, getUnit, findByImei, supplierName, reset,
    customer: (id) => s.customers.find((c) => c.id === id),
    supplier: (id) => s.suppliers.find((c) => c.id === id)
  };
})();
