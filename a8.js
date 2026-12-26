/* ===== a8.js · التوجيه، الأحداث، الإقلاع ===== */
const NAV_OF = { home: 'home', products: 'products', cart: 'cart', offers: 'offers', account: 'account', orders: 'account', fav: 'account' };
function paintNav() {
  const on = NAV_OF[route.name] || 'home';
  document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === on));
}
function render() {
  if (route.name === 'home') renderHome();
  else if (route.name === 'products') renderProducts();
  else if (route.name === 'cart') renderCart();
  else if (route.name === 'offers') renderOffers();
  else if (route.name === 'account') renderAccount();
  else if (route.name === 'orders') renderOrders();
  else if (route.name === 'fav') renderFav();
  paintCart(); paintAI();
}
function go(name, cat) {
  route.name = name;
  if (typeof cat === 'string') route.cat = cat;
  if (name !== 'products' && name !== 'home') { term = ''; const q = $('q'); if (q) q.value = ''; const x = $('qx'); if (x) x.hidden = true; }
  render(); paintNav();
  window.scrollTo({ top: 0 });
  try { history.replaceState(null, '', '#/' + (name === 'home' ? '' : name)); } catch (e) {}
}

/* ===== الأحداث ===== */
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!t || !t.closest) return;

  const tb = t.closest('[data-tab]');
  if (tb) { go(tb.dataset.tab); return; }

  const g = t.closest('[data-goto]');
  if (g) { go(g.dataset.goto); return; }

  const cp = t.closest('[data-pay]');
  if (cp && CO) { CO.pay = cp.dataset.pay; renderCheckout(); return; }

  const cn = t.closest('[data-co]');
  if (cn && CO) { if (cn.dataset.co === 'next') coNext(); else coBack(); return; }

  if (t.closest('#coSend')) { submitOrder(); return; }

  const fv = t.closest('[data-fav]');
  if (fv) {
    e.stopPropagation(); e.preventDefault();
    const id = fv.dataset.fav;
    if (fav[id]) delete fav[id]; else fav[id] = 1;
    saveFav(); fv.classList.toggle('on', !!fav[id]); paintFavBtn();
    if (route.name === 'fav') renderFav();
    return;
  }

  const dl = t.closest('[data-del]');
  if (dl) { delete cart[dl.dataset.del]; saveCart(); paintCart(); renderCart(); return; }

  const ro = t.closest('[data-reoffer]');
  if (ro) { e.stopPropagation(); e.preventDefault(); reoffer(ro.dataset.reoffer); return; }

  const uc = t.closest('[data-uu]');
  if (uc) { e.stopPropagation(); e.preventDefault(); selectUnit(uc.dataset.uu || ''); return; }

  const ab = t.closest('button[data-a]');
  if (ab) {
    e.stopPropagation(); e.preventDefault();
    const id = ab.dataset.id; const old = cart[id] || 0; const ln = lineOf(id);
    if (!ln) return;
    if (ab.dataset.a === '+' && old === maxQty(ln.p)) { toast('وصلت لأقصى كمية متاحة'); return; }
    setQty(id, old + (ab.dataset.a === '+' ? 1 : -1));
    if (ab.dataset.a === '+' && !ab.id) toast('اتضاف للسلة ✓');
    return;
  }

  const ct = t.closest('[data-cat]');
  if (ct) { route.cat = ct.dataset.cat || ''; renderProducts(); window.scrollTo({ top: 0 }); return; }

  const tile = t.closest('[data-c]');
  if (tile) {
    if (tile.classList.contains('soon')) { toast('القسم ده قريباً'); return; }
    go('products', tile.dataset.c); return;
  }

  const av = t.closest('[data-annvid]');
  if (av) {
    const box = av.closest('.offerhero');
    av.style.display = 'none';
    const v = document.createElement('video');
    v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
    v.src = '/video/' + av.dataset.annvid;
    box.appendChild(v);
    v.play().catch(() => {});
    return;
  }

  const op = t.closest('[data-open]');
  if (op && !t.closest('button')) { openPage(op.dataset.open); return; }
});

$('ov').onclick = () => {};
$('pBack').onclick = closePage;
$('hdrCart').onclick = () => go('cart');
$('pFav').onclick = () => {
  if (!cur) return;
  if (fav[cur]) delete fav[cur]; else fav[cur] = 1;
  saveFav(); paintFavBtn(); toast(fav[cur] ? 'اتضاف للمفضلة ✓' : 'اتشال من المفضلة');
};
$('bell').onclick = () => { if (ANN && ANN.active) go('offers'); else toast('مفيش إشعارات جديدة'); };
$('logo').onclick = (e) => { e.preventDefault(); go('home'); };
$('q').addEventListener('input', (e) => {
  term = e.target.value;
  $('qx').hidden = !term;
  if (route.name !== 'products') { route.name = 'products'; route.cat = ''; }
  renderProducts(); paintNav();
});
$('qx').onclick = () => { term = ''; $('q').value = ''; $('qx').hidden = true; renderProducts(); };

/* ===== البحث بالصوت ===== */
(function initMic() {
  const btn = $('mic'); if (!btn) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.hidden = true; return; }
  let rec = null;
  btn.onclick = () => {
    if (rec) { try { rec.stop(); } catch (e) {} return; }
    try { rec = new SR(); } catch (e) { return; }
    rec.lang = 'ar-EG'; rec.interimResults = false; rec.maxAlternatives = 1;
    btn.classList.add('rec');
    rec.onresult = (ev) => {
      const txt = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '';
      if (!txt) return;
      term = txt; $('q').value = txt; $('qx').hidden = false;
      route.name = 'products'; route.cat = '';
      renderProducts(); paintNav();
    };
    rec.onend = () => { btn.classList.remove('rec'); rec = null; };
    rec.onerror = () => { btn.classList.remove('rec'); rec = null; toast('مش قادر أسمعك — اكتب البحث'); };
    try { rec.start(); } catch (e) { btn.classList.remove('rec'); rec = null; }
  };
})();

/* ===== التثبيت + السيرفس ووركر ===== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  const b = $('instBtn'); if (b) b.hidden = false;
});
function promptInstall() {
  if (!deferredPrompt) { toast('من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية»'); return; }
  deferredPrompt.prompt();
  deferredPrompt.userChoice.finally(() => { deferredPrompt = null; const b = $('instBtn'); if (b) b.hidden = true; });
}
if ('serviceWorker' in navigator) {
  let swReloading = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (swReloading) return;
    swReloading = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((r) => { r.update().catch(() => {}); }).catch(() => {});
  });
}

/* ===== الإقلاع ===== */
(async () => {
  DATA = await loadCatalog();
  try { const dv = await fetch('/api/delivery', { cache: 'no-cache' }); if (dv.ok) DELIV = Object.assign(DELIV, await dv.json()); } catch (e) {}
  try {
    const ar = await fetch('/api/announcement', { cache: 'no-cache' });
    if (ar.ok) {
      const a = await ar.json();
      if (a && a.active && a.text && (!a.until || untilMs(a.until) > 0)) {
        ANN = a;
        const dot = $('bellDot'); if (dot) dot.hidden = false;
      }
    }
  } catch (e) {}
  DATA.brands = DATA.brands || []; DATA.catImages = DATA.catImages || {}; DATA.catMap = DATA.catMap || {};
  if (DATA.shop && DATA.shop.name) $('shopName').textContent = DATA.shop.name;
  if (DATA.shop && DATA.shop.tagline) $('shopTag').textContent = DATA.shop.tagline;
  const hr = (location.hash || '').replace(/^#\/?/, '');
  if (['products', 'cart', 'offers', 'account', 'orders', 'fav'].indexOf(hr) >= 0) route.name = hr;
  render(); paintNav(); paintTheme(); paintCountdowns();
  const m = location.hash.match(/#p=(.+)/);
  if (m) setTimeout(() => openPage(decodeURIComponent(m[1])), 400);
})();
