/* ===== العمدة store · white/navy app ===== */
const CHUNK = {"always-pads-18plus2.jpg": 1, "amoura-dish-lemon-6l-02.jpg": 1, "amoura-fabric-perfume-lavender-50ml-03.jpg": 1, "amoura-shower-gel-sensitive-250ml-06.jpg": 1, "amoura-washing-powder-01.jpg": 1, "ariel-kees-elbaraka-auto-18.jpg": 1, "ariel-powder-mint-10days-17.jpg": 1, "ariel-power-gel-19.jpg": 1, "bahi-1kg-20off.jpg": 1, "bahi-2kg-saving.jpg": 1, "bahi-automatic-9kg-13.jpg": 2, "bahi-pack-10.jpg": 2, "bahi-pack-15.jpg": 2, "bahi-pack-20.jpg": 2, "bahi-pack-25.jpg": 2, "bahi-pack-30.jpg": 2, "bashrt-plus-soap-paste-05.jpg": 2, "brix-bleach.jpg": 2, "brix-cleaner-blue.jpg": 2, "brix-disinfectant-stain-remover-purple-38.jpg": 2, "brix-multipurpose-disinfectant-1l-36.jpg": 2, "brix-stain-remover-sachet-30.jpg": 3, "brix-stain-remover-twin-32.jpg": 3, "clorox-pouch-23.jpg": 3, "clorox-whitest-whites-bottle-33.jpg": 3, "dorco-eve2-5plus1.jpg": 3, "dosh-soap-4x110g.jpg": 3, "duplex-steel-scourer.jpg": 3, "english-lather-royal-soap-28.jpg": 3, "familia-plus-kitchen-rolls-6-20.jpg": 3, "familia-toilet-3x300.jpg": 3, "feba-liquid-4l-14.jpg": 3, "frida-aqua-peach-320ml-29.jpg": 3, "frida-home-dark-forest-480ml-31.jpg": 3, "frida-shower-gel-1.2l.jpg": 3, "frida-softener-1l.jpg": 3, "glassy-glass-plus-5in1-600ml-34.jpg": 4, "harpic-10x-toilet-cleaner-22.jpg": 4, "hir-hair-remover-strips.jpg": 4, "jo-soap-125g.jpg": 4, "kanyan-cotton-swabs-100-27.jpg": 4, "kitchen-wall-stickers.jpg": 4, "lindo-pro-carton.jpg": 4, "luster-direct-clean-spray.jpg": 4, "melamine-sponge.jpg": 4, "microfiber-mop.jpg": 4, "molid-pads-12plus2-26.jpg": 4, "oxi-2in1-2.5kg.jpg": 4, "oxi-2in1-lavender-sachet.jpg": 4, "oxi-2in1-lord-alsaving-35.jpg": 4, "oxi-2in1-spring-1.5kg.jpg": 4, "oxi-4in1-powder-variants-11.jpg": 5, "papia-kitchen-rolls-5plus1-21.jpg": 5, "pearl-4in1-cartons-sizes-10.jpg": 5, "pearl-4in1-lavender-pack-08.jpg": 5, "pearl-4in1-lavender-pack-09.jpg": 5, "pearl-4in1-lavender-shelf-07.jpg": 5, "pyrosol-flying-insects.jpg": 5, "rant-clean-soap-flakes-120g-15.jpg": 5, "rosy-natural-soap-12.jpg": 5, "sofy-pads-16.jpg": 5, "sondos-multipurpose-paste-lemon-04.jpg": 5, "sparkle-shampoo.jpg": 5, "speed-flash-floor-bath-25.jpg": 6, "speed-flash-floor-bath-37.jpg": 6, "vanish-liquid-3x.jpg": 6, "vanish-multipower.jpg": 6, "vanish-powder-sachet.jpg": 6, "velvetta-softener-1l-24.jpg": 6, "youssef-brite-scrub-4in1-16.jpg": 6};

const chunks = {};
function loadChunk(n) {
  if (!n) return Promise.resolve();
  if (chunks[n]) return chunks[n];
  chunks[n] = new Promise((res) => {
    const s = document.createElement('script');
    s.src = 'imgdata' + n + '.js';
    s.onload = res; s.onerror = res;
    document.head.appendChild(s);
  });
  return chunks[n];
}
function chunkOf(p) { if (!p.image) return 0; if (/^(https?:|\/img\/|data:)/.test(p.image)) return 0; return CHUNK[p.image] || 0; }
function srcOf(p) { if (!p.image) return ''; if (/^(https?:|\/img\/|data:)/.test(p.image)) return p.image; return (window.OMDA_IMG && window.OMDA_IMG[p.image]) || ''; }

let DATA = { shop: {}, categories: [], products: [], brands: [], catImages: {} };
let cart = {}, fav = {}, myOrders = [], tab = 'home', cat = 'الكل', brand = '', term = '', cur = null;

try { cart = JSON.parse(localStorage.getItem('omda_cart') || '{}') || {}; } catch (e) { cart = {}; }
try { fav = JSON.parse(localStorage.getItem('omda_fav') || '{}') || {}; } catch (e) { fav = {}; }
try { myOrders = JSON.parse(localStorage.getItem('omda_my_orders') || '[]') || []; } catch (e) { myOrders = []; }

const $ = (id) => document.getElementById(id);
const esc = (s) => (s == null ? '' : String(s)).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const hasPrice = (p) => typeof p.price === 'number' && isFinite(p.price) && !p.priceSuggested;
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
  if (m) m.setAttribute('content', dark ? '#0E1220' : '#1E2A78');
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
let imgObs = null;
function observeImages() {
  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('img[data-pid]').forEach((el) => { const p = byId(el.dataset.pid); if (p) { loadChunk(chunkOf(p)).then(() => { const s = srcOf(p); if (s) { el.src = s; el.classList.add('in'); const sh = el.parentNode.querySelector('.sk'); if (sh) sh.remove(); } }); } });
    return;
  }
  if (!imgObs) imgObs = new IntersectionObserver(async (ents) => {
    for (const e of ents) {
      if (!e.isIntersecting) continue;
      const el = e.target; imgObs.unobserve(el);
      const p = byId(el.dataset.pid); if (!p) continue;
      await loadChunk(chunkOf(p));
      const s = srcOf(p);
      if (s) { el.onload = () => { el.classList.add('in'); const sh = el.parentNode.querySelector('.sk'); if (sh) sh.remove(); }; el.src = s; }
    }
  }, { rootMargin: '400px 0px' });
  document.querySelectorAll('img[data-pid]').forEach((el) => imgObs.observe(el));
}
let rvObs = null;
function observeReveal() {
  if (!('IntersectionObserver' in window)) { document.querySelectorAll('.rv').forEach((e) => e.classList.add('in')); return; }
  if (!rvObs) rvObs = new IntersectionObserver((ents) => { for (const e of ents) { if (e.isIntersecting) { e.target.classList.add('in'); rvObs.unobserve(e.target); } } }, { rootMargin: '60px 0px' });
  document.querySelectorAll('.rv:not(.in)').forEach((e) => rvObs.observe(e));
}

/* ===== helpers for cards ===== */
function sizeLabel(p) {
  const s = (p.size || '').trim();
  if (s && s !== 'مش مطبوع') return s;
  return '';
}
function unitLabel(p) { return (p.unit || 'قطعة').trim(); }
function priceHTML(p) {
  if (!hasPrice(p)) return '<div class="price ask">السعر عند الطلب</div>';
  return '<div class="price">' + num(p.price) + ' <small>جنيه / ' + esc(unitLabel(p)) + '</small></div>';
}
function cardHTML(p) {
  const out = p.stock === 0;
  const sz = sizeLabel(p);
  return '<article class="pc rv" data-open="' + esc(p.id) + '">' +
    '<div class="ph">' +
      '<div class="sk"></div>' +
      (p.image ? '<img data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '') +
      '<button class="fav' + (fav[p.id] ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-label="مفضلة"><svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg></button>' +
      '<span class="unit">' + esc(unitLabel(p)) + '</span>' +
      (out ? '<span class="out">نفد من المخزن</span>' : '') +
      (sz ? '<span class="sz">' + esc(sz) + '</span>' : '') +
    '</div>' +
    '<div class="body">' +
      priceHTML(p) +
      '<h4 class="nm">' + esc(p.name) + '</h4>' +
      (out
        ? '<button class="add off" data-reoffer="' + esc(p.id) + '">طلب إعادة توفير</button>'
        : '<button class="add" data-a="+" data-id="' + esc(p.id) + '">إضافة إلى العربة</button>') +
    '</div>' +
  '</article>';
}

/* ===== home ===== */
const SLIDES = () => [
  { t: 'أكثر من 70 صنف في مكان واحد', s: 'مساحيق • مطهرات • ورقيات • عناية شخصية', cta: 'اتفرج على المنتجات', act: 'grid' },
  { t: 'استلام من المحل فقط', s: ((DATA.shop && DATA.shop.address) || 'الدبايبة • الشارع العمومي • بركة السبع'), cta: 'اطلب على واتساب', act: 'wa' },
  { t: 'مش لاقي صنف؟', s: 'كلّمنا على واتساب ونشوفهولك', cta: 'كلّمنا دلوقتي', act: 'wa' }
];
function renderHome() {
  const brands = (DATA.brands || []).slice().sort((a, b) => (b.count || 0) - (a.count || 0));
  const counts = {};
  DATA.products.forEach((p) => { if (p.brandId) counts[p.brandId] = (counts[p.brandId] || 0) + 1; });
  brands.forEach((b) => { b.count = counts[b.id] || 0; });
  const topBrands = brands.filter((b) => b.count > 0).slice(0, 12);
  const withLogos = brands.filter((b) => b.logo).slice(0, 10);

  let h = '';
  h += '<section class="hero"><div class="track" id="heroTrack">' + SLIDES().map((s, i) =>
    '<div class="slide' + (i % 2 ? ' alt' : '') + '"><h2>' + esc(s.t) + '</h2><p>' + esc(s.s) + '</p>' +
    '<button class="cta" data-hero="' + s.act + '">' + esc(s.cta) + '</button></div>').join('') +
    '</div><div class="dots" id="heroDots">' + SLIDES().map((_, i) => '<i' + (i ? '' : ' class="on"') + '></i>').join('') + '</div></section>';

  h += '<div class="shead"><h3>العلامات التجارية</h3><span class="more" data-gobrands="1">الكل <i>‹</i></span></div>';
  h += '<div class="brands" id="brandRow">' +
    '<button class="brand all' + (brand === '' ? ' on' : '') + '" data-brand=""><span class="c"><span>الكل</span></span><small>كل الماركات</small></button>' +
    topBrands.map((b) => '<button class="brand' + (brand === b.id ? ' on' : '') + '" data-brand="' + esc(b.id) + '">' +
      '<span class="c">' + (b.logo ? '<img src="' + esc(b.logo) + '" alt="" loading="lazy">' : '<span>' + esc(b.name) + '</span>') + '</span>' +
      '<small>' + esc(b.name) + '</small></button>').join('') +
  '</div>';

  h += '<div class="shead"><h3>الأقسام</h3><span class="more" data-gocats="1">الكل <i>‹</i></span></div>';
  h += '<div class="blobs">' + (DATA.categories || []).map((c) => {
    const ps = DATA.products.filter((p) => p.category === c && p.image).slice(0, 2);
    const im = (DATA.catImages || {})[c];
    let inner = '';
    if (im) inner += '<img class="a" src="' + esc(im) + '" alt="" loading="lazy">';
    ps.forEach((p, i) => { inner += '<img class="' + (im ? 'b2' : (i ? 'b2' : 'a')) + '" data-pid="' + esc(p.id) + '" alt="" loading="lazy">'; });
    if (!inner) inner = '<span class="ph">' + esc(c) + '</span>';
    return '<button class="blob" data-c="' + esc(c) + '"><span class="b">' + inner + '</span><small>' + esc(c) + '</small></button>';
  }).join('') + '</div>';

  if (withLogos.length) {
    h += '<div class="shead"><h3>استكشف بالعلامات التجارية</h3></div>';
    h += '<div class="logos">' + withLogos.map((b) =>
      '<button class="logo-chip" data-brand="' + esc(b.id) + '">' + (b.logo ? '<img src="' + esc(b.logo) + '" alt="' + esc(b.name) + '">' : esc(b.name)) + '</button>').join('') + '</div>';
  }

  const q = norm(term.trim());
  const list = DATA.products.filter((p) => {
    if (brand && p.brandId !== brand) return false;
    if (cat !== 'الكل' && p.category !== cat) return false;
    if (q && !norm(p.name + ' ' + (p.company || '') + ' ' + (p.category || '')).includes(q)) return false;
    return true;
  });

  const title = q ? 'نتايج البحث' : (brand ? (brandById(brand) || {}).name || 'منتجات' : (cat === 'الكل' ? 'كل المنتجات' : cat));
  h += '<div class="shead"><h3>' + esc(title) + '</h3><span class="more">' + list.length + ' منتج</span></div>';
  h += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
  if (!list.length) {
    h += '<div class="empty"><div class="ic">🔍</div><b>مفيش نتايج للبحث ده</b>' +
      '<p>جرّب كلمة تانية، أو كلّمنا على واتساب ونشوفهولك.</p>' +
      '<a class="btn" href="' + wa('السلام عليكم، بدور على صنف مش لاقيه في المتجر') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  $('view').innerHTML = h;
  wireHero(); observeImages(); observeReveal();
}
function wireHero() {
  const track = $('heroTrack'); if (!track) return;
  const dots = $('heroDots');
  let i = 0, timer = null;
  const paint = () => { [...dots.children].forEach((d, k) => d.className = k === i ? 'on' : ''); };
  const go = (n) => { i = (n + track.children.length) % track.children.length; track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); paint(); };
  const start = () => { stop(); timer = setInterval(() => go(i + 1), 5000); };
  const stop = () => { if (timer) clearInterval(timer); timer = null; };
  track.addEventListener('scroll', () => { const k = Math.round(track.scrollLeft / track.clientWidth); if (k !== i) { i = k; paint(); } }, { passive: true });
  track.addEventListener('touchstart', stop, { passive: true });
  track.addEventListener('touchend', start, { passive: true });
  start();
}

/* ===== other tabs ===== */
function renderFav() {
  const list = DATA.products.filter((p) => fav[p.id]);
  let h = '<div class="shead"><h3>المفضلة</h3><span class="more">' + list.length + ' منتج</span></div>';
  h += list.length ? '<div class="grid">' + list.map(cardHTML).join('') + '</div>'
    : '<div class="empty"><div class="ic">🤍</div><b>مفيش حاجة في المفضلة</b><p>دوس على القلب اللي فوق أي منتج وهتلاقيه هنا.</p><a class="btn" href="#" data-tab-link="home">اتفرج على المنتجات</a></div>';
  $('view').innerHTML = h; observeImages(); observeReveal();
}
function renderOrders() {
  let h = '<div class="shead"><h3>طلباتي</h3></div><div class="pad">';
  if (!myOrders.length) {
    h += '<div class="empty"><div class="ic">🧾</div><b>لسه مبعتش طلب</b><p>لما تبعت طلب على واتساب، رقمه وتفاصيله هيتسجلوا هنا على جهازك.</p><a class="btn" href="#" data-tab-link="home">ابدأ الطلب</a></div>';
  } else {
    h += '<div class="cardbox"><h4>آخر الطلبات</h4>' + myOrders.slice(0, 20).map((o) =>
      '<div class="orow"><div><span class="no">' + esc(o.no || 'طلب') + '</span><small>' + esc(o.date || '') + ' • ' + (o.items || 0) + ' صنف</small></div>' +
      '<b>' + (o.total ? num(o.total) + ' جنيه' : 'السعر عند الطلب') + '</b></div>').join('') + '</div>';
    h += '<div class="cardbox"><h4>عايز تطلب تاني؟</h4><a class="pbtn" href="' + wa('السلام عليكم، عايز أعيد طلب') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  h += '</div>';
  $('view').innerHTML = h;
}
function renderMe() {
  const me = (() => { try { return JSON.parse(localStorage.getItem('omda_me') || '{}') || {}; } catch (e) { return {}; } })();
  let h = '<div class="shead"><h3>الملف الشخصي</h3></div><div class="pad">';
  h += '<div class="cardbox"><h4>بياناتك (بتتسجل على جهازك بس)</h4>' +
    '<div class="pfield"><label for="meName">الاسم</label><input id="meName" type="text" value="' + esc(me.name || '') + '" placeholder="اسمك"></div>' +
    '<div class="pfield"><label for="meWa">رقم الواتساب</label><input id="meWa" type="tel" inputmode="tel" value="' + esc(me.wa || '') + '" placeholder="01xxxxxxxxx"></div>' +
    '<div class="pfield"><label for="meAddr">العنوان</label><input id="meAddr" type="text" value="' + esc(me.addr || '') + '" placeholder="العنوان"></div>' +
    '<button class="pbtn" id="meSave">حفظ البيانات</button></div>';
  h += '<div class="cardbox"><h4>إعدادات</h4>' +
    '<button class="pbtn ghost" id="thBtn">الوضع الليلي</button>' +
    '<button class="pbtn ghost" id="instBtn" hidden>ثبّت التطبيق على الموبايل</button>' +
    '<a class="pbtn ghost" href="' + wa('السلام عليكم') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a>' +
    '<a class="pbtn ghost" href="admin.html">لوحة الإدارة</a></div>';
  h += '<div class="cardbox"><h4>المحل</h4><div class="orow"><span>العنوان</span><b>' + esc((DATA.shop && DATA.shop.address) || 'الدبايبة • بركة السبع') + '</b></div>' +
    '<div class="orow"><span>الاستلام</span><b>من المحل فقط</b></div></div>';
  h += '</div>';
  $('view').innerHTML = h;
  paintTheme();
  $('meSave').onclick = () => {
    const v = { name: $('meName').value.trim(), wa: $('meWa').value.trim(), addr: $('meAddr').value.trim() };
    localStorage.setItem('omda_me', JSON.stringify(v));
    toast('اتحفظت بياناتك ✓');
  };
  $('thBtn').onclick = toggleTheme;
  $('instBtn').onclick = promptInstall;
}

/* ===== render router ===== */
function render() {
  if (tab === 'home') renderHome();
  else if (tab === 'fav') renderFav();
  else if (tab === 'orders') renderOrders();
  else renderMe();
  paintCart();
}
function setTab(t) {
  tab = t;
  document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  if (t !== 'home') { term = ''; $('q').value = ''; $('qx').hidden = true; }
  render();
  window.scrollTo({ top: 0 });
}

/* ===== product page ===== */
function openPage(id) {
  const p = byId(id); if (!p) return;
  cur = id;
  const sz = sizeLabel(p);
  const br = brandById(p.brandId);
  const out = p.stock === 0;
  let h = '<div class="pgal">' + (p.image ? '<img data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '">' : '') + '</div>';
  h += '<div class="pinfo"><h1>' + esc(p.name) + '</h1><div class="pchips">' +
    '<span class="pchip">' + esc(p.category || '') + '</span>' +
    (br ? '<span class="pchip">' + esc(br.name) + '</span>' : '') +
    (sz ? '<span class="pchip">' + esc(sz) + '</span>' : '') +
    (out ? '<span class="pchip warn">نفد من المخزن</span>' : (typeof p.stock === 'number' ? '<span class="pchip">متاح ' + p.stock + '</span>' : '<span class="pchip">متاح</span>')) +
    '</div>';
  h += hasPrice(p) ? '<div class="pprice"><b>' + num(p.price) + '</b><span>جنيه / ' + esc(unitLabel(p)) + '</span></div>'
    : '<div class="pprice"><b style="font-size:17px">السعر عند الطلب</b></div>';
  if (p.note) h += '<p class="pdesc">' + esc(p.note) + '</p>';
  h += '<div class="prows">' +
    '<div class="prow"><b>القسم</b><span>' + esc(p.category || '—') + '</span></div>' +
    '<div class="prow"><b>الشركة</b><span>' + esc((br && br.name) || p.company || '—') + '</span></div>' +
    '<div class="prow"><b>الحجم</b><span>' + esc(sz || 'مش مطبوع') + '</span></div>' +
    '<div class="prow"><b>الوحدة</b><span>' + esc(unitLabel(p)) + '</span></div>' +
    '<div class="prow"><b>الاستلام</b><span>من المحل — مفيش توصيل</span></div>' +
    '</div></div>';
  h += '<div class="pbar2">' +
    '<a class="wa" href="' + wa('السلام عليكم، عايز أستفسر عن: ' + p.name) + '" target="_blank" rel="noopener" aria-label="واتساب"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg></a>' +
    (out ? '<button class="add2 off" data-reoffer="' + esc(p.id) + '">طلب إعادة توفير</button>' :
      '<div class="qty"><button data-a="-" data-id="' + esc(p.id) + '">−</button><span id="pq">' + (cart[p.id] || 1) + '</span><button data-a="+" data-id="' + esc(p.id) + '">+</button></div>' +
      '<button class="add2" id="padd" data-a="+" data-id="' + esc(p.id) + '">' + (cart[p.id] ? 'في السلة (' + cart[p.id] + ')' : 'أضف للسلة') + '</button>') +
    '</div>';
  $('pageBody').innerHTML = h;
  $('page').classList.add('on');
  document.body.style.overflow = 'hidden';
  paintFavBtn();
  observeImages();
}
function paintFavBtn() {
  const b = $('pFav'); if (!b) return;
  const on = !!fav[cur];
  b.style.color = on ? '#E23B3B' : '';
  b.querySelector('svg').style.fill = on ? '#E23B3B' : 'none';
  b.querySelector('svg').style.stroke = on ? '#E23B3B' : 'currentColor';
}
function closePage() {
  $('page').classList.remove('on'); cur = null;
  if (!$('cartSheet').classList.contains('on')) document.body.style.overflow = '';
}

/* ===== cart ===== */
function paintCart() {
  const ids = Object.keys(cart);
  let n = 0, sum = 0, ask = false;
  ids.forEach((i) => { const p = byId(i); if (!p) return; n += cart[i]; if (hasPrice(p)) sum += p.price * cart[i]; else ask = true; });
  const badge = $('hdrBadge');
  badge.hidden = n === 0; badge.textContent = n;
  const bar = $('cbar');
  bar.classList.toggle('on', n > 0);
  $('cbc').textContent = 'سلتك ' + n + ' منتج';
  $('cbt').textContent = ask && !sum ? 'السعر عند الطلب' : num(sum) + ' جنيه' + (ask ? ' + أصناف بسعر عند الطلب' : '');
}
function showCart() {
  const ids = Object.keys(cart);
  let sum = 0, ask = false;
  ids.forEach((i) => { const p = byId(i); if (hasPrice(p)) sum += p.price * cart[i]; else ask = true; });
  let h = '<div class="cart-h"><b>السلة (' + ids.reduce((a, i) => a + cart[i], 0) + ')</b><button id="cClose">إغلاق</button></div>';
  if (!ids.length) {
    h += '<div class="empty"><div class="ic">🛒</div><b>السلة فاضية</b><p>اختار اللي تحبه من المتجر وارجع هنا.</p><button class="btn" id="cClose2">اتفرج على المنتجات</button></div>';
  } else {
    h += ids.map((i) => {
      const p = byId(i); if (!p) return '';
      return '<div class="citem"><div class="im"><img data-cimg="' + esc(i) + '" alt=""></div>' +
        '<div class="t"><b>' + esc(p.name) + '</b><small>' + (hasPrice(p) ? num(p.price) + ' جنيه / ' + esc(unitLabel(p)) : 'السعر عند الطلب') + '</small></div>' +
        '<div class="q"><button data-a="-" data-id="' + esc(i) + '">−</button><span>' + cart[i] + '</span><button data-a="+" data-id="' + esc(i) + '">+</button></div></div>';
    }).join('');
    h += '<div class="cart-f"><div class="tot"><span>الإجمالي</span><b>' + num(sum) + ' جنيه</b></div>' +
      '<p class="hint">' + (ask ? 'في أصناف بسعر عند الطلب، هيتحدد معاك على واتساب. ' : '') + 'بعد ما تبعت، هيتحدد معاك مكان الاستلام.</p>' +
      '<input id="cname" type="text" placeholder="اسمك (اختياري)">' +
      '<textarea id="cnote" rows="2" placeholder="ملاحظات (اختياري)"></textarea>' +
      '<button class="send" id="send"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg>ابعت الطلب على واتساب</button>' +
      '<div class="footnote">استلام من المحل فقط • مفيش توصيل</div></div>';
  }
  $('cartBody').innerHTML = h;
  const c1 = $('cClose'); if (c1) c1.onclick = hideCart;
  const c2 = $('cClose2'); if (c2) c2.onclick = () => { hideCart(); setTab('home'); };
  const sd = $('send'); if (sd) sd.onclick = order;
  ids.forEach((i) => {
    const p = byId(i); const el = document.querySelector('[data-cimg="' + i + '"]'); if (!el || !p) return;
    loadChunk(chunkOf(p)).then(() => { const s = srcOf(p); if (s) el.src = s; });
  });
  $('ov').classList.add('on'); $('cartSheet').classList.add('on'); document.body.style.overflow = 'hidden';
}
function hideCart() {
  $('ov').classList.remove('on'); $('cartSheet').classList.remove('on');
  if (!$('page').classList.contains('on')) document.body.style.overflow = '';
}
function setQty(id, q) {
  const p = byId(id); if (!p) return;
  q = Math.max(0, Math.min(q, maxQty(p)));
  if (q > 0) cart[id] = q; else delete cart[id];
  saveCart(); paintCart();
  if ($('cartSheet').classList.contains('on')) showCart();
  if (cur === id) {
    const pq = $('pq'); const b = $('padd');
    if (pq) pq.textContent = cart[id] || 1;
    if (b) b.textContent = cart[id] ? ('في السلة (' + cart[id] + ')') : 'أضف للسلة';
  }
  if (tab === 'home' || tab === 'fav') {
    const grid = document.querySelector('#view .grid');
    if (grid) { /* keep list stable; no re-render to avoid scroll jump */ }
  }
}
async function order() {
  const ids = Object.keys(cart); if (!ids.length) return;
  let sum = 0, ask = false, count = 0;
  ids.forEach((i) => { const p = byId(i); count += cart[i]; if (hasPrice(p)) sum += p.price * cart[i]; else ask = true; });
  let t = 'طلب جديد من ' + ((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '\n\n';
  ids.forEach((i, k) => { const p = byId(i); t += (k + 1) + ') ' + p.name + ' × ' + cart[i] + ' = ' + (hasPrice(p) ? num(p.price * cart[i]) + ' ج.م' : 'السعر عند الطلب') + '\n'; });
  t += '\nالإجمالي: ' + num(sum) + ' ج.م' + (ask ? ' + أصناف بسعر عند الطلب' : '');
  const name = ($('cname') || {}).value || '', note = ($('cnote') || {}).value || '';
  if (name.trim()) t += '\nالاسم: ' + name.trim();
  if (note.trim()) t += '\nملاحظات: ' + note.trim();
  t += '\n(استلام من المحل)';
  const btn = $('send'); const lb = btn.textContent; btn.disabled = true; btn.textContent = 'جاري تسجيل الطلب...';
  let no = '';
  try {
    const r = await fetch('/api/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: ids.map((i) => ({ id: i, qty: cart[i] })), name: name.trim(), notes: note.trim() }) });
    const j = await r.json().catch(() => null); if (j && j.ok && j.no) no = j.no;
  } catch (e) {}
  btn.disabled = false; btn.textContent = lb;
  if (no) t = 'رقم الطلب: ' + no + '\n' + t;
  try {
    myOrders.unshift({ no: no || '', date: new Date().toLocaleDateString('ar-EG'), items: count, total: sum });
    myOrders = myOrders.slice(0, 30);
    localStorage.setItem('omda_my_orders', JSON.stringify(myOrders));
  } catch (e) {}
  location.href = wa(t);
}
function reoffer(id) {
  const p = byId(id); if (!p) return;
  location.href = wa('عايز أطلب: ' + p.name + ' — غير متوفر');
}

/* ===== announcement ===== */
async function loadAnn() {
  try {
    const r = await fetch('/api/announcement', { cache: 'no-cache' });
    if (!r.ok) return;
    const a = await r.json();
    if (!a || !a.active || !a.text) return;
    if (a.until && new Date(a.until + 'T23:59:59') < new Date()) return;
    const el = document.createElement('div');
    el.className = 'ann'; el.id = 'ann';
    el.innerHTML = '<b>عرض</b><div>' + esc(a.text) + (a.link ? ' <a href="' + esc(a.link) + '" target="_blank" rel="noopener">اعرف أكتر</a>' : '') + '</div>';
    const view = $('view');
    view.parentNode.insertBefore(el, view);
    const dot = $('bellDot'); if (dot) dot.style.display = 'block';
  } catch (e) {}
}

/* ===== install ===== */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  const b = $('instBtn'); if (b) b.hidden = false;
});
function promptInstall() {
  if (!deferredPrompt) { toast('التثبيت مش متاح دلوقتي — من قائمة المتصفح «إضافة إلى الشاشة الرئيسية»'); return; }
  deferredPrompt.prompt();
  deferredPrompt.userChoice.finally(() => { deferredPrompt = null; const b = $('instBtn'); if (b) b.hidden = true; });
}
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

/* ===== global events ===== */
document.addEventListener('click', (e) => {
  const t = e.target;
  const tb = t.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; }
  const tl = t.closest('[data-tab-link]'); if (tl) { e.preventDefault(); setTab(tl.dataset.tabLink); return; }
  const fv = t.closest('[data-fav]');
  if (fv) { e.stopPropagation(); e.preventDefault(); const id = fv.dataset.fav; if (fav[id]) delete fav[id]; else fav[id] = 1; saveFav(); fv.classList.toggle('on', !!fav[id]); paintFavBtn(); if (tab === 'fav') renderFav(); return; }
  const ro = t.closest('[data-reoffer]'); if (ro) { e.stopPropagation(); e.preventDefault(); reoffer(ro.dataset.reoffer); return; }
  const ab = t.closest('button[data-a]');
  if (ab) {
    e.stopPropagation(); e.preventDefault();
    const id = ab.dataset.id; const old = cart[id] || 0;
    if (ab.dataset.a === '+' && old === maxQty(byId(id))) { toast('وصلت لأقصى كمية متاحة'); return; }
    setQty(id, old + (ab.dataset.a === '+' ? 1 : -1));
    if (ab.dataset.a === '+' && !ab.id) toast('اتضاف للسلة ✓');
    return;
  }
  const bb = t.closest('[data-brand]'); if (bb) { brand = bb.dataset.brand; cat = 'الكل'; setTab('home'); return; }
  const cb = t.closest('[data-c]'); if (cb) { cat = cb.dataset.c; brand = ''; setTab('home'); setTimeout(() => { const g = document.querySelector('#view .grid'); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); return; }
  const hb = t.closest('[data-hero]'); if (hb) { if (hb.dataset.hero === 'wa') location.href = wa('السلام عليكم'); else { const g = document.querySelector('#view .grid'); if (g) g.scrollIntoView({ behavior: 'smooth' }); } return; }
  const gb = t.closest('[data-gobrands]'); if (gb) { document.getElementById('brandRow').scrollIntoView({ behavior: 'smooth' }); return; }
  const gc = t.closest('[data-gocats]'); if (gc) { const b = document.querySelector('.blobs'); if (b) b.scrollIntoView({ behavior: 'smooth' }); return; }
  const op = t.closest('[data-open]');
  if (op && !t.closest('button')) { openPage(op.dataset.open); return; }
});

$('ov').onclick = hideCart;
$('pBack').onclick = closePage;
$('cbgo').onclick = showCart;
$('hdrCart').onclick = showCart;
$('pFav').onclick = () => { if (!cur) return; if (fav[cur]) delete fav[cur]; else fav[cur] = 1; saveFav(); paintFavBtn(); toast(fav[cur] ? 'اتضاف للمفضلة ✓' : 'اتشال من المفضلة'); };
$('bell').onclick = () => { const a = $('ann'); if (a) a.scrollIntoView({ behavior: 'smooth' }); else toast('مفيش إشعارات جديدة'); };
$('logo').onclick = (e) => { e.preventDefault(); setTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$('q').addEventListener('input', (e) => {
  term = e.target.value; $('qx').hidden = !term;
  if (tab !== 'home') { tab = 'home'; document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === 'home')); }
  renderHome();
});
$('qx').onclick = () => { term = ''; $('q').value = ''; $('qx').hidden = true; renderHome(); };

/* ===== boot ===== */
(async () => {
  DATA = await loadCatalog();
  DATA.brands = DATA.brands || []; DATA.catImages = DATA.catImages || {};
  if (DATA.shop && DATA.shop.name) $('shopName').textContent = DATA.shop.name;
  render();
  loadAnn();
  paintTheme();
  const m = location.hash.match(/#p=(.+)/);
  if (m) setTimeout(() => openPage(decodeURIComponent(m[1])), 400);
})();
