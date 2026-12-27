// omda-store — Cloudflare Pages advanced-mode worker
// GET  /api/products            catalogue (KV, falls back to /products.json)
// GET  /api/announcement        banner
// GET  /api/session             {ok, needsSetup, user}
// GET  /api/me                  current user + role
// POST /api/login               {username, password} -> session cookie (PBKDF2, 30 days)
// POST /api/setup               {code, username, password} -> first admin only;
//                               code must match the old panel code (KV admin:code) or SETUP_CODE
// POST /api/password            {old, password} -> change your own password
// POST /api/logout
// GET  /api/admin/users         staff list (admin)
// POST /api/admin/users         create staff (admin) -> {tempPassword}
// POST /api/admin/user          role / disable / reset password (admin)
// GET  /api/admin/audit         activity log (admin)
// POST /api/admin/migrate       move the old KV data into D1 (admin)
// POST /api/admin/product       {product, image?}   (create/update)
// DELETE /api/admin/product?id=
// POST /api/admin/category      {name} | {name, remove:true}
// POST /api/admin/announcement  {text, link, active, until}
// DELETE /api/admin/announcement
// POST /api/order               {items:[{id,qty}], name, phone, address, pay, notes} -> {no, total}
// GET  /api/admin/orders        list
// POST /api/admin/order         {no, status}
// GET  /img/<id>                stored image
// everything else -> static assets

const SESSION_MAX = 30 * 24 * 3600;
const CATALOG_KEY = 'catalog';
const ANN_KEY = 'announcement';
const DELIVERY_KEY = 'delivery';
const ORDERS_KEY = 'orders:index';
const COUNTER_KEY = 'counter:order';
const STOCKLOG_KEY = 'stocklog';
/* automatic weekly copy: the archive lives in KV (separate from the D1 database) */
const AB_META = 'abmeta';
const AB_DAYS = 7;
const AB_KEEP = 8;
const AB_MAX = 12000000;
const AB_LOCK = 'ablock';
const STATUSES = ['جديد', 'مؤكد', 'جاهز للاستلام', 'تم التسليم', 'ملغي'];

async function readJson(env, key, fallback) {
  const raw = await env.OMDA.get(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

const round2 = (n) => Math.round(n * 100) / 100;
/* phone as dialled: digits and a leading + only */
const cleanPhone = (v) => String(v || '').replace(/[^0-9+]/g, '').slice(0, 20);

function cairoStamp(ts) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ts));
  const get = (t) => (p.find((x) => x.type === t) || {}).value || '';
  return get('month') + get('day');
}

const jh = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...jh, ...extra } });

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sign(secret, payload) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(payload)));
}

function same(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function cookies(req) {
  const out = {};
  (req.headers.get('cookie') || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

const PBKDF2_ITER = 100000; // Workers WebCrypto caps PBKDF2 at 100k iterations


async function pbkdf2(code, saltHex, iter) {
  const salt = new Uint8Array((String(saltHex).match(/.{2}/g) || []).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: iter || PBKDF2_ITER, hash: 'SHA-256' }, key, 256);
  return hex(bits);
}


async function getCatalog(env, request, opts) {
  if (dbOf(env)) {
    try {
      return normalizeCatalog(await d1Catalog(env, !!(opts && opts.admin)));
    } catch (e) {
      /* if the database hiccups, serve the last KV copy rather than an empty shop */
    }
  }
  const raw = await env.OMDA.get(CATALOG_KEY);
  if (raw) {
    try { return normalizeCatalog(JSON.parse(raw)); } catch (e) { /* fall through */ }
  }
  try {
    const res = await env.ASSETS.fetch(new Request(new URL('/products.json', request.url).toString()));
    if (res.ok) return normalizeCatalog(await res.json());
  } catch (e) { /* ignore */ }
  return normalizeCatalog({ shop: {}, categories: [], products: [] });
}

function cleanBrand(b) {
  const out = {
    id: b.id || newId(),
    name: String(b.name || '').trim().slice(0, 60),
  };
  if (b.desc) out.desc = String(b.desc).slice(0, 300);
  if (b.logo) out.logo = String(b.logo).slice(0, 300);
  return out;
}

function normalizeCatalog(cat) {
  cat = cat && typeof cat === 'object' ? cat : {};
  if (!Array.isArray(cat.products)) cat.products = [];
  if (!Array.isArray(cat.categories)) cat.categories = [];
  if (!cat.catImages || typeof cat.catImages !== 'object') cat.catImages = {};
  if (!Array.isArray(cat.brands)) cat.brands = [];
  const byId = new Map(cat.brands.map((b) => [b.id, b]));
  const byName = new Map(cat.brands.map((b) => [b.name, b]));
  for (const p of cat.products) {
    let b = p.brandId ? byId.get(p.brandId) : null;
    if (!b) {
      const name = String(p.company || '').trim();
      if (!name) continue;
      b = byName.get(name) || null;
      if (!b) {
        b = { id: 'b' + (cat.brands.length + 1) + Math.random().toString(36).slice(2, 5), name };
        cat.brands.push(b);
        byId.set(b.id, b);
        byName.set(b.name, b);
      }
      p.brandId = b.id;
    }
    if (b && p.company !== b.name) p.company = b.name;
  }
  return cat;
}

async function putCatalog(env, cat) {
  cat.updated = new Date().toISOString();
  if (dbOf(env)) {
    await d1CatalogWrite(env, cat);
    return;
  }
  await env.OMDA.put(CATALOG_KEY, JSON.stringify(cat));
}

/* ===== PHASE 1 — shared cloud database (D1) + staff accounts =====
   The shop's data (products, stock, orders, settings, staff accounts) lives in D1
   tables, so every device reads the same rows. KV keeps blobs only: images, the
   ad video, backup archives and rate-limit counters. */

const SESSION_COOKIE = 'omda_sess';
const SESSION_DAYS = 30;
const ROLE_RANK = { admin: 4, manager: 3, staff: 2, cashier: 1, customer: 0 };
const ROLE_LABEL = { admin: 'مدير النظام', manager: 'مسؤول المتجر', staff: 'موظف', cashier: 'كاشير', customer: 'عميل' };
const dbOf = (env) => (env && env.OMDA_DB) || null;
const roleRank = (r) => (ROLE_RANK[String(r || '')] === undefined ? -1 : ROLE_RANK[String(r)]);
const roleAtLeast = (r, min) => roleRank(r) >= roleRank(min);
const nowIso = () => new Date().toISOString();
const nv = (v) => (v === null || typeof v === 'undefined' ? '\u0000' : String(v));

async function runStmts(db, stmts) {
  for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
}

/* ---- settings (delivery, announcement, catalog meta) ---- */
async function settingGet(env, k, fallback) {
  const db = dbOf(env);
  if (!db) {
    const raw = await env.OMDA.get('setting:' + k);
    try { return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
  }
  const row = await db.prepare('SELECT v FROM settings WHERE k = ?').bind(k).first();
  if (!row) return fallback;
  try { return JSON.parse(row.v); } catch (e) { return fallback; }
}

async function settingSet(env, k, v) {
  const db = dbOf(env);
  if (!db) { await env.OMDA.put('setting:' + k, JSON.stringify(v)); return; }
  await db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
    .bind(k, JSON.stringify(v)).run();
}

/* ---- catalogue: read a whole catalog object out of the tables ---- */
async function d1Catalog(env, withCost) {
  const db = dbOf(env);
  const res = await db.batch([
    db.prepare('SELECT * FROM products ORDER BY pos, name'),
    db.prepare('SELECT product_id, u, p FROM product_units'),
    db.prepare('SELECT * FROM brands ORDER BY name'),
    db.prepare('SELECT * FROM categories ORDER BY pos, name'),
    db.prepare("SELECT v FROM settings WHERE k = 'catalog_meta'"),
  ]);
  const prows = (res[0] && res[0].results) || [];
  const urows = (res[1] && res[1].results) || [];
  const brows = (res[2] && res[2].results) || [];
  const crows = (res[3] && res[3].results) || [];
  let meta = {};
  const mrow = res[4] && res[4].results && res[4].results[0];
  if (mrow) { try { meta = JSON.parse(mrow.v) || {}; } catch (e) { meta = {}; } }

  const units = new Map();
  for (const r of urows) {
    if (!units.has(r.product_id)) units.set(r.product_id, []);
    units.get(r.product_id).push({ u: r.u, p: Number(r.p) });
  }

  const products = prows.map((r) => {
    const o = {
      id: r.id,
      name: r.name || '',
      company: r.company || '',
      size: r.size || '',
      category: r.category || '',
      unit: r.unit || 'قطعة',
    };
    o.price = (r.price === null || typeof r.price === 'undefined') ? null : Number(r.price);
    if (r.stock !== null && typeof r.stock !== 'undefined') o.stock = Number(r.stock);
    if (r.brand_id) o.brandId = r.brand_id;
    if (r.sub) o.sub = r.sub;
    if (withCost) {
      if (r.buy !== null && typeof r.buy !== 'undefined') o.buy = Number(r.buy);
      if (r.price_suggested) o.priceSuggested = true;
    }
    if (r.image) o.image = r.image;
    if (r.note) o.note = r.note;
    const us = units.get(r.id);
    if (us && us.length) o.units = us;
    return o;
  });

  const brands = brows.map((b) => {
    const o = { id: b.id, name: b.name };
    if (b.descr) o.desc = b.descr;
    if (b.logo) o.logo = b.logo;
    return o;
  });

  const categories = crows.map((c) => c.name);
  const catImages = {};
  for (const c of crows) if (c.image) catImages[c.name] = c.image;

  const out = {
    shop: meta.shop || {},
    products: products,
    categories: categories,
    catImages: catImages,
    brands: brands,
  };
  if (Array.isArray(meta.catsTree)) out.catsTree = meta.catsTree;
  if (meta.catMap && typeof meta.catMap === 'object') out.catMap = meta.catMap;
  if (meta.updated) out.updated = meta.updated;
  return out;
}

/* ---- catalogue: write the catalog object back, touching only changed rows ---- */
const PROD_COLS = ['name', 'company', 'brand_id', 'size', 'category', 'unit', 'price', 'buy', 'stock', 'image', 'note', 'sub', 'price_suggested', 'pos'];

async function d1CatalogWrite(env, cat) {
  const db = dbOf(env);
  const res = await db.batch([
    db.prepare('SELECT * FROM products'),
    db.prepare('SELECT product_id, u, p FROM product_units'),
    db.prepare('SELECT * FROM brands'),
    db.prepare('SELECT * FROM categories'),
  ]);
  const curP = new Map(((res[0] && res[0].results) || []).map((r) => [r.id, r]));
  const curU = new Map();
  for (const r of (res[1] && res[1].results) || []) {
    if (!curU.has(r.product_id)) curU.set(r.product_id, []);
    curU.get(r.product_id).push({ u: r.u, p: Number(r.p) });
  }
  const curB = new Map(((res[2] && res[2].results) || []).map((r) => [r.id, r]));
  const curC = new Map(((res[3] && res[3].results) || []).map((r) => [r.name, r]));

  const stmts = [];
  const ts = cat.updated || nowIso();

  const seenP = new Set();
  (cat.products || []).forEach((p, i) => {
    const id = String(p.id);
    if (seenP.has(id)) return;
    seenP.add(id);
    const old = curP.get(id);
    const row = {
      id: id,
      name: String(p.name || '').slice(0, 120),
      company: String(p.company || '').slice(0, 60),
      brand_id: String(p.brandId || '').slice(0, 40),
      size: String(p.size || '').slice(0, 60),
      category: String(p.category || '').slice(0, 60),
      unit: String(p.unit || 'قطعة').slice(0, 20) || 'قطعة',
      price: (typeof p.price === 'number' && isFinite(p.price)) ? p.price : null,
      buy: (typeof p.buy === 'number' && isFinite(p.buy)) ? p.buy : (old && old.buy !== null && typeof old.buy !== 'undefined' ? Number(old.buy) : null),
      stock: (typeof p.stock === 'number' && isFinite(p.stock)) ? Math.floor(p.stock) : (old && old.stock !== null && typeof old.stock !== 'undefined' ? Number(old.stock) : null),
      image: String(p.image || '').slice(0, 300),
      note: String(p.note || '').slice(0, 200),
      sub: String(p.sub || '').slice(0, 60),
      price_suggested: p.priceSuggested ? 1 : 0,
      pos: i,
    };
    const changed = !old || PROD_COLS.some((k) => nv(old[k]) !== nv(row[k]));
    if (changed) {
      stmts.push(db.prepare(
        'INSERT INTO products (id,name,company,brand_id,size,category,unit,price,buy,stock,image,note,sub,price_suggested,pos,created_at,updated_at) ' +
        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
        'ON CONFLICT(id) DO UPDATE SET name=excluded.name, company=excluded.company, brand_id=excluded.brand_id, ' +
        'size=excluded.size, category=excluded.category, unit=excluded.unit, price=excluded.price, buy=excluded.buy, ' +
        'stock=excluded.stock, image=excluded.image, note=excluded.note, sub=excluded.sub, ' +
        'price_suggested=excluded.price_suggested, pos=excluded.pos, updated_at=excluded.updated_at'
      ).bind(row.id, row.name, row.company, row.brand_id, row.size, row.category, row.unit, row.price, row.buy,
        row.stock, row.image, row.note, row.sub, row.price_suggested, row.pos, ts, ts));
    }
    const newUnits = Array.isArray(p.units) ? p.units.filter((u) => u && u.u).slice(0, 12).map((u) => ({ u: String(u.u).slice(0, 20), p: Number(u.p) || 0 })) : [];
    const oldUnits = curU.get(id) || [];
    if (changed || JSON.stringify(newUnits) !== JSON.stringify(oldUnits)) {
      stmts.push(db.prepare('DELETE FROM product_units WHERE product_id = ?').bind(id));
      for (const u of newUnits) {
        stmts.push(db.prepare('INSERT INTO product_units (product_id, u, p) VALUES (?, ?, ?)').bind(id, u.u, u.p));
      }
    }
  });
  for (const id of curP.keys()) {
    if (seenP.has(id)) continue;
    stmts.push(db.prepare('DELETE FROM products WHERE id = ?').bind(id));
    stmts.push(db.prepare('DELETE FROM product_units WHERE product_id = ?').bind(id));
  }

  const seenB = new Set();
  for (const b of cat.brands || []) {
    const id = String(b.id);
    if (seenB.has(id)) continue;
    seenB.add(id);
    const row = { id: id, name: String(b.name || '').slice(0, 60), descr: String(b.desc || '').slice(0, 300), logo: String(b.logo || '').slice(0, 300) };
    const old = curB.get(id);
    if (old && nv(old.name) === nv(row.name) && nv(old.descr) === nv(row.descr) && nv(old.logo) === nv(row.logo)) continue;
    stmts.push(db.prepare(
      'INSERT INTO brands (id, name, descr, logo) VALUES (?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET name=excluded.name, descr=excluded.descr, logo=excluded.logo'
    ).bind(row.id, row.name, row.descr, row.logo));
  }
  for (const id of curB.keys()) if (!seenB.has(id)) stmts.push(db.prepare('DELETE FROM brands WHERE id = ?').bind(id));

  const seenC = new Set();
  const cats = Array.isArray(cat.categories) ? cat.categories : [];
  const imgs = cat.catImages && typeof cat.catImages === 'object' ? cat.catImages : {};
  cats.forEach((name, i) => {
    const nm = String(name).slice(0, 60);
    if (seenC.has(nm)) return;
    seenC.add(nm);
    const image = String(imgs[nm] || '').slice(0, 300);
    const old = curC.get(nm);
    if (old && Number(old.pos) === i && nv(old.image) === nv(image)) return;
    stmts.push(db.prepare(
      'INSERT INTO categories (name, pos, image) VALUES (?,?,?) ' +
      'ON CONFLICT(name) DO UPDATE SET pos=excluded.pos, image=excluded.image'
    ).bind(nm, i, image));
  });
  for (const nm of curC.keys()) if (!seenC.has(nm)) stmts.push(db.prepare('DELETE FROM categories WHERE name = ?').bind(nm));

  const meta = { shop: cat.shop || {}, updated: ts };
  if (Array.isArray(cat.catsTree)) meta.catsTree = cat.catsTree;
  if (cat.catMap && typeof cat.catMap === 'object') meta.catMap = cat.catMap;
  stmts.push(db.prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
    .bind('catalog_meta', JSON.stringify(meta)));

  await runStmts(db, stmts);
  return stmts.length;
}

/* ---- orders ---- */
/* The phone, the address and the payment used to be glued into customer_notes,
   so the panel had nothing to dial. They are real columns now. ALTER ... ADD
   COLUMN is additive and harmless to repeat: a second run fails with
   "duplicate column name", which we swallow. */
let ORDER_COLS_READY = false;
async function ensureOrderCols(env) {
  if (ORDER_COLS_READY) return;
  const db = dbOf(env);
  if (!db) { ORDER_COLS_READY = true; return; }
  for (const col of ['customer_phone', 'customer_address', 'customer_pay']) {
    try { await db.prepare('ALTER TABLE orders ADD COLUMN ' + col + " TEXT DEFAULT ''").run(); } catch (e) { /* already there */ }
  }
  ORDER_COLS_READY = true;
}

const STATUSES_ORDER = ['جديد', 'مؤكد', 'جاهز للاستلام', 'تم التسليم', 'ملغي'];

async function d1OrderGet(env, no) {
  const db = dbOf(env);
  await ensureOrderCols(env);
  const o = await db.prepare('SELECT * FROM orders WHERE no = ?').bind(String(no)).first();
  if (!o) return null;
  const items = await db.prepare('SELECT * FROM order_items WHERE no = ? ORDER BY pos').bind(String(no)).all();
  let delivery = null;
  if (o.delivery_json) { try { delivery = JSON.parse(o.delivery_json); } catch (e) { delivery = null; } }
  const out = {
    no: o.no,
    ts: o.ts,
    status: o.status,
    items: ((items && items.results) || []).map((r) => ({
      id: r.product_id, name: r.name, unit: r.unit, unitPrice: !!r.unit_price, price: r.price, qty: r.qty, line: r.line,
    })),
    total: Number(o.total) || 0,
    subtotal: Number(o.subtotal) || 0,
    delivery: delivery,
    hasUnpriced: !!o.has_unpriced,
    customer: {
      name: o.customer_name || '',
      phone: o.customer_phone || '',
      address: o.customer_address || '',
      pay: o.customer_pay || '',
      notes: o.customer_notes || '',
    },
  };
  if (o.updated) out.updated = o.updated;
  return out;
}

async function d1OrderList(env, limit) {
  const db = dbOf(env);
  await ensureOrderCols(env);
  const lim = Math.max(1, Math.min(200, Number(limit) || 50));
  const rows = await db.prepare('SELECT no FROM orders ORDER BY ts DESC LIMIT ?').bind(lim).all();
  const nos = ((rows && rows.results) || []).map((r) => r.no);
  if (!nos.length) return [];
  const inSql = nos.map(() => '?').join(',');
  const full = await db.prepare('SELECT * FROM orders WHERE no IN (' + inSql + ')').bind(...nos).all();
  const its = await db.prepare('SELECT * FROM order_items WHERE no IN (' + inSql + ') ORDER BY no, pos').bind(...nos).all();
  const byNo = new Map();
  for (const r of (its && its.results) || []) {
    if (!byNo.has(r.no)) byNo.set(r.no, []);
    byNo.get(r.no).push({ id: r.product_id, name: r.name, unit: r.unit, unitPrice: !!r.unit_price, price: r.price, qty: r.qty, line: r.line });
  }
  const out = [];
  for (const no of nos) {
    const o = ((full && full.results) || []).find((x) => x.no === no);
    if (!o) continue;
    let delivery = null;
    if (o.delivery_json) { try { delivery = JSON.parse(o.delivery_json); } catch (e) { delivery = null; } }
    const rec = {
      no: o.no, ts: o.ts, status: o.status, items: byNo.get(no) || [],
      total: Number(o.total) || 0, subtotal: Number(o.subtotal) || 0, delivery: delivery,
      hasUnpriced: !!o.has_unpriced,
      customer: {
        name: o.customer_name || '',
        phone: o.customer_phone || '',
        address: o.customer_address || '',
        pay: o.customer_pay || '',
        notes: o.customer_notes || '',
      },
    };
    if (o.updated) rec.updated = o.updated;
    out.push(rec);
  }
  return out;
}

async function d1OrderCounts(env) {
  const db = dbOf(env);
  const rows = await db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all();
  const counts = {};
  for (const st of STATUSES_ORDER) counts[st] = 0;
  for (const r of (rows && rows.results) || []) if (counts[r.status] !== undefined) counts[r.status] = Number(r.n) || 0;
  return counts;
}

async function d1OrderInsert(env, order, userId) {
  const db = dbOf(env);
  await ensureOrderCols(env);
  const cu = order.customer || {};
  const stmts = [];
  stmts.push(db.prepare(
    'INSERT INTO orders (no, ts, status, subtotal, total, delivery_json, customer_name, customer_phone, customer_address, customer_pay, customer_notes, has_unpriced, updated, user_id) ' +
    'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).bind(order.no, order.ts, order.status, order.subtotal || 0, order.total || 0,
    order.delivery ? JSON.stringify(order.delivery) : null,
    cu.name || '', cleanPhone(cu.phone), String(cu.address || '').slice(0, 200), String(cu.pay || '').slice(0, 40),
    cu.notes || '', order.hasUnpriced ? 1 : 0, order.ts, String(userId || '')));
  (order.items || []).forEach((l, i) => {
    stmts.push(db.prepare(
      'INSERT INTO order_items (no, pos, product_id, name, unit, unit_price, price, qty, line) VALUES (?,?,?,?,?,?,?,?,?)'
    ).bind(order.no, i, String(l.id || ''), String(l.name || ''), String(l.unit || ''),
      l.unitPrice ? 1 : 0, (typeof l.price === 'number' ? l.price : null), Number(l.qty) || 0,
      (typeof l.line === 'number' ? l.line : null)));
  });
  await runStmts(db, stmts);
}

async function d1StockMove(env, moves) {
  const db = dbOf(env);
  if (!moves || !moves.length) return;
  const stmts = moves.slice(0, 200).map((m) => db.prepare(
    'INSERT INTO stock_moves (ts, product_id, name, delta, reason, order_no, user_id) VALUES (?,?,?,?,?,?,?)'
  ).bind(m.ts || nowIso(), String(m.id || ''), String(m.name || ''), Number(m.delta) || 0,
    String(m.reason || ''), String(m.no || ''), String(m.userId || '')));
  await runStmts(db, stmts);
}

/* ---- accounts ---- */
async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(String(s)));
  return hex(buf);
}

function newSaltHex() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

const publicUser = (u) => (u ? {
  id: u.id, username: u.username, name: u.name || '', role: u.role, roleLabel: ROLE_LABEL[u.role] || u.role,
  phone: u.phone || '', active: u.active === undefined ? true : !!u.active, mustChange: !!u.must_change,
} : null);

async function userByName(env, username) {
  const db = dbOf(env);
  if (!db) return null;
  return db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').bind(String(username)).first();
}

async function setPassword(env, userId, password) {
  const db = dbOf(env);
  const salt = newSaltHex();
  const hash = await pbkdf2(password, salt, PBKDF2_ITER);
  await db.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, iter = ?, must_change = 0 WHERE id = ?')
    .bind(hash, salt, PBKDF2_ITER, userId).run();
}

async function createUser(env, spec, by) {
  const db = dbOf(env);
  const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const salt = newSaltHex();
  const hash = await pbkdf2(spec.password, salt, PBKDF2_ITER);
  const role = ROLE_RANK[spec.role] === undefined || spec.role === 'customer' ? 'staff' : spec.role;
  await db.prepare(
    'INSERT INTO users (id, username, name, phone, role, pass_hash, pass_salt, iter, active, must_change, created_at, created_by) ' +
    'VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
  ).bind(id, String(spec.username).toLowerCase().slice(0, 60), String(spec.name || '').slice(0, 60),
    String(spec.phone || '').slice(0, 30), role, hash, salt, PBKDF2_ITER, 1, spec.mustChange ? 1 : 0, nowIso(),
    by ? by.username : '').run();
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
}

async function meFromRequest(req, env) {
  const db = dbOf(env);
  if (!db) return null;
  const token = cookies(req)[SESSION_COOKIE];
  if (!token || token.length < 20) return null;
  const th = await sha256hex(token);
  const row = await db.prepare(
    'SELECT s.expires_at, u.id, u.username, u.name, u.role, u.active, u.must_change FROM sessions s ' +
    'JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  ).bind(th).first();
  if (!row) return null;
  if (Number(row.expires_at) < Math.floor(Date.now() / 1000)) {
    try { await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run(); } catch (e) { /* ignore */ }
    return null;
  }
  if (!row.active) return null;
  return { id: row.id, username: row.username, name: row.name, role: row.role, mustChange: !!row.must_change, tokenHash: th };
}

function sessionCookie(req, token, days) {
  const secure = /^https:/i.test(req.url) ? '; Secure' : '';
  return SESSION_COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Lax' + secure + '; Max-Age=' + (days * 86400);
}

async function startSession(env, user, req, remember) {
  const db = dbOf(env);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const th = await sha256hex(token);
  const days = remember ? SESSION_DAYS : 1;
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  await db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, ua) VALUES (?,?,?,?,?,?)')
    .bind(th, user.id, nowIso(), exp, String(req.headers.get('cf-connecting-ip') || '').slice(0, 60),
      String(req.headers.get('user-agent') || '').slice(0, 200)).run();
  return { token: token, cookie: sessionCookie(req, token, days), expires: exp };
}

async function audit(env, me, action, entity, entityId, detail) {
  const db = dbOf(env);
  if (!db) return;
  try {
    await db.prepare('INSERT INTO audit (ts, user_id, username, action, entity, entity_id, detail) VALUES (?,?,?,?,?,?,?)')
      .bind(nowIso(), me ? String(me.id || '') : '', me ? String(me.username || '') : '', String(action || ''),
        String(entity || ''), String(entityId || '').slice(0, 80), String(detail || '').slice(0, 300)).run();
  } catch (e) { /* the audit trail must never break the action it records */ }
}

/* what each admin endpoint needs; anything not listed needs a manager */
function requiredRole(path, method) {
  if (path === '/api/admin/users' || path === '/api/admin/user') return 'admin';
  if (path === '/api/admin/audit') return 'admin';
  if (path === '/api/admin/migrate') return 'admin';
  if (path === '/api/admin/backup' || path === '/api/admin/delete' || path === '/api/admin/restore' || path === '/api/admin/trash') return 'admin';
  if (path === '/api/admin/backups' || path === '/api/admin/backup-auto') return 'admin';
  if (path === '/api/admin/price-approve') return 'admin';
  if (path === '/api/admin/orders' || path === '/api/admin/order' || path === '/api/admin/stock') return 'cashier';
  return 'manager';
}

/* a short password the admin can read out to a staff member; it must be changed on first login */
function tempPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const rnd = crypto.getRandomValues(new Uint8Array(10));
  let s = '';
  for (let i = 0; i < rnd.length; i++) s += abc[rnd[i] % abc.length];
  return s;
}

/* ---- one-time move of the old KV data into the database ----
   Runs as an explicit step (first-admin setup, or POST /api/admin/migrate), never on a
   page load, and only records itself as done when every part succeeded. */
async function legacyCodeOk(env, code) {
  const c = String(code || '');
  if (!c) return false;
  try {
    const raw = await env.OMDA.get('admin:code');
    if (raw) {
      const r = JSON.parse(raw);
      if (r && r.hash && r.salt) {
        const h = await pbkdf2(c, r.salt, r.iter || PBKDF2_ITER);
        return same(h, r.hash);
      }
    }
  } catch (e) { /* fall through to the environment secret */ }
  if (env.SETUP_CODE) return same(c, String(env.SETUP_CODE));
  return false;
}

async function d1Migrate(env, force) {
  const db = dbOf(env);
  const out = { products: 0, categories: 0, brands: 0, orders: 0, settings: 0, shop: false, errors: [], skipped: '' };
  if (!db) { out.errors.push('no-database'); return out; }
  const have = await db.prepare('SELECT COUNT(*) AS n FROM products').first();
  const haveProducts = Number((have && have.n) || 0);
  const rawCat = await env.OMDA.get(CATALOG_KEY);
  if (!rawCat) {
    out.skipped = 'no-kv-catalog';
  } else if (haveProducts && !force) {
    out.skipped = 'database-already-has-products';
  } else {
    let kvcat = null;
    try {
      kvcat = JSON.parse(rawCat);
    } catch (e) {
      out.errors.push('catalog-json');
    }
    if (kvcat) {
      try {
        const cat = normalizeCatalog(kvcat);
        cat.updated = nowIso();
        await d1CatalogWrite(env, cat);
        out.products = (cat.products || []).length;
        out.categories = (cat.categories || []).length;
        out.brands = (cat.brands || []).length;
        out.shop = !!(cat.shop && Object.keys(cat.shop).length);
      } catch (e) {
        out.errors.push('catalog-write:' + String((e && e.message) || e).slice(0, 80));
      }
    }
  }
  const pairs = [['delivery', DELIVERY_KEY], ['announcement', ANN_KEY]];
  for (const pair of pairs) {
    try {
      const raw = await env.OMDA.get(pair[1]);
      if (!raw) continue;
      const v = JSON.parse(raw);
      if (!v) continue;
      await settingSet(env, pair[0], v);
      out.settings++;
    } catch (e) {
      out.errors.push('setting-' + pair[0]);
    }
  }
  let idx = [];
  try {
    const rawIdx = await env.OMDA.get(ORDERS_KEY);
    if (rawIdx) idx = JSON.parse(rawIdx) || [];
  } catch (e) {
    idx = [];
  }
  if (!Array.isArray(idx) || !idx.length) {
    try {
      const ls = await env.OMDA.list({ prefix: 'order:', limit: 500 });
      idx = ((ls && ls.keys) || []).map((k) => String((k && k.name) || '').replace(/^order:/, '')).filter(Boolean);
    } catch (e) {
      out.errors.push('order-list');
      idx = [];
    }
  }
  for (const no of (Array.isArray(idx) ? idx : []).slice(0, 500)) {
    try {
      const exists = await db.prepare('SELECT no FROM orders WHERE no = ?').bind(String(no)).first();
      if (exists && !force) continue;
      const raw = await env.OMDA.get('order:' + no);
      const o = raw ? JSON.parse(raw) : null;
      if (!o) continue;
      if (exists) {
        await db.prepare('DELETE FROM order_items WHERE no = ?').bind(String(no)).run();
        await db.prepare('DELETE FROM orders WHERE no = ?').bind(String(no)).run();
      }
      await d1OrderInsert(env, o, '');
      out.orders++;
    } catch (e) {
      out.errors.push('order:' + String(no));
    }
  }
  if (!out.errors.length) {
    await settingSet(env, 'kv_migrated', { at: nowIso(), counts: out });
  }
  return out;
}

const b64ToBytes = (b64) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

async function bumpRate(env, ip) {
  const key = 'rl:' + ip;
  const n = Number((await env.OMDA.get(key)) || 0) + 1;
  await env.OMDA.put(key, String(n), { expirationTtl: 900 });
  return n;
}

function cleanProduct(p) {
  const out = {
    id: p.id || newId(),
    name: String(p.name || '').trim().slice(0, 120),
    company: String(p.company || '').trim().slice(0, 60),
    size: String(p.size || '').trim().slice(0, 60),
    category: String(p.category || '').trim().slice(0, 60),
    unit: String(p.unit || 'قطعة').trim().slice(0, 20) || 'قطعة',
  };
  if (p.price === null || p.price === '' || typeof p.price === 'undefined') out.price = null;
  else {
    const n = Number(p.price);
    out.price = isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }
  if (typeof p.stock === 'number' && isFinite(p.stock)) out.stock = Math.max(0, Math.floor(p.stock));
  if (p.brandId) out.brandId = String(p.brandId).slice(0, 40);
  if (p.sub) out.sub = String(p.sub).slice(0, 60);
  if (typeof p.buy === 'number' && isFinite(p.buy)) out.buy = Math.round(p.buy * 100) / 100;
  if (p.priceSuggested) out.priceSuggested = true;
  if (p.image) out.image = String(p.image).slice(0, 300);
  if (p.note) out.note = String(p.note).slice(0, 200);
  if (Array.isArray(p.units)) {
    const us = [];
    for (const u of p.units.slice(0, 12)) {
      const lab = String((u && u.u) || '').trim().slice(0, 20);
      const pr = Number(u && u.p);
      if (lab && isFinite(pr) && pr >= 0) us.push({ u: lab, p: Math.round(pr * 100) / 100 });
    }
    if (us.length) out.units = us;
  }
  return out;
}

async function getDelivery(env) {
  let d = null;
  try { d = await settingGet(env, 'delivery', null); } catch (e) { d = null; }
  if (!d) {
    const raw = await env.OMDA.get(DELIVERY_KEY);
    try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
  }
  d = d || {};
  return {
    enabled: !!d.enabled,
    fee: Math.max(0, Math.round((Number(d.fee) || 0) * 100) / 100),
    min: Math.max(0, Math.round((Number(d.min) || 0) * 100) / 100),
    note: String(d.note || '').slice(0, 120),
  };
}

/* ===== BD_CORE start =====
   Bulk-delete / backup-restore core logic. Pure functions; the worker inlines this
   block between the BD_CORE markers, so what is tested here is what ships. */
const BD_CONFIRM = 'مسح';
const BD_VER = 1;

function bdStable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(bdStable).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + bdStable(v[k])).join(',') + '}';
}

async function bdHash(cat) {
  const copy = {
    products: cat.products || [],
    brands: cat.brands || [],
    categories: cat.categories || [],
    catImages: cat.catImages || {},
    shop: cat.shop || {},
  };
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bdStable(copy)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

function bdImgId(path) {
  const s = String(path || '');
  return s.startsWith('/img/') ? s.slice(5) : '';
}

/* what a scope touches, plus the media paths it needs */
function bdScope(cat, scope) {
  const out = { type: scope && scope.type, products: [], brands: [], categories: [], catImages: {}, media: [] };
  const addMedia = (p) => { const id = bdImgId(p); if (id && out.media.indexOf(id) < 0) out.media.push(id); };
  if (!scope || !scope.type) return out;
  if (scope.type === 'full') {
    (cat.products || []).forEach((p, i) => { out.products.push({ index: i, product: p }); addMedia(p.image); });
    (cat.brands || []).forEach((b, i) => { out.brands.push({ index: i, brand: b }); addMedia(b.logo); });
    out.categories = (cat.categories || []).slice();
    Object.keys(cat.catImages || {}).forEach((k) => { out.catImages[k] = cat.catImages[k]; addMedia(cat.catImages[k]); });
    return out;
  }
  if (scope.type === 'products') {
    const ids = scope.all ? null : (Array.isArray(scope.ids) ? scope.ids.map(String) : []);
    (cat.products || []).forEach((p, i) => {
      if (!ids || ids.indexOf(p.id) >= 0) { out.products.push({ index: i, product: p }); addMedia(p.image); }
    });
  } else if (scope.type === 'category') {
    const name = String(scope.name || '');
    out.categories = (cat.categories || []).filter((c) => c === name);
    if (cat.catImages && cat.catImages[name]) { out.catImages[name] = cat.catImages[name]; addMedia(cat.catImages[name]); }
  } else if (scope.type === 'brand') {
    const id = String(scope.id || '');
    (cat.brands || []).forEach((b, i) => {
      if (b.id === id) { out.brands.push({ index: i, brand: b }); addMedia(b.logo); }
    });
  }
  return out;
}

/* refusals that must never be overridden */
function bdGuard(cat, scope) {
  if (!scope || !scope.type) return { ok: false, code: 'scope', error: 'حدّد نوع الحذف' };
  if (scope.type === 'category') {
    const name = String(scope.name || '');
    if (!name) return { ok: false, code: 'scope', error: 'اسم القسم مطلوب' };
    const n = (cat.products || []).filter((p) => p.category === name).length;
    if (n) return { ok: false, code: 'inuse', error: 'القسم فيه ' + n + ' صنف — انقلهم الأول، مش هنمسح منتجات' };
    if (!(cat.categories || []).includes(name)) return { ok: false, code: 'missing', error: 'القسم مش موجود' };
    return { ok: true };
  }
  if (scope.type === 'brand') {
    const id = String(scope.id || '');
    const b = (cat.brands || []).find((x) => x.id === id);
    if (!b) return { ok: false, code: 'missing', error: 'الشركة مش موجودة' };
    const n = (cat.products || []).filter((p) => p.brandId === id || p.company === b.name).length;
    if (n) return { ok: false, code: 'inuse', error: 'الشركة مربوطة بـ' + n + ' صنف — غيّرهم الأول، مش هنمسح منتجات' };
    return { ok: true };
  }
  if (scope.type === 'products') {
    const s = bdScope(cat, scope);
    if (!s.products.length) return { ok: false, code: 'missing', error: 'مفيش منتجات بالمعرّفات دي' };
    return { ok: true };
  }
  return { ok: false, code: 'scope', error: 'نوع الحذف مش معروف' };
}

/* expected.hash must match the live catalog; a same-count edit changes the hash */
function bdCheckFresh(cat, hash, expect) {
  const want = expect && expect.hash ? String(expect.hash) : '';
  if (!want) return { ok: false, code: 'expect', error: 'مفيش بصمة للكتالوج — اقفل وافتح الشاشة تاني' };
  if (want !== hash) return { ok: false, code: 'stale', error: 'الكتالوج اتغير من ساعة ما فتحت الشاشة — اقفل وافتح تاني' };
  return { ok: true };
}

function bdCheckConfirm(confirm) {
  if (String(confirm || '').trim() !== BD_CONFIRM) return { ok: false, code: 'confirm', error: 'اكتب «' + BD_CONFIRM + '» عشان تتأكد' };
  return { ok: true };
}

/* archive = the restorable export: items with their original indexes plus media bytes */
function bdArchive(cat, scope, mediaMap, hash) {
  const s = bdScope(cat, scope);
  const media = {};
  (s.media || []).forEach((id) => { if (mediaMap && mediaMap[id]) media[id] = mediaMap[id]; });
  const missing = (s.media || []).filter((id) => !media[id]);
  return {
    v: BD_VER,
    at: new Date().toISOString(),
    hash,
    scope: scope,
    items: { products: s.products, brands: s.brands, categories: s.categories, catImages: s.catImages },
    media,
    missingMedia: missing,
    counts: { products: s.products.length, brands: s.brands.length, categories: s.categories.length, media: Object.keys(media).length },
  };
}

function bdApplyDelete(cat, archive) {
  const ids = new Set((archive.items.products || []).map((x) => x.product.id));
  const brandIds = new Set((archive.items.brands || []).map((x) => x.brand.id));
  const cats = new Set(archive.items.categories || []);
  cat.products = (cat.products || []).filter((p) => !ids.has(p.id));
  cat.brands = (cat.brands || []).filter((b) => !brandIds.has(b.id));
  cat.categories = (cat.categories || []).filter((c) => !cats.has(c));
  Object.keys(archive.items.catImages || {}).forEach((k) => { if (cat.catImages) delete cat.catImages[k]; });
  return cat;
}

/* restore puts everything back at its recorded position so the hash comes back identical */
function bdApplyRestore(cat, backup) {
  const items = (backup && backup.items) || {};
  const back = { products: 0, brands: 0, categories: 0, media: 0 };
  (items.products || []).slice().sort((a, b) => a.index - b.index).forEach((x) => {
    if (cat.products.some((p) => p.id === x.product.id)) return;
    const at = Math.max(0, Math.min(Number(x.index) || 0, cat.products.length));
    cat.products.splice(at, 0, x.product);
    back.products++;
  });
  (items.brands || []).slice().sort((a, b) => a.index - b.index).forEach((x) => {
    if (cat.brands.some((b) => b.id === x.brand.id)) return;
    const at = Math.max(0, Math.min(Number(x.index) || 0, cat.brands.length));
    cat.brands.splice(at, 0, x.brand);
    back.brands++;
  });
  (items.categories || []).forEach((name) => {
    if (!cat.categories.includes(name)) { cat.categories.push(name); back.categories++; }
  });
  Object.keys(items.catImages || {}).forEach((k) => {
    if (!cat.catImages[k]) { cat.catImages[k] = items.catImages[k]; back.categories++; }
  });
  back.media = Object.keys((backup && backup.media) || {}).length;
  return back;
}

function bdValidBackup(b) {
  if (!b || typeof b !== 'object') return { ok: false, error: 'الملف مش نسخة احتياطية' };
  if (Number(b.v) !== BD_VER) return { ok: false, error: 'نسخة احتياطية بإصدار مختلف' };
  if (!b.items || !Array.isArray(b.items.products)) return { ok: false, error: 'الملف ناقص' };
  /* a data-only copy carries no image bytes on purpose; an image that was already
     missing when the copy was taken is recorded and must not block the restore */
  if (b.imagesIncluded === false) return { ok: true };
  const withImg = b.items.products.filter((x) => x && x.product && bdImgId(x.product.image)).length;
  const haveMedia = Object.keys(b.media || {}).length;
  const missing = Array.isArray(b.missingMedia) ? b.missingMedia.length : 0;
  if (withImg - missing > haveMedia) return { ok: false, error: 'النسخة فيها ' + withImg + ' صورة و' + haveMedia + ' بس متخزنة — مش هينفع ترجّع زي ما كانت' };
  return { ok: true };
}
/* ===== BD_CORE end ===== */


function bdNewBatch() {
  return 'bk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/* every order with its lines, for the archive; a read failure is reported, not hidden */
async function bdLoadOrders(env) {
  const out = [];
  try {
    const db = dbOf(env);
    if (db) {
      await ensureOrderCols(env);
      const rows = await db.prepare('SELECT * FROM orders ORDER BY ts').all();
      const its = await db.prepare('SELECT * FROM order_items ORDER BY no, pos').all();
      const byNo = new Map();
      for (const r of (its && its.results) || []) {
        if (!byNo.has(r.no)) byNo.set(r.no, []);
        byNo.get(r.no).push({ id: r.product_id, name: r.name, unit: r.unit, unitPrice: !!r.unit_price, price: r.price, qty: r.qty, line: r.line });
      }
      for (const o of (rows && rows.results) || []) {
        let delivery = null;
        if (o.delivery_json) { try { delivery = JSON.parse(o.delivery_json); } catch (e) { delivery = null; } }
        const rec = {
          no: o.no, ts: o.ts, status: o.status, items: byNo.get(o.no) || [],
          total: Number(o.total) || 0, subtotal: Number(o.subtotal) || 0, delivery: delivery,
          hasUnpriced: !!o.has_unpriced,
          customer: {
            name: o.customer_name || '', phone: o.customer_phone || '',
            address: o.customer_address || '', pay: o.customer_pay || '', notes: o.customer_notes || '',
          },
        };
        if (o.updated) rec.updated = o.updated;
        out.push(rec);
      }
      return { orders: out, error: '' };
    }
    let idx = [];
    try { idx = await readJson(env, ORDERS_KEY, []); } catch (e) { idx = []; }
    if (!Array.isArray(idx) || !idx.length) {
      try {
        const ls = await env.OMDA.list({ prefix: 'order:', limit: 500 });
        idx = ((ls && ls.keys) || []).map((k) => String((k && k.name) || '').replace(/^order:/, '')).filter(Boolean);
      } catch (e) { idx = []; }
    }
    for (const no of (Array.isArray(idx) ? idx : []).slice(0, 1000)) {
      const o = await readJson(env, 'order:' + no, null);
      if (o) out.push(o);
    }
    return { orders: out, error: '' };
  } catch (e) {
    return { orders: [], error: String((e && e.message) || e).slice(0, 120) };
  }
}

/* put back orders that are not in the database any more; never overwrites a live one */
async function bdRestoreOrders(env, orders) {
  if (!Array.isArray(orders) || !orders.length) return 0;
  const db = dbOf(env);
  let back = 0;
  for (const o of orders.slice(0, 2000)) {
    if (!o || !o.no) continue;
    if (db) {
      const has = await db.prepare('SELECT no FROM orders WHERE no = ?').bind(String(o.no)).first();
      if (has) continue;
      await d1OrderInsert(env, o, '');
      back++;
    } else {
      const raw = await env.OMDA.get('order:' + o.no);
      if (raw) continue;
      await env.OMDA.put('order:' + o.no, JSON.stringify(o));
      back++;
    }
  }
  return back;
}


/* ===== full shop snapshot: settings and staff accounts (never a password hash) ===== */
const AB_SETTING_KEYS = ['delivery', 'announcement', 'catalog_meta'];

async function bdLoadSettings(env) {
  const db = dbOf(env);
  const out = {};
  if (db) {
    const rows = await db.prepare('SELECT k, v FROM settings').all();
    for (const r of (rows && rows.results) || []) {
      if (r && r.k) out[String(r.k)] = String(r.v == null ? '' : r.v);
    }
    return out;
  }
  for (const k of AB_SETTING_KEYS) {
    const raw = await env.OMDA.get('setting:' + k);
    if (raw) out[k] = raw;
  }
  return out;
}

/* staff accounts as the panel shows them: no pass_hash, no pass_salt */
async function bdLoadUsers(env) {
  const db = dbOf(env);
  if (!db) return [];
  const rows = await db.prepare('SELECT id, username, name, phone, role, active, must_change, created_at FROM users ORDER BY created_at').all();
  return ((rows && rows.results) || []).map((r) => ({
    id: r.id, username: r.username, name: r.name || '', phone: r.phone || '',
    role: r.role || 'staff', active: Number(r.active) ? 1 : 0,
    mustChange: Number(r.must_change) ? 1 : 0, createdAt: r.created_at,
  }));
}

/* only fills settings the live shop does not have, so an old copy never rewrites today's config */
async function bdRestoreSettings(env, settings) {
  if (!settings || typeof settings !== 'object') return 0;
  let back = 0;
  for (const k of Object.keys(settings)) {
    if (!/^[a-z_]{1,40}$/.test(k)) continue;
    const v = settings[k];
    if (typeof v !== 'string' || !v) continue;
    const has = await settingGet(env, k, null);
    if (has !== null && typeof has !== 'undefined') continue;
    let parsed = null;
    try { parsed = JSON.parse(v); } catch (e) { continue; }
    await settingSet(env, k, parsed);
    back++;
  }
  return back;
}

/* accounts come back without a password: they can log in again only after the admin resets one */
async function bdRestoreUsers(env, users) {
  const db = dbOf(env);
  if (!db || !Array.isArray(users)) return 0;
  let back = 0;
  for (const u of users.slice(0, 200)) {
    if (!u || typeof u !== 'object') continue;
    const id = String(u.id || '').slice(0, 60);
    const un = String(u.username || '').toLowerCase().slice(0, 60);
    if (!id || !un) continue;
    const has = await db.prepare('SELECT id FROM users WHERE id = ? OR username = ? COLLATE NOCASE').bind(id, un).first();
    if (has) continue;
    const role = ROLE_RANK[u.role] === undefined || u.role === 'customer' ? 'staff' : u.role;
    await db.prepare(
      'INSERT INTO users (id, username, name, phone, role, pass_hash, pass_salt, iter, active, must_change, created_at, created_by) ' +
      'VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id, un, String(u.name || '').slice(0, 60), String(u.phone || '').slice(0, 30), role,
      '', '', PBKDF2_ITER, Number(u.active) ? 1 : 0, 1, String(u.createdAt || nowIso()), 'restore').run();
    back++;
  }
  return back;
}

/* ===== the weekly copy that runs on its own ===== */
async function abMeta(env) {
  let m = null;
  try { m = JSON.parse((await env.OMDA.get(AB_META)) || 'null'); } catch (e) { m = null; }
  return m && typeof m === 'object' ? m : {};
}

function abNextAt(meta) {
  const last = meta && meta.lastAt ? Date.parse(meta.lastAt) : 0;
  if (!last) return nowIso();
  return new Date(last + AB_DAYS * 86400000).toISOString();
}

function abDue(meta) {
  const last = meta && meta.lastAt ? Date.parse(meta.lastAt) : 0;
  if (!last) return true;
  return (Date.now() - last) >= (AB_DAYS * 86400000) - 3600000;
}

async function abRun(env, me, force) {
  const meta = await abMeta(env);
  if (!force && !abDue(meta)) {
    return { ok: true, skipped: true, lastAt: meta.lastAt || '', counts: meta.lastCounts || {}, nextAt: abNextAt(meta) };
  }
  let lock = null;
  try { lock = await env.OMDA.get(AB_LOCK); } catch (e) { lock = null; }
  if (lock) {
    return { ok: true, skipped: true, busy: true, lastAt: meta.lastAt || '', counts: meta.lastCounts || {}, nextAt: abNextAt(meta) };
  }
  try { await env.OMDA.put(AB_LOCK, '1', { expirationTtl: 300 }); } catch (e) { /* the copy still runs */ }
  try {
    const cat = await getCatalog(env, new Request('https://omda-store.pages.dev/'), { admin: true });
    const hash = await bdHash(cat);
    let built = await bdBuildArchive(env, cat, { type: 'full' }, hash, { media: true });
    let droppedImages = false;
    if (built.error || JSON.stringify((built && built.archive) || {}).length > AB_MAX) {
      const slim = await bdBuildArchive(env, cat, { type: 'full' }, hash, { media: false });
      if (!slim.error) { built = slim; droppedImages = true; }
    }
    if (built.error) {
      meta.lastError = String(built.error).slice(0, 200);
      meta.lastTryAt = nowIso();
      try { await env.OMDA.put(AB_META, JSON.stringify(meta)); } catch (e) { /* ignore */ }
      return { ok: false, error: built.error, lastAt: meta.lastAt || '', nextAt: abNextAt(meta) };
    }
    const archive = built.archive;
    if (droppedImages) { archive.imagesIncluded = false; archive.counts.media = 0; }
    const id = bdNewBatch();
    const payload = JSON.stringify(archive);
    await env.OMDA.put('autobk:' + id, payload);
    const stored = await env.OMDA.get('autobk:' + id);
    if (!stored) {
      meta.lastError = 'النسخة التلقائية ما اتخزنتش';
      try { await env.OMDA.put(AB_META, JSON.stringify(meta)); } catch (e) { /* ignore */ }
      return { ok: false, error: meta.lastError, nextAt: abNextAt(meta) };
    }
    try {
      const ls = await env.OMDA.list({ prefix: 'autobk:bk', limit: 100 });
      const keys = ((ls && ls.keys) || []).map((k) => String(k.name)).sort();
      while (keys.length > AB_KEEP) {
        const old = keys.shift();
        try { await env.OMDA.delete(old); } catch (e) { /* keep going */ }
      }
    } catch (e) { /* pruning is housekeeping, never a reason to fail the copy */ }
    meta.lastAt = archive.at;
    meta.lastId = id;
    meta.lastCounts = archive.counts;
    meta.lastSize = payload.length;
    meta.lastError = '';
    meta.droppedImages = droppedImages;
    meta.runs = (meta.runs || 0) + 1;
    try { await env.OMDA.put(AB_META, JSON.stringify(meta)); } catch (e) { /* ignore */ }
    await audit(env, me, 'backup.auto', 'backup', id, String(payload.length));
    return {
      ok: true, id: id, at: meta.lastAt, counts: meta.lastCounts, size: payload.length,
      imagesIncluded: !droppedImages, nextAt: abNextAt(meta),
    };
  } finally {
    try { await env.OMDA.delete(AB_LOCK); } catch (e) { /* it expires on its own */ }
  }
}

/* a page load is enough to catch a copy that is overdue; it never blocks the page */
async function abMaybe(env) {
  try {
    const meta = await abMeta(env);
    if (!abDue(meta)) return;
    await abRun(env, null, false);
  } catch (e) { /* never break a page load */ }
}

async function bdBuildArchive(env, cat, scope, hash, opts) {
  opts = opts || {};
  const wantMedia = opts.media !== false;
  const s = bdScope(cat, scope);
  const mediaMap = {};
  if (wantMedia) {
    for (const id of s.media || []) {
      try {
        const b64 = await env.OMDA.get('img:' + id);
        if (b64) mediaMap[id] = b64;
      } catch (e) { /* treat as missing */ }
    }
  }
  const archive = bdArchive(cat, scope, mediaMap, hash);
  if (!wantMedia) { archive.missingMedia = []; archive.imagesIncluded = false; archive.mediaSkipped = (s.media || []).length; }
  const ord = await bdLoadOrders(env);
  archive.orders = ord.orders;
  archive.counts.orders = ord.orders.length;
  if (ord.error) archive.ordersError = ord.error;
  if (scope && (scope.type === 'full' || opts.full)) {
    archive.mediaMissing = (archive.missingMedia || []).length;
    archive.settings = await bdLoadSettings(env);
    archive.users = await bdLoadUsers(env);
    archive.counts.settings = Object.keys(archive.settings).length;
    archive.counts.users = archive.users.length;
  }
  if (wantMedia && scope && scope.type !== 'full' && archive.missingMedia.length) {
    return { error: 'فيه ' + archive.missingMedia.length + ' صورة مش موجودة في التخزين — مش هنمسح قبل ما النسخة تكتمل' };
  }
  const size = JSON.stringify(archive).length;
  if (size > 20000000) {
    return { error: 'النسخة الاحتياطية كبيرة (' + Math.round(size / 1048576) + ' ميجا) — قلّل النطاق وجرّب تاني' };
  }
  return { archive };
}

/* ===== assistant: customer Q&A grounded on the live catalogue ===== */
const A_MODEL = '@cf/meta/llama-3.1-8b-instruct-fp8-fast';
const A_TOP = 6, A_HOUR = 10, A_DAY = 40, A_CAP = 300;
const A_WA = '201149749966';
const A_STOP = new Set(['عندك','عندكم','فيه','في','من','هل','ايه','سعر','بكام','كام','منتج','منتجات','عايز','عاوز','ممكن','لو','سمحت','يا','باشا','ال','دي','ده','علي','عن','او','و','مع','ب','اللي','هو','هي','مفيش','ابغي','اريد','ازيك','مرحبا','السلام','عليكم','صباح','مساء','الخير']);

function aNorm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/([\u0621-\u064A])\1+/g, '$1')
    .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
    .toLowerCase()
    .replace(/[^\u0621-\u064Aa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function aTokens(s) {
  return aNorm(s).split(' ').filter(function (t) { return t.length >= 2 && !A_STOP.has(t); });
}
function aWordHit(hay, t) {
  if (!hay) return false;
  const ws = hay.split(' ');
  for (let i = 0; i < ws.length; i++) if (ws[i].indexOf(t) === 0) return true;
  return false;
}
function aMatch(cat, q, limit) {
  const qt = aTokens(q);
  if (!qt.length) return [];
  const scored = [];
  (cat.products || []).forEach(function (p) {
    const name = aNorm(p.name), brand = aNorm(p.company || ''), sub = aNorm(p.sub || ''), catn = aNorm(p.category || '');
    const size = aNorm(p.size || '');
    let score = 0;
    qt.forEach(function (t) {
      const numeric = /^[0-9]+(\.[0-9]+)?$/.test(t);
      if (!numeric && t.length < 3) return;
      if (aWordHit(name, t)) score += 3;
      else if (numeric && size.indexOf(t) >= 0) score += 3;
      else if (aWordHit(brand, t)) score += 2;
      else if (sub.indexOf(t) >= 0 || catn.indexOf(t) >= 0) score += 1;
    });
    if (score >= 3) scored.push([score, p]);
  });
  scored.sort(function (a, b) { return b[0] - a[0]; });
  return scored.slice(0, limit).map(function (x) { return x[1]; });
}
function aPrice(p) {
  if (typeof p.price === 'number' && isFinite(p.price) && p.price > 0) return p.price + ' جنيه';
  return 'السعر عند الطلب';
}
function aLine(p, i) {
  return '- ' + p.name + ' — ' + aPrice(p);
}
function aPublic(p) {
  return { id: p.id, name: p.name, price: (typeof p.price === 'number' && p.price > 0) ? p.price : null, unit: p.unit || '', size: p.size || '', brand: p.company || '' };
}
function aVisitor(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  return 'ip' + String(ip).replace(/[^0-9a-f.:]/gi, '');
}
async function aAsk(env, q, hits) {
  const sys = 'انت مساعد محل العمدة للمنظفات في شبين الكوم. بتتكلم مصري بسيط زي الكلام العادي.\n' +
    'شكل الرد: جملة واحدة قصيرة بس (أو جملتين قصيرتين) ترد بيها على العميل.\n' +
    'ممنوع تماماً:\n' +
    '- ممنوع تكتب أي سعر أو أي رقم فلوس. الأسعار بتظهر لوحدها في كروت تحت الرسالة، وأي رقم تكتبه هيتلغي.\n' +
    '- ممنوع تكتب قائمة منتجات أو أسطر أو رموز | أو * أو # أو ترقيم.\n' +
    '- ممنوع تذكر أي منتج مش في القائمة اللي هتوصلك، وممنوع تخترع اسم أو ماركة.\n' +
    '- ممنوع تقول إن فيه كمية أو مخزون أو إن الصنف متوفر بكثرة.\n' +
    '- ممنوع تسجل طلب أو تحسب توصيل أو تطلب دفع. لو عايز يطلب قوله يضغط زرار واتساب.\n' +
    'أمثلة على الرد المطلوب: «أيوه عندنا كلوركس، وفيه منه أكتر من مقاس تحت» / «عندنا باهي أوتوماتيك 9 كجم، شوف السعر تحت» / «مش لاقي الصنف ده عندنا، كلمنا على واتساب».';
  const user = 'المنتجات المتاحة (جاهزة للنقل زي ما هي):\n' + hits.map(function (p, i) { return aLine(p, i); }).join('\n') + '\n\nسؤال العميل: ' + q;
  const res = await env.AI.run(A_MODEL, {
    messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
    max_tokens: 220,
    temperature: 0.25,
  });
  const txt = (res && (res.response || (res.result && res.result.response) || '')) + '';
  return String(txt).trim().slice(0, 600);
}


/* ===== assistant: photo (stain) path ===== */
const A_VMODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
const A_ADV = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const A_PCAP = 100;
function aCleanOut(s, cap) {
  let t = String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  t = t.replace(/^["'«»\s]+/, '').replace(/["'«»\s]+$/, '');
  const words = t.split(/\s+/);
  const seen = new Set();
  let cut = words.length;
  for (let i = 0; i + 4 < words.length; i++) {
    const g = words.slice(i, i + 5).join(' ');
    if (seen.has(g)) { cut = i; break; }
    seen.add(g);
  }
  t = words.slice(0, cut).join(' ').trim();
  if (t.length > cap) t = t.slice(0, cap).trim();
  return t;
}
const A_VPROMPT = 'You are the eyes for a cleaning-shop assistant in Egypt. Look at the photo and answer in exactly six lines, plain text, no markdown, no extra words.\n' +
  'surface: what the stain or dirt sits on (cotton shirt, jeans, upholstery, carpet, tile, marble, wood, glass, metal, plastic, dish, hands, other, unknown)\n' +
  'item: the object or product in the photo, in plain English\n' +
  'stain: what the stain or dirt looks like, short. write none if you see no stain\n' +
  'kind: one of grease, oil, ink, rust, food, coffee, tea, blood, mud, dust, soap, unknown\n' +
  'colour: the colour of the stain\n' +
  'clear: yes or no (no when the photo is blurry, too dark, or you cannot tell what it shows)';
function aParseDesc(out) {
  const s = String(out || '');
  const i = s.indexOf('{');
  const j = s.lastIndexOf('}');
  if (i >= 0 && j > i) {
    let o = null;
    try { o = JSON.parse(s.slice(i, j + 1)); } catch (e) { o = null; }
    if (o && typeof o === 'object') {
      const g = function (k2) { return typeof o[k2] === 'string' ? o[k2].trim().slice(0, 90) : ''; };
      const dj = { clear: o.clear !== false, surface: g('surface'), item: g('item'), stain: g('stain'), kind: g('kind').toLowerCase(), colour: g('colour'), text: g('text_on_item') };
      if ((dj.surface || dj.item || dj.stain) && (dj.stain || dj.item)) return dj;
    }
  }
  const d = { clear: true, surface: '', item: '', stain: '', kind: '', colour: '', text: '' };
  let seen = 0;
  String(s).split(/\n+/).forEach(function (line) {
    const mm = line.match(/^\s*[-*]?\s*([a-zA-Z_ ]{3,20})\s*[:=]\s*(.+?)\s*$/);
    if (!mm) return;
    const key = mm[1].trim().toLowerCase().replace(/\s+/g, '_');
    let val = mm[2].trim().replace(/^["'«»]+|["'«».]+$/g, '').slice(0, 90);
    if (/^none$/i.test(val) || /^n\/a$/i.test(val)) val = '';
    if (key === 'surface') { d.surface = val; seen++; }
    else if (key === 'item' || key === 'object') { d.item = val; seen++; }
    else if (key === 'stain' || key === 'stain_description') { d.stain = val; seen++; }
    else if (key === 'kind' || key === 'type') {
      const kk = val.toLowerCase();
      d.kind = /^(grease|oil|ink|rust|food|coffee|tea|blood|mud|dust|soap|water|unknown)$/.test(kk) ? kk : 'unknown';
      seen++;
    }
    else if (key === 'colour' || key === 'color') { d.colour = val; seen++; }
    else if (key === 'clear') { d.clear = !/^no$/i.test(val); seen++; }
    else if (key === 'text_on_item' || key === 'text') { d.text = val; }
  });
  if (seen < 3) return null;
  if (!d.stain && !d.item) return null;
  return d;
}
function aOutOf(res) {
  if (!res) return '';
  if (typeof res === 'string') return res;
  const c = [
    res.response,
    res.result && res.result.response,
    res.description,
    res.text,
    res.output,
    res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content,
    res.choices && res.choices[0] && res.choices[0].text,
  ];
  for (let i = 0; i < c.length; i++) if (typeof c[i] === 'string' && c[i].trim()) return c[i];
  return '';
}
async function aDescribe(env, img) {
  const b64 = img.slice(img.indexOf(',') + 1);
  let bin = '';
  try { bin = atob(b64); } catch (e) { bin = ''; }
  const bytes = new Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ask = 'Describe this photo as JSON.';
  const attempts = [
    { messages: [{ role: 'system', content: A_VPROMPT }, { role: 'user', content: ask }], image: bytes },
    { messages: [{ role: 'system', content: A_VPROMPT }, { role: 'user', content: ask }], image: img },
    { messages: [{ role: 'system', content: A_VPROMPT }, { role: 'user', content: [{ type: 'text', text: ask }, { type: 'image_url', image_url: { url: img } }] }] },
  ];
  let lastRaw = '';
  for (let i = 0; i < attempts.length; i++) {
    try {
      const res = await env.AI.run(A_VMODEL, Object.assign({ max_tokens: 220, temperature: 0 }, attempts[i]));
      const out = aOutOf(res);
      if (!lastRaw || out) lastRaw = String(out || JSON.stringify(res || {})).replace(/\s+/g, ' ').slice(0, 200);
      const d = aParseDesc(out);
      if (d) return d;
    } catch (e) { lastRaw = String((e && e.message) || e).slice(0, 200); }
  }
  return { raw: lastRaw };
}
const A_DRY = /cardboard|paper|carton|wood|timber|electronic|laptop|phone|keyboard|leather|shoe|book/i;
function aSurfaceClass(s) {
  const t = String(s || '').toLowerCase();
  if (!t || /unknown|unclear|not sure/i.test(t)) return 'unknown';
  if (A_DRY.test(t)) return 'dry';
  return 'wet';
}
function aSentences(s, n) {
  const parts = String(s || '').match(/[^.؟?!]+[.؟?!]*/g) || [];
  return parts.slice(0, n).join(' ').trim();
}
const A_WORDS = {
  cardboard: 'كرتون', carton: 'كرتون', paper: 'ورق', wood: 'خشب', wooden: 'خشب', timber: 'خشب',
  metal: 'معدن', steel: 'حديد', iron: 'حديد', rust: 'صدأ', glass: 'ازاز', plastic: 'بلاستيك',
  ceramic: 'سيراميك', tile: 'سيراميك', porcelain: 'بورسلين', marble: 'رخام', concrete: 'خرسانة',
  cotton: 'قطن', shirt: 'قميص', tshirt: 'تيشيرت', jeans: 'جينز', denim: 'جينز', wool: 'صوف',
  silk: 'حرير', leather: 'جلد', shoe: 'جزمة', sofa: 'كنبة', upholstery: 'قماش تنجيد',
  carpet: 'سجاد', rug: 'سجادة', curtain: 'ستارة', towel: 'فوطة', sheet: 'ملاءة', fabric: 'قماش',
  dish: 'طبق', plate: 'طبق', cup: 'كوباية', pan: 'حلة', pot: 'حلة', sink: 'حوض', stove: 'بوتاجاز',
  hand: 'إيد', hands: 'إيد', wall: 'حيطة', floor: 'أرضية', counter: 'رخامة', table: 'ترابيزة',
  grease: 'دهون', oily: 'دهني', oil: 'زيت', ink: 'حبر', coffee: 'قهوة', tea: 'شاي', food: 'أكل',
  blood: 'دم', mud: 'طين', dust: 'تراب', soap: 'صابون', water: 'ميه', stain: 'بقعة', dirt: 'وسخ',
  brown: 'بني', black: 'أسود', red: 'أحمر', yellow: 'أصفر', green: 'أخضر', blue: 'أزرق',
  white: 'أبيض', grey: 'رمادي', gray: 'رمادي', dark: 'غامق', light: 'فاتح', old: 'قديم',
  liquid: 'سايل', spot: 'بقعة', spots: 'بقع', patch: 'بقعة', patches: 'بقع', small: 'صغيرة',
  large: 'كبيرة', unknown: 'مش معروف', none: '', the: '', a: '', an: '', and: '', on: '', in: '', of: '', with: '',
};
function aArText(s) {
  const toks = String(s || '').toLowerCase().split(/[^a-z\u0621-\u064Aa-z0-9]+/).filter(Boolean);
  const out = [];
  toks.forEach(function (t) {
    if (/^[0-9]+$/.test(t)) return;
    if (/[\u0621-\u064A]/.test(t)) { out.push(t); return; }
    if (A_WORDS[t] !== undefined) { if (A_WORDS[t]) out.push(A_WORDS[t]); return; }
  });
  return out.join(' ').trim();
}
async function aAdvice(env, q, d) {
  const cls = aSurfaceClass(d.surface);
  const sys = 'انت مساعد محل العمدة للمنظفات في شبين الكوم. بتكلم العميل مباشرة بالعامية المصرية، كلام بسيط زي واحد بيقول لواحد تاني.\n' +
    'اكتب جملتين قصار بس (مش أكتر). من غير مقدمات ولا ترقيم ولا رموز ولا عناوين.\n' +
    'قواعد لازم تلتزم بيها:\n' +
    '- ممنوع أي سعر أو ماركة أو اسم منتج.\n' +
    '- ممنوع أي كلام عن الصورة أو عن الوصف أو عن الكاميرا.\n' +
    '- ممنوع تخلط مواد كيميائية مع بعض، ولو الخلط خطر نبه إنه خطر.\n' +
    '- لو السطح حساس (حرير، صوف، جلد، رخام، خشب مطلي، قماش غامق) قول يجرّب في حتة مخفية الأول.\n' +
    (cls === 'dry' ? '- السطح ده ما يتحملش الميه. ممنوع تماماً تقول اغسلها أو انقعها أو تستخدم ميه كتير. النصيحة تكون تنضيف جاف بس (قفشة أو قماشة ناشفة أو فرشاة ناعمة).\n' : '') +
    'ممنوع تكتب أي كلمة مش عربي.\n' +
    'شكل الرد: «البقعة دي دهنية. حط عليها شوية صابون سائل وسيبها ربع ساعة، وبعدين اغسلها بميه دافية. لو القماش غامق جرّبها في حتة مخفية الأول.»';
  const user = 'السطح: ' + (aArText(d.surface) || 'مش معروف') + '\n' +
    'نوع البقعة: ' + (aArText(d.kind) || 'مش معروف') + '\n\n' +
    'سؤال العميل: ' + (q || 'إزاي أنضف البقعة دي؟');
  const msgs = [{ role: 'system', content: sys }, { role: 'user', content: user }];
  try {
    const res = await env.AI.run(A_ADV, { messages: msgs, max_tokens: 220, temperature: 0.3 });
    const txt = aSentences(aCleanOut(aOutOf(res), 400), 3);
    if (txt) return txt;
  } catch (e) { /* fall through to the small model */ }
  try {
    const res2 = await env.AI.run(A_MODEL, { messages: msgs, max_tokens: 200, temperature: 0.25 });
    return aSentences(aCleanOut(aOutOf(res2), 400), 3);
  } catch (e) { return ''; }
}


/* ===== admin: voice -> product draft ===== */
function aVoiceDraft(text) {
  let s = String(text || '').replace(/[\u0660-\u0669]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
  const tens = { 'عشرين': 20, 'عشرون': 20, 'تلاتين': 30, 'تلاتون': 30, 'ثلاثين': 30, 'ثلاثون': 30, 'اربعين': 40, 'أربعين': 40, 'اربعون': 40, 'أربعون': 40, 'خمسين': 50, 'خمسون': 50, 'ستين': 60, 'ستون': 60, 'سبعين': 70, 'سبعون': 70, 'تمانين': 80, 'تمانون': 80, 'ثمانين': 80, 'ثمانون': 80, 'تسعين': 90, 'تسعون': 90 };
  const units = { 'واحد': 1, 'اثنين': 2, 'اتنين': 2, 'تلاتة': 3, 'ثلاثة': 3, 'اربعة': 4, 'أربعة': 4, 'خمسة': 5, 'ستة': 6, 'سبعة': 7, 'تمانية': 8, 'ثمانية': 8, 'تسعة': 9 };
  const uKeys = Object.keys(units).join('|');
  const tKeys = Object.keys(tens).join('|');
  const hundreds = { 'مية': 100, 'مائة': 100, 'ميه': 100 };
  const hKeys = Object.keys(hundreds).join('|');
  s = s.replace(new RegExp('(' + hKeys + ')\\s*و\\s*(' + tKeys + '|' + uKeys + ')', 'g'), function (m, a, b) {
    return ' ' + ((hundreds[a] || 0) + (tens[b] || units[b] || 0)) + ' ';
  });
  s = s.replace(new RegExp('(' + uKeys + ')\\s*و\\s*(' + tKeys + ')', 'g'), function (m, a, b) { return ' ' + ((units[a] || 0) + (tens[b] || 0)) + ' '; });
  Object.keys(tens).forEach(function (k) { s = s.split(k).join(' ' + tens[k] + ' '); });
  Object.keys(hundreds).forEach(function (k) { s = s.split(k).join(' ' + hundreds[k] + ' '); });
  Object.keys(units).forEach(function (k) { s = s.split(k).join(' ' + units[k] + ' '); });
  s = s.replace(/\s+/g, ' ').trim();

  const numRe = '\\d+(?:[.,]\\d+)?';
  let price = null;
  const pm = s.match(new RegExp('(' + numRe + ')\\s*(?:جنيه|جنية|جنيهات|ج\\.م|ج)(?=\\s|$)', 'i'));
  if (pm) price = Number(String(pm[1]).replace(',', '.'));
  if (price === null) {
    const pm2 = s.match(new RegExp('(?:^|\\s)(?:بسعره|بسعر|سعره|سعر|بـ|ب)\\s*(' + numRe + ')'));
    if (pm2) price = Number(String(pm2[1]).replace(',', '.'));
  }

  let size = '';
  const sm = s.match(new RegExp('(' + numRe + ')\\s*(لتر|لترات|ملي|مل|كيلو|كجم|كيلوجرام|جرام|جم|جرامات)'));
  if (sm) size = (String(sm[1]).replace(',', '.')) + ' ' + sm[2];
  else if (/نص\s*لتر/.test(s)) size = 'نص لتر';
  else if (/ربع\s*لتر/.test(s)) size = 'ربع لتر';
  else if (/نص\s*كيلو/.test(s)) size = 'نص كيلو';
  else if (/ربع\s*كيلو/.test(s)) size = 'ربع كيلو';
  else if (/(?:^|\s)لتر(?:ات)?(?:\s|$)/.test(s)) size = '1 لتر';
  else if (/(?:^|\s)كيلو(?:جرام)?(?:\s|$)/.test(s)) size = '1 كيلو';
  const bareUnit = size === '1 لتر' ? 'لتر' : (size === '1 كيلو' ? 'كيلو' : '');

  let unit = 'قطعة';
  if (/كرتونة|كرتون/.test(s)) unit = 'كرتونة';
  else if (/عبوة|كيس|شوال/.test(s)) unit = 'عبوة';
  else if (size && /لتر|ملي|مل/.test(size)) unit = 'لتر';
  else if (size && /كيلو|كجم|جرام|جم/.test(size)) unit = 'كيلو';

  let category = '';
  const cs = s.replace(/للقسم/g, ' القسم ').replace(/(?:^|\s)قسم(\s)/g, ' القسم$1');
  const cm = cs.match(/القسم\s+([^\s،,.]+(?:\s+[^\s،,.]+)?)/);
  if (cm) category = cm[1].trim();

  let name = s
    .replace(/(?:^|\s)(?:للقسم|القسم)\s+[^،,.]+/g, ' ')
    .replace(new RegExp(numRe + '\\s*(?:جنيه|جنية|جنيهات|ج\\.م)', 'g'), ' ')
    .replace(new RegExp(numRe + '\\s*(لتر|لترات|ملي|مل|كيلو|كجم|كيلوجرام|جرام|جم|جرامات)', 'g'), ' ')
    .replace(new RegExp('(?:^|\\s)(?:بسعره|بسعر|سعره|سعر|بـ|ب)\\s*' + numRe, 'g'), ' ')
    .replace(/\b(عندي|عايز|ضيف|أضف|اضف|منتج|جديد|بـ|ب|و)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (bareUnit) name = name.replace(new RegExp('(?:^|\\s)' + bareUnit + '(?:\\s|$)', 'g'), ' ');
  name = name.replace(/(نص|ربع)\s*(لتر|كيلو)/g, ' ').replace(/[،,.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const junkHead = /^(?:عندي|عايز|ضيف|أضف|اضف|منتج|جديد|و)$/;
  const junkTail = /^(?:بسعره|بسعر|سعره|سعر|بـ|ب|و|من|على)$/;
  let parts = name.split(' ').filter(Boolean);
  while (parts.length && junkTail.test(parts[parts.length - 1])) parts.pop();
  while (parts.length && junkHead.test(parts[0])) parts.shift();
  name = parts.join(' ');
  if (name.length > 60) name = name.slice(0, 60).trim();

  return { name: name, price: price, size: size, unit: unit, category: category, raw: s.slice(0, 200) };
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      if (ctx && (path === '/' || path === '/admin' || path === '/api/products' || path === '/api/session')) {
        ctx.waitUntil(abMaybe(env));
      }

      if (path.startsWith('/video/') && method === 'GET') {
        const vid = path.slice(7).replace(/[^a-z0-9]/gi, '');
        const buf = vid ? await env.OMDA.get('advideo:' + vid, { type: 'arrayBuffer' }) : null;
        if (!buf) return new Response('not found', { status: 404 });
        return new Response(buf, { headers: {
          'content-type': 'video/mp4',
          'content-length': String(buf.byteLength),
          'cache-control': 'public, max-age=86400',
          'accept-ranges': 'none',
        } });
      }

      if (path === '/api/products' && method === 'GET') {
        const wantCost = url.searchParams.get('full') === '1';
        const me = wantCost ? await meFromRequest(request, env) : null;
        if (wantCost && !me) return json({ ok: false, error: 'مش مسجل دخول' }, 401);
        const cat = await getCatalog(env, request, { admin: !!(me && roleAtLeast(me.role, 'manager')) });
        return json(cat, 200, { 'cache-control': wantCost ? 'no-store' : 'public, max-age=5' });
      }

      if (path === '/api/assist' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const img = (typeof body.img === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(body.img)) ? body.img : '';
        const q = String(body.q || '').slice(0, 300).trim();
        if (!q && !img) return json({ ok: false, error: 'اكتب سؤالك الأول' }, 400);
        const vid = aVisitor(request);
        const day = new Date().toISOString().slice(0, 10);
        const hour = new Date().toISOString().slice(0, 13);
        const vkey = 'a:v:' + vid;
        let v = { h: hour, hn: 0, d: day, dn: 0 };
        try { const raw = await env.OMDA.get(vkey); if (raw) { const t = JSON.parse(raw); if (t && typeof t === 'object') v = t; } } catch (e) { /* fresh */ }
        if (v.d !== day) { v.d = day; v.dn = 0; }
        if (v.h !== hour) { v.h = hour; v.hn = 0; }
        const bumpVisitor = async () => { v.hn = (v.hn || 0) + 1; v.dn = (v.dn || 0) + 1; try { await env.OMDA.put(vkey, JSON.stringify(v), { expirationTtl: 86400 }); } catch (e) { /* ignore */ } };
        if (v.hn >= A_HOUR) return json({ ok: true, reply: 'وصلت حد الأسئلة في الساعة (10 أسئلة). جرّب تاني بعد شوية، أو اكتب لنا على واتساب.', handoff: true, items: [], limited: 'hour' });
        if (v.dn >= A_DAY) return json({ ok: true, reply: 'وصلت حد الأسئلة النهاردة (40 سؤال). كلمنا على واتساب وأهلاً بيك تاني بكرة.', handoff: true, items: [], limited: 'day' });
        const cat = await getCatalog(env, request);
        if (img) {
          if (img.length > 1600000) return json({ ok: true, reply: 'الصورة كبيرة أوي. صوّرها تاني من مسافة أبعد شوية وجرّب.', handoff: false, items: [], photo: true });
          const pkey = 'a:pc:' + day;
          let pc = 0;
          try { pc = Number((await env.OMDA.get(pkey)) || 0); } catch (e) { pc = 0; }
          if (pc >= A_PCAP) { await bumpVisitor(); return json({ ok: true, reply: 'وصلت حد الصور النهاردة. ابعتها لنا على واتساب وهنساعدك برضه.', handoff: true, items: [], photo: true }); }
          try { await env.OMDA.put(pkey, String(pc + 1), { expirationTtl: 172800 }); } catch (e) { /* ignore */ }
          await bumpVisitor();
          let desc = null;
          let perr = '';
          try {
            if (!env.AI || !env.AI.run) throw new Error('no-ai-binding');
            desc = await aDescribe(env, img);
            if (desc && desc.raw !== undefined && !desc.surface && !desc.item) { perr = 'no-desc: ' + desc.raw; desc = null; }
            if (!desc) perr = perr || 'no-desc';
          } catch (e) { desc = null; perr = String((e && e.message) || e).slice(0, 160); }
          if (desc && desc.clear !== false && aSurfaceClass(desc.surface) === 'unknown') {
            return json({ ok: true, reply: 'مش شايف السطح إيه بالظبط من الصورة. قولي البقعة على إيه (قميص، سيراميك، خشب، كرتون...) وأنا أقولك الخطوات، أو ابعت لنا على واتساب وهنساعدك.', handoff: true, items: [], photo: true });
          }
          if (!desc || desc.clear === false) {
            return json({ ok: true, reply: 'الصورة مش واضحة عندي. صوّرها تاني في نور أحسن وقريب شوية، أو ابعتها على واتساب وهنساعدك.', handoff: true, items: [], photo: true, err: perr });
          }
          let vreply = '';
          try { vreply = await aAdvice(env, q, desc); } catch (e) { vreply = ''; perr = String((e && e.message) || e).slice(0, 160); }
          if (!vreply) return json({ ok: true, reply: 'مش قادر أرد على الصورة دلوقتي. ابعتها لنا على واتساب وهنساعدك.', handoff: true, items: [], photo: true, err: perr });
          const sugg = aMatch(cat, (q || '') + ' ' + (desc.text || '') + ' ' + (desc.item || ''), 3);
          return json({ ok: true, reply: vreply, handoff: false, items: sugg.map(aPublic), photo: true });
        }
        const hits = aMatch(cat, q, A_TOP);
        if (!hits.length) {
          await bumpVisitor();
          return json({ ok: true, reply: 'مش لاقي الصنف ده عندنا، اكتب لنا على واتساب وهنسأل عليه في المحل.', handoff: true, items: [] });
        }
        const ckey = 'a:cap:' + day;
        let cap = 0;
        try { cap = Number((await env.OMDA.get(ckey)) || 0); } catch (e) { cap = 0; }
        if (cap >= A_CAP) {
          await bumpVisitor();
          return json({ ok: true, reply: 'المساعد مشغول دلوقتي. كلمنا على واتساب ونرد عليك بسرعة.', handoff: true, items: hits.map(aPublic) });
        }
        try { await env.OMDA.put(ckey, String(cap + 1), { expirationTtl: 172800 }); } catch (e) { /* ignore */ }
        await bumpVisitor();
        let reply = '';
        try {
          if (!env.AI || !env.AI.run) throw new Error('no-ai-binding');
          reply = await aAsk(env, q, hits);
        } catch (e) { reply = ''; }
        if (!reply) {
          return json({ ok: true, reply: 'مش قادر أرد دلوقتي. كلمنا على واتساب ونقولك السعر والمقاس بالظبط.', handoff: true, items: hits.map(aPublic) });
        }
        return json({ ok: true, reply: reply, handoff: false, items: hits.map(aPublic) });
      }

      if (path === '/api/announcement' && method === 'GET') {
        let a = null;
        try { a = await settingGet(env, 'announcement', null); } catch (e) { a = null; }
        if (!a) {
          const raw = await env.OMDA.get(ANN_KEY);
          try { a = raw ? JSON.parse(raw) : null; } catch (e) { a = null; }
        }
        return json(a || { active: false }, 200, { 'cache-control': 'public, max-age=10' });
      }

      if (path === '/api/delivery' && method === 'GET') {
        return json(await getDelivery(env), 200, { 'cache-control': 'public, max-age=10' });
      }

      if (path === '/api/order' && method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const raw = Array.isArray(body.items) ? body.items.slice(0, 60) : [];
        if (!raw.length) return json({ ok: false, error: 'السلة فاضية' }, 400);
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if ((await bumpRate(env, 'o:' + ip)) > 40) return json({ ok: false, error: 'محاولات كتير، جرّب بعد شوية' }, 429);

        const cat = await getCatalog(env, request);
        const list = Array.isArray(cat.products) ? cat.products : [];
        const byId = new Map(list.map((p) => [String(p.id), p]));
        const lines = [];
        let total = 0;
        let hasUnpriced = false;
        for (const it of raw) {
          const p = byId.get(String((it && it.id) || ''));
          const qty = Math.floor(Number(it && it.qty));
          if (!p || !(qty > 0)) continue;
          const q = Math.max(1, Math.min(999, qty));
          const ulab = String((it && it.u) || '').trim().slice(0, 20);
          let uobj = null;
          if (ulab && Array.isArray(p.units)) uobj = p.units.find((x) => x && x.u === ulab) || null;
          const price = uobj
            ? (typeof uobj.p === 'number' && isFinite(uobj.p) ? uobj.p : null)
            : (typeof p.price === 'number' && isFinite(p.price) ? p.price : null);
          if (price === null) hasUnpriced = true;
          else total += price * q;
          lines.push({
            id: p.id,
            name: p.name,
            unit: uobj ? uobj.u : (p.unit || 'قطعة'),
            unitPrice: !!uobj,
            price,
            qty: q,
            line: price === null ? null : round2(price * q),
          });
        }
        if (!lines.length) return json({ ok: false, error: 'الأصناف مش موجودة في المتجر' }, 400);
        total = round2(total);
        const deliv = await getDelivery(env);
        const subtotal = total;
        let delivFee = 0;
        if (deliv.enabled) {
          if (deliv.min > 0 && subtotal < deliv.min) {
            return json({ ok: false, error: 'أقل قيمة للطلب ' + deliv.min + ' جنيه — زوّد أصناف أو اختار استلام من المحل' }, 400);
          }
          delivFee = deliv.fee;
          total = round2(subtotal + delivFee);
        }

        let seq = 0;
        if (dbOf(env)) {
          const cr = await env.OMDA_DB.prepare("INSERT INTO counters (k, v) VALUES ('order', 1) ON CONFLICT(k) DO UPDATE SET v = v + 1 RETURNING v").first();
          seq = Number(cr && cr.v) || 1;
        } else {
          seq = Number((await env.OMDA.get(COUNTER_KEY)) || 0) + 1;
        }
        const no = 'OM-' + cairoStamp(Date.now()) + '-' + String(seq).padStart(4, '0');
        const order = {
          no,
          ts: new Date().toISOString(),
          status: STATUSES[0],
          items: lines,
          total,
          subtotal,
          delivery: deliv.enabled ? { fee: delivFee, min: deliv.min, note: deliv.note } : null,
          hasUnpriced,
          customer: {
            name: String((body && body.name) || '').trim().slice(0, 60),
            phone: cleanPhone(body && body.phone),
            address: String((body && body.address) || '').trim().replace(/\s+/g, ' ').slice(0, 200),
            pay: String((body && body.pay) || '').trim().slice(0, 40),
            notes: String((body && body.notes) || '').trim().slice(0, 300),
          },
        };

        const log = [];
        let stockChanged = false;
        for (const l of lines) {
          const p = byId.get(String(l.id));
          if (p && typeof p.stock === 'number' && isFinite(p.stock)) {
            const before = p.stock;
            p.stock = Math.max(0, before - l.qty);
            if (p.stock !== before) {
              stockChanged = true;
              log.unshift({ ts: order.ts, id: p.id, name: p.name, delta: p.stock - before, reason: 'order', no });
            }
          }
        }

        if (dbOf(env)) {
          await d1OrderInsert(env, order, '');
          if (stockChanged) {
            await putCatalog(env, cat);
            await d1StockMove(env, log);
          }
        } else {
          await env.OMDA.put(COUNTER_KEY, String(seq));
          await env.OMDA.put('order:' + no, JSON.stringify(order));
          const idx = await readJson(env, ORDERS_KEY, []);
          idx.unshift(no);
          await env.OMDA.put(ORDERS_KEY, JSON.stringify(idx.slice(0, 500)));
          if (stockChanged) {
            await putCatalog(env, cat);
            await env.OMDA.put(STOCKLOG_KEY, JSON.stringify(log.slice(0, 300)));
          }
        }
        return json({ ok: true, no, total, hasUnpriced });
      }

      if (path === '/api/cron/backup' && (method === 'GET' || method === 'POST')) {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const hits = await bumpRate(env, 'cb:' + ip);
        if (hits > 20) return json({ ok: false, error: 'محاولات كتير' }, 429);
        const r = await abRun(env, null, false);
        return json({ ok: !!r.ok, skipped: !!r.skipped, at: r.at || '', counts: r.counts || null, error: r.error || '', nextAt: r.nextAt || '' });
      }

      if (path === '/api/session' && method === 'GET') {
        const me = await meFromRequest(request, env);
        let needsSetup = false;
        const sdb = dbOf(env);
        if (sdb) {
          try {
            const n = await sdb.prepare('SELECT COUNT(*) AS n FROM users').first();
            needsSetup = !n || Number(n.n) === 0;
          } catch (e) { needsSetup = false; }
        }
        return json({ ok: !!me, needsSetup: needsSetup, user: publicUser(me) });
      }

      if (path === '/api/me' && method === 'GET') {
        const me = await meFromRequest(request, env);
        return json({ ok: !!me, user: publicUser(me) });
      }

      if (path === '/api/setup' && method === 'POST') {
        const db = dbOf(env);
        if (!db) return json({ ok: false, error: 'قاعدة البيانات مش مربوطة' }, 500);
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        if ((await bumpRate(env, 's:' + ip)) > 10) return json({ ok: false, error: 'محاولات كتير، استنى ربع ساعة' }, 429);
        const n = await db.prepare('SELECT COUNT(*) AS n FROM users').first();
        if (n && Number(n.n) > 0) return json({ ok: false, error: 'فيه حساب مدير بالفعل' }, 409);
        const body = await request.json().catch(() => ({}));
        if (!(await legacyCodeOk(env, body.code))) {
          await bumpRate(env, 's:' + ip);
          return json({ ok: false, error: 'محتاج كود الدخول القديم بتاع اللوحة عشان تعمل أول حساب' }, 401);
        }
        const username = String(body.username || 'admin').trim().toLowerCase().slice(0, 60) || 'admin';
        const password = String(body.password || '');
        const name = String(body.name || 'مدير المحل').slice(0, 60);
        if (!/^[a-z0-9._-]{3,60}$/.test(username)) return json({ ok: false, error: 'اسم المستخدم حروف إنجليزي وأرقام بس (3 حروف على الأقل)' }, 400);
        if (password.length < 8) return json({ ok: false, error: 'كلمة السر لازم 8 حروف على الأقل' }, 400);
        const user = await createUser(env, { username: username, password: password, name: name, role: 'admin' }, null);
        const sess = await startSession(env, user, request, true);
        await audit(env, { id: user.id, username: user.username }, 'setup', 'user', user.id, '');
        let migrated = null;
        try { migrated = await d1Migrate(env, false); } catch (e) { migrated = { errors: ['migrate-failed'] }; }
        try { await env.OMDA.delete('admin:code'); } catch (e) { /* the account is what matters */ }
        return json({ ok: true, user: publicUser(user), migrated: migrated }, 200, { 'set-cookie': sess.cookie });
      }

      if (path === '/api/login' && method === 'POST') {
        const db = dbOf(env);
        if (!db) return json({ ok: false, error: 'قاعدة البيانات مش مربوطة' }, 500);
        const body = await request.json().catch(() => ({}));
        const username = String(body.username || body.user || '').trim().toLowerCase().slice(0, 60);
        const password = String(body.password || '');
        if (!username || !password) return json({ ok: false, error: 'اكتب اسم المستخدم وكلمة السر' }, 400);
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const fails = Number((await env.OMDA.get('lu:' + username)) || 0);
        if (fails >= 8) return json({ ok: false, error: 'محاولات كتير على الحساب ده، استنى ربع ساعة' }, 429);
        const user = await userByName(env, username);
        const hash = user ? await pbkdf2(password, user.pass_salt, user.iter || PBKDF2_ITER) : '';
        if (!user || !user.active || !user.pass_hash || !same(hash, user.pass_hash)) {
          await bumpRate(env, 'lu:' + username);
          await bumpRate(env, 'l:' + ip);
          await audit(env, { id: '', username: username }, 'login.fail', 'user', user ? user.id : '', '');
          return json({ ok: false, error: 'اسم المستخدم أو كلمة السر غلط' }, 401);
        }
        try { await env.OMDA.delete('lu:' + username); } catch (e) { /* ignore */ }
        const sess = await startSession(env, user, request, body.remember !== false);
        await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(nowIso(), user.id).run();
        await audit(env, { id: user.id, username: user.username }, 'login', 'user', user.id, String(request.headers.get('user-agent') || '').slice(0, 120));
        return json({ ok: true, user: publicUser(user) }, 200, { 'set-cookie': sess.cookie });
      }

      if (path === '/api/password' && method === 'POST') {
        const db = dbOf(env);
        const me = await meFromRequest(request, env);
        if (!db || !me) return json({ ok: false, error: 'مش مسجل دخول' }, 401);
        const body = await request.json().catch(() => ({}));
        const cur = String(body.old || '');
        const next = String(body.password || body.new || '');
        if (next.length < 8) return json({ ok: false, error: 'كلمة السر الجديدة لازم 8 حروف على الأقل' }, 400);
        const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
        if (!user) return json({ ok: false, error: 'الحساب مش موجود' }, 404);
        if (!same(await pbkdf2(cur, user.pass_salt, user.iter || PBKDF2_ITER), user.pass_hash))
          return json({ ok: false, error: 'كلمة السر الحالية غلط' }, 401);
        await setPassword(env, me.id, next);
        await db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(me.id, me.tokenHash).run();
        await audit(env, me, 'password.change', 'user', me.id, '');
        return json({ ok: true });
      }

      if (path === '/api/logout' && method === 'POST') {
        const me = await meFromRequest(request, env);
        const db = dbOf(env);
        if (me && db) { try { await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(me.tokenHash).run(); } catch (e) { /* ignore */ } }
        const secure = /^https:/i.test(request.url) ? '; Secure' : '';
        return json({ ok: true }, 200, { 'set-cookie': SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax' + secure + '; Max-Age=0' });
      }

      if (path.startsWith('/api/admin/')) {
        const me = await meFromRequest(request, env);
        if (!me) return json({ ok: false, error: 'مش مسجل دخول' }, 401);
        const need = requiredRole(path, method);
        if (!roleAtLeast(me.role, need)) return json({ ok: false, error: 'الحساب ده مالوش صلاحية للعملية دي — لازم ' + (ROLE_LABEL[need] || need) }, 403);
        const db = dbOf(env);

        if (path === '/api/admin/product-images' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          const byId = new Map(cat.products.map((p) => [p.id, p]));
          let set = 0, cleared = 0;
          for (const it of (Array.isArray(body.set) ? body.set : []).slice(0, 40)) {
            const p = byId.get(String((it && it.id) || ''));
            const pic = it && it.data;
            if (!p || typeof pic !== 'string' || !pic.startsWith('data:image/')) continue;
            const b64 = pic.slice(pic.indexOf(',') + 1);
            if (!b64 || b64.length > 400000) continue;
            const iid = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            await env.OMDA.put('img:' + iid, b64);
            p.image = '/img/' + iid;
            set++;
          }
          for (const id of (Array.isArray(body.clear) ? body.clear : []).slice(0, 400)) {
            const p = byId.get(String(id));
            if (p && p.image) { delete p.image; cleared++; }
          }
          await putCatalog(env, cat);
          return json({ ok: true, set: set, cleared: cleared });
        }

        if (path === '/api/admin/product' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          cat.products = Array.isArray(cat.products) ? cat.products : [];
          cat.categories = Array.isArray(cat.categories) ? cat.categories : [];

          let prod = cleanProduct(body.product || {});
          if (!prod.name) return json({ ok: false, error: 'اسم المنتج مطلوب' }, 400);
          if (prod.brandId) {
            const brand = (cat.brands || []).find((b) => b.id === prod.brandId);
            if (!brand) return json({ ok: false, error: 'الماركة مش موجودة، اختار من القائمة' }, 400);
            prod.company = brand.name;
          } else if (prod.company) {
            let brand = (cat.brands || []).find((b) => b.name === prod.company);
            if (!brand) {
              brand = { id: 'b' + ((cat.brands || []).length + 1) + Math.random().toString(36).slice(2, 5), name: prod.company };
              cat.brands.push(brand);
            }
            prod.brandId = brand.id;
          }
          if (!prod.category) prod.category = cat.categories[0] || 'منتجات';
          if (!cat.categories.includes(prod.category)) cat.categories.push(prod.category);

          const img = body.image;
          if (typeof img === 'string' && img.startsWith('data:image/')) {
            const b64 = img.slice(img.indexOf(',') + 1);
            if (b64.length > 400000) return json({ ok: false, error: 'الصورة كبيرة، جرّب صورة تانية' }, 400);
            const iid = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            await env.OMDA.put('img:' + iid, b64);
            prod.image = '/img/' + iid;
          }

          const at = cat.products.findIndex((p) => p.id === prod.id);
          const old = at >= 0 ? cat.products[at] : null;
          if (old) {
            if (!prod.image && old.image) prod.image = old.image;
            if (!prod.note && old.note) prod.note = old.note;
            if (typeof prod.stock === 'undefined' && typeof old.stock === 'number') prod.stock = old.stock;
          }
          if (at >= 0) cat.products[at] = prod; else cat.products.push(prod);
          if (old && old.image && old.image !== prod.image && old.image.startsWith('/img/')) {
            try { await env.OMDA.delete('img:' + old.image.slice(5)); } catch (e) {}
          }
          await putCatalog(env, cat);
          return json({ ok: true, product: prod });
        }

        if (path === '/api/admin/product' && method === 'DELETE') {
          const id = url.searchParams.get('id');
          if (!id) return json({ ok: false, error: 'مفيش id' }, 400);
          const cat = await getCatalog(env, request, { admin: true });
          const at = cat.products.findIndex((p) => p.id === id);
          if (at < 0) return json({ ok: false, error: 'المنتج مش موجود' }, 404);
          const [gone] = cat.products.splice(at, 1);
          if (gone.image && gone.image.startsWith('/img/')) {
            try { await env.OMDA.delete('img:' + gone.image.slice(5)); } catch (e) {}
          }
          await putCatalog(env, cat);
          return json({ ok: true });
        }

        if (path === '/api/admin/import' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const rows = Array.isArray(body.rows) ? body.rows : [];
          if (!rows.length) return json({ ok: false, error: 'مفيش صفوف' }, 400);
          if (rows.length > 200) return json({ ok: false, error: 'أقصى عدد في الدفعة 200 صف' }, 400);
          const cat = await getCatalog(env, request, { admin: true });
          cat.products = Array.isArray(cat.products) ? cat.products : [];
          cat.categories = Array.isArray(cat.categories) ? cat.categories : [];
          cat.brands = Array.isArray(cat.brands) ? cat.brands : [];
          const byName = new Map();
          for (const p of cat.products) byName.set(String(p.name || '').trim(), p);
          const brandByName = new Map(cat.brands.map((b) => [b.name, b]));
          const newCats = [], newBrands = [];
          const problems = [];
          let added = 0, updated = 0, suggested = 0;
          const dry = !!body.dryRun;
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i] || {};
            const name = String(r.name || '').trim().slice(0, 120);
            if (!name) { problems.push({ row: i + 1, error: 'اسم المنتج فاضي' }); continue; }
            const category = String(r.category || '').trim().slice(0, 60) || 'منتجات';
            const brandName = String(r.brand || '').trim().slice(0, 60);
            let buy = null;
            if (r.buy !== '' && typeof r.buy !== 'undefined' && r.buy !== null) {
              const b = Number(String(r.buy).replace(/[^0-9.]/g, ''));
              if (isFinite(b) && b > 0) buy = Math.round(b * 100) / 100;
            }
            let price = null;
            if (r.price !== '' && typeof r.price !== 'undefined' && r.price !== null) {
              const v = Number(String(r.price).replace(/[^0-9.]/g, ''));
              if (isFinite(v) && v > 0) price = Math.round(v * 100) / 100;
            }
            let derived = false;
            if (price === null && buy !== null) { price = Math.round(buy * 1.13 * 100) / 100; derived = true; suggested++; }
            let stock;
            if (r.stock !== '' && typeof r.stock !== 'undefined' && r.stock !== null) {
              const st = Number(String(r.stock).replace(/[^0-9.-]/g, ''));
              if (isFinite(st)) stock = Math.max(0, Math.floor(st));
            }
            const imgUrl = (r.image && /^https?:\/\//i.test(String(r.image).trim())) ? String(r.image).trim().slice(0, 300) : '';
            let brand = brandName ? brandByName.get(brandName) : null;
            if (brandName && !brand) {
              brand = { id: 'b' + (cat.brands.length + 1) + Math.random().toString(36).slice(2, 5), name: brandName };
              if (!dry) { cat.brands.push(brand); brandByName.set(brandName, brand); }
              if (!newBrands.includes(brandName)) newBrands.push(brandName);
            }
            if (category && !cat.categories.includes(category)) {
              if (!dry) cat.categories.push(category);
              if (!newCats.includes(category)) newCats.push(category);
            }
            const exist = byName.get(name);
            if (exist) {
              exist.category = category;
              if (brand) { exist.brandId = brand.id; exist.company = brand.name; }
              if (r.size) exist.size = String(r.size).trim().slice(0, 60);
              if (r.unit) exist.unit = String(r.unit).trim().slice(0, 20) || exist.unit;
              if (imgUrl) exist.image = imgUrl;
              if (buy !== null) exist.buy = buy;
              if (price !== null) { exist.price = price; exist.priceSuggested = derived; }
              if (typeof stock === 'number') exist.stock = stock;
              updated++;
            } else {
              const prod = cleanProduct({ name, category, brandId: brand ? brand.id : undefined, company: brand ? brand.name : brandName, size: r.size, unit: r.unit, price, stock, buy, image: imgUrl });
              if (derived) prod.priceSuggested = true;
              if (!dry) { cat.products.push(prod); byName.set(name, prod); }
              added++;
            }
          }
          if (!dry) await putCatalog(env, cat);
          return json({ ok: true, dryRun: dry, added, updated, suggested, newCategories: newCats, newBrands, problems, total: cat.products.length });
        }

        if (path === '/api/admin/price-approve' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          cat.products = Array.isArray(cat.products) ? cat.products : [];
          let n = 0;
          if (body.all) {
            for (const p of cat.products) if (p.priceSuggested) { delete p.priceSuggested; n++; }
          } else {
            const id = String(body.id || '');
            const p = cat.products.find((x) => x.id === id);
            if (!p) return json({ ok: false, error: 'المنتج مش موجود' }, 404);
            if (p.priceSuggested) { delete p.priceSuggested; n = 1; }
          }
          await putCatalog(env, cat);
          return json({ ok: true, approved: n, total: cat.products.length });
        }

        if (path === '/api/admin/category' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const name = String(body.name || '').trim().slice(0, 60);
          if (!name) return json({ ok: false, error: 'اسم القسم مطلوب' }, 400);
          const cat = await getCatalog(env, request, { admin: true });
          cat.categories = Array.isArray(cat.categories) ? cat.categories : [];
          cat.catImages = cat.catImages && typeof cat.catImages === 'object' ? cat.catImages : {};
          const at = cat.categories.indexOf(name);
          if (body.remove) {
            if ((cat.products || []).some((p) => p.category === name))
              return json({ ok: false, error: 'فيه منتجات في القسم ده، انقلها الأول' }, 400);
            cat.categories = cat.categories.filter((c) => c !== name);
            const old = cat.catImages[name];
            if (old && String(old).startsWith('/img/')) {
              try { await env.OMDA.delete('img:' + String(old).slice(5)); } catch (e) {}
            }
            delete cat.catImages[name];
          } else if (body.dir) {
            if (at < 0) return json({ ok: false, error: 'القسم مش موجود' }, 404);
            const j = body.dir === 'up' ? at - 1 : at + 1;
            if (j >= 0 && j < cat.categories.length) {
              const tmp = cat.categories[j];
              cat.categories[j] = cat.categories[at];
              cat.categories[at] = tmp;
            }
          } else {
            if (at < 0) cat.categories.push(name);
            const pic = body.image;
            if (typeof pic === 'string' && pic.startsWith('data:image/')) {
              const b64 = pic.slice(pic.indexOf(',') + 1);
              if (b64.length > 400000) return json({ ok: false, error: 'الصورة كبيرة، جرّب صورة تانية' }, 400);
              const iid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
              await env.OMDA.put('img:' + iid, b64);
              const prev = cat.catImages[name];
              cat.catImages[name] = '/img/' + iid;
              if (prev && String(prev).startsWith('/img/')) {
                try { await env.OMDA.delete('img:' + String(prev).slice(5)); } catch (e) {}
              }
            } else if (body.clearImage) {
              const prev = cat.catImages[name];
              if (prev && String(prev).startsWith('/img/')) {
                try { await env.OMDA.delete('img:' + String(prev).slice(5)); } catch (e) {}
              }
              delete cat.catImages[name];
            }
          }
          await putCatalog(env, cat);
          return json({ ok: true, categories: cat.categories, catImages: cat.catImages });
        }

        if (path === '/api/admin/cats' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          cat.catImages = cat.catImages && typeof cat.catImages === 'object' ? cat.catImages : {};
          if (Array.isArray(body.images)) {
            for (const it of body.images) {
              const nm = String((it && it.name) || '').trim().slice(0, 60);
              const pic = it && it.data;
              if (!nm || typeof pic !== 'string' || !pic.startsWith('data:image/')) continue;
              const b64 = pic.slice(pic.indexOf(',') + 1);
              if (b64.length > 400000) continue;
              const iid = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
              await env.OMDA.put('img:' + iid, b64);
              cat.catImages[nm] = '/img/' + iid;
            }
          }
          if (Array.isArray(body.tree)) cat.catsTree = body.tree;
          if (body.map && typeof body.map === 'object') cat.catMap = body.map;
          await putCatalog(env, cat);
          return json({ ok: true, groups: (cat.catsTree || []).length, subs: (cat.catsTree || []).reduce((n, g) => n + ((g && g.subs) || []).length, 0), images: Object.keys(cat.catImages).length });
        }

        if (path === '/api/admin/brand' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          cat.brands = Array.isArray(cat.brands) ? cat.brands : [];
          const brand = cleanBrand(body.brand || {});
          if (!brand.name) return json({ ok: false, error: 'اسم الشركة مطلوب' }, 400);
          const logo = body.logo;
          if (typeof logo === 'string' && logo.startsWith('data:image/')) {
            const b64 = logo.slice(logo.indexOf(',') + 1);
            if (b64.length > 400000) return json({ ok: false, error: 'اللوجو كبير، جرّب صورة تانية' }, 400);
            const iid = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            await env.OMDA.put('img:' + iid, b64);
            brand.logo = '/img/' + iid;
          }
          const at = cat.brands.findIndex((b) => b.id === brand.id);
          const old = at >= 0 ? cat.brands[at] : null;
          if (old) {
            if (!brand.logo && old.logo) brand.logo = old.logo;
            if (!brand.desc && old.desc) brand.desc = old.desc;
            if (old.name !== brand.name) {
              for (const p of cat.products) if (p.brandId === brand.id) p.company = brand.name;
            }
            if (old.logo && old.logo !== brand.logo && old.logo.startsWith('/img/')) {
              try { await env.OMDA.delete('img:' + old.logo.slice(5)); } catch (e) {}
            }
            cat.brands[at] = brand;
          } else {
            cat.brands.push(brand);
          }
          await putCatalog(env, cat);
          return json({ ok: true, brand });
        }

        if (path === '/api/admin/brand' && method === 'DELETE') {
          const id = url.searchParams.get('id');
          if (!id) return json({ ok: false, error: 'مفيش id' }, 400);
          const cat = await getCatalog(env, request, { admin: true });
          const at = (cat.brands || []).findIndex((b) => b.id === id);
          if (at < 0) return json({ ok: false, error: 'الشركة مش موجودة' }, 404);
          const used = (cat.products || []).filter((p) => p.brandId === id).length;
          if (used) return json({ ok: false, error: 'الشركة مربوطة بـ' + used + ' صنف، غيّرهم الأول' }, 400);
          const [gone] = cat.brands.splice(at, 1);
          if (gone.logo && gone.logo.startsWith('/img/')) {
            try { await env.OMDA.delete('img:' + gone.logo.slice(5)); } catch (e) {}
          }
          await putCatalog(env, cat);
          return json({ ok: true });
        }

        if (path === '/api/admin/ad-video' && method === 'POST') {
          const MAXV = 8 * 1024 * 1024;
          const len = Number(request.headers.get('content-length') || 0);
          const ct = String(request.headers.get('content-type') || '').toLowerCase();
          if (!/^video\/mp4/.test(ct)) return json({ ok: false, error: 'الفيديو لازم يكون MP4 بس' }, 415);
          if (len && len > MAXV) return json({ ok: false, error: 'الفيديو أكبر من 8 ميجا (' + (len / 1048576).toFixed(1) + ' ميجا). صغّره وجرّب تاني' }, 413);
          const buf = await request.arrayBuffer();
          if (!buf || !buf.byteLength) return json({ ok: false, error: 'الملف فاضي' }, 400);
          if (buf.byteLength > MAXV) return json({ ok: false, error: 'الفيديو أكبر من 8 ميجا (' + (buf.byteLength / 1048576).toFixed(1) + ' ميجا). صغّره وجرّب تاني' }, 413);
          const id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          await env.OMDA.put('advideo:' + id, buf);
          return json({ ok: true, video: id, bytes: buf.byteLength });
        }

        if (path === '/api/admin/announcement' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const a = {
            text: String(body.text || '').trim().slice(0, 200),
            link: String(body.link || '').trim().slice(0, 300),
            active: !!body.active,
            until: body.until ? String(body.until).slice(0, 30) : '',
            video: String(body.video || '').replace(/[^a-z0-9]/gi, '').slice(0, 40),
            poster: String(body.poster || '').trim().slice(0, 300),
          };
          if (a.video) {
            const probe = await env.OMDA.get('advideo:' + a.video, { type: 'arrayBuffer' });
            if (!probe) return json({ ok: false, error: 'الفيديو مش موجود، ارفعه تاني' }, 400);
          }
          if (!a.text) return json({ ok: false, error: 'اكتب نص الإعلان' }, 400);
          if (a.link && !/^https?:\/\//i.test(a.link) && !/^wa\.me\//i.test(a.link))
            return json({ ok: false, error: 'اللينك لازم يبدأ بـ https://' }, 400);
          if (a.link && /^wa\.me\//i.test(a.link)) a.link = 'https://' + a.link;
          let prev = null;
          try { prev = await settingGet(env, 'announcement', null); } catch (e) { prev = null; }
          if (!prev) {
            const prevRaw = await env.OMDA.get(ANN_KEY);
            try { prev = prevRaw ? JSON.parse(prevRaw) : null; } catch (e) { prev = null; }
          }
          await settingSet(env, 'announcement', a);
          await audit(env, me, 'announcement.set', 'setting', 'announcement', a.text.slice(0, 60));
          if (prev && prev.video && prev.video !== a.video) {
            try { await env.OMDA.delete('advideo:' + prev.video); } catch (e) {}
          }
          return json({ ok: true, announcement: a });
        }

        if (path === '/api/admin/delivery' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const d = {
            enabled: !!body.enabled,
            fee: Math.max(0, Math.round((Number(body.fee) || 0) * 100) / 100),
            min: Math.max(0, Math.round((Number(body.min) || 0) * 100) / 100),
            note: String(body.note || '').trim().slice(0, 120),
          };
          await settingSet(env, 'delivery', d);
          await audit(env, me, 'delivery.update', 'setting', 'delivery', JSON.stringify(d));
          return json({ ok: true, delivery: d });
        }

        if (path === '/api/admin/orders' && method === 'GET') {
          if (dbOf(env)) {
            const lim = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50));
            const list = await d1OrderList(env, lim);
            const counts = await d1OrderCounts(env);
            const tot = await db.prepare('SELECT COUNT(*) AS n FROM orders').first();
            return json({ ok: true, orders: list, total: Number((tot && tot.n) || 0), recovered: false, counts: counts, statuses: STATUSES });
          }
          let idx = await readJson(env, ORDERS_KEY, []);
          let recovered = false;
          if (!Array.isArray(idx) || !idx.length) {
            try {
              const ls = await env.OMDA.list({ prefix: 'order:', limit: 200 });
              const keys = (ls && ls.keys) || [];
              const nos = keys.map((k) => String((k && k.name) || '').replace(/^order:/, '')).filter(Boolean);
              if (nos.length) { idx = nos; recovered = true; }
            } catch (e) { /* keep the empty index */ }
          }
          const lim = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50));
          const out = [];
          for (const no of idx.slice(0, lim)) {
            const o = await readJson(env, 'order:' + no, null);
            if (o) out.push(o);
          }
          const counts = {};
          for (const st of STATUSES) counts[st] = 0;
          const scan = idx.length <= 200 ? idx : idx.slice(0, 200);
          const all = scan === idx ? out : await (async () => {
            const a = [];
            for (const no of scan) {
              const o = await readJson(env, 'order:' + no, null);
              if (o) a.push(o);
            }
            return a;
          })();
          for (const o of all) if (counts[o.status] !== undefined) counts[o.status]++;
          return json({ ok: true, orders: out, total: idx.length, recovered: recovered, counts: counts, statuses: STATUSES });
        }

        if (path === '/api/admin/order' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const no = String(body.no || '').trim();
          const status = String(body.status || '').trim();
          if (!no) return json({ ok: false, error: 'رقم الطلب ناقص' }, 400);
          if (STATUSES.indexOf(status) < 0) return json({ ok: false, error: 'حالة غير معروفة' }, 400);
          if (dbOf(env)) {
            const order = await d1OrderGet(env, no);
            if (!order) return json({ ok: false, error: 'الطلب مش موجود' }, 404);
            if (order.status === status) return json({ ok: true, order: order });
            const wasCancelled = order.status === 'ملغي';
            const nowCancelled = status === 'ملغي';
            if (wasCancelled !== nowCancelled) {
              const cat = await getCatalog(env, request, { admin: true });
              const list = Array.isArray(cat.products) ? cat.products : [];
              const moves = [];
              const sign = nowCancelled ? 1 : -1;
              let changed = false;
              for (const l of order.items || []) {
                const p = list.find((x) => String(x.id) === String(l.id));
                if (p && typeof p.stock === 'number' && isFinite(p.stock)) {
                  const before = p.stock;
                  p.stock = Math.max(0, before + sign * l.qty);
                  if (p.stock !== before) {
                    changed = true;
                    moves.push({ ts: nowIso(), id: p.id, name: p.name, delta: p.stock - before, reason: nowCancelled ? 'cancel' : 'uncancel', no: no, userId: me.id });
                  }
                }
              }
              if (changed) {
                await putCatalog(env, cat);
                await d1StockMove(env, moves);
              }
            }
            const upd = nowIso();
            await db.prepare('UPDATE orders SET status = ?, updated = ? WHERE no = ?').bind(status, upd, no).run();
            order.status = status;
            order.updated = upd;
            await audit(env, me, 'order.status', 'order', no, status);
            return json({ ok: true, order: order });
          }
          const order = await readJson(env, 'order:' + no, null);
          if (!order) return json({ ok: false, error: 'الطلب مش موجود' }, 404);
          if (order.status === status) return json({ ok: true, order });

          const wasCancelled = order.status === 'ملغي';
          const nowCancelled = status === 'ملغي';
          if (wasCancelled !== nowCancelled) {
            const cat = await getCatalog(env, request, { admin: true });
            const list = Array.isArray(cat.products) ? cat.products : [];
            const log = await readJson(env, STOCKLOG_KEY, []);
            const sign = nowCancelled ? 1 : -1;
            let changed = false;
            for (const l of order.items || []) {
              const p = list.find((x) => String(x.id) === String(l.id));
              if (p && typeof p.stock === 'number' && isFinite(p.stock)) {
                const before = p.stock;
                p.stock = Math.max(0, before + sign * l.qty);
                if (p.stock !== before) {
                  changed = true;
                  log.unshift({
                    ts: new Date().toISOString(), id: p.id, name: p.name,
                    delta: p.stock - before, reason: nowCancelled ? 'cancel' : 'uncancel', no,
                  });
                }
              }
            }
            if (changed) {
              await putCatalog(env, cat);
              await env.OMDA.put(STOCKLOG_KEY, JSON.stringify(log.slice(0, 300)));
            }
          }
          order.status = status;
          order.updated = new Date().toISOString();
          await env.OMDA.put('order:' + no, JSON.stringify(order));
          return json({ ok: true, order });
        }

        if (path === '/api/admin/announcement' && method === 'DELETE') {
          await settingSet(env, 'announcement', null);
          await env.OMDA.delete(ANN_KEY);
          await audit(env, me, 'announcement.clear', 'setting', 'announcement', '');
          return json({ ok: true, announcement: { active: false } });
        }


        if (path === '/api/admin/catalog-rev' && method === 'GET') {
          const cat = await getCatalog(env, request, { admin: true });
          return json({
            ok: true,
            hash: await bdHash(cat),
            counts: { products: cat.products.length, brands: cat.brands.length, categories: cat.categories.length },
          });
        }

        if (path === '/api/admin/backup' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const cat = await getCatalog(env, request, { admin: true });
          const hash = await bdHash(cat);
          const fresh = bdCheckFresh(cat, hash, body.expect);
          if (!fresh.ok) return json({ ok: false, code: fresh.code, error: fresh.error }, 409);
          const scope = body.scope && body.scope.type ? body.scope : { type: 'products', all: true };
          const built = await bdBuildArchive(env, cat, scope, hash);
          if (built.error) return json({ ok: false, code: 'archive', error: built.error }, 400);
          const id = bdNewBatch();
          const payload = JSON.stringify(built.archive);
          await env.OMDA.put('trash:' + id, payload, { expirationTtl: 2592000 });
          const back = await env.OMDA.get('trash:' + id);
          if (!back) return json({ ok: false, code: 'store', error: 'النسخة الاحتياطية ما اتخزنتش' }, 500);
          return json({ ok: true, batch: id, archive: built.archive });
        }

        if (path === '/api/admin/backup' && method === 'GET') {
          const id = String(url.searchParams.get('batch') || '').replace(/[^a-z0-9]/gi, '');
          if (!id) return json({ ok: false, error: 'مفيش رقم نسخة' }, 400);
          const raw = (await env.OMDA.get('trash:' + id)) || (await env.OMDA.get('autobk:' + id));
          if (!raw) return json({ ok: false, error: 'النسخة مش موجودة أو انتهت مدتها' }, 404);
          return new Response(raw, { headers: {
            'content-type': 'application/json; charset=utf-8',
            'content-disposition': 'attachment; filename="omda-backup-' + id + '.json"',
            'cache-control': 'no-store',
          } });
        }

        if (path === '/api/admin/trash' && method === 'GET') {
          const want = Math.max(1, Math.min(400, Number(url.searchParams.get('limit')) || 20));
          let list = { keys: [] };
          try { list = await env.OMDA.list({ prefix: 'trash:', limit: Math.min(1000, want + 50) }); } catch (e) { list = { keys: [] }; }
          const out = [];
          for (const k of (list.keys || []).slice(0, want)) {
            const id = String(k.name || '').slice(6);
            const raw = await env.OMDA.get(k.name);
            if (!raw) continue;
            let a = null;
            try { a = JSON.parse(raw); } catch (e) { a = null; }
            if (!a) continue;
            out.push({ batch: id, at: a.at, scope: a.scope, counts: a.counts });
          }
          return json({ ok: true, batches: out });
        }

        if (path === '/api/admin/backups' && method === 'GET') {
          const meta = await abMeta(env);
          const items = [];
          try {
            const ls = await env.OMDA.list({ prefix: 'autobk:bk', limit: 40 });
            for (const k of (ls.keys || [])) {
              const id = String(k.name || '').slice(7);
              const raw = await env.OMDA.get(k.name);
              if (!raw) continue;
              let a = null;
              try { a = JSON.parse(raw); } catch (e) { a = null; }
              if (!a) continue;
              items.push({ batch: id, at: a.at, counts: a.counts || {}, size: raw.length, imagesIncluded: a.imagesIncluded !== false });
            }
          } catch (e) { /* an empty list is still an answer */ }
          items.sort((x, y) => String(y.at).localeCompare(String(x.at)));
          const last = meta.lastAt
            ? { at: meta.lastAt, id: meta.lastId || '', counts: meta.lastCounts || {}, imagesIncluded: !meta.droppedImages }
            : null;
          return json({
            ok: true, every: AB_DAYS, keep: AB_KEEP, last: last, nextAt: abNextAt(meta),
            due: abDue(meta), lastError: meta.lastError || '', runs: meta.runs || 0, items: items.slice(0, 10),
          });
        }

        if (path === '/api/admin/backup-auto' && method === 'POST') {
          const r = await abRun(env, me, true);
          if (!r.ok) return json({ ok: false, error: r.error || 'النسخة التلقائية فشلت' }, 500);
          return json(r);
        }

        if (path === '/api/admin/delete' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const c1 = bdCheckConfirm(body.confirm);
          if (!c1.ok) return json({ ok: false, code: c1.code, error: c1.error }, 400);
          const cat = await getCatalog(env, request, { admin: true });
          const hash = await bdHash(cat);
          const guard = bdGuard(cat, body.scope);
          if (!guard.ok) return json({ ok: false, code: guard.code, error: guard.error }, 400);
          const fresh = bdCheckFresh(cat, hash, body.expect);
          if (!fresh.ok) return json({ ok: false, code: fresh.code, error: fresh.error, hash: hash }, 409);
          const built = await bdBuildArchive(env, cat, body.scope, hash);
          if (built.error) return json({ ok: false, code: 'archive', error: built.error }, 400);
          const arch = built.archive;
          const id = bdNewBatch();
          await env.OMDA.put('trash:' + id, JSON.stringify(arch), { expirationTtl: 2592000 });
          const stored = await env.OMDA.get('trash:' + id);
          if (!stored) return json({ ok: false, code: 'store', error: 'النسخة الاحتياطية ما اتخزنتش — مفيش حذف' }, 500);
          bdApplyDelete(cat, arch);
          await putCatalog(env, cat);
          for (const mid of Object.keys(arch.media || {})) {
            try { await env.OMDA.delete('img:' + mid); } catch (e) { /* keep going */ }
          }
          return json({ ok: true, batch: id, removed: arch.counts, hash: await bdHash(cat), archive: arch });
        }

        if (path === '/api/admin/restore' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          let backup = body.backup;
          if (!backup && body.batch) {
            const id = String(body.batch).replace(/[^a-z0-9]/gi, '');
            const raw = (await env.OMDA.get('trash:' + id)) || (await env.OMDA.get('autobk:' + id));
            if (!raw) return json({ ok: false, error: 'النسخة مش موجودة أو انتهت مدتها' }, 404);
            try { backup = JSON.parse(raw); } catch (e) { return json({ ok: false, error: 'النسخة تالفة' }, 400); }
          }
          const vb = bdValidBackup(backup);
          if (!vb.ok) return json({ ok: false, error: vb.error }, 400);
          for (const mid of Object.keys(backup.media || {})) {
            await env.OMDA.put('img:' + mid, backup.media[mid]);
          }
          const cat = await getCatalog(env, request, { admin: true });
          const before = await bdHash(cat);
          /* shop name, phone, address and the category tree ride inside catalog_meta */
          let shopBack = 0;
          try {
            const m = backup.settings && backup.settings.catalog_meta ? JSON.parse(backup.settings.catalog_meta) : null;
            if (m && typeof m === 'object') {
              if (m.shop && typeof m.shop === 'object' && Object.keys(m.shop).length && !Object.keys(cat.shop || {}).length) { cat.shop = m.shop; shopBack = 1; }
              if (m.catsTree && !cat.catsTree) cat.catsTree = m.catsTree;
              if (m.catMap && !cat.catMap) cat.catMap = m.catMap;
            }
          } catch (e) { /* a damaged meta must not stop the catalogue restore */ }
          const back = bdApplyRestore(cat, backup);
          await putCatalog(env, cat);
          const after = await bdHash(cat);
          const ordersBack = await bdRestoreOrders(env, backup.orders);
          const settingsBack = await bdRestoreSettings(env, backup.settings);
          const usersBack = await bdRestoreUsers(env, backup.users);
          if (ordersBack) await audit(env, me, 'restore.orders', 'order', '', String(ordersBack));
          if (settingsBack || usersBack || shopBack) await audit(env, me, 'restore.full', 'backup', '', 'settings ' + settingsBack + ', users ' + usersBack);
          return json({
            ok: true, restored: back, restoredOrders: ordersBack,
            restoredSettings: settingsBack, restoredUsers: usersBack, restoredShop: shopBack,
            hashBefore: before, hashAfter: after, expected: backup.hash || '',
            identical: !!backup.hash && after === backup.hash,
          });
        }

        if (path === '/api/admin/transcribe' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const b64 = String(body.audio || '').replace(/^data:[^,]*,/, '');
          if (!b64) return json({ ok: false, error: 'مفيش صوت في الطلب' }, 400);
          if (b64.length > 3000000) return json({ ok: false, error: 'التسجيل طويل أوي — سجّل تاني في حدود 30 ثانية' }, 400);
          let bin = '';
          try { bin = atob(b64); } catch (e) { return json({ ok: false, error: 'الصوت مش مقروء' }, 400); }
          const bytes = new Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          let text = '';
          try {
            const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: new Uint8Array(bytes) });
            text = String((r && (r.text || (r.result && r.result.text))) || '').trim();
          } catch (e1) {
            try {
              const r2 = await env.AI.run('@cf/openai/whisper', { audio: bytes });
              text = String((r2 && (r2.text || (r2.result && r2.result.text))) || '').trim();
            } catch (e2) {
              return json({ ok: false, error: 'مش قادر أسمع التسجيل: ' + String((e2 && e2.message) || (e1 && e1.message) || e1).slice(0, 140) }, 500);
            }
          }
          if (!text) return json({ ok: false, error: 'مفيش كلام واضح في التسجيل — جرّب تاني في مكان أهدى' }, 200);
          return json({ ok: true, text: text.slice(0, 300), draft: aVoiceDraft(text) });
        }

        if (path === '/api/admin/code' && method === 'POST') {
          return json({ ok: false, error: 'الكود الواحد اتلغى — بقى لكل موظف حسابه. غيّر كلمة السر من «تغيير كلمة السر».' }, 410);
        }

        if (path === '/api/admin/users' && method === 'GET') {
          const rows = await db.prepare('SELECT id, username, name, phone, role, active, must_change, created_at, last_login_at FROM users ORDER BY created_at').all();
          return json({
            ok: true,
            users: ((rows && rows.results) || []).map((r) => ({
              id: r.id, username: r.username, name: r.name || '', phone: r.phone || '', role: r.role,
              roleLabel: ROLE_LABEL[r.role] || r.role, active: !!r.active, mustChange: !!r.must_change,
              createdAt: r.created_at, lastLogin: r.last_login_at || '',
            })),
            roles: Object.keys(ROLE_LABEL).filter((r) => r !== 'customer').map((r) => ({ id: r, label: ROLE_LABEL[r] })),
          });
        }

        if (path === '/api/admin/users' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const username = String(body.username || '').trim().toLowerCase().slice(0, 60);
          const name = String(body.name || '').trim().slice(0, 60);
          const phone = String(body.phone || '').trim().slice(0, 30);
          const role = String(body.role || 'staff').trim();
          let password = String(body.password || '');
          if (!/^[a-z0-9._-]{3,60}$/.test(username)) return json({ ok: false, error: 'اسم المستخدم حروف إنجليزي وأرقام بس (3 حروف على الأقل)' }, 400);
          if (!name) return json({ ok: false, error: 'اكتب اسم الموظف' }, 400);
          if (ROLE_RANK[role] === undefined || role === 'customer') return json({ ok: false, error: 'صلاحية غير معروفة' }, 400);
          let temp = '';
          if (!password) { temp = tempPassword(); password = temp; }
          if (password.length < 8) return json({ ok: false, error: 'كلمة السر لازم 8 حروف على الأقل' }, 400);
          const exists = await userByName(env, username);
          if (exists) return json({ ok: false, error: 'اسم المستخدم ده متاخد' }, 409);
          const user = await createUser(env, { username: username, name: name, phone: phone, role: role, password: password, mustChange: !!temp }, me);
          await audit(env, me, 'user.create', 'user', user.id, username + ' ' + role);
          return json({ ok: true, user: publicUser(user), tempPassword: temp });
        }

        if (path === '/api/admin/user' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const id = String(body.id || '').trim();
          if (!id) return json({ ok: false, error: 'مفيش مستخدم' }, 400);
          const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
          if (!user) return json({ ok: false, error: 'المستخدم مش موجود' }, 404);
          const changes = [];
          if (typeof body.name === 'string' && body.name.trim()) {
            await db.prepare('UPDATE users SET name = ? WHERE id = ?').bind(body.name.trim().slice(0, 60), id).run();
            changes.push('name');
          }
          if (typeof body.phone === 'string') {
            await db.prepare('UPDATE users SET phone = ? WHERE id = ?').bind(body.phone.trim().slice(0, 30), id).run();
            changes.push('phone');
          }
          if (body.role) {
            const role = String(body.role).trim();
            if (ROLE_RANK[role] === undefined || role === 'customer') return json({ ok: false, error: 'صلاحية غير معروفة' }, 400);
            if (user.role === 'admin' && role !== 'admin') {
              const admins = await db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").first();
              if (Number((admins && admins.n) || 0) <= 1) return json({ ok: false, error: 'لازم يفضل مدير واحد على الأقل' }, 400);
            }
            await db.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id).run();
            changes.push('role:' + role);
          }
          if (typeof body.active !== 'undefined') {
            const active = body.active ? 1 : 0;
            if (user.role === 'admin' && !active) {
              const admins = await db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").first();
              if (Number((admins && admins.n) || 0) <= 1) return json({ ok: false, error: 'مش هينفع تقفل حساب المدير الوحيد' }, 400);
            }
            if (user.id === me.id && !active) return json({ ok: false, error: 'مش هينفع تقفل حسابك انت' }, 400);
            await db.prepare('UPDATE users SET active = ? WHERE id = ?').bind(active, id).run();
            if (!active) await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
            changes.push(active ? 'active' : 'disabled');
          }
          let temp = '';
          if (body.resetPassword) {
            temp = tempPassword();
            await setPassword(env, id, temp);
            await db.prepare('UPDATE users SET must_change = 1 WHERE id = ?').bind(id).run();
            await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
            changes.push('password-reset');
          }
          if (body.password) {
            const pw = String(body.password);
            if (pw.length < 8) return json({ ok: false, error: 'كلمة السر لازم 8 حروف على الأقل' }, 400);
            await setPassword(env, id, pw);
            changes.push('password');
          }
          await audit(env, me, 'user.update', 'user', id, changes.join(','));
          const fresh = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
          return json({ ok: true, user: publicUser(fresh), tempPassword: temp });
        }

        if (path === '/api/admin/audit' && method === 'GET') {
          const lim = Math.max(1, Math.min(200, Number(url.searchParams.get('limit')) || 60));
          const rows = await db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT ?').bind(lim).all();
          return json({
            ok: true,
            entries: ((rows && rows.results) || []).map((r) => ({
              ts: r.ts, user: r.username || '', action: r.action, entity: r.entity || '',
              entityId: r.entity_id || '', detail: r.detail || '',
            })),
          });
        }

        if (path === '/api/admin/migrate' && method === 'POST') {
          const body = await request.json().catch(() => ({}));
          const res = await d1Migrate(env, !!body.force);
          await audit(env, me, 'migrate.kv', 'system', '', JSON.stringify(res).slice(0, 280));
          return json({ ok: res.errors.length === 0, migrated: res });
        }

        return json({ ok: false, error: 'مش معروف' }, 404);
      }

      if (path.startsWith('/img/') && method === 'GET') {
        const id = path.slice(5);
        const b64 = await env.OMDA.get('img:' + id);
        if (!b64) return new Response('not found', { status: 404 });
        return new Response(b64ToBytes(b64), {
          headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' },
        });
      }
    } catch (e) {
      return json({ ok: false, error: 'خطأ في السيرفر: ' + (e && e.message ? e.message : e) }, 500);
    }

    if (path.indexOf('/api/') === 0) {
      return json({ ok: false, error: 'المسار ده مش موجود', path: path }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
