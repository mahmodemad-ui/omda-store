const SLIDES = () => [
  { t: '501 صنف في مكان واحد', s: 'مساحيق • مطهرات • ورقيات • عناية شخصية', cta: 'اتفرج على المنتجات', act: 'grid' },
  { t: DELIV.enabled ? 'توصيل لحد باب البيت' : 'استلام من المحل فقط', s: DELIV.enabled ? ('رسوم التوصيل ' + num(DELIV.fee || 0) + ' جنيه • أقل طلب ' + num(DELIV.min || 0) + ' جنيه') : ((DATA.shop && DATA.shop.address) || 'الدبايبة • الشارع العمومي • بركة السبع'), cta: 'اطلب على واتساب', act: 'wa' },
  { t: 'مش لاقي صنف؟', s: 'كلّمنا على واتساب ونشوفهولك', cta: 'كلّمنا دلوقتي', act: 'wa' }
];
function renderHome() {
  if (!(DATA.products || []).length) {
    $('view').innerHTML = '<section class="hero"><div class="slide"><h2>المتجر بيتجهز</h2>' +
      '<p>بنضيف المنتجات والأسعار دلوقتي. لو محتاج حاجة النهاردة، كلمنا على واتساب وهنجهزهالك.</p>' +
      '<button class="cta" data-hero="wa">كلّمنا على واتساب</button></div></section>' +
      '<div class="empty"><div class="ic">🧴</div><b>لسه مفيش منتجات معروضة</b><p>أول ما نضيف الأصناف هتلاقيها هنا بالأسعار.</p>' +
      '<a class="btn" href="' + wa('السلام عليكم، عايز أعرف المتجر فاتح امتى') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
    wireHero();
    return;
  }
  const qq = norm(term.trim());
  if (qq) {
    const list = DATA.products.filter((p) => norm(p.name + ' ' + (p.company || '') + ' ' + (p.category || '')).includes(qq));
    let sh = '<div class="shead"><h3>نتايج البحث</h3><span class="more">' + list.length + ' منتج</span></div>';
    sh += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
    if (!list.length) {
      sh += '<div class="empty"><div class="ic">🔍</div><b>مفيش نتايج للبحث ده</b>' +
        '<p>جرّب كلمة تانية، أو كلّمنا على واتساب ونشوفهولك.</p>' +
        '<a class="btn" href="' + wa('السلام عليكم، بدور على صنف مش لاقيه في المتجر') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
    }
    $('view').innerHTML = sh;
    observeImages(); observeReveal();
    return;
  }
  const brands = (DATA.brands || []).slice().sort((a, b) => (b.count || 0) - (a.count || 0));
  const counts = {};
  DATA.products.forEach((p) => { if (p.brandId) counts[p.brandId] = (counts[p.brandId] || 0) + 1; });
  brands.forEach((b) => { b.count = counts[b.id] || 0; });
  const topBrands = brands.filter((b) => b.count > 0).concat(brands.filter((b) => !b.count && b.logo)).slice(0, 12);
  const withLogos = brands.filter((b) => b.logo).sort((a, b) => ((b.count > 0) - (a.count > 0)) || (b.count - a.count)).slice(0, 40);

  let h = '';
  if (DATA.offline) h += '<div class="offbar">مفيش نت دلوقتي — اللي بتشوفه نسخة محفوظة. <button onclick="location.reload()">حدّث</button></div>';
  h += '<section class="hero"><div class="track" id="heroTrack">' + SLIDES().map((s, i) =>
    '<div class="slide' + (i % 2 ? ' alt' : '') + '"><h2>' + esc(s.t) + '</h2><p>' + esc(s.s) + '</p>' +
    '<button class="cta" data-hero="' + s.act + '">' + esc(s.cta) + '</button></div>').join('') +
    '</div><div class="dots" id="heroDots">' + SLIDES().map((_, i) => '<i' + (i ? '' : ' class="on"') + '></i>').join('') + '</div></section>';

  if (topBrands.length) {
    h += '<div class="shead"><h3>العلامات التجارية</h3><span class="more" data-gobrands="1">الكل <i>‹</i></span></div>';
    h += '<div class="brands" id="brandRow">' +
      '<button class="brand all' + (brand === '' ? ' on' : '') + '" data-brand=""><span class="c"><span>الكل</span></span><small>كل الماركات</small></button>' +
      topBrands.map((b) => '<button class="brand' + (brand === b.id ? ' on' : '') + '" data-brand="' + esc(b.id) + '">' +
        '<span class="c">' + (b.logo ? '<img src="' + esc(b.logo) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '<span>' + esc(b.name) + '</span></span>' +
        '<small>' + esc(b.name) + '</small></button>').join('') +
    '</div>';
  }

  const cmap = DATA.catMap || {};
  const mainOf = (p) => (p.sub ? (p.category || '') : ((cmap[p.id] && cmap[p.id][0]) || p.category || ''));
  const subOf = (p) => p.sub || ((cmap[p.id] && cmap[p.id][1]) || '');
  const catOf = (p) => p.sub || subOf(p) || p.category || '';
  const catCount = (n) => DATA.products.filter((p) => catOf(p) === n).length;
  const TREE = Array.isArray(DATA.catsTree) ? DATA.catsTree : null;
  const tileHTML = (n, c) => {
    let im = (DATA.catImages || {})[n] || '';
    let lazy = '';
    if (!im && c) {
      const cands = DATA.products.filter((x) => catOf(x) === n && x.image);
      const direct = cands.filter((x) => /^(https?:|\/img\/|data:)/.test(String(x.image)));
      if (direct[0]) im = String(direct[0].image);
      else if (cands[0]) lazy = cands[0].id;
      if (!im && !lazy && cands[0]) { const b = brandById(cands[0].brandId); if (b && b.logo) im = b.logo; }
    }
    const inner = im ? '<img class="a" src="' + esc(im) + '" alt="" loading="lazy">' : (lazy ? '<img class="a" data-pid="' + esc(lazy) + '" alt="" loading="lazy">' : '<span class="ph">' + esc(n) + '</span>');
    return '<button class="blob' + (c ? '' : ' soon') + '"' + (c ? ' data-c="' + esc(n) + '"' : '') + '><span class="b">' + inner + '</span><small>' + esc(n) + '</small>' + (c ? '' : '<em class="soonb">قريباً</em>') + '</button>';
  };
  h += '<div class="shead"><h3>الأقسام</h3><span class="more" data-gocats="1">الكل <i>‹</i></span></div>';
  if (TREE && TREE.length) {
    h += '<div class="cats2">' + TREE.map((g) => {
      const subs = (g.subs || []).map((n) => ({ n: n, c: catCount(n) }));
      const ordered = subs.filter((x) => x.c > 0).concat(subs.filter((x) => x.c === 0));
      const tot = subs.reduce((x, y) => x + y.c, 0);
      return '<div class="cgrp"><button class="cgh" data-c="' + esc(g.name) + '"><b>' + esc(g.name) + '</b><span>' + (tot ? num(tot) + ' صنف' : 'قريباً') + '</span></button>' +
        '<div class="blobs">' + ordered.map((x) => tileHTML(x.n, x.c)).join('') + '</div></div>';
    }).join('') + '</div>';
  } else {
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
  }

  if (withLogos.length) {
    h += '<div class="shead"><h3>استكشف بالعلامات التجارية</h3></div>';
    h += '<div class="logos">' + withLogos.map((b) =>
      '<button class="logo-chip" data-brand="' + esc(b.id) + '">' + (b.logo ? '<img src="' + esc(b.logo) + '" alt="" onerror="this.parentNode.classList.add(&quot;txt&quot;);this.remove()">' : '') + '<span>' + esc(b.name) + '</span></button>').join('') + '</div>';
  }

  const q = norm(term.trim());
  const list = DATA.products.filter((p) => {
    if (brand && p.brandId !== brand) return false;
    if (cat !== 'الكل' && mainOf(p) !== cat && subOf(p) !== cat) return false;
    if (q && !norm(p.name + ' ' + (p.company || '') + ' ' + (p.category || '')).includes(q)) return false;
    return true;
  });

  const title = q ? 'نتايج البحث' : (brand ? (brandById(brand) || {}).name || 'منتجات' : (cat === 'الكل' ? 'كل المنتجات' : cat));
  h += '<div class="shead"><h3>' + esc(title) + '</h3><span class="more">' + list.length + ' منتج</span></div>';
  h += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
  if (!list.length) {
    const bnm = brand ? ((brandById(brand) || {}).name || '') : '';
    if (brand) {
      h += '<div class="empty"><div class="ic">🏷️</div><b>لسه مفيش منتجات في الماركة دي</b>' +
        '<p>' + (bnm ? 'ماركة ' + esc(bnm) + ' لسه فاضية. ' : '') + 'لو محتاج صنف منها، كلّمنا على واتساب ونشوفهولك.</p>' +
        '<a class="btn" href="' + wa('السلام عليكم، عايز أعرف منتجات ماركة ' + bnm) + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
    } else {
      h += '<div class="empty"><div class="ic">🔍</div><b>مفيش نتايج للبحث ده</b>' +
        '<p>جرّب كلمة تانية، أو كلّمنا على واتساب ونشوفهولك.</p>' +
        '<a class="btn" href="' + wa('السلام عليكم، بدور على صنف مش لاقيه في المتجر') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
    }
  }
  $('view').innerHTML = h;
  wireHero(); observeImages(); observeReveal();
}
