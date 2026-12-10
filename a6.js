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
