/* ===== a5.js · المنتجات، البحث، صفحة المنتج ===== */
function openOverlay(title, html, opts) {
  const t = $('pTitle'); if (t) t.textContent = title || '';
  const f = $('pFav'); if (f) f.hidden = !(opts && opts.fav);
  $('pageBody').innerHTML = html;
  $('page').classList.add('on');
  document.body.style.overflow = 'hidden';
  observeImages();
  paintAI();
}
function closePage() {
  $('page').classList.remove('on'); cur = null; CO = null;
  document.body.style.overflow = '';
  paintAI();
}
function paintAI() {
  const b = $('aiBtn'); if (!b) return;
  const hidden = route.name === 'cart' || $('page').classList.contains('on');
  b.style.display = hidden ? 'none' : 'flex';
}

let shown = 18;
function haystack(p) {
  const units = unitsOf(p).map((u) => u.u).join(' ');
  return norm([p.name, p.company, p.category, p.sub, p.size, p.unit, units, phLabel(p)].filter(Boolean).join(' '));
}
function listOf(catName, qq) {
  return (DATA.products || []).filter((p) => {
    if (catName) {
      const n1 = p.sub || p.category || '';
      const n2 = p.category || '';
      if (n1 !== catName && n2 !== catName) return false;
    }
    if (brand && p.brandId !== brand) return false;
    if (qq && !haystack(p).includes(qq)) return false;
    return true;
  });
}
function moreHTML(total, list) {
  if (list.length >= total) return '';
  return '<div style="text-align:center;padding:12px 0 8px"><button class="pbtn" id="moreBtn" style="max-width:250px;margin:0 auto">شوف ' + Math.min(18, total - list.length) + ' كمان (' + num(total - list.length) + ')</button></div>';
}
function wireMore(total) {
  const b = $('moreBtn'); if (!b) return;
  b.onclick = () => { shown += 18; renderProducts(); };
}

function chipsHTML() {
  const cats = (DATA.categories || []).slice();
  const inCat = {};
  (DATA.products || []).forEach((p) => { const n = p.sub || p.category || ''; if (n) inCat[n] = (inCat[n] || 0) + 1; });
  const names = (cats.length ? cats : Object.keys(inCat)).filter((n) => n);
  if (!names.length) return '';
  const chip = (label, val, on) => '<button class="chip' + (on ? ' on' : '') + '" data-cat="' + esc(val) + '">' + esc(label) + '</button>';
  return '<div class="chips">' + chip('الكل', '', !route.cat) +
    names.map((n) => chip(n, n, route.cat === n)).join('') + '</div>';
}

function renderProducts() {
  const qq = norm(term.trim());
  let h = '';
  if (qq) {
    const all = listOf('', qq);
    const list = all.slice(0, shown);
    h += '<div class="shead"><h3><i>🔍</i> نتايج البحث</h3><span class="cnt">' + num(all.length) + ' منتج</span></div>';
    h += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
    h += moreHTML(all.length, list);
    if (!list.length) {
      h += '<div class="empty"><div class="ic">🔍</div><b>مفيش نتايج للبحث ده</b><p>جرّب كلمة تانية، أو كلّمنا على واتساب ونشوفهولك.</p>' +
        '<a class="btn" href="' + wa('السلام عليكم، بدور على صنف مش لاقيه في المتجر') + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
    }
    $('view').innerHTML = h; observeImages(); observeReveal(); wireMore(all.length); return;
  }
  h += '<div class="shead"><h3><i>🗂️</i> ' + (route.cat ? esc(route.cat) : 'كل المنتجات') + '</h3>' +
    '<span class="cnt">' + num(listOf(route.cat, '').length) + ' منتج</span></div>';
  h += chipsHTML();
  const all = listOf(route.cat, '');
  const list = all.slice(0, shown);
  h += '<div class="grid" id="grid">' + list.map(cardHTML).join('') + '</div>';
  h += moreHTML(all.length, list);
  if (!all.length) {
    h += '<div class="empty"><div class="ic">🗂️</div><b>لسه مفيش منتجات في القسم ده</b><p>أول ما نضيف أصناف القسم ده هتلاقيها هنا.</p>' +
      '<a class="btn" href="' + wa('السلام عليكم، عايز أعرف عن قسم ' + (route.cat || '')) + '" target="_blank" rel="noopener">كلّمنا على واتساب</a></div>';
  }
  $('view').innerHTML = h; observeImages(); observeReveal(); wireMore(all.length);
  const ch = document.querySelector('.chips'); if (ch) ch.scrollLeft = 0;
}

/* ===== صفحة المنتج ===== */
function openPage(id) {
  const p = byId(id); if (!p) return;
  cur = id;
  const us = unitsOf(p);
  curUnit = '';
  let selU = null;
  if (!hasPrice(p)) { const pu = us.filter((u) => u.p > 0); if (pu.length) { selU = pu[0]; curUnit = pu[0].u; } }
  curKey = keyOf(p, selU);
  const sz = sizeLabel(p);
  const br = brandById(p.brandId);
  const out = p.stock === 0;
  const ph6 = p.image ? '' : phImageFor(p);
  let h = '<div class="pgal">' + (p.image ? '<img data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '">' : (ph6 ? '<img src="' + esc(ph6) + '" alt="' + esc(p.name) + '" style="object-fit:contain;padding:28px;background:#fff">' : '<div style="padding:40px 10px;color:#2F7BF5;font-weight:800">' + esc(phLabel(p)) + '</div>')) + '</div>';
  h += '<div class="pinfo"><h1>' + esc(p.name) + '</h1><div class="pchips">' +
    '<span class="pchip">' + esc(p.sub || p.category || '') + '</span>' +
    (br ? '<span class="pchip">' + esc(br.name) + '</span>' : '') +
    (sz ? '<span class="pchip">' + esc(sz) + '</span>' : '') +
    (out ? '<span class="pchip warn">نفد من المخزن</span>' : (typeof p.stock === 'number' ? '<span class="pchip">متاح ' + p.stock + '</span>' : '<span class="pchip">متاح</span>')) +
    '</div>';
  h += '<div class="pprice" id="pprice"></div>';
  if (us.length) h += '<div class="uchips">' + unitChipsHTML(p, curUnit) + '</div>';
  if (p.note) h += '<p class="pdesc">' + esc(p.note) + '</p>';
  h += '<div class="prows">' +
    '<div class="prow"><b>القسم</b><span>' + esc(p.sub || p.category || '—') + '</span></div>' +
    '<div class="prow"><b>الشركة</b><span>' + esc((br && br.name) || p.company || '—') + '</span></div>' +
    '<div class="prow"><b>الحجم</b><span>' + esc(sz || 'مش مطبوع') + '</span></div>' +
    '<div class="prow"><b>الوحدة</b><span>' + esc(unitLabel(p)) + '</span></div>' +
    '<div class="prow"><b>الدفع</b><span>كاش أو إنستاباي</span></div>' +
    '<div class="prow"><b>الاستلام</b><span>' + (DELIV.enabled ? ('توصيل — ' + num(DELIV.fee || 0) + ' جنيه') : 'من المحل — مفيش توصيل') + '</span></div>' +
    '</div></div>';
  h += '<div class="pbar2">' +
    '<a class="wa" href="' + wa('السلام عليكم، عايز أستفسر عن: ' + p.name) + '" target="_blank" rel="noopener" aria-label="واتساب"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg></a>' +
    (out ? '<button class="add2 off" data-reoffer="' + esc(p.id) + '">طلب إعادة توفير</button>' :
      '<div class="qty"><button id="pminus" data-a="-" data-id="' + esc(curKey) + '">−</button><span id="pq">' + (cart[curKey] || 1) + '</span><button id="pplus" data-a="+" data-id="' + esc(curKey) + '">+</button></div>' +
      '<button class="add2" id="padd" data-a="+" data-id="' + esc(curKey) + '">' + (cart[curKey] ? 'في السلة (' + cart[curKey] + ')' : 'أضف للسلة') + '</button>') +
    '</div>';
  openOverlay('تفاصيل المنتج', h, { fav: true });
  document.querySelectorAll('#pageBody img[data-pid]').forEach(paintImg);
  paintFavBtn();
  paintPagePrice();
}

function unitChipsHTML(p, sel) {
  const us = unitsOf(p);
  const chip = (lab, price, val) => {
    const on = (sel || '') === val;
    return '<button type="button" class="uchip' + (on ? ' on' : '') + '" data-uu="' + esc(val) + '">' + esc(lab) +
      (typeof price === 'number' && isFinite(price) ? ' — ' + num(price) + ' ج.م' : '') + '</button>';
  };
  const parts = [];
  if (hasPrice(p) || !us.length) parts.push(chip(unitLabel(p), hasPrice(p) ? p.price : null, ''));
  us.forEach((u) => parts.push(chip(u.u, u.p, u.u)));
  return parts.join('');
}

function paintPagePrice() {
  const p = cur ? byId(cur) : null; if (!p) return;
  const u = curUnit ? unitsOf(p).find((x) => x.u === curUnit) || null : null;
  const price = u ? u.p : p.price;
  const label = u ? u.u : unitLabel(p);
  const priced = u ? (typeof price === 'number' && isFinite(price)) : hasPrice(p);
  const el = $('pprice');
  if (el) el.innerHTML = priced ? ('<b>' + num(price) + '</b><span>جنيه / ' + esc(label) + '</span>') : '<b style="font-size:17px">السعر عند الطلب</b>';
  curKey = keyOf(p, u);
  const q = cart[curKey] || 0;
  const pq = $('pq'); if (pq) pq.textContent = q || 1;
  const b = $('padd');
  if (b) { b.dataset.id = curKey; b.textContent = q ? ('في السلة (' + q + ')') : 'أضف للسلة'; }
  const mn = $('pminus'); if (mn) mn.dataset.id = curKey;
  const pl = $('pplus'); if (pl) pl.dataset.id = curKey;
  document.querySelectorAll('.uchip').forEach((c) => { c.classList.toggle('on', (c.dataset.uu || '') === (curUnit || '')); });
}
function selectUnit(val) { curUnit = val || ''; paintPagePrice(); }

function paintFavBtn() {
  const b = $('pFav'); if (!b || !cur) return;
  const on = !!fav[cur];
  const svg = b.querySelector('svg');
  svg.style.fill = on ? '#F6C445' : 'none';
  svg.style.stroke = on ? '#F6C445' : 'currentColor';
}

function reoffer(id) {
  const p = byId(id); if (!p) return;
  location.href = wa('عايز أطلب: ' + p.name + ' — غير متوفر');
}
