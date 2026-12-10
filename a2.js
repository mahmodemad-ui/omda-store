function chunkOf(p) { if (!p.image) return 0; if (/^(https?:|\/img\/|data:)/.test(p.image)) return 0; return CHUNK[p.image] || 0; }
function srcOf(p) { if (!p.image) return ''; if (/^(https?:|\/img\/|data:)/.test(p.image)) return p.image; return (window.OMDA_IMG && window.OMDA_IMG[p.image]) || ''; }

let DATA = { shop: {}, categories: [], products: [], brands: [], catImages: {} };
let cart = {}, fav = {}, myOrders = [], tab = 'home', cat = 'الكل', brand = '', term = '', cur = null, curUnit = '', curKey = null;
let DELIV = { enabled: false, fee: 0, min: 0, note: '' };

try { cart = JSON.parse(localStorage.getItem('omda_cart') || '{}') || {}; } catch (e) { cart = {}; }
try { fav = JSON.parse(localStorage.getItem('omda_fav') || '{}') || {}; } catch (e) { fav = {}; }
try { myOrders = JSON.parse(localStorage.getItem('omda_my_orders') || '[]') || []; } catch (e) { myOrders = []; }

const $ = (id) => document.getElementById(id);
const esc = (s) => (s == null ? '' : String(s)).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const hasPrice = (p) => typeof p.price === 'number' && isFinite(p.price) && !p.priceSuggested;
/* ===== وحدات البيع (ثمن / ربع / نص / كيلو / وأي وحدة يضيفها العميل) ===== */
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
function toast(t) { const el = $('toastT'); el.textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 1600); }

/* ===== theme ===== */
const savedTheme = localStorage.getItem('omda_theme');
document.documentElement.dataset.theme = savedTheme || 'light';
function paintTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.setAttribute('content', dark ? '#08131F' : '#0EA5E9');
  const b = $('thBtn');
  if (b) b.textContent = dark ? 'الوضع النهاري' : 'الوضع الليلي';
}
function toggleTheme() {
  document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('omda_theme', document.documentElement.dataset.theme);
  paintTheme();
}

/* ===== data ===== */
async function loadCatalog() {
  try { const r = await fetch('/api/products', { cache: 'no-cache' }); if (r.ok) { const d = await r.json(); if (d && d.products && d.products.length) return d; } } catch (e) {}
  try { const r2 = await fetch('products.json', { cache: 'no-cache' }); if (r2.ok) return await r2.json(); } catch (e) {}
  return { shop: {}, categories: [], products: [] };
}

/* ===== images ===== */
