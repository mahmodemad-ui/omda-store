/* ===== a4.js · الرئيسية ===== */
const TILE_COLORS = [
  ['#E8F1FF', '#C9DEFF'], ['#E6F8EF', '#C3EEDA'], ['#FFF3E0', '#FFE0B2'],
  ['#F1E9FF', '#DCCBFF'], ['#E7F7FA', '#C4EDF5'], ['#FFECEF', '#FFD0D9']
];
function catIcon(name) {
  const n = norm(name);
  if (/مناديل|ورق|فوط/.test(n)) return '🧻';
  if (/اكياس|شنط/.test(n)) return '🛍️';
  if (/سائل|سوائل|جل/.test(n)) return '🧴';
  if (/حفاض/.test(n)) return '🍼';
  if (/مستحضر|تجميل|عناية|شامبو|صابون|مزيل|حلاق/.test(n)) return '💄';
  if (/مقش|مساح|ممسح/.test(n)) return '🧹';
  if (/سفنج|سلك|ليفه|مواعين/.test(n)) return '🧽';
  if (/ادوات|تنظيف/.test(n)) return '🧼';
  if (/مبيد|حشر/.test(n)) return '🪳';
  if (/معطر|مطهر|منظف|كلور|مبيض|مسحوق/.test(n)) return '🧪';
  if (/غسول|صحون/.test(n)) return '🍽️';
  if (/منظم|اكسسوار/.test(n)) return '🗄️';
  return '🏷️';
}

function heroHTML() {
  const has = (DATA.products || []).length;
  const tag = (DATA.shop && DATA.shop.tagline) || 'منظفات • مطهرات • ورقيات • عناية شخصية';
  if (!has) {
    return '<section class="hero"><span class="kicker">✨ جاي في السكة</span>' +
      '<h1>المتجر بيتجهز</h1>' +
      '<p>بنضيف المنتجات والأسعار دلوقتي. لو محتاج حاجة النهاردة، كلمنا على واتساب وهنجهزهالك.</p>' +
      '<a class="cta" href="' + wa('السلام عليكم') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a>' +
      '<span class="house"><svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.5 21v-6h5v6"/></svg></span>' +
      '</section>';
  }
  const shots = (DATA.products || []).filter((p) => p.image).slice(0, 3);
  return '<section class="hero"><span class="kicker">' + esc(tag) + '</span>' +
    '<h1>' + esc((DATA.shop && DATA.shop.name) || 'محل العمدة للمنظفات') + '</h1>' +
    '<p>كل حاجة البيت محتاجها في مكان واحد — أسعار واضحة وطلب في ثانية.</p>' +
    '<button class="cta" data-goto="products">اتفرج على المنتجات <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>' +
    (shots.length ? '<div class="shots">' + shots.map((p) => '<span><img data-pid="' + esc(p.id) + '" alt=""></span>').join('') + '</div>' : '') +
    '</section>';
}

function tilesHTML() {
  const cats = (DATA.categories || []).slice();
  const counts = {};
  (DATA.products || []).forEach((p) => { const n = p.sub || p.category || ''; if (n) counts[n] = (counts[n] || 0) + 1; });
  let list = [];
  if (cats.length) {
    list = cats.map((n) => ({ n: n, c: counts[n] || 0 })).sort((a, b) => ((b.c > 0) - (a.c > 0)) || (b.c - a.c));
  } else {
    list = Object.keys(DATA.catImages || {}).map((n) => ({ n: n, c: 0, soon: true }));
  }
  if (!list.length) return '';
  const shown = list.slice(0, 12);
  const tiles = shown.map((t, i) => {
    const col = TILE_COLORS[i % TILE_COLORS.length];
    const img = (DATA.catImages || {})[t.n] || '';
    return '<button class="tile' + (t.soon ? ' soon' : '') + '"' + (t.soon ? '' : ' data-c="' + esc(t.n) + '"') +
      ' style="--t1:' + col[0] + ';--t2:' + col[1] + '">' +
      '<span class="pl">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<span class="ic">' + catIcon(t.n) + '</span>') + '</span>' +
      '<b>' + esc(t.n) + '</b>' +
      '<small>' + (t.soon ? 'قريباً' : (t.c ? num(t.c) + ' صنف' : 'قريباً')) + '</small></button>';
  }).join('');
  return '<div class="shead"><h3><i>🗂️</i> الأقسام</h3><span class="more" data-goto="products">كل الأقسام <i>‹</i></span></div>' +
    '<div class="tiles">' + tiles + '</div>';
}

function stripHTML() {
  if (!ANN || !ANN.active || !ANN.text) return '';
  return '<button class="strip" data-goto="offers"><span class="gift">🎁</span>' +
    '<span class="tx"><b>عروض وخصومات</b><span>' + esc(ANN.text) + '</span></span>' +
    (ANN.until ? '<span class="cd" data-until="' + esc(ANN.until) + '" data-compact="1">' + cdHTML(ANN.until, 1) + '</span>' : '<span class="more" style="color:#2A1F00;font-weight:900;font-size:12px">شوف ‹</span>') +
    '</button>';
}

function renderHome() {
  const products = DATA.products || [];
  let h = '';
  if (DATA.offline) h += '<div class="offbar">مفيش نت دلوقتي — اللي بتشوفه نسخة محفوظة. <button onclick="location.reload()">حدّث</button></div>';
  h += heroHTML();
  if (!products.length) {
    h += tilesHTML();
    h += emptyCardHTML();
    $('view').innerHTML = h;
    return;
  }
  h += stripHTML();
  h += tilesHTML();
  const list = products.slice(0, 12);
  h += '<div class="shead"><h3><i>🛒</i> منتجات المتجر</h3><span class="cnt">' + num(products.length) + ' منتج</span></div>';
  h += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
  if (products.length > list.length) {
    h += '<div style="text-align:center;padding:10px 0 6px"><button class="pbtn" data-goto="products" style="max-width:230px;margin:0 auto">شوف كل المنتجات</button></div>';
  }
  $('view').innerHTML = h;
  observeImages(); observeReveal();
}
