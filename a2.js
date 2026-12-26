/* ===== a2.js · الحالة، الأدوات، تحميل الكتالوج ===== */
let DATA = { shop: {}, categories: [], products: [], brands: [], catImages: {}, catMap: {} };
let cart = {}, fav = {}, myOrders = [];
let DELIV = { enabled: false, fee: 0, min: 0, note: '' };
let ANN = null;
let route = { name: 'home', cat: '' };
let term = '', brand = '', cur = null, curUnit = '', curKey = null;
let CO = null; /* حالة إتمام الطلب */

try { cart = JSON.parse(localStorage.getItem('omda_cart') || '{}') || {}; } catch (e) { cart = {}; }
try { fav = JSON.parse(localStorage.getItem('omda_fav') || '{}') || {}; } catch (e) { fav = {}; }
try { myOrders = JSON.parse(localStorage.getItem('omda_my_orders') || '[]') || []; } catch (e) { myOrders = []; }

const $ = (id) => document.getElementById(id);
const esc = (s) => (s == null ? '' : String(s)).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const hasPrice = (p) => typeof p.price === 'number' && isFinite(p.price) && !p.priceSuggested;
const unitsOf = (p) => (Array.isArray(p.units) ? p.units.filter((u) => u && u.u && typeof u.p === 'number' && isFinite(u.p) && u.p >= 0) : []);
const keyOf = (p, u) => (u ? p.id + '~' + u.u : p.id);
function parseKey(k) {
  const s = String(k == null ? '' : k); const i = s.indexOf('~');
  if (i < 0) return { id: s, ul: '' };
  return { id: s.slice(0, i), ul: s.slice(i + 1) };
}
function lineOf(k) {
  const s = parseKey(k); const p = byId(s.id); if (!p) return null;
  let u = null;
  if (s.ul) { u = unitsOf(p).find((x) => x.u === s.ul) || null; if (!u) return null; }
  return { p: p, u: u, key: String(k), price: u ? u.p : p.price, unit: u ? u.u : unitLabel(p) };
}
function linePriced(l) { if (!l) return false; if (l.u) return typeof l.u.p === 'number' && isFinite(l.u.p); return hasPrice(l.p); }
const byId = (id) => DATA.products.find((p) => p.id === id);
const brandById = (id) => (DATA.brands || []).find((b) => b.id === id);
const norm = (s) => (s || '').toString().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652\u0640]/g, '');
const waNum = () => (DATA.shop && DATA.shop.whatsapp) || '201149749966';
const wa = (t) => 'https://wa.me/' + waNum() + (t ? '?text=' + encodeURIComponent(t) : '');
const maxQty = (p) => (typeof p.stock === 'number' ? p.stock : 99);
const saveCart = () => { try { localStorage.setItem('omda_cart', JSON.stringify(cart)); } catch (e) {} };
const saveFav = () => { try { localStorage.setItem('omda_fav', JSON.stringify(fav)); } catch (e) {} };
const me = () => { try { return JSON.parse(localStorage.getItem('omda_me') || '{}') || {}; } catch (e) { return {}; } };
const saveMe = (v) => { try { localStorage.setItem('omda_me', JSON.stringify(v)); } catch (e) {} };
function toast(t) {
  const el = $('toastT'); if (!el) return;
  el.textContent = t; $('toast').classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 1800);
}

/* ===== الثيم ===== */
const savedTheme = localStorage.getItem('omda_theme');
document.documentElement.dataset.theme = savedTheme || 'light';
function paintTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', dark ? '#050D22' : '#071129');
  const b = $('thBtn'); if (b) b.textContent = dark ? 'الوضع النهاري' : 'الوضع الليلي';
}
function toggleTheme() {
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('omda_theme', document.documentElement.dataset.theme);
  paintTheme();
}

/* ===== الكتالوج: الـ API هو المصدر الوحيد ===== */
const CAT_LS = 'omda_cat_last';
const catShape = (d) => !!(d && Array.isArray(d.products) && Array.isArray(d.categories));
async function fetchCat(url, ms) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, ms);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined });
    if (!r.ok) return null;
    const d = await r.json();
    return catShape(d) ? d : null;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
async function loadCatalog() {
  for (let i = 0; i < 2; i++) {
    const d = await fetchCat('/api/products', 12000);
    if (d) {
      try {
        if (d.products.length) localStorage.setItem(CAT_LS, JSON.stringify(d));
        else localStorage.removeItem(CAT_LS);
      } catch (e) {}
      return d;
    }
    if (i === 0) await new Promise((s) => setTimeout(s, 900));
  }
  try {
    const raw = localStorage.getItem(CAT_LS);
    if (raw) { const d = JSON.parse(raw); if (catShape(d) && d.products.length) { d.offline = 1; return d; } }
  } catch (e) {}
  return { shop: {}, categories: [], products: [], offline: 1 };
}

/* ===== صور ===== */
function chunkOf(p) { if (!p.image) return 0; if (/^(https?:|\/img\/|data:)/.test(p.image)) return 0; return CHUNK[p.image] || 0; }
function srcOf(p) { if (!p.image) return ''; if (/^(https?:|\/img\/|data:)/.test(p.image)) return p.image; return (window.OMDA_IMG && window.OMDA_IMG[p.image]) || ''; }
