function catMainOf(p) { const m = (DATA.catMap || {})[p.id]; return (m && m[0]) || p.category || ''; }
function catSubOf(p) { const m = (DATA.catMap || {})[p.id]; return (m && m[1]) || ''; }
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
  const us = unitsOf(p);
  curUnit = '';
  let selU = null;
  if (!hasPrice(p)) { const pu = us.filter((u) => u.p > 0); if (pu.length) { selU = pu[0]; curUnit = pu[0].u; } }
  curKey = keyOf(p, selU);
  const sz = sizeLabel(p);
  const br = brandById(p.brandId);
  const out = p.stock === 0;
  let h = '<div class="pgal">' + (p.image ? '<img data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '">' : '') + '</div>';
  h += '<div class="pinfo"><h1>' + esc(p.name) + '</h1><div class="pchips">' +
    '<span class="pchip">' + esc(catMainOf(p) || '') + '</span>' +
    (br ? '<span class="pchip">' + esc(br.name) + '</span>' : '') +
    (sz ? '<span class="pchip">' + esc(sz) + '</span>' : '') +
    (out ? '<span class="pchip warn">نفد من المخزن</span>' : (typeof p.stock === 'number' ? '<span class="pchip">متاح ' + p.stock + '</span>' : '<span class="pchip">متاح</span>')) +
    '</div>';
  h += '<div class="pprice" id="pprice"></div>';
  if (us.length) h += '<div class="uchips">' + unitChipsHTML(p, curUnit) + '</div>';
  if (p.note) h += '<p class="pdesc">' + esc(p.note) + '</p>';
  h += '<div class="prows">' +
    '<div class="prow"><b>القسم</b><span>' + esc(catMainOf(p) + (catSubOf(p) ? ' › ' + catSubOf(p) : '') || '—') + '</span></div>' +
    '<div class="prow"><b>الشركة</b><span>' + esc((br && br.name) || p.company || '—') + '</span></div>' +
    '<div class="prow"><b>الحجم</b><span>' + esc(sz || 'مش مطبوع') + '</span></div>' +
    '<div class="prow"><b>الوحدة</b><span>' + esc(unitLabel(p)) + '</span></div>' +
    '<div class="prow"><b>الاستلام</b><span>' + (DELIV.enabled ? ('توصيل — ' + num(DELIV.fee || 0) + ' جنيه') : 'من المحل — مفيش توصيل') + '</span></div>' +
    '</div></div>';
  h += '<div class="pbar2">' +
    '<a class="wa" href="' + wa('السلام عليكم، عايز أستفسر عن: ' + p.name) + '" target="_blank" rel="noopener" aria-label="واتساب"><svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-1.7-.1-1-.3-2.4-1-3.7-2.3-1.5-1.5-2.2-2.7-2.5-3.6-.2-.7-.1-1.3.1-1.7.2-.4.9-1.3 1.3-1.3h.6c.2 0 .4.1.6.5l.7 1.6c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6.3.5.8 1.1 1.3 1.5.5.4 1 .7 1.4.8.2.1.4 0 .5-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.3.1.4.2.4.4 0 .2 0 .9-.1 1.1Z"/></svg></a>' +
    (out ? '<button class="add2 off" data-reoffer="' + esc(p.id) + '">طلب إعادة توفير</button>' :
      '<div class="qty"><button id="pminus" data-a="-" data-id="' + esc(curKey) + '">−</button><span id="pq">' + (cart[curKey] || 1) + '</span><button id="pplus" data-a="+" data-id="' + esc(curKey) + '">+</button></div>' +
      '<button class="add2" id="padd" data-a="+" data-id="' + esc(curKey) + '">' + (cart[curKey] ? 'في السلة (' + cart[curKey] + ')' : 'أضف للسلة') + '</button>') +
    '</div>';
  $('pageBody').innerHTML = h;
  $('page').classList.add('on');
  document.body.style.overflow = 'hidden';
  paintFavBtn();
  observeImages();
  paintPagePrice();
}

/* ===== وحدات البيع على صفحة المنتج ===== */
function unitChipsHTML(p, sel) {
  const us = unitsOf(p);
  const chip = (lab, price, val) => {
    const on = (sel || '') === val;
    const st = 'border:1.5px solid ' + (on ? '#0284C7' : '#DCE7F0') + ';background:' + (on ? '#0EA5E9' : '#fff') + ';color:' + (on ? '#fff' : '#123') + ';border-radius:999px;padding:8px 13px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap';
    return '<button type="button" class="uchip' + (on ? ' on' : '') + '" data-uu="' + esc(val) + '" style="' + st + '">' + esc(lab) +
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
  const chips = document.querySelectorAll('.uchip');
  for (let i = 0; i < chips.length; i++) {
    const on = (chips[i].dataset.uu || '') === (curUnit || '');
    chips[i].className = 'uchip' + (on ? ' on' : '');
    chips[i].style.borderColor = on ? '#0284C7' : '#DCE7F0';
    chips[i].style.background = on ? '#0EA5E9' : '#fff';
    chips[i].style.color = on ? '#fff' : '#123';
  }
}

function selectUnit(val) {
  curUnit = val || '';
  paintPagePrice();
}
